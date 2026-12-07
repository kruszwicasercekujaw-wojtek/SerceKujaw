/* Strona główna: filmy, wyróżniony film, teksty, odtwarzacz. */
(function () {
  const V = window.SKVideo;
  const SK = window.SK;
  const PAGE = 9;

  let videos = [];
  let filter = "all";
  let shown = PAGE;

  const heartPlay = `<svg viewBox="0 0 64 58" aria-hidden="true"><path d="M32 56C11 41 2 28 2 17 2 7 9 1 17 1c6 0 11 3 15 9 4-6 9-9 15-9 8 0 15 6 15 16 0 11-9 24-30 39Z" fill="currentColor"/><path d="M26 19v20l17-10z" class="tri"/></svg>`;

  function thumbHTML(v, big) {
    const src = V.thumb(v, big);
    const portrait = v.orientation === "portrait";
    const p = V.platform(v.url);
    if (!src) {
      return `<div class="thumb thumb-empty ${portrait ? "is-portrait" : ""}">
        <span class="thumb-platform">${V.platformName[p]}</span>
        <span class="thumb-empty-label">Obejrzyj w serwisie ${V.platformName[p]}</span>
        <span class="play">${heartPlay}</span>
      </div>`;
    }
    const fb = SK.esc(V.thumbFallback(v));
    const onerr = fb ? `onerror="if(this.src!=='${fb}')this.src='${fb}'"` : "";
    if (portrait) {
      return `<div class="thumb is-portrait">
        <img src="${SK.esc(src)}" alt="" class="thumb-bg" loading="lazy" ${onerr}>
        <img src="${SK.esc(src)}" alt="" class="thumb-fg" loading="lazy" ${onerr}>
        <span class="thumb-platform">${V.platformName[p]}</span>
        <span class="play">${heartPlay}</span>
      </div>`;
    }
    return `<div class="thumb">
      <img src="${SK.esc(src)}" alt="" class="thumb-main" loading="lazy" ${onerr}>
      <span class="thumb-platform">${V.platformName[p]}</span>
      <span class="play">${heartPlay}</span>
    </div>`;
  }

  function cardHTML(v) {
    return `<article class="card">
      <button class="card-hit" data-id="${SK.esc(v.id)}" aria-label="Odtwórz: ${SK.esc(v.title)}">
        ${thumbHTML(v)}
        <div class="card-body">
          ${v.date ? `<p class="card-date">${SK.esc(v.date)}</p>` : ""}
          <h3>${SK.esc(v.title)}</h3>
          ${v.description ? `<p class="card-desc">${SK.esc(v.description)}</p>` : ""}
        </div>
      </button>
    </article>`;
  }

  function renderFeature(v) {
    const box = document.getElementById("heroFeature");
    if (!v) { box.remove(); document.querySelector(".hero").classList.add("no-feature"); return; }
    box.innerHTML = `<button class="feature" data-id="${SK.esc(v.id)}" aria-label="Odtwórz: ${SK.esc(v.title)}">
      ${thumbHTML(v, true)}
      <span class="feature-caption">
        <span class="feature-kicker">${v.date ? SK.esc(v.date) : "Polecam obejrzeć"}</span>
        <span class="feature-title">${SK.esc(v.title)}</span>
      </span>
    </button>`;
  }

  function renderGrid() {
    const grid = document.getElementById("filmGrid");
    const list = videos.filter((v) => filter === "all" || (v.orientation || "landscape") === filter);
    grid.innerHTML = list.slice(0, shown).map(cardHTML).join("");
    document.getElementById("emptyState").hidden = list.length > 0;
    document.getElementById("moreBtn").hidden = list.length <= shown;
  }

  function renderTexts(s) {
    const set = (id, val) => { const el = document.getElementById(id); if (el && val) el.textContent = val; };
    set("heroTitle", s.heroTitle);
    set("heroText", s.heroText);
    set("aboutTitle", s.aboutTitle);
    set("connectTitle", s.connectTitle);
    set("connectText", s.connectText);
    set("contactTitle", s.contactTitle);
    set("contactText", s.contactText);
    if (s.aboutPhoto) document.getElementById("aboutPhoto").src = SK.safeUrl(s.aboutPhoto);
    const about = document.getElementById("aboutText");
    if (s.aboutText) about.innerHTML = String(s.aboutText || "")
      .split(/\n\s*\n/).filter(Boolean)
      .map((p) => `<p>${SK.esc(p.trim())}</p>`).join("");
    document.getElementById("contactLinks").innerHTML = (s.contact || [])
      .filter((l) => l.label && l.url)
      .map((l) => `<a class="btn btn-ghost" href="${SK.esc(SK.safeUrl(l.url))}" ${/^mailto:/.test(l.url) ? "" : 'target="_blank" rel="noopener noreferrer"'}>${SK.esc(l.label)}</a>`)
      .join("");
  }

  /* ---------- odtwarzacz ---------- */
  const modal = document.getElementById("videoModal");
  let lastFocus = null;

  function openVideo(id) {
    const v = videos.find((x) => x.id === id);
    if (!v) return;
    lastFocus = document.activeElement;
    const src = V.embed(v);
    const box = document.getElementById("modalBox");
    box.classList.toggle("is-portrait", v.orientation === "portrait");
    document.getElementById("modalMedia").innerHTML = src
      ? `<iframe src="${SK.esc(src)}" title="${SK.esc(v.title)}" allow="autoplay; encrypted-media; picture-in-picture; clipboard-write; web-share; fullscreen" allowfullscreen></iframe>`
      : `<div class="modal-nomedia">${thumbHTML(v)}</div>`;
    document.getElementById("modalDate").textContent = v.date || "";
    document.getElementById("modalTitle").textContent = v.title;
    document.getElementById("modalDesc").textContent = v.description || "";
    const p = V.platform(v.url);
    document.getElementById("modalExt").innerHTML = p === "youtube" && src ? "" :
      `<a href="${SK.esc(SK.safeUrl(v.url))}" target="_blank" rel="noopener noreferrer">${src ? "Nie ładuje się? " : ""}Otwórz w serwisie ${V.platformName[p]}</a>`;
    modal.hidden = false;
    document.body.classList.add("modal-open");
    modal.querySelector(".modal-close").focus();
  }

  function closeVideo() {
    modal.hidden = true;
    document.getElementById("modalMedia").innerHTML = "";
    document.body.classList.remove("modal-open");
    if (lastFocus) lastFocus.focus();
  }

  modal.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeVideo(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) closeVideo(); });
  document.addEventListener("click", (e) => {
    const hit = e.target.closest("[data-id]");
    if (hit && !modal.contains(hit)) openVideo(hit.getAttribute("data-id"));
  });

  document.getElementById("filters").addEventListener("click", (e) => {
    const b = e.target.closest("[data-filter]");
    if (!b) return;
    filter = b.dataset.filter;
    shown = PAGE;
    document.querySelectorAll("#filters .chip").forEach((c) => {
      const on = c === b;
      c.classList.toggle("is-active", on);
      c.setAttribute("aria-selected", on ? "true" : "false");
    });
    renderGrid();
  });
  document.getElementById("moreBtn").addEventListener("click", () => { shown += PAGE; renderGrid(); });

  document.addEventListener("DOMContentLoaded", () => {
    SK.content.then((c) => {
      videos = (c.videos || []).filter((v) => !v.hidden && v.url);
      videos.forEach((v, i) => { if (!v.id) v.id = "v" + i; });
      renderTexts(c.settings || {});
      renderFeature(videos.find((v) => v.featured) || videos[0]);
      // ukryj filtry, jeśli są tylko jednego rodzaju
      const kinds = new Set(videos.map((v) => v.orientation || "landscape"));
      document.getElementById("filters").hidden = kinds.size < 2;
      renderGrid();
    });
  });
})();
