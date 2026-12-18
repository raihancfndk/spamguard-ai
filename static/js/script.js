// script.js : interaksi halaman SPAMGUARD AI (JavaScript Vanilla)
// Hasil prediksi SELALU berasal dari endpoint POST /predict (model asli di server).
// Tampilan memakai Bootswatch Morph (Bootstrap 6 alpha): menu mobile = <dialog class="drawer">,
// sehingga bundle JS Bootstrap 5 tidak dipakai lagi dan perilaku drawer/tema ditangani di sini.
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

  /* ---------- Tema terang/gelap (data-bs-theme) ---------- */
  const root = document.documentElement;
  const themeBtn = $("theme-toggle");
  const themeIcon = $("theme-toggle-icon");
  function applyTheme(theme, save) {
    root.setAttribute("data-bs-theme", theme);
    if (themeIcon) themeIcon.className = "bi " + (theme === "dark" ? "bi-sun-fill" : "bi-moon-stars-fill");
    if (themeBtn) themeBtn.setAttribute("aria-label", theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
    if (save) { try { localStorage.setItem("sg-theme", theme); } catch (_) { /* penyimpanan dinonaktifkan */ } }
  }
  applyTheme(root.getAttribute("data-bs-theme") === "dark" ? "dark" : "light", false);
  if (themeBtn) {
    themeBtn.addEventListener("click", () =>
      applyTheme(root.getAttribute("data-bs-theme") === "dark" ? "light" : "dark", true));
  }

  /* ---------- Drawer menu (elemen <dialog>) ---------- */
  const drawer = $("menu-utama");
  const menuToggle = $("menu-toggle");
  const wide = window.matchMedia("(min-width: 1024px)");     // sama dengan lg:navbar-expand
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  function setDrawer(open, instant) {
    if (!drawer || typeof drawer.showModal !== "function") return;
    if (open && !drawer.open) { drawer.classList.remove("hiding"); drawer.showModal(); }
    if (!open && drawer.open) {
      if (instant || reduceMotion.matches) { drawer.close(); }
      else if (!drawer.classList.contains("hiding")) {
        drawer.classList.add("hiding");                 // Morph: geser keluar dengan easing drawer
        let selesai = false;
        const tutup = () => { if (selesai) return; selesai = true; drawer.classList.remove("hiding"); if (drawer.open) drawer.close(); };
        drawer.addEventListener("transitionend", (e) => { if (e.target === drawer) tutup(); }, { once: true });
        setTimeout(tutup, 450);                         // cadangan bila transitionend tidak terpicu
      }
    }
    if (menuToggle) menuToggle.setAttribute("aria-expanded", String(drawer.open && !drawer.classList.contains("hiding")));
  }
  if (drawer) {
    if (menuToggle) menuToggle.addEventListener("click", () => setDrawer(!drawer.open));
    drawer.querySelectorAll("[data-drawer-close]").forEach((b) => b.addEventListener("click", () => setDrawer(false)));
    drawer.addEventListener("click", (e) => { if (e.target === drawer) setDrawer(false); });   // klik backdrop
    drawer.addEventListener("close", () => { if (menuToggle) menuToggle.setAttribute("aria-expanded", "false"); });
    drawer.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setDrawer(false)));
    drawer.addEventListener("cancel", (e) => { e.preventDefault(); setDrawer(false); });   // tombol Esc
    wide.addEventListener("change", (e) => { if (e.matches) setDrawer(false, true); });
  }

  const el = {
    form: $("detection-form"),
    message: $("message"),
    charNow: $("char-now"),
    charCount: $("char-count"),
    error: $("message-error"),
    errorText: $("message-error-text"),
    btnAnalyze: $("btn-analyze"),
    btnText: $("btn-analyze-text"),
    btnClear: $("btn-clear"),
    idle: $("result-idle"),
    loading: $("result-loading"),
    output: $("result-output"),
    alert: $("result-alert"),
    resultIcon: $("result-icon"),
    badge: $("result-badge"),
    title: $("result-title"),
    desc: $("result-desc"),
    progress: $("confidence-progress"),
    gaugeBar: $("gauge-bar"),
    confValue: $("confidence-value"),
    confText: $("confidence-text"),
    analyzed: $("analyzed-message"),
    cleaned: $("cleaned-text"),
    examples: document.querySelectorAll("[data-text]"),
  };
  if (!el.form) return;                         // bukan halaman utama

  const MIN_LOADING_MS = 500;                   // agar status loading sempat terlihat
  const BATAS = parseInt(el.message.getAttribute("maxlength"), 10) || 1000;
  let requestId = 0;                            // mencegah hasil lama menimpa hasil baru

  /* ---------- Navbar: menu aktif mengikuti scroll ---------- */
  const menuLinks = Array.from(document.querySelectorAll("#menu-utama .nav-link"));
  const menuSections = menuLinks.map((a) => document.querySelector(a.getAttribute("href")));
  function tandaiMenuAktif() {
    const garis = window.innerHeight * 0.35;
    let aktif = 0;
    menuSections.forEach((sec, i) => { if (sec && sec.getBoundingClientRect().top <= garis) aktif = i; });
    const dasar = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    if (dasar) aktif = menuLinks.length - 1;     // mentok di bawah: tandai menu terakhir
    menuLinks.forEach((a, i) => {
      a.classList.toggle("active", i === aktif);
      if (i === aktif) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
  }
  let menungguFrame = false;
  const onScroll = () => {
    if (!menungguFrame) {                          // satu pembaruan per frame
      menungguFrame = true;
      requestAnimationFrame(() => { tandaiMenuAktif(); menungguFrame = false; });
    }
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();

  /* ---------- Penghitung karakter ---------- */
  function updateCounter() {
    const n = el.message.value.length;
    el.charNow.textContent = n;
    el.charCount.classList.toggle("fg-warning", n >= BATAS * 0.9 && n < BATAS);
    el.charCount.classList.toggle("fg-danger", n >= BATAS);
  }
  el.message.addEventListener("input", () => { updateCounter(); hideError(); });

  /* ---------- Pesan error (alert + .is-invalid pada textarea) ---------- */
  function showError(text) {
    el.errorText.textContent = text;
    el.error.hidden = false;
    el.message.classList.add("is-invalid");
  }
  function hideError() {
    el.error.hidden = true;
    el.message.classList.remove("is-invalid");
  }

  /* ---------- Tampilan panel hasil ---------- */
  function showPanel(name) {
    el.idle.hidden = name !== "idle";
    el.loading.hidden = name !== "loading";
    el.output.hidden = name !== "output";
  }
  function setLoading(on) {
    el.btnAnalyze.disabled = on;
    el.btnAnalyze.setAttribute("aria-busy", String(on));
    el.btnAnalyze.querySelector(".btn-spinner").hidden = !on;
    el.btnAnalyze.querySelector("[data-btn-icon]").hidden = on;
    el.btnText.textContent = on ? "Analyzing…" : "Analyze Message";
    el.message.readOnly = on;
  }

  function renderResult(data) {
    const isSpam = data.prediction === "spam";
    el.output.dataset.result = isSpam ? "spam" : "ham";
    // warna seluruh kartu hasil (alert, badge, progress) diatur lewat kelas tema Morph
    // .alert baru memakai warna kontras Morph bila kelas theme-* ada langsung di elemennya
    [el.output, el.alert].forEach((node) => {
      node.classList.remove("theme-danger", "theme-success");
      node.classList.add(isSpam ? "theme-danger" : "theme-success");
    });
    el.resultIcon.querySelector("i").className =
      "bi " + (isSpam ? "bi-exclamation-triangle-fill" : "bi-shield-fill-check");
    el.badge.textContent = isSpam ? "Spam" : "Ham";
    el.title.textContent = isSpam ? "Spam Detected" : "Safe Message";
    el.desc.textContent = isSpam
      ? "This message is classified as spam. Be careful with links, numbers, and requests in it."
      : "This message is classified as ham, which means a normal message.";
    el.confText.textContent = isSpam
      ? "How strongly the model believes this message is spam."
      : "How strongly the model believes this message is normal (ham).";
    // textContent: isi pesan pengguna tidak pernah dibaca sebagai HTML
    el.analyzed.textContent = data.message;
    el.cleaned.textContent = data.cleaned_text;

    showPanel("output");
    // progress bar dan angka confidence
    const target = Number(data.confidence);
    el.progress.setAttribute("aria-valuenow", target.toFixed(1));
    el.gaugeBar.style.transition = "none";
    el.gaugeBar.style.width = "0%";
    void el.gaugeBar.getBoundingClientRect();    // paksa reflow agar animasi mulai dari 0
    el.gaugeBar.style.transition = "";
    el.gaugeBar.style.width = Math.min(target, 100) + "%";
    countUp(target);
  }

  // Probabilitas yang sangat jenuh (>= 99.95%) ditampilkan "99.9+" agar tidak terkesan pasti 100%
  const SANGAT_TINGGI = 99.95;
  function countUp(target) {
    const teksAkhir = target >= SANGAT_TINGGI ? "99.9+" : target.toFixed(1);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { el.confValue.textContent = teksAkhir; return; }
    const batas = Math.min(target, 99.9);
    const start = performance.now(), dur = 900;
    (function tick(now) {
      const t = Math.min((now - start) / dur, 1);
      if (t < 1) {
        el.confValue.textContent = (batas * (1 - Math.pow(1 - t, 3))).toFixed(1);
        requestAnimationFrame(tick);
      } else {
        el.confValue.textContent = teksAkhir;
      }
    })(start);
  }

  /* ---------- Kirim ke backend ---------- */
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  async function analyze(event) {
    event.preventDefault();
    const text = el.message.value;
    if (text.trim() === "") {                    // validasi sisi klien
      showError("Message is empty. Type or paste an SMS to analyze.");
      el.message.focus();
      return;
    }
    hideError();
    const myId = ++requestId;
    setLoading(true);
    showPanel("loading");
    if (window.matchMedia("(max-width: 1023.98px)").matches) {
      el.loading.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    try {
      const [response] = await Promise.all([
        fetch("/predict", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text }),
        }),
        wait(MIN_LOADING_MS),
      ]);
      let data = null;
      try { data = await response.json(); } catch (_) { /* respons bukan JSON */ }
      if (myId !== requestId) return;            // sudah ada permintaan yang lebih baru

      if (!response.ok || !data || data.success !== true) {
        throw new Error((data && data.error) || "The server returned an unexpected response.");
      }
      renderResult(data);
    } catch (err) {
      if (myId !== requestId) return;
      showPanel("idle");
      const network = err instanceof TypeError;  // fetch gagal terhubung
      showError(network ? "Cannot reach the server. Check that the app is running, then try again." : err.message);
    } finally {
      if (myId === requestId) setLoading(false);
    }
  }
  el.form.addEventListener("submit", analyze);
  el.message.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") el.form.requestSubmit();
  });

  /* ---------- Tombol Clear & contoh ---------- */
  el.btnClear.addEventListener("click", () => {
    requestId++;                                 // batalkan permintaan yang masih berjalan
    el.message.value = "";
    updateCounter();
    hideError();
    setLoading(false);
    showPanel("idle");
    el.message.focus();
  });

  el.examples.forEach((btn) =>
    btn.addEventListener("click", () => {
      if (el.message.disabled) return;
      el.message.value = btn.dataset.text;
      updateCounter();
      hideError();
      el.message.focus();
    })
  );

  updateCounter();
})();
