// /api/content — publiczny odczyt treści strony zapisanej w panelu admina.
// Jeśli w panelu jeszcze nic nie zapisano, zwraca 404, a strona
// sama sięga po treść domyślną z pliku dane.js.
import { readText, CONTENT_PATH } from './_lib.js';

export default async function handler(req, res) {
  const text = await readText(CONTENT_PATH);
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=5, stale-while-revalidate=30');
  if (!text) {
    res.status(404).json({ ok: false, missing: true });
    return;
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(200).send(text);
}
