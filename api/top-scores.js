// /api/top-scores.js
// Zwraca 5 najlepszych wyników jako JSON: { ok: true, top: [{ name, score }] }
import { get } from '@vercel/blob';
import { useRedis, redisPipeline } from './_lib.js';

function parse(line) {
  const parts = String(line).split(';');
  return { name: parts[0] || 'Łowca', score: parseInt(parts[1], 10) || 0 };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (useRedis()) {
      const [members] = await redisPipeline([['ZRANGE', 'game:top', '0', '4', 'REV']]);
      res.status(200).json({ ok: true, top: (members || []).map(parse) });
      return;
    }

    // --- tryb dawny: Vercel Blob ---
    let text = '';
    try {
      const result = await get('wynik.txt', { access: 'private', useCache: false });
      if (result && result.stream) text = await new Response(result.stream).text();
    } catch (e) { /* brak wyników */ }

    const scores = text.split('\n').map((l) => l.trim()).filter(Boolean).map(parse);
    scores.sort((a, b) => b.score - a.score);
    res.status(200).json({ ok: true, top: scores.slice(0, 5) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: 'Błąd odczytu z serwera.' });
  }
}
