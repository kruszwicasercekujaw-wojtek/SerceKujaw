/* ============================================================
   Wspólne dla wszystkich podstron:
   - wczytanie treści (z panelu admina → /api/content,
     a gdy jeszcze nic nie zapisano → dane.js)
   - motyw graficzny, menu mobilne, belka "Polecam", stopka
   ============================================================ */
(function () {
  const SK = (window.SK = window.SK || {});

  SK.esc = function (str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  };

  // Tylko http(s), mailto, tel i ścieżki lokalne — nic w stylu javascript:
  SK.safeUrl = function (url) {
    const u = String(url || "").trim();
    if (/^(https?:|mailto:|tel:|\/|assets\/|api\/)/i.test(u)) return u;
    return "#";
  };

  SK.loadContent = async function () {
    try {
      const r = await fetch("/api/content", { cache: "no-store" });
      if (r.ok) {
        const j = await r.json();
        if (j && j.videos) return j;
      }
    } catch (e) { /* brak API lokalnie — korzystamy z pliku */ }
    return JSON.parse(JSON.stringify(window.SK_DEFAULT || { settings: {}, videos: [] }));
  };

  SK.applyTheme = function (theme) {
    const fonts = window.SK_FONTS || {};
    let forced = null;
    try { forced = new URLSearchParams(location.search).get("motyw"); } catch (e) {}
    if (forced && fonts[forced]) return; // podgląd wymuszony w adresie
    if (!fonts[theme]) return;
    try { localStorage.setItem("sk-theme", theme); } catch (e) {}
    if (document.documentElement.getAttribute("data-theme") === theme) return;
    document.documentElement.setAttribute("data-theme", theme);
    const link = document.getElementById("themeFonts");
    if (link) link.href = fonts[theme];
  };

  function setupNav() {
    const toggle = document.getElementById("navToggle");
    const links = document.getElementById("navLinks");
    if (!toggle || !links) return;
    toggle.addEventListener("click", () => {
      const open = links.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    links.querySelectorAll("a").forEach((a) =>
      a.addEventListener("click", () => {
        links.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      })
    );
  }

  function renderSponsors(s) {
    const bar = document.getElementById("sponsorBar");
    if (!bar) return;
    const list = (s.sponsors || []).filter((x) => x && x.image);
    if (!list.length) { bar.hidden = true; document.body.classList.remove("has-sponsors"); return; }
    bar.innerHTML =
      `<span class="sponsor-label">${SK.esc(s.sponsorsLabel || "Polecam")}</span>` +
      `<div class="sponsor-track">` +
      list.map((sp) =>
        `<a href="${SK.esc(SK.safeUrl(sp.url))}" target="_blank" rel="noopener noreferrer" title="${SK.esc(sp.name)}">
           <img src="${SK.esc(SK.safeUrl(sp.image))}" alt="${SK.esc(sp.name)}" loading="lazy">
         </a>`).join("") +
      `</div>`;
    bar.hidden = false;
    document.body.classList.add("has-sponsors");
  }

  function renderSupport(s) {
    document.querySelectorAll("[data-support-link]").forEach((a) => {
      a.href = SK.safeUrl(s.supportUrl || "https://buycoffee.to/sercekujaw");
    });
    const t = document.getElementById("supportTitle");
    const p = document.getElementById("supportText");
    if (t && s.supportTitle) t.textContent = s.supportTitle;
    if (p && s.supportText) p.textContent = s.supportText;
  }

  document.addEventListener("DOMContentLoaded", () => {
    setupNav();
    const y = document.getElementById("year");
    if (y) y.textContent = new Date().getFullYear();

    SK.content = SK.loadContent().then((c) => {
      const s = c.settings || {};
      SK.applyTheme(s.theme);
      renderSponsors(s);
      renderSupport(s);
      return c;
    });
    SK.content.catch((e) => console.warn("Nie udało się wczytać treści:", e));
  });
})();
