// /api/media?f=nazwa.jpg — wyświetla zdjęcia wgrane w panelu admina
// (miniatury filmów, logo sponsorów, zdjęcie „O mnie”).
import { readMedia } from './_lib.js';

export default async function handler(req, res) {
  const f = String((req.query && req.query.f) || '');
  if (!/^[a-z0-9-]+\.(jpg|png|webp)$/i.test(f)) {
    res.status(400).send('Zła nazwa pliku.');
    return;
  }
  try {
    const buf = await readMedia(f);
    if (!buf) { res.status(404).send('Brak pliku.'); return; }
    const type = f.endsWith('.png') ? 'image/png' : f.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    res.setHeader('Content-Type', type);
    // nazwy plików są unikalne, więc przeglądarka i CDN mogą je trzymać „na zawsze”
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.status(200).send(buf);
  } catch (e) {
    res.status(404).send('Brak pliku.');
  }
}
