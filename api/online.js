// /api/online.js
// Licznik graczy online. Każdy gracz co ~12 s wysyła "heartbeat" ze swoim sessionId,
// a serwer zwraca liczbę sesji aktywnych w ostatnich 30 sekundach.
// - z bazą Upstash Redis: sorted set (sesja → czas ostatniego sygnału)
// - bez Redisa: jak dawniej, plik online.txt w Vercel Blob
//   (UWAGA: to właśnie ten zapis co 12 s wyczerpywał darmowy limit Blob)
import { put, get } from '@vercel/blob';
import { useRedis, redisPipeline } from './_lib.js';

const HEARTBEAT_WINDOW_MS = 30000;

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
      const cutoff = String(now - HEARTBEAT_WINDOW_MS);
      const cmds = [['ZREMRANGEBYSCORE', 'game:online', '-inf', cutoff]];
      if (sessionId) cmds.push(['ZADD', 'game:online', String(now), sessionId]);
      cmds.push(['ZCARD', 'game:online']);
      const out = await redisPipeline(cmds);
      res.status(200).json({ ok: true, count: Number(out[out.length - 1]) || 0 });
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
