// /api/media?f=nazwa.jpg — wyświetla zdjęcia wgrane w panelu admina
// (miniatury filmów, logo sponsorów, zdjęcie „O mnie”).
import { get } from '@vercel/blob';

export default async function handler(req, res) {
  const f = String((req.query && req.query.f) || '');
  if (!/^[a-z0-9-]+\.(jpg|png|webp)$/i.test(f)) {
    res.status(400).send('Zła nazwa pliku.');
    return;
  }
  try {
    const r = await get('site/media/' + f, { access: 'private' });
    if (!r || !r.stream) { res.status(404).send('Brak pliku.'); return; }
    const type = f.endsWith('.png') ? 'image/png' : f.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    const buf = Buffer.from(await new Response(r.stream).arrayBuffer());
    res.setHeader('Content-Type', type);
    // nazwy plików są unikalne, więc można je trzymać w cache „na zawsze”
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.status(200).send(buf);
  } catch (e) {
    res.status(404).send('Brak pliku.');
  }
}
