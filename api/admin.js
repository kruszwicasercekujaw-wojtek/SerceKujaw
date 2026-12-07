// /api/admin — zapis zmian z panelu admina (/admin).
// Wymaga zmiennej środowiskowej ADMIN_PASSWORD w ustawieniach projektu Vercel.
// Każde zapytanie musi mieć nagłówek "x-admin-password".
//
// Akcje (pole "action" w treści JSON):
//   login   — sprawdza hasło
//   save    — zapisuje całą treść strony (filmy + teksty + ustawienia)
//   upload  — wgrywa zdjęcie (dataUrl JPEG/PNG/WEBP) i zwraca jego adres
//   oembed  — pobiera tytuł (i miniaturę TikToka) dla podanego linku
import crypto from 'node:crypto';
import { checkPassword, sanitizeContent, writeJson, writeBackup, writeMedia, CONTENT_PATH } from './_lib.js';

const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function storeImage(buffer, ext) {
  const name = `${Date.now().toString(36)}-${crypto.randomBytes(5).toString('hex')}.${ext}`;
  await writeMedia(name, buffer, ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg');
  return '/api/media?f=' + name;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Tylko POST.' });
    return;
  }

  const auth = checkPassword(req);
  if (!auth.ok) {
    await sleep(700); // spowalnia zgadywanie hasła
    res.status(auth.reason === 'not-configured' ? 500 : 401).json({
      ok: false,
      error: auth.reason === 'not-configured'
        ? 'Hasło admina nie jest ustawione. Dodaj zmienną ADMIN_PASSWORD (min. 8 znaków) w Vercel → Settings → Environment Variables i zrób ponowny deploy.'
        : 'Nieprawidłowe hasło.',
    });
    return;
  }

  const body = req.body || {};
  try {
    switch (body.action) {
      case 'login':
        res.status(200).json({ ok: true });
        return;

      case 'save': {
        const clean = sanitizeContent(body.content);
        await writeJson(CONTENT_PATH, clean);
        // kopia zapasowa każdej wersji (gdyby się nie udała, i tak zapisaliśmy treść)
        try { await writeBackup(clean); } catch (e) { console.warn('Kopia zapasowa:', e.message); }
        res.status(200).json({ ok: true, content: clean });
        return;
      }

      case 'upload': {
        const m = String(body.dataUrl || '').match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
        if (!m) { res.status(400).json({ ok: false, error: 'To nie jest obraz JPG/PNG/WEBP.' }); return; }
        const buf = Buffer.from(m[2], 'base64');
        if (buf.length > MAX_UPLOAD_BYTES) { res.status(413).json({ ok: false, error: 'Obraz jest za duży (max 3 MB).' }); return; }
        const url = await storeImage(buf, m[1] === 'jpeg' ? 'jpg' : m[1]);
        res.status(200).json({ ok: true, url });
        return;
      }

      case 'oembed': {
        const url = String(body.url || '');
        let endpoint = null;
        if (/youtu\.?be/.test(url)) endpoint = 'https://www.youtube.com/oembed?format=json&url=';
        else if (/tiktok\.com/.test(url)) endpoint = 'https://www.tiktok.com/oembed?url=';
        if (!endpoint) { res.status(200).json({ ok: true }); return; }
        let r = null;
        try { r = await fetch(endpoint + encodeURIComponent(url), { headers: { 'User-Agent': 'Mozilla/5.0' } }); } catch (e) { /* brak sieci */ }
        if (!r || !r.ok) { res.status(200).json({ ok: true }); return; }
        const j = await r.json();
        const out = { ok: true, title: j.title || '' };
        // Miniatury TikToka wygasają po kilku dniach — zapisujemy kopię u siebie
        if (/tiktok/.test(endpoint) && j.thumbnail_url) {
          try {
            const img = await fetch(j.thumbnail_url);
            if (img.ok) {
              const buf = Buffer.from(await img.arrayBuffer());
              if (buf.length < MAX_UPLOAD_BYTES) out.thumb = await storeImage(buf, 'jpg');
            }
          } catch (e) { /* bez miniatury */ }
        }
        res.status(200).json(out);
        return;
      }

      default:
        res.status(400).json({ ok: false, error: 'Nieznana akcja.' });
    }
  } catch (err) {
    console.error(err);
    const msg = err && err.message ? err.message : 'nieznany';
    const hint = /suspended|blocked/i.test(msg)
      ? ' — magazyn Vercel Blob przekroczył darmowy limit. Podłącz bazę Upstash Redis (instrukcja w README).'
      : '';
    res.status(500).json({ ok: false, error: 'Błąd serwera: ' + msg + hint });
  }
}
