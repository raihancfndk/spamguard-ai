// animations.js : animasi interaktif untuk SPAMGUARD AI (JavaScript Vanilla)
// Tidak menyentuh logika deteksi/endpoint. Hanya menambah animasi; tampilan, tata letak, dan konten tidak diubah.
// Prinsip performa:
//   - Reveal memakai Web Animations API (opacity + transform saja) => dijalankan compositor, bukan main thread.
//   - Satu penjadwal scroll (rAF) untuk semua pekerjaan berbasis scroll; tidak ada baca/tulis layout bercampur.
//   - Parallax & transisi hero memakai CSS scroll-driven animation bila didukung (tanpa JS per-frame).
// API publik opsional: window.SpamguardAnim.flash(elemen)
(function () {
  "use strict";

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const root = document.documentElement;
  const supports = (rule) => !!(window.CSS && CSS.supports && CSS.supports(rule));
  const hasWAAPI = typeof Element.prototype.animate === "function";
  const hasViewTimeline = supports("animation-timeline: view()");
  const hasScrollTimeline = supports("animation-timeline: scroll()");

  /* ---------- 0. Penjadwal scroll & resize tunggal (satu rAF per frame) ---------- */
  const scrollTasks = [];
  const resizeTasks = [];
  let scrollQueued = false;
  let resizeQueued = false;
  window.addEventListener("scroll", () => {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => { scrollQueued = false; scrollTasks.forEach((fn) => fn()); });
  }, { passive: true });
  window.addEventListener("resize", () => {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => { resizeQueued = false; resizeTasks.forEach((fn) => fn()); });
  });

  /* ---------- 1. Scroll reveal: fade-in + naik halus, bertahap, sekali per elemen ---------- */
  // Easing ala Apple: meluncur cepat di awal lalu mengendap sangat lembut. Fade sedikit lebih singkat dari gerak.
  const EASE_MOVE = "cubic-bezier(0.16, 1, 0.3, 1)";
  const EASE_FADE = "cubic-bezier(0.25, 0.1, 0.25, 1)";
  const CARD_SCALE = 0.965;                                   // kartu "mengembang" tipis saat muncul
  const CFG = {
    hero:  { rise: 34, move: 1200, fade: 950, step: 120, max: 720 },   // urutan sinematik di hero
    block: { rise: 44, move: 1050, fade: 850, step: 90,  max: 360 },   // kartu & langkah
    text:  { rise: 30, move: 950,  fade: 800, step: 90,  max: 360 },   // judul, paragraf, footer
  };

  function fontsReady() {
    // Tunggu font siap (maks. 600 ms) agar teks tidak bergeser di tengah animasi
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    const loaded = Promise.all([document.fonts.load("400 1em Nunito"), document.fonts.load("700 1em Nunito")])
      .then(() => document.fonts.ready)
      .catch(() => {});
    return Promise.race([loaded, new Promise((resolve) => setTimeout(resolve, 600))]);
  }

  function initReveal() {
    if (reduce.matches || !hasWAAPI || !("IntersectionObserver" in window)) return;   // konten tetap tampil normal
    const SELECTOR = [
      "#home .container > .row > :first-child > *",      // isi kolom hero (badge, judul, teks, tombol, chip)
      "#home [data-anim-parallax] > .card",              // kartu ilustrasi hero
      "section > .container > .row.justify-content-center h2",
      "section > .container > .row.justify-content-center p",
      "main .card:not(#result-output .card)", "main .list-group-item",
      "main ol > li",                                    // langkah "How it works"
      "footer .container > .row > *",
      "footer .container > p",
      "[data-anim-reveal]",
    ].join(",");
    const skip = "#result-output, #menu-utama, dialog";
    const targets = Array.from(document.querySelectorAll(SELECTOR))
      .filter((el) => !el.closest(skip) && !el.parentElement.closest(".card, li"));
    if (!targets.length) return;

    const order = new Map(targets.map((el, i) => [el, i]));
    const byOrder = (a, b) => order.get(a) - order.get(b);
    const pending = new Set(targets);

    const hidden = [];
    const hide = (el) => { el.classList.add("anim-reveal"); hidden.push(el); };
    const unhideAll = () => hidden.forEach((el) => el.classList.remove("anim-reveal", "is-prewarm"));
    try { targets.forEach(hide); } catch (err) { unhideAll(); return; }

    const isCardLike = (el) => el.matches(".card, article, main ol > li");
    const cfgFor = (el) => (el.closest("#home") ? CFG.hero : isCardLike(el) ? CFG.block : CFG.text);

    function play(el, cfg, delay, scale) {
      const from = "translate3d(0," + cfg.rise + "px,0)" + (scale ? " scale(" + CARD_SCALE + ")" : "");
      const to = "translate3d(0,0,0)" + (scale ? " scale(1)" : "");
      el.classList.remove("anim-reveal");                 // fill:"backwards" menahan keyframe awal selama delay
      const move = el.animate([{ transform: from }, { transform: to }],
        { duration: cfg.move, delay, easing: EASE_MOVE, fill: "backwards" });
      const fade = el.animate([{ opacity: 0 }, { opacity: 1 }],
        { duration: cfg.fade, delay, easing: EASE_FADE, fill: "backwards" });
      Promise.all([move.finished, fade.finished]).then(() => {
        move.cancel(); fade.cancel();                      // lepas sumber daya compositor segera
        el.classList.remove("is-prewarm");
      }).catch(() => {});
    }

    function revealBatch(batch) {
      batch = batch.filter((el) => pending.has(el));
      batch.forEach((el, i) => {
        pending.delete(el);
        io.unobserve(el);
        prewarmIO.unobserve(el);
        const cfg = cfgFor(el);
        const delay = Math.min(i * cfg.step, cfg.max);
        play(el, cfg, delay, isCardLike(el));
      });
    }

    // Pemanasan: promosikan layer (will-change: opacity, tanpa memicu layout ulang) sebelum masuk layar. opacity .01 membuat
    // compositor sudah me-raster konten, sehingga frame pertama animasi tidak tersendat.
    function warm(el) {
      if (!pending.has(el)) return;
      el.classList.add("is-prewarm");
    }
    const prewarmIO = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        warm(entry.target);
        prewarmIO.unobserve(entry.target);
      });
    }, { rootMargin: "400px 0px 400px 0px" });

    const io = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting).map((e) => e.target);
      if (!visible.length) return;
      visible.sort(byOrder);                               // stagger mengikuti urutan DOM
      revealBatch(visible);
    }, { threshold: 0, rootMargin: "0px 0px -5% 0px" });

    // Jaring pengaman: setelah scroll berhenti, tampilkan elemen yang sudah terlihat tetapi
    // belum terpicu observer (mis. elemen di dasar halaman yang tak pernah melewati garis -5%).
    function sweep() {
      const vh = window.innerHeight;
      const due = [];
      pending.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom > 0 && r.top < vh - 2) due.push(el);
      });
      if (due.length) { due.sort(byOrder); revealBatch(due); }
    }
    let idleTimer = null;
    scrollTasks.push(() => { clearTimeout(idleTimer); idleTimer = setTimeout(sweep, 180); });
    resizeTasks.push(() => { clearTimeout(idleTimer); idleTimer = setTimeout(sweep, 180); });

    fontsReady().then(() => {
      targets.forEach((el) => { prewarmIO.observe(el); io.observe(el); });
    }).catch(unhideAll);
  }

  /* ---------- 2. Indikator progres scroll ---------- */
  function initProgress() {
    const bar = document.createElement("div");
    bar.className = "anim-progress";
    bar.setAttribute("aria-hidden", "true");
    document.body.prepend(bar);
    if (hasScrollTimeline) return;                        // CSS scroll-timeline menangani sendiri
    let maxScroll = 0;
    const measure = () => { maxScroll = Math.max(0, root.scrollHeight - window.innerHeight); };
    const update = () => {
      const ratio = maxScroll > 0 ? Math.min(window.scrollY / maxScroll, 1) : 0;
      bar.style.transform = "scaleX(" + ratio.toFixed(4) + ")";
    };
    measure(); update();
    scrollTasks.push(update);
    resizeTasks.push(() => { measure(); update(); });
  }

  /* ---------- 3. Parallax halus (cadangan JS; browser modern memakai CSS scroll-driven animation) ---------- */
  function initParallax() {
    const items = Array.from(document.querySelectorAll("[data-anim-parallax]"));
    if (!items.length || reduce.matches || hasViewTimeline) return;
    const MAX = 24;                                       // px
    let metrics = [];
    const measure = () => {
      const sy = window.scrollY;
      metrics = items.map((el) => {
        const r = el.parentElement.getBoundingClientRect();
        return { el, top: r.top + sy, height: r.height, speed: parseFloat(el.dataset.animParallax) || 0.06 };
      });
    };
    const update = () => {
      const vh = window.innerHeight;
      const sy = window.scrollY;
      metrics.forEach((m) => {
        const top = m.top - sy;
        if (top + m.height < 0 || top > vh) return;       // di luar layar: lewati
        const offset = Math.max(-MAX, Math.min(MAX, (top + m.height / 2 - vh / 2) * -m.speed));
        m.el.style.transform = "translate3d(0, " + offset.toFixed(1) + "px, 0)";
      });
    };
    scrollTasks.push(update);
    resizeTasks.push(() => { measure(); update(); });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => { measure(); update(); });
    }
    measure();
    update();
  }

  /* ---------- 4. Transisi saat ganti tema terang/gelap ---------- */
  function initThemeTransition() {
    const btn = document.getElementById("theme-toggle");
    if (!btn) return;
    let timer;
    // fase capture: kelas terpasang SEBELUM handler tema di script.js mengganti data-bs-theme
    btn.addEventListener("click", () => {
      if (reduce.matches) return;
      root.classList.add("anim-theme-switching");
      clearTimeout(timer);
      timer = setTimeout(() => root.classList.remove("anim-theme-switching"), 450);
    }, true);
  }

  /* ---------- 5. Flash-fade untuk elemen/baris baru ---------- */
  function flash(el) {
    if (!el || reduce.matches) return;
    el.classList.remove("anim-flash");
    void el.offsetWidth;                                  // mulai ulang animasi
    el.classList.add("anim-flash");
    setTimeout(() => el.classList.remove("anim-flash"), 2100);
  }
  function initFlashObserver() {
    // Setiap anak baru di dalam [data-anim-flash] (mis. <tbody> riwayat) otomatis di-flash
    document.querySelectorAll("[data-anim-flash]").forEach((host) => {
      new MutationObserver((muts) =>
        muts.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) flash(n); }))
      ).observe(host, { childList: true });
    });
  }
  window.SpamguardAnim = { flash };

  initReveal();
  initProgress();
  initParallax();
  initThemeTransition();
  initFlashObserver();
})();
