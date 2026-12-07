/* Ładowany synchronicznie w <head>: ustawia motyw i jego fonty,
   zanim strona się narysuje (bez "mignięcia" innego wyglądu). */
(function () {
  var FONTS = {
    noc: "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Figtree:wght@400;500;600;700&display=swap",
    goplo: "https://fonts.googleapis.com/css2?family=Young+Serif&family=Manrope:wght@400;500;600;700;800&display=swap",
    jarmark: "https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..900&display=swap"
  };
  window.SK_FONTS = FONTS;

  var t = "noc";
  try {
    var q = new URLSearchParams(location.search).get("motyw");
    t = (q && FONTS[q]) ? q : (localStorage.getItem("sk-theme") || t);
  } catch (e) {}
  if (!FONTS[t]) t = "noc";
  document.documentElement.setAttribute("data-theme", t);

  var link = document.createElement("link");
  link.rel = "stylesheet";
  link.id = "themeFonts";
  link.href = FONTS[t];
  document.head.appendChild(link);
})();
