/*
 * PD 2027 — animations for the Intro collage, Nav, Hero and Highlights sections.
 * GSAP only (gsap, ScrollTrigger, SplitText, ScrambleTextPlugin).
 * Load after sections.js (that file handles the wave headings, shift buttons and cursor).
 *
 * Every block looks for its own data-* hooks and does nothing if they're missing.
 * Reduced-motion is respected only when window.PD_RESPECT_REDUCED_MOTION is true (partials/pd_scripts.html).
 */
(function () {
  "use strict";
  var html = document.documentElement;
  if (!window.gsap) { html.classList.add("pd-intro-done"); return; }

  gsap.registerPlugin(ScrollTrigger, SplitText, ScrambleTextPlugin);

  var RESPECT = window.PD_RESPECT_REDUCED_MOTION === true; // see partials/pd_scripts.html
  var MOTION_OK = RESPECT ? "(prefers-reduced-motion: no-preference)" : "(min-width: 0px)";
  var prefersReduced = function () {
    return RESPECT && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  };
  var fontsReady = function (maxWait) {
    var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    return Promise.race([ready, new Promise(function (r) { setTimeout(r, maxWait); })]);
  };

  /* ------------------------------------------------------------------
   * 1. NAV  [data-pd-nav]
   *    • hides on scroll down, returns on scroll up
   *    • link text scramble on hover (ref: Framer text-scramble-button)
   *    • REGISTER tilt + zoom following the pointer
   *    • mobile hamburger menu
   * ------------------------------------------------------------------ */
  function initNav() {
    var nav = document.querySelector("[data-pd-nav]");
    if (!nav) return;
    var menuOpen = false;

    // Hide / show
    var shown = true;
    function show(on) {
      if (on === shown) return;
      shown = on;
      gsap.to(nav, { yPercent: on ? 0 : -100, duration: prefersReduced() ? 0 : 0.45, ease: on ? "power3.out" : "power2.in", overwrite: true });
    }
    ScrollTrigger.create({
      start: 0,
      end: "max",
      onUpdate: function (self) {
        if (menuOpen) return;
        if (self.scroll() < nav.offsetHeight) show(true);
        else show(self.direction < 0);
      },
    });
    nav.addEventListener("focusin", function () { show(true); });

    // In-page navigation: keep the same page and smoothly move to the target
    // section instead of making the browser jump immediately.
    nav.addEventListener("click", function (event) {
      var link = event.target.closest && event.target.closest('a[href^="#"]');
      if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      var href = link.getAttribute("href");
      if (!href || href === "#") return;

      var targetId;
      try { targetId = decodeURIComponent(href.slice(1)); }
      catch (_) { return; }
      var target = document.getElementById(targetId);
      if (!target) return; // Leave external/other-page anchors to the browser.

      event.preventDefault();
      show(true);

      var navOffset = targetId === "about-us" ? 0 : nav.offsetHeight + 12;
      var destination = window.pageYOffset + target.getBoundingClientRect().top - navOffset;
      if (window.location.hash !== href) window.history.pushState(null, "", href);

      window.scrollTo({
        top: Math.max(0, destination),
        behavior: prefersReduced() ? "auto" : "smooth",
      });
    });

    // Scramble
    nav.querySelectorAll("[data-scramble]").forEach(function (link) {
      var word = link.textContent.trim();
      // Lock the width so the menu doesn't jitter while letters change
      var lock = function () {
        link.style.display = "inline-block";
        link.style.minWidth = "";
        link.style.minWidth = link.offsetWidth + "px";
        link.style.textAlign = "center";
      };
      fontsReady(2000).then(lock);
      window.addEventListener("resize", lock);
      var run = function () {
        if (prefersReduced()) return;
        gsap.to(link, {
          duration: 0.7,
          overwrite: true,
          scrambleText: { text: word, chars: "ABCDEFGHIJKLMNOPQRSTUVWXYZ!?#", revealDelay: 0.15, speed: 0.8 },
        });
      };
      link.addEventListener("mouseenter", run);
      link.addEventListener("focus", run);
    });

    // Tilt + zoom
    nav.querySelectorAll("[data-tilt]").forEach(function (btn) {
      gsap.set(btn, { transformPerspective: 500 });
      var rx = gsap.quickTo(btn, "rotationX", { duration: 0.4, ease: "power3.out" });
      var ry = gsap.quickTo(btn, "rotationY", { duration: 0.4, ease: "power3.out" });
      btn.addEventListener("pointermove", function (e) {
        if (prefersReduced() || e.pointerType !== "mouse") return;
        var r = btn.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        ry(px * 22);
        rx(-py * 30);
      });
      btn.addEventListener("pointerenter", function (e) {
        if (prefersReduced() || e.pointerType !== "mouse") return;
        gsap.to(btn, { scale: 1.1, duration: 0.4, ease: "back.out(2.5)" });
      });
      btn.addEventListener("pointerleave", function () {
        rx(0); ry(0);
        gsap.to(btn, { scale: 1, duration: 0.5, ease: "elastic.out(1, 0.5)" });
      });
    });

    // Mobile menu: hamburger morphs into a cross while the menu expands as a
    // circle out of the button; the links then reveal one after another.
    var toggle = nav.querySelector("[data-nav-toggle]");
    var menu = nav.querySelector("[data-nav-menu]");
    if (toggle && menu) {
      var bar = function (n) { return toggle.querySelector('[data-nav-bar="' + n + '"]'); };
      var bar1 = bar(1), bar2 = bar(2), bar3 = bar(3);
      var items = gsap.utils.toArray(menu.querySelectorAll("[data-nav-link]"));
      gsap.set(bar1, { y: -6 });
      gsap.set(bar3, { y: 6 });

      // Hamburger -> cross (paused timeline: play = open, reverse = close)
      var burger = gsap.timeline({ paused: true, defaults: { ease: "power3.inOut" } });
      burger
        .to(bar2, { scaleX: 0, autoAlpha: 0, duration: 0.2 }, 0)
        .to([bar1, bar3], { y: 0, duration: 0.25 }, 0)
        .to(bar1, { rotation: 45, duration: 0.45, ease: "back.out(2)" }, 0.18)
        .to(bar3, { rotation: -45, duration: 0.45, ease: "back.out(2)" }, 0.18);

      // Centre of the hamburger, measured inside the menu panel: where the circle grows from
      var origin = function () {
        var t = toggle.getBoundingClientRect();
        var m = menu.getBoundingClientRect();
        var x = t.left + t.width / 2 - m.left;
        var y = t.top + t.height / 2 - m.top;
        var w = m.width, h = m.height;
        var r = Math.ceil(Math.max(
          Math.hypot(x, y), Math.hypot(w - x, y), Math.hypot(x, h - y), Math.hypot(w - x, h - y)
        )) + 2;
        return { x: x, y: y, r: r };
      };
      var circle = function (o, radius) {
        return "circle(" + radius + "px at " + o.x + "px " + o.y + "px)";
      };

      var setMenu = function (open) {
        menuOpen = open;
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
        toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
        menu.inert = !open;
        html.style.overflow = open ? "hidden" : "";

        var quick = prefersReduced();
        gsap.killTweensOf([menu].concat(items));

        if (quick) burger.progress(open ? 1 : 0);
        else if (open) burger.play();
        else burger.reverse();

        if (open) {
          menu.classList.remove("hidden");
          menu.classList.add("flex");
          var o = origin(); // measure after it is displayed, otherwise the panel has no size yet
          gsap.set(menu, { autoAlpha: 1 });
          gsap.fromTo(menu,
            { clipPath: circle(o, 0) },
            { clipPath: circle(o, o.r), duration: quick ? 0 : 0.75, ease: "power3.inOut" });
          gsap.fromTo(items,
            { y: 36, rotationX: -55, autoAlpha: 0, transformPerspective: 700, transformOrigin: "50% 100%" },
            { y: 0, rotationX: 0, autoAlpha: 1, duration: quick ? 0 : 0.7, delay: quick ? 0 : 0.3,
              ease: "power3.out", stagger: quick ? 0 : 0.07 });
        } else {
          var c = origin();
          gsap.to(items, { autoAlpha: 0, y: -12, duration: quick ? 0 : 0.2, stagger: quick ? 0 : { each: 0.025, from: "end" } });
          gsap.to(menu, {
            clipPath: circle(c, 0),
            duration: quick ? 0 : 0.55,
            delay: quick ? 0 : 0.1,
            ease: "power3.inOut",
            onComplete: function () {
              menu.classList.add("hidden");
              menu.classList.remove("flex");
              gsap.set(menu, { autoAlpha: 0 });
            },
          });
        }
      };
      toggle.addEventListener("click", function () { setMenu(!menuOpen); });
      items.forEach(function (a) {
        a.addEventListener("click", function () { setMenu(false); });
      });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && menuOpen) setMenu(false); });
      window.matchMedia("(min-width: 768px)").addEventListener("change", function (e) { if (e.matches && menuOpen) setMenu(false); });
    }
  }

  /* ------------------------------------------------------------------
   * 2. INTRO  [data-pd-intro] [data-pd-hero]
   *    Mirrors the Figma prototype "frame 1 → Hero Section" (smart animate, 1s):
   *      • the sticker collage (20 stickers) moves from its frame-1 spots to off-screen
   *      • the mouth shrinks from huge to its normal size
   *      • the title grows from tiny to full size
   *    All of that runs together in ONE_SECOND; then the megaphones and the
   *    Register button settle in. Click / any key skips it.
   *    This grid version (collage cut into 20 tiles) is only the FALLBACK, used
   *    when the real sticker PNGs from Figma aren't in img/hero/ yet.
   * ------------------------------------------------------------------ */
  function gridIntro() {
    var intro = document.querySelector("[data-pd-intro]");
    var hero = document.querySelector("[data-pd-hero]");
    var finish = function () {
      html.classList.add("pd-intro-done");
      html.style.overflow = "";
    };
    if (!intro || !hero) { finish(); return; }

    var pieces = gsap.utils.toArray(intro.querySelectorAll("[data-intro-piece]"));
    var mouth = hero.querySelector("[data-hero-mouth]");
    var title = hero.querySelector("#hero-title");
    var extras = gsap.utils.toArray(hero.querySelectorAll("[data-hero-copy], [data-hero-cta]"));
    var megas = gsap.utils.toArray(hero.querySelectorAll("[data-megaphone]"));

    if (prefersReduced() || window.scrollY > 40) { finish(); return; }

    var ONE_SECOND = 1;                       // Figma transition duration
    var EASE = "power3.inOut";                // Figma smart animate "ease in and out"
    var MOUTH_FROM = 3.4;                     // "huge" mouth at frame 1
    var TITLE_FROM = 0.06;                    // "tiny" title at frame 1

    // 20 stickers = 5 columns × 4 rows cut from the collage ("cover"-fitted)
    var COLS = 5, ROWS = 4, IW = 1440, IH = 1024;
    var SPIN = [-34, 22, -12, 30, -26, 18, -40, 14, 28, -20, 36, -16, 24, -30, 12, -22, 32, -10, 26, -36];
    var meta = [];
    function layoutPieces() {
      var vw = window.innerWidth, vh = window.innerHeight;
      var s = Math.max(vw / IW, vh / IH);
      var w = IW * s, h = IH * s, ox = (vw - w) / 2, oy = (vh - h) / 2;
      pieces.forEach(function (p, i) {
        var c = i % COLS, r = Math.floor(i / COLS);
        var left = Math.floor((vw / COLS) * c), top = Math.floor((vh / ROWS) * r);
        var pw = Math.ceil(vw / COLS) + 1, ph = Math.ceil(vh / ROWS) + 1;
        Object.assign(p.style, {
          left: left + "px", top: top + "px", width: pw + "px", height: ph + "px",
          backgroundSize: w + "px " + h + "px",
          backgroundPosition: (ox - left) + "px " + (oy - top) + "px",
        });
        // direction from screen centre to this sticker, so they all leave outwards
        var dx = left + pw / 2 - vw / 2, dy = top + ph / 2 - vh / 2;
        var len = Math.hypot(dx, dy) || 1;
        meta[i] = { ux: dx / len, uy: dy / len };
      });
    }
    layoutPieces();
    intro.style.backgroundColor = "transparent";
    html.style.overflow = "hidden";

    // Frame 1 state of the hero (underneath the collage)
    gsap.set(mouth, { scale: MOUTH_FROM, transformOrigin: "50% 50%" });
    gsap.set(title, { scale: TITLE_FROM, transformOrigin: "50% 50%" });
    gsap.set(extras, { y: 30, autoAlpha: 0 });
    gsap.set(megas, { yPercent: 120, rotation: function (i) { return i ? 25 : -25; } });

    fontsReady(1500).then(function () {
      var vw = window.innerWidth, vh = window.innerHeight;
      var reach = Math.hypot(vw, vh);        // far enough that every sticker clears the screen
      var tl = gsap.timeline({ delay: 0.35, onComplete: function () { gsap.set(mouth, { clearProps: "opacity,visibility" }); finish(); } });

      tl.to(pieces, {
        x: function (i) { return meta[i].ux * reach; },
        y: function (i) { return meta[i].uy * reach; },
        rotation: function (i) { return SPIN[i % SPIN.length]; },
        duration: ONE_SECOND, ease: EASE,
      }, 0)
        .to(mouth, { scale: 1, duration: ONE_SECOND, ease: EASE }, 0)
        .to(title, { scale: 1, duration: ONE_SECOND, ease: EASE }, 0)
        .set(intro, { display: "none" })
        .to(megas, { yPercent: 0, rotation: 0, duration: 0.9, ease: "back.out(1.4)" }, ONE_SECOND - 0.2)
        .to(extras, { y: 0, autoAlpha: 1, duration: 0.6, ease: "power3.out", stagger: 0.1 }, ONE_SECOND - 0.1);

      // Skip
      var skip = function () {
        tl.progress(1);
        window.removeEventListener("pointerdown", skip);
        window.removeEventListener("keydown", skip);
      };
      window.addEventListener("pointerdown", skip);
      window.addEventListener("keydown", skip);
    });
  }


  /* ------------------------------------------------------------------
   * 2b. INTRO — exact Figma prototype "frame 1 → Hero Section"
   *     Transition: SMART_ANIMATE, ease-in, 1 s (read from the file's prototype
   *     reaction). Every number below is read from Figma (design space 1440×1024).
   *     Stickers: [frame-1 x, y, w, h, rotation°] → [hero x, y, w, h, rotation°],
   *     Figma rotation is counter-clockwise about the layer's top-left corner.
   *     Mouth: 1666 px wide in frame 1 → 528 px in the hero (centre moves
   *     (740,546.5) → (720,512)). Title: ~10 % size → 100 %. Nav: 94 px above → 0.
   *     Register button: not in frame 1, so it dissolves in.
   *     Needs pd/static/pd/img/hero/pd-sticker-a…e.png + pd-megaphone.png + pd-mouth.png
   *     (export them from Figma's "Dev exports (for code)" page).
   * ------------------------------------------------------------------ */
  var STICKER_DIR = (function () {
    var m = document.querySelector("[data-pd-intro]");
    return m ? m.getAttribute("data-sticker-dir") : "";
  })();
  var STICKER_FILES = { a: "pd-sticker-a.webp", b: "pd-sticker-b.webp", c: "pd-sticker-c.webp", d: "pd-sticker-d.webp", e: "pd-sticker-e.webp", g: "pd-megaphone.webp", m: "pd-mouth.webp" };
  // bottom → top, same stacking as Figma. Asset: a-e stickers, g megaphone, m mouth crop.
  var STICKERS = [
    ["m", [747, 815, 295, 417, 0],                 [720, 1024, 295, 417, 0]],
    ["m", [-34.435, 580.665, 380.14, 537.05, 24.168], [-287, 1131.637, 380.14, 537.05, 24.168]],
    ["a", [441.718, 411, 433.456, 558.725, -11.116],  [280, 1193.397, 433.456, 558.725, 23.005]],
    ["a", [261.532, 762.84, 433.456, 558.725, 4.511], [195.548, 1094, 433.456, 558.725, -11.621]],
    ["b", [733.226, 265.22, 479.633, 852.68, 4.378],  [847.755, 976, 479.633, 852.68, -17.666]],
    ["b", [-244.183, -156.555, 584.092, 1038.385, 30.859], [269.11, -908, 584.092, 1038.385, -17.666]],
    ["c", [772.327, 320.326, 528, 528, -126.579],     [-774, 1115.796, 528, 528, 10.012]],
    ["c", [183.396, 496.142, 528, 528, -54.951],      [-195, 1086.796, 528, 528, 10.012]],
    ["g", [756.76, -30.122, 506, 550, 8.591],         [1149, -680.415, 506, 550, 8.591]],
    ["g", [711.252, 150, 506, 550, -41.196],          [1671.665, 1365.683, 506, 550, -130.157]],
    ["g", [999.898, 582.112, 545.633, 592.401, 10.054], [1735.732, 799, 506, 550, -13.965]],
    ["e", [1100.388, -359, 577.915, 1027.404, -7.46], [1719.088, -313, 579, 1029, -21.677]],
    ["d", [350, -135.368, 456.522, 634.94, 16.758],   [410, -608.368, 456.522, 634.94, 16.758]],
    ["e", [414.697, -290.752, 579, 1029, -51.109],    [-744, -740.131, 579, 1029, 21.358]],
    ["e", [873.63, 519.913, 450.585, 801.041, 148.005], [1199.281, 35.504, 453.971, 807.059, -166.123]],
  ];

  function loadStickers(timeout) {
    var keys = Object.keys(STICKER_FILES);
    var imgs = {};
    return Promise.race([
      Promise.all(keys.map(function (k) {
        return new Promise(function (resolve, reject) {
          var im = new Image();
          im.onload = function () { imgs[k] = im.src; resolve(); };
          im.onerror = reject;
          im.src = STICKER_DIR + STICKER_FILES[k];
        });
      })).then(function () { return imgs; }),
      new Promise(function (_, reject) { setTimeout(reject, timeout); }),
    ]);
  }

  function figmaIntro(srcs) {
    var intro = document.querySelector("[data-pd-intro]");
    var hero = document.querySelector("[data-pd-hero]");
    var nav = document.querySelector("[data-pd-nav]");
    var mouth = hero.querySelector("[data-hero-mouth]");
    var title = hero.querySelector("#hero-title");
    var cta = hero.querySelector("[data-hero-cta]");
    var copy = hero.querySelector("[data-hero-copy]");
    var finish = function () { html.classList.add("pd-intro-done"); html.style.overflow = ""; };

    // Remove the grid tiles, build the 1440×1024 stage that is "cover"-fitted to the screen
    intro.querySelectorAll("[data-intro-piece]").forEach(function (p) { p.remove(); });
    var stage = document.createElement("div");
    stage.style.cssText = "position:absolute;left:0;top:0;width:1440px;height:1024px;";
    intro.appendChild(stage);
    var vw = window.innerWidth, vh = window.innerHeight;
    var S = Math.max(vw / 1440, vh / 1024);
    gsap.set(stage, { x: (vw - 1440 * S) / 2, y: (vh - 1024 * S) / 2, scale: S, transformOrigin: "0 0" });

    var els = STICKERS.map(function (d) {
      var im = document.createElement("img");
      im.src = srcs[d[0]]; im.alt = ""; im.draggable = false;
      var a = d[1];
      im.style.cssText = "position:absolute;left:0;top:0;width:" + a[2] + "px;height:" + a[3] + "px;max-width:none;will-change:transform;";
      stage.appendChild(im);
      gsap.set(im, { x: a[0], y: a[1], rotation: -a[4], transformOrigin: "0 0" });
      return im;
    });

    // Hero in its frame-1 state. ds = hero design-pixels → screen px
    var ds = mouth.getBoundingClientRect().width / 528 || S;
    gsap.set(mouth, { scale: 1666 / 528, x: 20 * ds, y: 34.5 * ds, transformOrigin: "50% 50%" });
    gsap.set(title, { scale: 0.105, y: -45.3 * ds, transformOrigin: "50% 50%" });
    gsap.set([cta, copy].filter(Boolean), { autoAlpha: 0 });
    if (nav) gsap.set(nav, { yPercent: -100 });
    intro.style.backgroundColor = "transparent";
    html.style.overflow = "hidden";

    var EASE = "power2.in"; // Figma "ease in"
    var tl = gsap.timeline({
      delay: 0.35,
      defaults: { duration: 1, ease: EASE },
      onComplete: function () {
        intro.style.display = "none";
        gsap.set([mouth, title], { clearProps: "transform" });
        finish();
      },
    });
    STICKERS.forEach(function (d, i) {
      var b = d[2], a = d[1];
      tl.to(els[i], { x: b[0], y: b[1], rotation: (-b[4]) + "_short", scaleX: b[2] / a[2], scaleY: b[3] / a[3] }, 0);
    });
    tl.to(mouth, { scale: 1, x: 0, y: 0 }, 0)
      .to(title, { scale: 1, y: 0 }, 0)
      .to([cta, copy].filter(Boolean), { autoAlpha: 1 }, 0);
    if (nav) tl.to(nav, { yPercent: 0 }, 0);

    var skip = function () {
      tl.progress(1);
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
    };
    window.addEventListener("pointerdown", skip);
    window.addEventListener("keydown", skip);
  }

  function initIntro() {
    var intro = document.querySelector("[data-pd-intro]");
    var hero = document.querySelector("[data-pd-hero]");
    if (!intro || !hero || prefersReduced() || window.scrollY > 40) {
      html.classList.add("pd-intro-done"); html.style.overflow = ""; return;
    }
    html.style.overflow = "hidden";
    intro.style.backgroundColor = "#000"; // cover the hero while the stickers load
    loadStickers(5000).then(
      function (srcs) { fontsReady(1200).then(function () { figmaIntro(srcs); }); },
      function () { gridIntro(); }
    );
  }

  /* ------------------------------------------------------------------
   * 3. MEGAPHONES FOLLOW THE CURSOR  [data-megaphone]
   *    Each megaphone turns towards the pointer (clamped so it never
   *    flips round). Mouse only, desktop only.
   * ------------------------------------------------------------------ */
  function initMegaphones() {
    var megas = gsap.utils.toArray("[data-megaphone]");
    if (!megas.length) return;

    gsap.matchMedia().add("(pointer: fine) and (min-width: 768px) and " + MOTION_OK, function () {
      // Resting direction of each horn in screen degrees (0 = right, -90 = up)
      var BASE = { left: -38, right: -142 };
      var MAX = 42;
      var turners = megas.map(function (m) {
        return { el: m, base: BASE[m.getAttribute("data-megaphone")], rot: gsap.quickTo(m, "rotation", { duration: 0.6, ease: "power3.out" }) };
      });
      var onMove = function (e) {
        turners.forEach(function (t) {
          var r = t.el.getBoundingClientRect();
          if (r.bottom < 0) return;
          var cx = r.left + r.width / 2, cy = r.top + r.height * 0.45;
          var a = Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI;
          var d = ((a - t.base + 540) % 360) - 180;
          t.rot(gsap.utils.clamp(-MAX, MAX, d));
        });
      };
      window.addEventListener("pointermove", onMove, { passive: true });
      return function () { window.removeEventListener("pointermove", onMove); };
    });
  }

  /* ------------------------------------------------------------------
   * 4. HIGHLIGHTS — PINNED SLIDES  [data-pd-highlights]
   *    Figma frame 2 → wireframes 7, 10, 11. Desktop: the section pins;
   *    scrolling slides each card in from its side and the halftone circle
   *    in from the other side, then pushes them out for the next one.
   *    Mobile: cards just rise in as they scroll into view.
   * ------------------------------------------------------------------ */
  function initHighlights(root) {
    var box = root.querySelector("[data-hl-box]");
    var slides = gsap.utils.toArray(root.querySelectorAll("[data-hl-slide]"));
    var dots = gsap.utils.toArray(root.querySelectorAll("[data-hl-dot] > span"));
    if (!box || !slides.length) return;

    gsap.matchMedia().add("(min-width: 768px)", function () {
      function fit() {
        var s = Math.min(1, root.clientWidth / 1440, window.innerHeight / 1024);
        root.style.setProperty("--s", s.toFixed(4));
      }
      fit();
      var ro = new ResizeObserver(fit);
      ro.observe(root);
      window.addEventListener("resize", fit);

      var reduced = prefersReduced();
      var parts = slides.map(function (s) {
        return {
          slide: s,
          movers: gsap.utils.toArray(s.querySelectorAll("[data-hl-card], [data-hl-circle]")),
        };
      });
      var off = function (el) { return reduced ? 0 : +el.getAttribute("data-from") * 1100; };

      gsap.set(slides, { autoAlpha: 0 });
      parts.forEach(function (p) {
        p.movers.forEach(function (el) { gsap.set(el, { x: off(el), rotation: reduced ? 0 : +el.getAttribute("data-from") * 8 }); });
      });

      var tl = gsap.timeline({
        defaults: { ease: "power3.out" },
        scrollTrigger: {
          trigger: root,
          start: "top top",
          end: function () { return "+=" + window.innerHeight * (slides.length + 0.3); },
          pin: true,
          scrub: 0.8,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          refreshPriority: 1,
        },
      });

      parts.forEach(function (p, i) {
        var at = i * 2;
        tl.set(p.slide, { autoAlpha: 1 }, at)
          .to(p.movers, { x: 0, rotation: 0, duration: 1, stagger: 0.12 }, at);
        if (dots[i]) tl.to(dots[i], { scaleX: 1, duration: 1.6, ease: "none" }, at);
        if (i < parts.length - 1) {
          tl.to(p.movers, {
            // leave back towards the side it came from, making room for the next slide
            x: function (_, el) { return off(el); },
            rotation: function (_, el) { return reduced ? 0 : 8 * +el.getAttribute("data-from"); },
            autoAlpha: 0,
            duration: 0.9,
            ease: "power2.in",
            stagger: 0.08,
          }, at + 1.3);
        }
      });
      tl.to({}, { duration: 0.6 }); // short hold on the last slide

      return function () {
        ro.disconnect();
        window.removeEventListener("resize", fit);
        root.style.removeProperty("--s");
        gsap.set(slides.concat(parts.flatMap(function (p) { return p.movers; })), { clearProps: "all" });
      };
    });

    gsap.matchMedia().add("(max-width: 767px) and " + MOTION_OK, function () {
      root.querySelectorAll("[data-hl-card]").forEach(function (card) {
        gsap.from(card, {
          y: 70, rotation: function () { return +card.getAttribute("data-from") * 3; }, autoAlpha: 0,
          duration: 0.8, ease: "power3.out",
          scrollTrigger: { trigger: card, start: "top 90%", once: true },
        });
      });
    });
  }

  /* ------------------------------------------------------------------
   * 5. HERO — SCROLL FLOW  [data-pd-hero]
   *    Same feel as the Highlights cards: the hero pins in place and, as you
   *    scroll, its pieces leave towards the side they belong to
   *    (title lines slide out left / right, megaphones fly off, the mouth
   *    grows and fades, Register drops away). Then the cards section takes over.
   *    It is set up only AFTER the landing intro has finished, so the two
   *    never fight over the same elements. Desktop only.
   * ------------------------------------------------------------------ */
  function initHeroScroll() {
    var hero = document.querySelector("[data-pd-hero]");
    if (!hero || prefersReduced()) return;
    var mouth = hero.querySelector("[data-hero-mouth]");
    var lines = gsap.utils.toArray(hero.querySelectorAll("[data-hero-line]"));
    var cta = hero.querySelector("[data-hero-cta]");
    var megaL = hero.querySelector('[data-megaphone="left"]');
    var megaR = hero.querySelector('[data-megaphone="right"]');

    gsap.matchMedia().add("(min-width: 768px)", function () {
      var tl = gsap.timeline({
        defaults: { ease: "power2.in" },
        scrollTrigger: {
          trigger: hero,
          start: "top top",
          end: function () { return "+=" + window.innerHeight * 0.9; },
          pin: true,
          scrub: 0.8,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          refreshPriority: 2, // the hero comes first on the page, so it measures first
        },
      });
      tl.to(lines[0], { xPercent: -70, rotation: -6, autoAlpha: 0, duration: 1 }, 0)
        .to(lines[1], { xPercent: 70, rotation: 6, autoAlpha: 0, duration: 1 }, 0.1)
        .to(mouth, { scale: 1.45, autoAlpha: 0, duration: 1.1 }, 0)
        .to(cta, { y: 120, autoAlpha: 0, duration: 0.7 }, 0)
        .to(megaL, { x: -520, y: 160, autoAlpha: 0, duration: 1 }, 0.05)
        .to(megaR, { x: 520, y: 160, autoAlpha: 0, duration: 1 }, 0.05);

      return function () {
        gsap.set([mouth, cta, megaL, megaR].concat(lines), { clearProps: "transform,opacity,visibility" });
      };
    });
  }

  /* ------------------------------------------------------------------
   * 6. HERO TITLE — SCRAMBLE  [data-hero-line]
   *    "PARLIAMENTARY / DEBATE" scrambles into place when the hero is revealed
   *    (right after the landing intro) and again whenever the pointer enters
   *    the title. Same effect as the nav links, just slower and bigger.
   *    NOTE: it never uses overwrite:true, because that would also kill the
   *    scroll-flow tweens that move these same two lines.
   * ------------------------------------------------------------------ */
  function initTitleScramble() {
    var title = document.querySelector("#hero-title");
    var lines = title ? gsap.utils.toArray(title.querySelectorAll("[data-hero-line]")) : [];
    if (!lines.length || prefersReduced()) return;

    var CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ!?#";
    var running = [];
    lines.forEach(function (line) { line.setAttribute("data-word", line.textContent.trim()); line.style.whiteSpace = "nowrap"; });

    function run() {
      running.forEach(function (t) { t.kill(); });
      running = lines.map(function (line, i) {
        return gsap.to(line, {
          duration: 1.1 + i * 0.3,
          delay: i * 0.12,
          ease: "none",
          scrambleText: { text: line.getAttribute("data-word"), chars: CHARS, revealDelay: 0.2, speed: 0.7 },
          onComplete: function () { line.textContent = line.getAttribute("data-word"); },
        });
      });
    }

    run();                                              // on reveal
    title.addEventListener("pointerenter", function (e) { // on hover
      if (e.pointerType === "mouse") run();
    });
  }

  // Run a function once the landing intro is over (or right now if it already is)
  function afterIntro(fn) {
    if (html.classList.contains("pd-intro-done")) { fn(); return; }
    var mo = new MutationObserver(function () {
      if (html.classList.contains("pd-intro-done")) { mo.disconnect(); fn(); ScrollTrigger.refresh(); }
    });
    mo.observe(html, { attributes: true, attributeFilter: ["class"] });
  }

  /* ------------------------------------------------------------------ */
  function init() {
    initNav();
    initIntro();
    initMegaphones();
    document.querySelectorAll("[data-pd-highlights]").forEach(initHighlights);
    afterIntro(initHeroScroll);
    afterIntro(initTitleScramble);
    ScrollTrigger.refresh();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
