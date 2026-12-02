/*
 * PD 2027 — animations for the Prizes, Registration fee, FAQ and Footer sections
 * + the site-wide three-circle cursor. GSAP only (gsap, ScrollTrigger, SplitText, Observer).
 *
 * Every block looks for its own data-* hooks and quietly does nothing if they're
 * missing, so this file is safe to load on any page.
 * Reduced-motion is respected only when window.PD_RESPECT_REDUCED_MOTION is true (partials/pd_scripts.html).
 */
(function () {
  "use strict";
  if (!window.gsap) return;

  gsap.registerPlugin(ScrollTrigger, SplitText, Observer);
  if (window.ScrollToPlugin) gsap.registerPlugin(ScrollToPlugin);

  var RESPECT = window.PD_RESPECT_REDUCED_MOTION === true; // see partials/pd_scripts.html
  var MOTION_OK = RESPECT ? "(prefers-reduced-motion: no-preference)" : "(min-width: 0px)";
  var REDUCED = "(prefers-reduced-motion: reduce)";
  var prefersReduced = function () {
    return RESPECT && window.matchMedia(REDUCED).matches;
  };

  /* ------------------------------------------------------------------
   * 1. WAVE HEADINGS  [data-pd-wave]
   *    Figma: "Wave animation" (ref: Motion Text FX › Wave)
   *    Letters rise in one after another when the heading scrolls into
   *    view, then a gentle wave ripples through them every few seconds
   *    while the heading is on screen (and again on hover).
   * ------------------------------------------------------------------ */
  function initWaves() {
    document.querySelectorAll("[data-pd-wave]").forEach(function (el) {
      gsap.matchMedia().add(MOTION_OK, function () {
        var split = SplitText.create(el, { type: "words,chars", aria: "auto" });
        gsap.set(split.words, { display: "inline-block", whiteSpace: "nowrap" });
        gsap.set(split.chars, { display: "inline-block", willChange: "transform" });

        var wave = gsap.timeline({ paused: true, repeat: -1, repeatDelay: 2.2 });
        wave.to(split.chars, {
          keyframes: { y: [0, "-0.22em", 0], ease: "none" },
          duration: 0.7,
          ease: "sine.inOut",
          stagger: 0.045,
        });

        var intro = gsap.from(split.chars, {
          yPercent: 115,
          rotation: 8,
          opacity: 0,
          duration: 0.8,
          ease: "back.out(2)",
          stagger: 0.03,
          paused: true,
          onComplete: function () {
            if (st.isActive) wave.play(0);
          },
        });

        var st = ScrollTrigger.create({
          trigger: el,
          start: "top 88%",
          end: "bottom top",
          onEnter: function () { intro.play(); },
          onToggle: function (self) {
            if (!intro.progress() || intro.isActive()) return;
            self.isActive ? wave.play() : wave.pause();
          },
        });

        var replay = function () {
          if (intro.progress() === 1) wave.restart();
        };
        el.addEventListener("mouseenter", replay);

        return function () {
          el.removeEventListener("mouseenter", replay);
          split.revert();
        };
      });
    });
  }

  /* ------------------------------------------------------------------
   * 2. PRIZES — FAN CARD CAROUSEL  [data-pd-fan]
   *    Figma: "Fan card carousal animation" (ref: Fan Card Carousel)
   *    Cards sit on an arc and loop endlessly: the next card slides in from
   *    off-screen on one side while the last one leaves on the other.
   *    Click a side card, swipe/drag, or use the arrow keys. Autoplays while
   *    visible, pauses on hover/focus.
   * ------------------------------------------------------------------ */
  // Offsets measured from Figma frame 3 (centre card = 604×779, side cards = 482×621 ≈ 0.8)
  var FAN = [
    { x: 0, y: 0, r: 0, s: 1 },
    { x: 474, y: 173, r: 20, s: 0.8 },
    { x: 1019, y: 451, r: 40, s: 0.8 },
    { x: 1450, y: 820, r: 60, s: 0.8 }, // just off-screen: the card waiting to slide in
    { x: 1850, y: 1250, r: 80, s: 0.8 }, // far end of the loop (hidden)
  ];
  var FAN_MIN_CARDS = 9; // enough copies to fill both off-screen sides

  // Pose of a card that is `d` steps from the centre. `d` can be fractional
  // (e.g. 0.4 while the fan is moving), so every in-between frame is smooth.
  function fanPose(d) {
    var a = Math.min(Math.abs(d), FAN.length - 1);
    var i = Math.min(Math.floor(a), FAN.length - 2);
    var t = a - i;
    var A = FAN[i], B = FAN[i + 1];
    var mix = function (p, q) { return p + (q - p) * t; };
    var sign = d < 0 ? -1 : 1;
    return {
      x: sign * mix(A.x, B.x),
      y: mix(A.y, B.y),
      rotation: sign * mix(A.r, B.r),
      scale: mix(A.s, B.s),
      z: Math.round(100 - a * 20),
      opacity: gsap.utils.clamp(0, 1, 4 - a), // fades out only past the off-screen slot
    };
  }

  function initFan(root) {
    var stage = root.querySelector("[data-fan-stage]");
    var originals = gsap.utils.toArray(root.querySelectorAll("[data-fan-card]"));
    if (!stage || originals.length < 2) return;

    // Endless loop: repeat the prize cards until both off-screen sides are filled.
    // Copies are hidden from screen readers and keyboard.
    var cards = originals.slice();
    while (cards.length < FAN_MIN_CARDS) {
      originals.forEach(function (card) {
        var copy = card.cloneNode(true);
        copy.removeAttribute("data-fan-start");
        copy.removeAttribute("aria-label");
        copy.setAttribute("aria-hidden", "true");
        copy.setAttribute("data-fan-copy", "");
        stage.appendChild(copy);
        cards.push(copy);
      });
    }
    var n = cards.length;
    var m = originals.length;
    var startIdx = cards.findIndex(function (c) { return c.hasAttribute("data-fan-start"); });

    // ONE number drives the whole fan: `pos` = which card index is in the centre.
    // Animating it moves every card together, so nothing can jump or snap.
    var state = {
      pos: (startIdx < 0 ? 0 : startIdx) + m * Math.floor(n / m / 2),
      spread: 0, // 0 = cards stacked (before the entrance), 1 = fanned out
      alpha: 0,
    };
    var autoplay, tween, lastDrag = 0, hovering = false, inView = false, currentAria = -1;

    var set = cards.map(function (card) {
      card.tabIndex = -1;
      return {
        x: gsap.quickSetter(card, "x", "px"),
        y: gsap.quickSetter(card, "y", "px"),
        r: gsap.quickSetter(card, "rotation", "deg"),
        s: gsap.quickSetter(card, "scale"),
        o: gsap.quickSetter(card, "opacity"),
      };
    });

    // Distance of card i from the centre, wrapped into -n/2 … n/2
    function dist(i) {
      var d = (i - state.pos) % n;
      if (d < -n / 2) d += n;
      if (d >= n / 2) d -= n;
      return d;
    }

    function render() {
      var sp = state.spread;
      cards.forEach(function (card, i) {
        var p = fanPose(dist(i));
        var o = p.opacity * state.alpha;
        set[i].x(p.x * sp);
        set[i].y(p.y * sp + (1 - sp) * 160);
        set[i].r(p.rotation * sp);
        set[i].s(1 + (p.scale - 1) * sp);
        set[i].o(o);
        card.style.zIndex = p.z;
        card.style.visibility = o > 0.01 ? "visible" : "hidden";
      });
      // Screen readers: mark the real card whose prize is in the centre
      var centre = (((Math.round(state.pos) % n) + n) % n) % m;
      if (centre !== currentAria) {
        currentAria = centre;
        originals.forEach(function (card, i) { card.setAttribute("aria-current", i === centre ? "true" : "false"); });
      }
    }

    // Scale the whole fan to the viewport (desktop: 1440px design, mobile: tighter so the centre card stays big)
    var scale = 1;
    function fit() {
      var w = root.clientWidth;
      scale = Math.min(1, w / (w < 768 ? 860 : 1440));
      root.style.setProperty("--s", scale.toFixed(4));
    }
    fit();
    new ResizeObserver(fit).observe(root);

    function queue() {
      if (autoplay) autoplay.kill();
      if (prefersReduced() || hovering || !inView) return;
      autoplay = gsap.delayedCall(4, function () { go(1); });
    }

    function glideTo(target, duration) {
      if (tween) tween.kill();
      if (autoplay) autoplay.kill();
      tween = gsap.to(state, {
        pos: target,
        duration: prefersReduced() ? 0 : duration,
        ease: "power3.out",
        onUpdate: render,
        onComplete: queue,
      });
    }

    function go(delta) {
      if (!delta) return;
      // from wherever the fan is right now (even mid-move), to the next whole card
      glideTo(Math.round(state.pos) + delta, 0.8 + 0.2 * (Math.abs(delta) - 1));
    }

    // Click a side card to bring it to the centre
    cards.forEach(function (card, i) {
      card.addEventListener("click", function () {
        if (Date.now() - lastDrag < 350) return;
        go(Math.round(dist(i)));
      });
      var inner = card.querySelector("[data-fan-inner]");
      card.addEventListener("mouseenter", function () {
        if (Math.abs(dist(i)) < 0.5 && !prefersReduced()) gsap.to(inner, { y: -14, duration: 0.4, ease: "power2.out" });
      });
      card.addEventListener("mouseleave", function () {
        gsap.to(inner, { y: 0, duration: 0.5, ease: "power2.out" });
      });
    });

    // Keyboard
    stage.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
    });

    // Drag / swipe: the fan follows the pointer live, then settles on the nearest card
    stage.style.touchAction = "pan-y"; // let the page still scroll vertically on phones
    var dragFrom = 0;
    Observer.create({
      target: stage,
      type: "touch,pointer",
      dragMinimum: 6,
      lockAxis: true,
      onDragStart: function () {
        if (tween) tween.kill();
        if (autoplay) autoplay.kill();
        dragFrom = state.pos;
      },
      onDrag: function (self) {
        if (self.axis === "y") return;
        var step = FAN[1].x * scale; // one card = this many screen pixels
        state.pos = dragFrom - (self.x - self.startX) / step;
        render();
      },
      onDragEnd: function (self) {
        if (self.axis === "y") { queue(); return; }
        lastDrag = Date.now();
        var step = FAN[1].x * scale;
        // a quick flick carries on a little further
        var fling = gsap.utils.clamp(-1.5, 1.5, -self.velocityX / step * 0.12);
        glideTo(Math.round(state.pos + fling), 0.7);
      },
    });

    // Pause autoplay on hover / keyboard focus
    root.addEventListener("mouseenter", function () { hovering = true; queue(); });
    root.addEventListener("mouseleave", function () { hovering = false; queue(); });
    stage.addEventListener("focusin", function () { hovering = true; queue(); });
    stage.addEventListener("focusout", function () { hovering = false; queue(); });

    // Entrance: cards start stacked in the centre and fan out when the section scrolls in
    if (prefersReduced()) {
      state.spread = 1;
      state.alpha = 1;
      render();
    } else {
      render();
      ScrollTrigger.create({
        trigger: root,
        start: "top 70%",
        once: true,
        onEnter: function () {
          gsap.to(state, { spread: 1, alpha: 1, duration: 1.2, ease: "expo.out", onUpdate: render, onComplete: queue });
        },
      });
    }
    ScrollTrigger.create({
      trigger: root,
      start: "top bottom",
      end: "bottom top",
      onToggle: function (self) { inView = self.isActive; queue(); },
    });
  }

  /* ------------------------------------------------------------------
   * 3. REGISTRATION FEE — FLIP-TO-CENTRE CARDS  [data-pd-fees]
   *    Figma: "While hovering over a card it'll flip, get zoomed and
   *    come in centre" (ref: Polaroid Flip Card — spring flip).
   *    Desktop only; on mobile the cards are simply stacked.
   * ------------------------------------------------------------------ */
  var FEE_SLOTS = {
    "0": { x: 0, scale: 1, zIndex: 3 },
    "-1": { x: -455, scale: 0.5, zIndex: 2 },
    "1": { x: 455, scale: 0.5, zIndex: 2 },
  };

  function initFees(root) {
    var cards = gsap.utils.toArray(root.querySelectorAll("[data-fee-card]"));
    if (cards.length !== 3) return;

    gsap.matchMedia().add("(min-width: 768px)", function () {
      var busy = false;
      var cleanups = [];

      // Colours follow the position: data-fee-slot drives the card + edge colours in fees.html
      function paint(card) {
        card.setAttribute("data-active", card._slot === 0 ? "true" : "false");
        card.setAttribute("data-fee-slot", String(card._slot));
      }

      cards.forEach(function (card) {
        card._slot = +card.getAttribute("data-fee-slot-default");
        card._skipHover = false;
        gsap.set(card, Object.assign({ transformPerspective: 1600, transformOrigin: "50% 50%" }, FEE_SLOTS[card._slot]));
        paint(card);
      });

      function promote(card) {
        if (busy || card._slot === 0) return;
        busy = true;
        var centre = cards.find(function (c) { return c._slot === 0; });
        var target = card._slot;

        card._slot = 0;
        centre._slot = target;
        centre._skipHover = true; // the old centre lands under the cursor — don't bounce it straight back

        if (prefersReduced()) {
          paint(card);
          paint(centre);
          gsap.set(card, FEE_SLOTS["0"]);
          gsap.set(centre, FEE_SLOTS[String(target)]);
          busy = false;
          return;
        }

        gsap.timeline({ onComplete: function () { busy = false; } })
          .set(card, { zIndex: 4 }, 0)
          .call(function () { paint(card); paint(centre); }, null, 0.45) // swap colours mid-flip
          .to(card, { x: 0, rotationY: "+=360", duration: 1, ease: "back.inOut(1.2)" }, 0)
          .to(card, { scale: 1.12, duration: 0.5, ease: "power2.out" }, 0)
          .to(card, { scale: 1, duration: 0.5, ease: "power2.in" }, 0.5)
          .to(centre, { x: FEE_SLOTS[String(target)].x, scale: 0.5, duration: 0.9, ease: "power3.inOut" }, 0)
          .set(centre, { zIndex: 2 }, 0.45)
          .set(card, { zIndex: 3 });
      }

      cards.forEach(function (card) {
        var onEnter = function () { if (!card._skipHover) promote(card); };
        var onLeave = function () { card._skipHover = false; };
        var onClick = function (e) {
          if (card._slot !== 0) { e.preventDefault(); promote(card); }
        };
        var onKey = function (e) {
          if ((e.key === "Enter" || e.key === " ") && e.target === card && card._slot !== 0) {
            e.preventDefault();
            promote(card);
          }
        };
        card.addEventListener("mouseenter", onEnter);
        card.addEventListener("mouseleave", onLeave);
        card.addEventListener("click", onClick);
        card.addEventListener("keydown", onKey);
        cleanups.push(function () {
          card.removeEventListener("mouseenter", onEnter);
          card.removeEventListener("mouseleave", onLeave);
          card.removeEventListener("click", onClick);
          card.removeEventListener("keydown", onKey);
        });
      });

      // Entrance
      if (!prefersReduced()) {
        gsap.from(cards, {
          y: 140,
          autoAlpha: 0,
          duration: 1,
          ease: "power3.out",
          stagger: 0.12,
          scrollTrigger: { trigger: root.querySelector("[data-fee-stage]"), start: "top 80%", once: true },
        });
      }

      return function () {
        cleanups.forEach(function (fn) { fn(); });
        gsap.set(cards, { clearProps: "all" });
        cards.forEach(function (card) {
          card.setAttribute("data-active", card.getAttribute("data-active-default"));
          card.setAttribute("data-fee-slot", card.getAttribute("data-fee-slot-default"));
        });
      };
    });

    // Mobile: cards are stacked. Whichever card is in the middle of the screen
    // takes the "centre card" look (lime, red REGISTER); the others go pink.
    // (Figma note: "the slide will change the colour as we scroll")
    gsap.matchMedia().add("(max-width: 767px)", function () {
      function focus(target) {
        var seen = false;
        cards.forEach(function (card) {
          var slot = card === target ? 0 : seen ? 1 : -1;
          if (card === target) seen = true;
          card.setAttribute("data-fee-slot", String(slot));
          card.setAttribute("data-active", slot === 0 ? "true" : "false");
        });
      }
      focus(cards[0]);
      var triggers = cards.map(function (card, i) {
        return ScrollTrigger.create({
          trigger: card,
          start: "top 55%",
          end: "bottom 55%",
          onToggle: function (self) { if (self.isActive) focus(card); },
          // above the first card / below the last one: keep the nearest card highlighted
          onLeaveBack: i === 0 ? function () { focus(cards[0]); } : undefined,
        });
      });

      var reveals = [];
      if (!prefersReduced()) {
        cards.forEach(function (card) {
          reveals.push(gsap.from(card, { y: 80, autoAlpha: 0, duration: 0.8, ease: "power3.out", scrollTrigger: { trigger: card, start: "top 90%", once: true } }));
        });
      }

      return function () {
        triggers.forEach(function (t) { t.kill(); });
        reveals.forEach(function (t) { t.scrollTrigger && t.scrollTrigger.kill(); t.kill(); });
        gsap.set(cards, { clearProps: "transform,opacity,visibility" });
        cards.forEach(function (card) {
          card.setAttribute("data-fee-slot", card.getAttribute("data-fee-slot-default"));
          card.setAttribute("data-active", card.getAttribute("data-active-default"));
        });
      };
    });
  }

  /* ------------------------------------------------------------------
   * 4. SHIFT BUTTONS  [data-shift] = [data-shift-pill] + [data-shift-icon]
   *    Figma: "Button animation is not correct — use this animation"
   *    (ref: framer.com/marketplace/components/shift-button).
   *    On hover the pill and the arrow tile swap sides with a springy bounce,
   *    and the pill tips over slightly while it's moved. Used by the hero
   *    REGISTER and the fee-card REGISTER buttons.
   * ------------------------------------------------------------------ */
  function initShiftButtons() {
    document.querySelectorAll("[data-shift]").forEach(function (btn) {
      var pill = btn.querySelector("[data-shift-pill]");
      var icon = btn.querySelector("[data-shift-icon]");
      if (!pill || !icon) return;
      var spring = "elastic.out(1, 0.55)";

      var on = function (e) {
        if (prefersReduced() || (e && e.pointerType && e.pointerType !== "mouse")) return;
        // offsetLeft/offsetWidth ignore transforms, so this is the resting layout
        var pillFirst = pill.offsetLeft < icon.offsetLeft;
        var gap = pillFirst
          ? icon.offsetLeft - (pill.offsetLeft + pill.offsetWidth)
          : pill.offsetLeft - (icon.offsetLeft + icon.offsetWidth);
        var pillMove = (icon.offsetWidth + gap) * (pillFirst ? 1 : -1);
        var iconMove = (pill.offsetWidth + gap) * (pillFirst ? -1 : 1);
        gsap.to(pill, { x: pillMove, rotation: -6, duration: 0.9, ease: spring, overwrite: true });
        gsap.to(icon, { x: iconMove, duration: 0.9, ease: spring, overwrite: true });
      };
      var off = function () {
        gsap.to(pill, { x: 0, rotation: 0, duration: 0.8, ease: spring, overwrite: true });
        gsap.to(icon, { x: 0, duration: 0.8, ease: spring, overwrite: true });
      };
      btn.addEventListener("pointerenter", on);
      btn.addEventListener("pointerleave", off);
      btn.addEventListener("focus", function () { on(); });
      btn.addEventListener("blur", off);
    });
  }

  /* ------------------------------------------------------------------
   * 5. FAQ ACCORDION  [data-pd-faq]
   *    Figma: "FAQ animation" (ref: Framer FAQs — smooth expand/collapse).
   *    One item open at a time; chevron flips; answer slides in.
   * ------------------------------------------------------------------ */
  function initFaq(root) {
    var items = gsap.utils.toArray(root.querySelectorAll("[data-faq-item]"));
    if (!items.length) return;

    function parts(item) {
      return {
        btn: item.querySelector("[data-faq-trigger]"),
        panel: item.querySelector("[data-faq-panel]"),
        answer: item.querySelector("[data-faq-answer]"),
        icon: item.querySelector("[data-faq-icon]"),
      };
    }

    function setOpen(item, open, animate) {
      var p = parts(item);
      p.btn.setAttribute("aria-expanded", open ? "true" : "false");
      p.panel.inert = !open;
      var d = animate && !prefersReduced() ? 1 : 0;
      gsap.to(p.panel, { height: open ? "auto" : 0, duration: 0.55 * d, ease: "power3.inOut", overwrite: true });
      gsap.to(p.icon, { rotation: open ? 180 : 0, duration: 0.45 * d, ease: "back.out(2)", overwrite: true });
      if (open) {
        gsap.fromTo(p.answer, { y: -12, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5 * d, delay: 0.12 * d, ease: "power2.out", overwrite: true });
      } else {
        gsap.to(p.answer, { autoAlpha: 0, duration: 0.25 * d, overwrite: true });
      }
    }

    items.forEach(function (item) {
      setOpen(item, item.hasAttribute("data-faq-open"), false);
      parts(item).btn.addEventListener("click", function () {
        var willOpen = this.getAttribute("aria-expanded") !== "true";
        items.forEach(function (other) {
          if (other !== item && parts(other).btn.getAttribute("aria-expanded") === "true") setOpen(other, false, true);
        });
        setOpen(item, willOpen, true);
      });
    });

    // Items rise in one by one
    gsap.matchMedia().add(MOTION_OK, function () {
      gsap.from(items, {
        y: 40,
        autoAlpha: 0,
        duration: 0.7,
        ease: "power3.out",
        stagger: 0.08,
        scrollTrigger: { trigger: root, start: "top 85%", once: true },
      });
    });
  }

  /* ------------------------------------------------------------------
   * 6. THREE-CIRCLE CURSOR  [data-pd-cursor]  (site-wide)
   *    Figma: "Cursor animation" (ref: Three Circle Cursor — a layered
   *    trail of three circles). Lime leads, pink and green follow with
   *    more lag. Grows over clickable things. Mouse only.
   * ------------------------------------------------------------------ */
  function initCursor() {
    var root = document.querySelector("[data-pd-cursor]");
    if (!root) return;

    gsap.matchMedia().add("(pointer: fine) and " + MOTION_OK, function () {
      var dots = [0, 1, 2].map(function (i) { return root.querySelector('[data-pd-cursor-dot="' + i + '"]'); });
      var lag = [0.08, 0.22, 0.4];
      var movers = dots.map(function (dot, i) {
        return {
          x: gsap.quickTo(dot, "x", { duration: lag[i], ease: "power3.out" }),
          y: gsap.quickTo(dot, "y", { duration: lag[i], ease: "power3.out" }),
        };
      });

      root.classList.remove("hidden");
      document.documentElement.classList.add("pd-has-cursor");
      gsap.set(root, { autoAlpha: 0 });

      var hot = "a, button, [role='button'], input, select, textarea, label, [data-fan-card], [data-fee-card]";
      var onMove = function (e) {
        gsap.to(root, { autoAlpha: 1, duration: 0.2, overwrite: "auto" });
        movers.forEach(function (m) { m.x(e.clientX); m.y(e.clientY); });
      };
      var onOver = function (e) {
        var isHot = !!(e.target.closest && e.target.closest(hot));
        gsap.to(dots, { scale: isHot ? 1.6 : 1, duration: 0.35, ease: "power2.out", stagger: 0.04, overwrite: "auto" });
      };
      var onLeaveWindow = function () { gsap.to(root, { autoAlpha: 0, duration: 0.2 }); };

      window.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("pointerover", onOver);
      document.documentElement.addEventListener("mouseleave", onLeaveWindow);

      return function () {
        window.removeEventListener("pointermove", onMove);
        document.removeEventListener("pointerover", onOver);
        document.documentElement.removeEventListener("mouseleave", onLeaveWindow);
        root.classList.add("hidden");
        document.documentElement.classList.remove("pd-has-cursor");
      };
    });
  }

  /* ------------------------------------------------------------------
   * 7. SMOOTH SCROLL TO SECTIONS  (any <a href="#section-id">)
   *    Figma: "When clicking the buttons in nav bar do a fast scroll down to
   *    that section instead of directly changing to that screen".
   *    Works for the desktop nav, the mobile menu and the footer links.
   * ------------------------------------------------------------------ */
  function initSmoothScroll() {
    if (!window.ScrollToPlugin) return;
    document.addEventListener("click", function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var link = e.target.closest && e.target.closest('a[href^="#"]');
      if (!link) return;
      var id = link.getAttribute("href").slice(1);
      var target = id && document.getElementById(id);
      if (!target) return;
      e.preventDefault();
      // fast, but scaled a little with distance so long jumps don't feel abrupt
      var distance = Math.abs(target.getBoundingClientRect().top);
      var duration = prefersReduced() ? 0 : gsap.utils.clamp(0.6, 1.3, distance / 3500);
      gsap.to(window, {
        duration: duration,
        ease: "power3.inOut",
        overwrite: true,
        scrollTo: { y: target, autoKill: true },
        onComplete: function () {
          if (history.replaceState) history.replaceState(null, "", "#" + id);
          target.setAttribute("tabindex", "-1");
          target.style.outline = "none";
          target.focus({ preventScroll: true });
        },
      });
    });
  }

  /* ------------------------------------------------------------------ */
  function init() {
    document.querySelectorAll("[data-pd-fan]").forEach(initFan);
    document.querySelectorAll("[data-pd-fees]").forEach(initFees);
    document.querySelectorAll("[data-pd-faq]").forEach(initFaq);
    initShiftButtons();
    initCursor();
    initSmoothScroll();
    // Split headings only once the real fonts have loaded, so letters are measured correctly
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function () {
      initWaves();
      ScrollTrigger.refresh();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
