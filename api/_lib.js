// Wspólne funkcje dla API panelu admina (plik z "_" nie jest publicznym adresem).
import { put, get } from '@vercel/blob';
import crypto from 'node:crypto';

export const CONTENT_PATH = 'site/content.json';

export async function readText(pathname) {
  try {
    const r = await get(pathname, { access: 'private', useCache: false });
    if (r && r.stream) return await new Response(r.stream).text();
  } catch (e) { /* brak pliku */ }
  return null;
}

export async function writeJson(pathname, data) {
  await put(pathname, JSON.stringify(data), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json; charset=utf-8',
  });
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
