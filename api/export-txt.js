// /api/export-txt.js
// Zwraca wszystkie wyniki jako plik wynik.txt do pobrania (linie: nick;wynik;czas).
import { get } from '@vercel/blob';
import { useRedis, redisPipeline } from './_lib.js';

export default async function handler(req, res) {
  try {
    let text = '';
    if (useRedis()) {
      const [lines] = await redisPipeline([['LRANGE', 'game:scores', '0', '-1']]);
      text = (lines || []).join('\n') + ((lines || []).length ? '\n' : '');
    } else {
      try {
        const result = await get('wynik.txt', { access: 'private', useCache: false });
        if (result && result.stream) text = await new Response(result.stream).text();
      } catch (e) { /* plik jeszcze nie istnieje */ }
    }

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="wynik.txt"');
    res.status(200).send(text);
  } catch (err) {
    console.error(err);
    res.status(500).send('Błąd pobierania pliku wynik.txt.');
  }
}
