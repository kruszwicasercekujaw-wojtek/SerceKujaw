// Wspólne funkcje dla API panelu admina (plik z "_" nie jest publicznym adresem).
//
// GDZIE ZAPISUJEMY DANE:
// - jeśli do projektu podłączona jest baza Upstash Redis (Vercel → Storage →
//   Upstash / Redis), używamy jej — darmowy limit to 500 000 operacji miesięcznie;
// - w przeciwnym razie Vercel Blob (darmowy limit to tylko 2 000 zapisów
//   miesięcznie, który łatwo przekroczyć — wtedy Vercel blokuje magazyn).
import { put, get } from '@vercel/blob';
import crypto from 'node:crypto';

export const CONTENT_PATH = 'site/content.json';

// Szukamy zmiennych bazy także z dowolnym przedrostkiem (np. STORAGE_KV_REST_API_URL),
// bo Vercel pozwala go ustawić przy podłączaniu bazy.
function findEnv(suffixes) {
  for (const s of suffixes) if (process.env[s]) return process.env[s];
  const key = Object.keys(process.env).find((k) => suffixes.some((s) => k.endsWith('_' + s)));
  return key ? process.env[key] : '';
}
const REDIS_URL = findEnv(['KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL']);
const REDIS_TOKEN = findEnv(['KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN']);

// Do diagnostyki (/api/status) — tylko NAZWY zmiennych, nigdy wartości
export function storageInfo() {
  const names = Object.keys(process.env).filter((k) => /REDIS|KV_|BLOB_|ADMIN_PASSWORD/.test(k)).sort();
  return { redisConfigured: useRedis(), envNames: names };
}
export const useRedis = () => Boolean(REDIS_URL && REDIS_TOKEN);
const KEY = (p) => 'sk:' + p;

async function redis(cmd) {
  const r = await fetch(REDIS_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error('Redis: ' + (j.error || r.status));
  return j.result;
}

// Kilka poleceń w jednym zapytaniu (taniej i szybciej)
export async function redisPipeline(cmds) {
  const r = await fetch(REDIS_URL.replace(/\/$/, '') + '/pipeline', {
    method: 'POST',
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(j)) throw new Error('Redis: ' + r.status);
  const bad = j.find((x) => x && x.error);
  if (bad) throw new Error('Redis: ' + bad.error);
  return j.map((x) => x.result);
}

export async function readText(pathname) {
  try {
    if (useRedis()) return (await redis(['GET', KEY(pathname)])) || null;
    const r = await get(pathname, { access: 'private', useCache: false });
    if (r && r.stream) return await new Response(r.stream).text();
  } catch (e) { /* brak pliku albo magazyn niedostępny */ }
  return null;
}

export async function writeJson(pathname, data) {
  const text = JSON.stringify(data);
  if (useRedis()) { await redis(['SET', KEY(pathname), text]); return; }
  await put(pathname, text, {
    access: 'private', addRandomSuffix: false, allowOverwrite: true,
    contentType: 'application/json; charset=utf-8',
  });
}

// Kopie zapasowe: w Redis trzymamy 20 ostatnich wersji
export async function writeBackup(data) {
  if (useRedis()) {
    await redis(['LPUSH', KEY('backups'), JSON.stringify(data)]);
    await redis(['LTRIM', KEY('backups'), '0', '19']);
    return;
  }
  await writeJson(`site/backups/${data.updatedAt.replace(/[:.]/g, '-')}.json`, data);
}

// Zdjęcia wgrane w panelu
export async function writeMedia(name, buffer, contentType) {
  if (useRedis()) { await redis(['SET', KEY('media:' + name), buffer.toString('base64')]); return; }
  await put('site/media/' + name, buffer, { access: 'private', addRandomSuffix: false, contentType });
}

export async function readMedia(name) {
  if (useRedis()) {
    const b64 = await redis(['GET', KEY('media:' + name)]);
    return b64 ? Buffer.from(b64, 'base64') : null;
  }
  const r = await get('site/media/' + name, { access: 'private' });
  return r && r.stream ? Buffer.from(await new Response(r.stream).arrayBuffer()) : null;
}

// Porównanie hasła odporne na ataki czasowe
export function checkPassword(req) {
  const expected = process.env.ADMIN_PASSWORD || '';
  const given = String(req.headers['x-admin-password'] || '');
  if (expected.length < 8) return { ok: false, reason: 'not-configured' };
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return { ok: crypto.timingSafeEqual(a, b), reason: 'bad-password' };
}

const str = (v, max) => (typeof v === 'string' ? v : '').trim().slice(0, max);
const bool = (v) => v === true;
const urlOk = (u) => /^(https?:\/\/|mailto:|tel:|\/|assets\/|api\/)/i.test(u);
const cleanUrl = (v, max = 600) => { const u = str(v, max); return urlOk(u) ? u : ''; };

// Porządkuje dane z panelu, żeby na stronę nie trafiło nic dziwnego
export function sanitizeContent(input) {
  const s = (input && input.settings) || {};
  const settings = {
    theme: ['noc', 'goplo', 'jarmark'].includes(s.theme) ? s.theme : 'noc',
    heroTitle: str(s.heroTitle, 120),
    heroText: str(s.heroText, 600),
    aboutTitle: str(s.aboutTitle, 200),
    aboutPhoto: cleanUrl(s.aboutPhoto),
    aboutText: str(s.aboutText, 6000),
    supportTitle: str(s.supportTitle, 160),
    supportText: str(s.supportText, 600),
    supportUrl: cleanUrl(s.supportUrl),
    connectTitle: str(s.connectTitle, 160),
    connectText: str(s.connectText, 600),
    contactTitle: str(s.contactTitle, 160),
    contactText: str(s.contactText, 600),
    contact: (Array.isArray(s.contact) ? s.contact : []).slice(0, 12)
      .map((l) => ({ label: str(l && l.label, 40), url: cleanUrl(l && l.url) }))
      .filter((l) => l.label && l.url),
    sponsorsLabel: str(s.sponsorsLabel, 40),
    sponsors: (Array.isArray(s.sponsors) ? s.sponsors : []).slice(0, 20)
      .map((x) => ({ name: str(x && x.name, 80), url: cleanUrl(x && x.url), image: cleanUrl(x && x.image) }))
      .filter((x) => x.image),
    apkEnabled: s.apkEnabled !== false,
    apkUrl: cleanUrl(s.apkUrl),
    apkNote: str(s.apkNote, 300),
  };
  const videos = (Array.isArray(input && input.videos) ? input.videos : []).slice(0, 500)
    .map((v, i) => ({
      id: str(v && v.id, 40).replace(/[^a-zA-Z0-9_-]/g, '') || 'v' + Date.now().toString(36) + i,
      title: str(v && v.title, 200),
      url: cleanUrl(v && v.url, 1000),
      description: str(v && v.description, 2000),
      date: str(v && v.date, 60),
      orientation: v && v.orientation === 'portrait' ? 'portrait' : 'landscape',
      thumb: cleanUrl(v && v.thumb),
      featured: bool(v && v.featured),
      hidden: bool(v && v.hidden),
    }))
    .filter((v) => v.url && v.title);
  return { version: 1, updatedAt: new Date().toISOString(), settings, videos };
}
