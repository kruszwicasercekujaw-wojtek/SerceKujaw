# Kruszwica – Serce Kujaw

Strona statyczna (HTML/CSS/JS) na Vercel + panel admina pod adresem **/admin**.

## Panel admina – jednorazowa konfiguracja

1. **Vercel → projekt → Settings → Environment Variables** – dodaj:
   - `ADMIN_PASSWORD` = Twoje hasło do panelu (min. 8 znaków, najlepiej dłuższe).
2. Upewnij się, że do projektu jest podłączony **Vercel Blob** (Storage → Blob).
   Gra już go używa, więc zmienna `BLOB_READ_WRITE_TOKEN` powinna istnieć.
3. Zrób ponowny deploy (Deployments → … → Redeploy), żeby hasło zaczęło działać.
4. Wejdź na `twojadomena.pl/admin` i zaloguj się.

## Co można zmieniać w panelu

- **Filmy** – dodawanie, edycja, usuwanie, kolejność (strzałki), film wyróżniony
  (duży na górze strony), ukrywanie, własna miniatura.
  Wklej link z YouTube / Facebooka / TikToka / Instagrama – panel sam rozpozna
  serwis i format (poziomy / rolka), a dla YouTube i TikToka pobierze tytuł.
- **Teksty** – nagłówek, „O mnie” (+ zdjęcie), Connect, wsparcie, kontakt, link do APK.
- **Polecam** – logotypy w belce na dole strony.
- **Wygląd** – jeden z trzech motywów: Wieża nocą, Gopło, Jarmark.
  Podgląd bez zapisywania: `twojadomena.pl/?motyw=goplo` (albo `noc`, `jarmark`).
- **Kopia** – pobranie / wczytanie kopii całej treści. Dodatkowo każda publikacja
  zapisuje automatyczną kopię w Blob (`site/backups/`).

Zapisane dane leżą w Vercel Blob (`site/content.json`, zdjęcia w `site/media/`).
Dopóki nic nie opublikujesz z panelu, strona korzysta z pliku `dane.js`.

## Struktura

```
index.html                 – strona główna
connect.html / connect.js  – CONNECT: wysyłka zdjęć (FormSubmit.co) + pobieranie APK + PWA
polityka-prywatnosci.html  – polityka prywatności
admin.html / admin.css / panel.js – panel admina
style.css                  – wygląd strony (3 motywy)
boot.js                    – ustawia motyw przed narysowaniem strony
site.js                    – wspólne: treść, menu, belka „Polecam”
home.js                    – filmy i odtwarzacz
video.js                   – rozpoznawanie linków YouTube/FB/TikTok/IG
dane.js                    – treść domyślna (filmy, teksty)
api/content.js             – odczyt treści (publiczny)
api/admin.js               – zapis z panelu (wymaga hasła)
api/media.js               – wyświetlanie zdjęć wgranych w panelu
api/save-score.js, top-scores.js, online.js, export-txt.js – gra (bez zmian)
gra.html, gra/, xy/        – gry (bez zmian)
apk/                       – aplikacja Connect na Androida
```

## CONNECT – przypomnienie

Formularz wysyła zdjęcia na `kruszwicasercekujaw@gmail.com` przez FormSubmit.co.
Przy pierwszym zgłoszeniu FormSubmit przyśle e-mail aktywacyjny – trzeba kliknąć link.
