/* Pomocnicze funkcje dla linków wideo (strona + panel admina). */
(function () {
  const V = (window.SKVideo = {});

  V.youtubeId = function (url) {
    const m = String(url || "").match(/(?:youtu\.be\/|[?&]v=|shorts\/|embed\/|live\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : null;
  };
  V.tiktokId = function (url) {
    const m = String(url || "").match(/tiktok\.com\/.*\/video\/(\d+)/);
    return m ? m[1] : null;
  };
  V.instagramCode = function (url) {
    const m = String(url || "").match(/instagram\.com\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/);
    return m ? m[1] : null;
  };
  V.platform = function (url) {
    const u = String(url || "");
    if (V.youtubeId(u)) return "youtube";
    if (/facebook\.com|fb\.watch|fb\.com/.test(u)) return "facebook";
    if (/tiktok\.com/.test(u)) return "tiktok";
    if (/instagram\.com/.test(u)) return "instagram";
    return "other";
  };
  V.platformName = {
    youtube: "YouTube", facebook: "Facebook", tiktok: "TikTok", instagram: "Instagram", other: "Link"
  };
  // Pionowy, jeśli to short / rolka / TikTok — podpowiedź dla panelu admina
  V.guessOrientation = function (url) {
    const u = String(url || "");
    if (/shorts\/|\/reel\/|\/reels\/|tiktok\.com/.test(u)) return "portrait";
    return "landscape";
  };
  V.thumb = function (v, big) {
    if (v.thumb) return v.thumb;
    const id = V.youtubeId(v.url);
    if (!id) return null;
    return `https://i.ytimg.com/vi/${id}/${big ? "maxresdefault" : "hqdefault"}.jpg`;
  };
  V.thumbFallback = function (v) {
    const id = V.youtubeId(v.url);
    return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : "";
  };
  // Adres do <iframe> albo null, gdy nie da się osadzić
  V.embed = function (v) {
    const url = v.url;
    const p = V.platform(url);
    if (p === "youtube") {
      return `https://www.youtube-nocookie.com/embed/${V.youtubeId(url)}?autoplay=1&rel=0&playsinline=1`;
    }
    if (p === "facebook") {
      const type = /\/reel\//.test(url) ? "post.php" : "video.php";
      const portrait = v.orientation === "portrait";
      return `https://www.facebook.com/plugins/${type}?href=${encodeURIComponent(url)}&show_text=false&autoplay=true&width=${portrait ? 380 : 560}&height=${portrait ? 674 : 315}`;
    }
    if (p === "tiktok" && V.tiktokId(url)) {
      return `https://www.tiktok.com/player/v1/${V.tiktokId(url)}?autoplay=1&rel=0&description=0&music_info=0`;
    }
    if (p === "instagram" && V.instagramCode(url)) {
      return `https://www.instagram.com/reel/${V.instagramCode(url)}/embed`;
    }
    return null;
  };
})();
