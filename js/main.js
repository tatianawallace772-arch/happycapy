/* ============================================================
   HappyCapy — the one animation.
   A capybara, soaking in an onsen, with a citrus slice on its
   head. Gentle bob, rising steam, pulsing ripples. Everything
   else on this page holds still on purpose.
   ============================================================ */

(function () {
  "use strict";

  /* -------------------------------------------------------------
     Onsen scene
     ------------------------------------------------------------- */
  const canvas = document.getElementById("onsen-canvas");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  const palette = {
    water: ["#173a30", "#20493c"],
    ripple: "rgba(232, 162, 58, 0.35)",
    steam: "rgba(245, 241, 228, 0.5)",
    furLight: "#c99a63",
    furDark: "#8a6a45",
    furShade: "#6f5537",
    snout: "#d9b184",
    citrusRind: "#f5f1e4",
    citrusFlesh: "#f0a23d",
    citrusFleshDark: "#d9822c",
    eye: "#241a12",
  };

  let W = 0,
    H = 0,
    dpr = Math.min(window.devicePixelRatio || 1, 2);

  const wisps = [0, 1, 2, 3].map((i) => ({
    phase: i * 950,
    duration: 3800,
    xOffset: (i - 1.5) * 14,
  }));

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = rect.width;
    H = rect.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawWater(cx, cy, rx, ry) {
    const grad = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
    grad.addColorStop(0, palette.water[1]);
    grad.addColorStop(1, palette.water[0]);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRipples(cx, cy, rx, ry, t) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();

    const count = 3;
    for (let i = 0; i < count; i++) {
      const cycle = 2600;
      const progress = (((t + i * (cycle / count)) % cycle) / cycle);
      const scale = 0.35 + progress * 0.95;
      const alpha = (1 - progress) * 0.5;
      if (alpha <= 0) continue;
      ctx.strokeStyle = palette.ripple.replace("0.35", alpha.toFixed(2));
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * scale, ry * scale * 0.7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSteam(cx, baseY, t) {
    ctx.save();
    wisps.forEach((w) => {
      const local = (t + w.phase) % w.duration;
      const progress = local / w.duration;
      const rise = progress * H * 0.34;
      const drift = Math.sin(progress * Math.PI * 1.4) * 10 + w.xOffset;
      const alpha = Math.sin(progress * Math.PI) * (prefersReducedMotion ? 0.18 : 0.4);
      if (alpha <= 0.01) return;

      const x0 = cx + w.xOffset * 0.6;
      const y0 = baseY - rise * 0.15;
      const x1 = cx + drift;
      const y1 = baseY - rise * 0.6;
      const x2 = cx + drift * 1.4;
      const y2 = baseY - rise;

      ctx.strokeStyle = palette.steam.replace("0.5", alpha.toFixed(2));
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(x1, y1, x2, y2);
      ctx.stroke();
    });
    ctx.restore();
  }

  function drawCapybara(cx, cy, scale, bob, wobble) {
    ctx.save();
    ctx.translate(0, bob);

    // body
    const bodyGrad = ctx.createLinearGradient(
      cx - 90 * scale,
      cy - 30 * scale,
      cx + 90 * scale,
      cy + 40 * scale
    );
    bodyGrad.addColorStop(0, palette.furLight);
    bodyGrad.addColorStop(1, palette.furDark);
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 46 * scale, 98 * scale, 62 * scale, 0, Math.PI, 0, false);
    ctx.fill();

    // head
    const headCx = cx;
    const headCy = cy - 18 * scale;
    const headR = 58 * scale;
    const headGrad = ctx.createRadialGradient(
      headCx - 18 * scale,
      headCy - 18 * scale,
      6 * scale,
      headCx,
      headCy,
      headR
    );
    headGrad.addColorStop(0, palette.furLight);
    headGrad.addColorStop(1, palette.furDark);

    // ears
    ctx.fillStyle = palette.furShade;
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.ellipse(
        headCx + side * 40 * scale,
        headCy - 42 * scale,
        13 * scale,
        13 * scale,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    });

    // head shape (slightly elongated, capybara-esque)
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.ellipse(headCx, headCy, headR * 0.98, headR * 0.84, 0, 0, Math.PI * 2);
    ctx.fill();

    // snout
    ctx.fillStyle = palette.snout;
    ctx.beginPath();
    ctx.ellipse(
      headCx,
      headCy + 30 * scale,
      34 * scale,
      22 * scale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // nostrils
    ctx.fillStyle = palette.eye;
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.ellipse(
        headCx + side * 12 * scale,
        headCy + 30 * scale,
        3 * scale,
        4 * scale,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    });

    // closed, blissed-out eyes
    ctx.strokeStyle = palette.eye;
    ctx.lineWidth = 2.6 * scale;
    ctx.lineCap = "round";
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.arc(
        headCx + side * 24 * scale,
        headCy - 2 * scale,
        8 * scale,
        Math.PI * 0.15,
        Math.PI * 0.85
      );
      ctx.stroke();
    });

    // citrus slice, resting on the head
    ctx.save();
    ctx.translate(headCx + 4 * scale, headCy - 46 * scale);
    ctx.rotate(wobble);
    const r = 26 * scale;
    ctx.fillStyle = palette.citrusRind;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    const fleshGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 0.86);
    fleshGrad.addColorStop(0, palette.citrusFlesh);
    fleshGrad.addColorStop(1, palette.citrusFleshDark);
    ctx.fillStyle = fleshGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(245, 241, 228, 0.85)";
    ctx.lineWidth = 1.4 * scale;
    const segments = 8;
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(245, 241, 228, 0.55)";
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function render(t) {
    ctx.clearRect(0, 0, W, H);

    const waterCx = W * 0.5;
    const waterCy = H * 0.66;
    const waterRx = W * 0.44;
    const waterRy = H * 0.15;

    drawWater(waterCx, waterCy, waterRx, waterRy);
    drawSteam(waterCx, waterCy - waterRy * 0.4, t);
    drawRipples(waterCx, waterCy, waterRx, waterRy, t);

    const bob = prefersReducedMotion ? 0 : Math.sin(t / 850) * (H * 0.008);
    const wobble = prefersReducedMotion ? 0 : Math.sin(t / 1400) * 0.05;
    drawCapybara(W * 0.5, H * 0.5, Math.min(W, H) / 300, bob, wobble);
  }

  let rafId = null;
  let visible = true;

  function loop(t) {
    render(t);
    if (!prefersReducedMotion && visible) {
      rafId = requestAnimationFrame(loop);
    }
  }

  function start() {
    resize();
    if (prefersReducedMotion) {
      render(0);
      return;
    }
    if (rafId === null) {
      rafId = requestAnimationFrame(loop);
    }
  }

  function stop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resize();
      if (prefersReducedMotion) render(0);
    }, 120);
  });

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          visible = entry.isIntersecting;
          if (visible) start();
          else stop();
        });
      },
      { threshold: 0.05 }
    );
    observer.observe(canvas);
  } else {
    start();
  }

  start();

  /* -------------------------------------------------------------
     Waitlist form — no backend, just a warm acknowledgement.
     ------------------------------------------------------------- */
  const form = document.getElementById("signup-form");
  const status = document.getElementById("signup-status");
  const emailInput = document.getElementById("email");

  if (form && status && emailInput) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!emailInput.checkValidity()) {
        status.textContent = "That doesn't look like an email — mind trying again?";
        return;
      }
      status.textContent = "You're in. We'll be in touch — no rush.";
      form.reset();
    });
  }
})();
