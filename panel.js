/* Panel admina — Serce Kujaw */
(function () {
  const V = window.SKVideo;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MONTHS = ["Styczeń", "Luty", "Marzec", "Kwiecień", "Maj", "Czerwiec", "Lipiec", "Sierpień", "Wrzesień", "Październik", "Listopad", "Grudzień"];

  let password = "";
  let data = null;       // bieżący stan (edytowany)
  let published = null;  // ostatnio opublikowany (do „Cofnij”)
  let dirty = false;

  /* ---------- komunikacja z API ---------- */
  async function api(action, payload = {}) {
    const r = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-password": password },
      body: JSON.stringify({ action, ...payload }),
    });
    let j = {};
    try { j = await r.json(); } catch (e) { /* */ }
    if (!r.ok || !j.ok) {
      if (r.status === 401) { logout(); }
      throw new Error(j.error || `Serwer odpowiedział błędem (${r.status}).`);
    }
    return j;
  }

  async function loadContent() {
    try {
      const r = await fetch("/api/content", { cache: "no-store" });
      if (r.ok) return await r.json();
    } catch (e) { /* */ }
    return JSON.parse(JSON.stringify(window.SK_DEFAULT || { settings: {}, videos: [] }));
  }

  function toast(msg, bad) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.toggle("bad", !!bad);
    t.hidden = false;
    clearTimeout(toast._t);
    // błędy zostają na ekranie, dopóki ich nie klikniesz
    if (!bad) toast._t = setTimeout(() => (t.hidden = true), 2800);
  }

  function setDirty(on) {
    dirty = on;
    $("#saveBar").hidden = !on;
  }
  window.addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

  async function publish() {
    const btn = $("#publishBtn");
    btn.disabled = true;
    btn.textContent = "Publikuję…";
    try {
      const j = await api("save", { content: data });
      data = j.content;
      published = JSON.parse(JSON.stringify(data));
      setDirty(false);
      renderAll();
      toast("Opublikowano. Strona już pokazuje zmiany.");
      return true;
    } catch (e) {
      toast(e.message, true);
      return false;
    } finally {
      btn.disabled = false;
      btn.textContent = "Opublikuj zmiany";
    }
  }

  /* ---------- zdjęcia: zmniejszanie w przeglądarce ---------- */
  function fileToDataUrl(file, maxSide, quality = 0.84) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, maxSide / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Nie udało się odczytać obrazu.")); };
      img.src = url;
    });
  }
  async function uploadImage(file, maxSide) {
    toast("Wgrywam obraz…");
    const dataUrl = await fileToDataUrl(file, maxSide);
    const j = await api("upload", { dataUrl });
    toast("Obraz wgrany.");
    return j.url;
  }

  $("#toast").addEventListener("click", () => ($("#toast").hidden = true));

  /* ---------- logowanie ---------- */
  async function tryLogin(pw, silent) {
    password = pw;
    try {
      await api("login");
      sessionStorage.setItem("sk-admin", pw);
      $("#loginView").hidden = true;
      $("#appView").hidden = false;
      data = await loadContent();
      data.settings = data.settings || {};
      data.videos = data.videos || [];
      data.videos.forEach((v, i) => { if (!v.id) v.id = "v" + Date.now().toString(36) + i; });
      published = JSON.parse(JSON.stringify(data));
      renderAll();
    } catch (e) {
      password = "";
      sessionStorage.removeItem("sk-admin");
      if (!silent) {
        $("#loginErr").textContent = e.message;
        $("#loginErr").hidden = false;
      }
    }
  }
  function logout() {
    sessionStorage.removeItem("sk-admin");
    password = "";
    $("#appView").hidden = true;
    $("#loginView").hidden = false;
  }

  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const b = $("#loginBtn");
    b.disabled = true; b.textContent = "Sprawdzam…";
    $("#loginErr").hidden = true;
    await tryLogin($("#pw").value, false);
    b.disabled = false; b.textContent = "Zaloguj";
  });
  $("#logoutBtn").addEventListener("click", () => {
    if (dirty && !confirm("Masz nieopublikowane zmiany. Wylogować mimo to?")) return;
    setDirty(false);
    logout();
  });

  /* ---------- zakładki ---------- */
  $("#tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (!b) return;
    $$("#tabs [data-tab]").forEach((x) => x.classList.toggle("on", x === b));
    $$(".tab").forEach((p) => (p.hidden = p.dataset.panel !== b.dataset.tab));
    window.scrollTo(0, 0);
  });

  /* ---------- render ---------- */
  function renderAll() {
    renderFilms();
    renderSettings();
    renderContacts();
    renderSponsors();
    renderThemes();
    const u = data.updatedAt ? new Date(data.updatedAt) : null;
    $("#updatedInfo").textContent = u ? "Ostatnia publikacja: " + u.toLocaleString("pl-PL") : "Strona korzysta jeszcze z treści domyślnych – nic nie opublikowano z panelu.";
  }

  function thumbSrc(v) { return V.thumb(v) || ""; }

  function renderFilms() {
    const list = $("#filmList");
    const vids = data.videos;
    $("#filmsInfo").textContent = vids.length
      ? `${vids.length} ${vids.length === 1 ? "film" : vids.length < 5 ? "filmy" : "filmów"}. Kolejność tutaj = kolejność na stronie.`
      : "Nie ma jeszcze filmów. Dodaj pierwszy.";
    list.innerHTML = vids.map((v, i) => {
      const t = thumbSrc(v);
      const p = V.platform(v.url);
      return `<li class="film-row ${v.hidden ? "is-hidden" : ""}" data-i="${i}">
        <div class="fr-thumb ${v.orientation === "portrait" ? "pt" : ""}">${t ? `<img src="${esc(t)}" alt="" loading="lazy">` : `<span>${V.platformName[p]}</span>`}</div>
        <div class="fr-main">
          <strong>${esc(v.title)}</strong>
          <span class="muted small">${esc(v.date || "bez daty")} · ${V.platformName[p]}${v.orientation === "portrait" ? " · pionowy" : ""}</span>
          <span class="tags">${v.featured ? '<em class="tag gold">Wyróżniony</em>' : ""}${v.hidden ? '<em class="tag">Ukryty</em>' : ""}</span>
        </div>
        <div class="fr-act">
          <button class="icon" data-act="up" aria-label="Wyżej" ${i === 0 ? "disabled" : ""}>↑</button>
          <button class="icon" data-act="down" aria-label="Niżej" ${i === vids.length - 1 ? "disabled" : ""}>↓</button>
          <button class="btn ghost sm" data-act="edit">Edytuj</button>
        </div>
      </li>`;
    }).join("");
  }

  $("#filmList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    const row = e.target.closest("[data-i]");
    if (!row) return;
    const i = +row.dataset.i;
    const act = b ? b.dataset.act : "edit";
    const v = data.videos;
    if (act === "up" && i > 0) { [v[i - 1], v[i]] = [v[i], v[i - 1]]; setDirty(true); renderFilms(); }
    else if (act === "down" && i < v.length - 1) { [v[i + 1], v[i]] = [v[i], v[i + 1]]; setDirty(true); renderFilms(); }
    else if (act === "edit") openFilm(i);
  });

  /* ---------- edycja filmu ---------- */
  const dlg = $("#filmDlg");
  let editIndex = -1;
  let draftThumb = "";

  function currentMonth() { const d = new Date(); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; }

  function updateDetect() {
    const url = $("#fUrl").value.trim();
    const p = V.platform(url);
    const box = $("#fDetect");
    if (!url) { box.textContent = ""; return; }
    const embed = V.embed({ url, orientation: getOr() });
    box.textContent = p === "other"
      ? "Nie rozpoznaję serwisu – film otworzy się jako zwykły link."
      : `Rozpoznano: ${V.platformName[p]}${embed ? " – odtworzy się na stronie." : " – otworzy się w serwisie."}`;
    renderThumbPrev();
  }
  function getOr() { return ($("input[name=fOr]:checked") || {}).value || "landscape"; }
  function renderThumbPrev() {
    const url = $("#fUrl").value.trim();
    const t = draftThumb || V.thumb({ url });
    $("#fThumbPrev").className = "thumb-prev" + (getOr() === "portrait" ? " pt" : "");
    $("#fThumbPrev").innerHTML = t ? `<img src="${esc(t)}" alt="">` : `<span>Brak miniatury</span>`;
    $("#fThumbClear").hidden = !draftThumb;
    const p = V.platform(url);
    $("#fThumbHint").textContent = p === "youtube"
      ? (draftThumb ? "Używasz własnej miniatury zamiast tej z YouTube." : "Pobiera się sama z YouTube.")
      : "Facebook nie udostępnia miniatur – wgraj kadr z filmu, będzie ładniej.";
  }

  function openFilm(i) {
    editIndex = i;
    const v = i >= 0 ? data.videos[i] : { url: "", title: "", description: "", date: currentMonth(), orientation: "landscape", thumb: "", featured: false, hidden: false };
    $("#filmDlgTitle").textContent = i >= 0 ? "Edytuj film" : "Nowy film";
    $("#fUrl").value = v.url;
    $("#fTitle").value = v.title;
    $("#fDesc").value = v.description || "";
    $("#fDate").value = v.date || "";
    $$("input[name=fOr]").forEach((r) => (r.checked = r.value === (v.orientation || "landscape")));
    $("#fFeatured").checked = !!v.featured;
    $("#fHidden").checked = !!v.hidden;
    draftThumb = v.thumb || "";
    $("#fDelete").hidden = i < 0;
    $("#fErr").hidden = true;
    updateDetect();
    renderThumbPrev();
    dlg.showModal();
    if (i < 0) $("#fUrl").focus();
  }

  $("#addFilmBtn").addEventListener("click", () => openFilm(-1));
  $$("[data-cancel]", dlg).forEach((b) => b.addEventListener("click", () => dlg.close()));
  $$("input[name=fOr]").forEach((r) => r.addEventListener("change", renderThumbPrev));
  $("#fUrl").addEventListener("input", updateDetect);
  $("#fUrl").addEventListener("change", async () => {
    const url = $("#fUrl").value.trim();
    if (!url) return;
    $$("input[name=fOr]").forEach((r) => (r.checked = r.value === V.guessOrientation(url)));
    updateDetect();
    const p = V.platform(url);
    if ((p === "youtube" || p === "tiktok")) {
      $("#fDetect").textContent += " Pobieram tytuł…";
      try {
        const j = await api("oembed", { url });
        if (j.title && !$("#fTitle").value.trim()) $("#fTitle").value = j.title.slice(0, 200);
        if (j.thumb && !draftThumb) { draftThumb = j.thumb; }
      } catch (e) { /* pole zostaje do wpisania ręcznie */ }
      updateDetect();
    }
  });
  $("#fThumbInput").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try { draftThumb = await uploadImage(f, 1280); renderThumbPrev(); }
    catch (err) { toast(err.message, true); }
  });
  $("#fThumbClear").addEventListener("click", () => { draftThumb = ""; renderThumbPrev(); });

  $("#filmForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const url = $("#fUrl").value.trim();
    const title = $("#fTitle").value.trim();
    const err = $("#fErr");
    if (!/^https?:\/\//.test(url)) { err.textContent = "Wklej pełny link, zaczynający się od https://"; err.hidden = false; return; }
    if (!title) { err.textContent = "Wpisz tytuł filmu."; err.hidden = false; return; }
    const v = {
      id: editIndex >= 0 ? data.videos[editIndex].id : "v" + Date.now().toString(36),
      url, title,
      description: $("#fDesc").value.trim(),
      date: $("#fDate").value.trim(),
      orientation: getOr(),
      thumb: draftThumb,
      featured: $("#fFeatured").checked,
      hidden: $("#fHidden").checked,
    };
    if (v.featured) data.videos.forEach((x) => (x.featured = false)); // tylko jeden wyróżniony
    if (editIndex >= 0) data.videos[editIndex] = v;
    else data.videos.unshift(v); // nowy film na początek
    const b = $("#fSave");
    b.disabled = true; b.textContent = "Publikuję…";
    const ok = await publish();
    b.disabled = false; b.textContent = "Zapisz i opublikuj";
    if (ok) dlg.close();
    else { setDirty(true); renderFilms(); }
  });

  $("#fDelete").addEventListener("click", async () => {
    if (editIndex < 0) return;
    if (!confirm(`Usunąć film „${data.videos[editIndex].title}”? Zmiana od razu trafi na stronę.`)) return;
    data.videos.splice(editIndex, 1);
    dlg.close();
    const ok = await publish();
    if (!ok) { setDirty(true); renderFilms(); }
  });

  /* ---------- teksty ---------- */
  function renderSettings() {
    const s = data.settings;
    $$("[data-s]").forEach((el) => {
      const k = el.dataset.s;
      if (el.type === "checkbox") el.checked = k === "apkEnabled" ? s[k] !== false : !!s[k];
      else el.value = s[k] == null ? "" : s[k];
    });
    $("#aboutPhotoPrev").src = s.aboutPhoto || "/assets/wojtek.jpg";
  }
  document.addEventListener("input", (e) => {
    const el = e.target.closest("[data-s]");
    if (!el || !data) return;
    data.settings[el.dataset.s] = el.type === "checkbox" ? el.checked : el.value;
    setDirty(true);
  });
  document.addEventListener("change", (e) => {
    const el = e.target.closest("[data-s][type=checkbox]");
    if (!el || !data) return;
    data.settings[el.dataset.s] = el.checked;
    setDirty(true);
  });
  $("#aboutPhotoInput").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try { data.settings.aboutPhoto = await uploadImage(f, 1200); renderSettings(); setDirty(true); }
    catch (err) { toast(err.message, true); }
  });

  /* ---------- kontakt ---------- */
  function renderContacts() {
    const list = data.settings.contact = data.settings.contact || [];
    $("#contactList").innerHTML = list.map((l, i) => `
      <div class="row" data-ci="${i}">
        <input data-cf="label" value="${esc(l.label)}" placeholder="Nazwa, np. Facebook" aria-label="Nazwa">
        <input data-cf="url" value="${esc(l.url)}" placeholder="https://… lub mailto:…" aria-label="Link">
        <button class="icon" data-crm aria-label="Usuń">✕</button>
      </div>`).join("");
  }
  $("#contactList").addEventListener("input", (e) => {
    const row = e.target.closest("[data-ci]");
    if (!row || !e.target.dataset.cf) return;
    data.settings.contact[+row.dataset.ci][e.target.dataset.cf] = e.target.value;
    setDirty(true);
  });
  $("#contactList").addEventListener("click", (e) => {
    if (!e.target.closest("[data-crm]")) return;
    data.settings.contact.splice(+e.target.closest("[data-ci]").dataset.ci, 1);
    renderContacts(); setDirty(true);
  });
  $("#addContactBtn").addEventListener("click", () => {
    data.settings.contact.push({ label: "", url: "" });
    renderContacts(); setDirty(true);
  });

  /* ---------- polecam ---------- */
  function renderSponsors() {
    const list = data.settings.sponsors = data.settings.sponsors || [];
    $("#sponsorList").innerHTML = list.length ? list.map((sp, i) => `
      <div class="card sponsor" data-si="${i}">
        <label class="sp-img" title="Zmień obrazek">
          ${sp.image ? `<img src="${esc(sp.image)}" alt="">` : "<span>Dodaj obrazek</span>"}
          <input type="file" accept="image/*" data-simg>
        </label>
        <div class="sp-fields">
          <input data-sf="name" value="${esc(sp.name)}" placeholder="Nazwa" aria-label="Nazwa">
          <input data-sf="url" value="${esc(sp.url)}" placeholder="Link (https://…)" aria-label="Link">
        </div>
        <div class="fr-act">
          <button class="icon" data-sact="up" ${i === 0 ? "disabled" : ""} aria-label="Wcześniej">↑</button>
          <button class="icon" data-sact="down" ${i === list.length - 1 ? "disabled" : ""} aria-label="Później">↓</button>
          <button class="icon" data-sact="rm" aria-label="Usuń">✕</button>
        </div>
      </div>`).join("") : `<p class="muted">Brak logotypów – belka na dole strony jest ukryta.</p>`;
  }
  $("#sponsorList").addEventListener("input", (e) => {
    const row = e.target.closest("[data-si]");
    if (!row || !e.target.dataset.sf) return;
    data.settings.sponsors[+row.dataset.si][e.target.dataset.sf] = e.target.value;
    setDirty(true);
  });
  $("#sponsorList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-sact]");
    if (!b) return;
    const i = +b.closest("[data-si]").dataset.si;
    const l = data.settings.sponsors;
    if (b.dataset.sact === "up" && i > 0) [l[i - 1], l[i]] = [l[i], l[i - 1]];
    if (b.dataset.sact === "down" && i < l.length - 1) [l[i + 1], l[i]] = [l[i], l[i + 1]];
    if (b.dataset.sact === "rm") { if (!confirm("Usunąć to logo z belki?")) return; l.splice(i, 1); }
    renderSponsors(); setDirty(true);
  });
  $("#sponsorList").addEventListener("change", async (e) => {
    if (!e.target.matches("[data-simg]")) return;
    const f = e.target.files[0];
    const i = +e.target.closest("[data-si]").dataset.si;
    if (!f) return;
    try { data.settings.sponsors[i].image = await uploadImage(f, 300); renderSponsors(); setDirty(true); }
    catch (err) { toast(err.message, true); }
  });
  $("#addSponsorBtn").addEventListener("click", () => {
    data.settings.sponsors.push({ name: "", url: "", image: "" });
    renderSponsors(); setDirty(true);
    toast("Dodaj obrazek – bez niego logo nie pojawi się na stronie.");
  });

  /* ---------- wygląd ---------- */
  function renderThemes() {
    const cur = data.settings.theme || "noc";
    $$("#themes .theme").forEach((t) => {
      const on = t.dataset.theme === cur;
      t.classList.toggle("on", on);
      const b = $("[data-pick]", t);
      b.textContent = on ? "Wybrany" : "Wybierz";
      b.disabled = on;
    });
  }
  $("#themes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pick]");
    if (!b) return;
    data.settings.theme = b.closest(".theme").dataset.theme;
    renderThemes(); setDirty(true);
  });

  /* ---------- kopia ---------- */
  $("#exportBtn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `serce-kujaw-kopia-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $("#importInput").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (!j || !Array.isArray(j.videos) || !j.settings) throw new Error();
      data = j;
      renderAll(); setDirty(true);
      toast("Kopia wczytana. Sprawdź i kliknij „Opublikuj zmiany”.");
    } catch (err) { toast("To nie jest plik kopii z tego panelu.", true); }
  });

  /* ---------- pasek publikacji ---------- */
  $("#publishBtn").addEventListener("click", publish);
  $("#discardBtn").addEventListener("click", () => {
    if (!confirm("Cofnąć wszystkie nieopublikowane zmiany?")) return;
    data = JSON.parse(JSON.stringify(published));
    setDirty(false); renderAll();
  });

  /* ---------- start ---------- */
  const saved = sessionStorage.getItem("sk-admin");
  if (saved) tryLogin(saved, true);
})();
