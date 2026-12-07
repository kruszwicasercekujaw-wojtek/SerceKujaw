// /api/online.js
// Licznik graczy online. Każdy gracz co ~12 s wysyła "heartbeat" ze swoim sessionId,
// a serwer zwraca liczbę sesji aktywnych w ostatnich 30 sekundach.
// - z bazą Upstash Redis: sorted set (sesja → czas ostatniego sygnału)
// - bez Redisa: jak dawniej, plik online.txt w Vercel Blob
//   (UWAGA: to właśnie ten zapis co 12 s wyczerpywał darmowy limit Blob)
import { put, get } from '@vercel/blob';
import { useRedis, redisPipeline } from './_lib.js';

const HEARTBEAT_WINDOW_MS = 30000; // tryb Blob (dawny)

// --- oszczędny tryb Redis ---
// Gra wysyła sygnał co 12 s. Żeby zużywać mniej darmowego limitu bazy:
//  - każda sesja zapisuje się tylko co drugi sygnał (mniej więcej co 24 s),
//  - liczymy sesje z ostatnich 45 s (zapas, żeby nikt nie „znikał” między zapisami),
//  - liczbę graczy pamiętamy przez 6 s (kolejne zapytania nie pytają bazy),
//  - stare sesje sprzątamy tylko co jakiś czas, a nie przy każdym sygnale.
// Efekt: ok. połowa operacji w porównaniu z poprzednią wersją.
const REDIS_WINDOW_MS = 45000;
const COUNT_CACHE_MS = 6000;
const CLEANUP_CHANCE = 0.03;
let cached = { count: 0, at: 0 };

function shouldWrite(sessionId, now) {
  let h = 0;
  for (let i = 0; i < sessionId.length; i++) h = (h * 31 + sessionId.charCodeAt(i)) | 0;
  return ((Math.floor(now / 12000) + h) % 2 + 2) % 2 === 0;
}

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }
  res.setHeader('Cache-Control', 'no-store');

  try {
    let sessionId = '';
    if (req.method === 'POST') {
      sessionId = typeof (req.body || {}).sessionId === 'string' ? req.body.sessionId : '';
      sessionId = sessionId.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 64);
    }
    const now = Date.now();

    if (useRedis()) {
      const cmds = [];
      const write = Boolean(sessionId) && shouldWrite(sessionId, now);
      if (write) cmds.push(['ZADD', 'game:online', String(now), sessionId]);
      if (Math.random() < CLEANUP_CHANCE) {
        cmds.push(['ZREMRANGEBYSCORE', 'game:online', '-inf', String(now - REDIS_WINDOW_MS)]);
      }
      const fresh = now - cached.at < COUNT_CACHE_MS;
      const needCount = !fresh || write;
      if (needCount) cmds.push(['ZCOUNT', 'game:online', String(now - REDIS_WINDOW_MS), '+inf']);

      if (cmds.length) {
        const out = await redisPipeline(cmds);
        if (needCount) cached = { count: Number(out[out.length - 1]) || 0, at: now };
      }
      // gracz, który właśnie wysłał sygnał, zawsze liczy się jako online
      res.status(200).json({ ok: true, count: Math.max(cached.count, sessionId ? 1 : 0) });
      return;
    }

    // --- tryb dawny: Vercel Blob ---
    let existingText = '';
    try {
      const result = await get('online.txt', { access: 'private', useCache: false });
      if (result && result.stream) existingText = await new Response(result.stream).text();
    } catch (e) { /* plik jeszcze nie istnieje */ }

    const sessions = new Map();
    existingText.split('\n').forEach((line) => {
      const [id, ts] = line.split(';');
      const t = parseInt(ts, 10);
      if (id && Number.isFinite(t) && now - t < HEARTBEAT_WINDOW_MS) sessions.set(id, t);
    });
    if (sessionId) sessions.set(sessionId, now);

    if (req.method === 'POST') {
      const newText = Array.from(sessions.entries()).map(([id, t]) => `${id};${t}`).join('\n') + '\n';
      await put('online.txt', newText, {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: 'text/plain; charset=utf-8',
      });
    }

    res.status(200).json({ ok: true, count: sessions.size });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: 'Błąd licznika online.' });
  }
}
