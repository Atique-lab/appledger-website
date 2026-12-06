/**
 * Atmospheric Oxblood Noir light-field canvas (#hero-3d-canvas).
 * Renders volumetric crimson haze and a soft vertical slit beam continuation
 * behind the centered portrait monolith. Uses a static single-frame 2D paint
 * when reduced motion is active, staying lightweight across all devices.
 */

export function initHeroScene(canvasId = 'hero-3d-canvas') {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const prefersReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let width = 1;
  let height = 1;
  let dpr = 1;
  let rafId = 0;
  let running = true;

  const pointer = { x: 0.5, y: 0.48, tx: 0.5, ty: 0.48 };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width || window.innerWidth || 1280));
    height = Math.max(1, Math.round(rect.height || window.innerHeight || 720));
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawFrame(timeMs) {
    const t = prefersReduced ? 0 : timeMs * 0.00028;

    pointer.x += (pointer.tx - pointer.x) * 0.045;
    pointer.y += (pointer.ty - pointer.y) * 0.045;

    ctx.clearRect(0, 0, width, height);

    // Base pitch void gradient
    ctx.fillStyle = '#050404';
    ctx.fillRect(0, 0, width, height);

    const driftX = prefersReduced ? 0 : Math.sin(t) * width * 0.018;
    const driftY = prefersReduced ? 0 : Math.cos(t * 0.85) * height * 0.015;
    const shiftX = (pointer.x - 0.5) * width * 0.055;
    const shiftY = (pointer.y - 0.5) * height * 0.045;

    // Primary deep oxblood volumetric bloom centered behind the monolith
    const cx = width * 0.5 + driftX + shiftX;
    const cy = height * 0.47 + driftY + shiftY;
    const rPrimary = Math.max(width, height) * 0.44;
    const gPrimary = ctx.createRadialGradient(cx, cy, rPrimary * 0.02, cx, cy, rPrimary);
    gPrimary.addColorStop(0, 'rgba(154, 21, 27, 0.36)');
    gPrimary.addColorStop(0.38, 'rgba(110, 14, 19, 0.21)');
    gPrimary.addColorStop(0.72, 'rgba(42, 6, 8, 0.07)');
    gPrimary.addColorStop(1, 'rgba(5, 4, 4, 0)');
    ctx.fillStyle = gPrimary;
    ctx.fillRect(0, 0, width, height);

    // Secondary warm crimson core behind visor shoulders
    const cx2 = width * 0.5 - driftX * 0.65 + shiftX * 0.4;
    const cy2 = height * 0.49 - driftY * 0.5;
    const rCore = Math.min(width, height) * 0.34;
    const gCore = ctx.createRadialGradient(cx2, cy2, 0, cx2, cy2, rCore);
    gCore.addColorStop(0, 'rgba(185, 28, 34, 0.22)');
    gCore.addColorStop(0.55, 'rgba(142, 19, 24, 0.08)');
    gCore.addColorStop(1, 'rgba(5, 4, 4, 0)');
    ctx.fillStyle = gCore;
    ctx.fillRect(0, 0, width, height);

    // Subtle vertical light slit continuation aligning above and below monolith
    const slitX = width * 0.5;
    const slitGrad = ctx.createLinearGradient(slitX, 0, slitX, height);
    slitGrad.addColorStop(0, 'rgba(244, 239, 234, 0.24)');
    slitGrad.addColorStop(0.18, 'rgba(244, 239, 234, 0.14)');
    slitGrad.addColorStop(0.82, 'rgba(244, 239, 234, 0.06)');
    slitGrad.addColorStop(1, 'rgba(244, 239, 234, 0)');

    ctx.save();
    ctx.fillStyle = slitGrad;
    ctx.fillRect(slitX - 0.75, 0, 1.5, height);

    // Soft halo around the top slit entry
    const topHalo = ctx.createRadialGradient(slitX, height * 0.08, 0, slitX, height * 0.08, 90);
    topHalo.addColorStop(0, 'rgba(244, 239, 234, 0.12)');
    topHalo.addColorStop(1, 'rgba(244, 239, 234, 0)');
    ctx.fillStyle = topHalo;
    ctx.fillRect(slitX - 90, 0, 180, height * 0.26);
    ctx.restore();

    // Subtle outer corner vignette keeping perimeter pure void black
    const vig = ctx.createRadialGradient(
      width * 0.5,
      height * 0.48,
      Math.min(width, height) * 0.28,
      width * 0.5,
      height * 0.48,
      Math.max(width, height) * 0.72
    );
    vig.addColorStop(0, 'rgba(5, 4, 4, 0)');
    vig.addColorStop(1, 'rgba(5, 4, 4, 0.76)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  function loop(now) {
    if (!running) return;
    drawFrame(now);
    rafId = window.requestAnimationFrame(loop);
  }

  function onPointerMove(e) {
    if (width <= 0 || height <= 0) return;
    pointer.tx = Math.max(0, Math.min(1, e.clientX / width));
    pointer.ty = Math.max(0, Math.min(1, e.clientY / height));
  }

  function onVisibility() {
    if (prefersReduced) return;
    if (document.hidden) {
      running = false;
      if (rafId) window.cancelAnimationFrame(rafId);
    } else if (!running) {
      running = true;
      rafId = window.requestAnimationFrame(loop);
    }
  }

  resize();
  drawFrame(0);

  window.addEventListener('resize', () => {
    resize();
    if (prefersReduced) drawFrame(0);
  }, { passive: true });

  if (!prefersReduced) {
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    rafId = window.requestAnimationFrame(loop);
  }

  return {
    destroy() {
      running = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
