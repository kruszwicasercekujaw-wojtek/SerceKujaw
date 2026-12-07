// /api/status — diagnostyka: czy baza Redis jest podłączona i działa.
// Pokazuje tylko nazwy zmiennych środowiskowych, nigdy ich wartości.
import { storageInfo, useRedis, redisPipeline } from './_lib.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const info = storageInfo();
  let redis = 'niepodłączona';
  if (useRedis()) {
    try { await redisPipeline([['PING']]); redis = 'działa'; }
    catch (e) { redis = 'błąd: ' + e.message; }
  }
  res.status(200).json({
    baza: useRedis() ? 'Upstash Redis' : 'Vercel Blob (zablokowany przy przekroczeniu limitu)',
    redis,
    hasloAdmina: info.envNames.includes('ADMIN_PASSWORD') ? 'ustawione' : 'BRAK',
    zmienne: info.envNames,
  });
}
