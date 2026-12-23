export function playSnoopyTransition({
  canvas,
  x,
  y,
  duration = 4000,
  onComplete,
}) {
  const overlay = document.createElement("canvas");

  overlay.style.cssText = `
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: auto;
    z-index: 2147483647;
  `;

  document.body.appendChild(overlay);

  const ctx = overlay.getContext("2d");
  const width = window.innerWidth;
  const height = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  overlay.width = width * dpr;
  overlay.height = height * dpr;

  ctx.scale(dpr, dpr);

  const clamp = (v) => Math.max(0, Math.min(1, v));

  const smooth = (v) => {
    v = clamp(v);
    return v * v * (3 - 2 * v);
  };

  const symbols = [".", ":", "+", "*", "#", "@", "✦"];

  const colors = ["#ffffff", "#fff3c4", "#ffd76a", "#ffe6a0", "#bce7ff"];

  const particles = Array.from({ length: 420 }, () => ({
    angle: Math.random() * Math.PI * 2,
    radius: 15 + Math.random() * 180,
    speed: 0.5 + Math.random() * 2,
    size: 5 + Math.random() * 9,
    phase: Math.random() * Math.PI * 2,
    symbol: symbols[Math.floor(Math.random() * symbols.length)],
    color: colors[Math.floor(Math.random() * colors.length)],
  }));

  const startTime = performance.now();

  let frameId;
  let cancelled = false;

  function render(now) {
    if (cancelled) return;

    const elapsed = now - startTime;
    const t = clamp(elapsed / duration);
    const seconds = elapsed / 1000;

    ctx.clearRect(0, 0, width, height);

    // PHASE 1: Zoom toward Snoopy
    const zoomProgress = smooth(t / 0.42);
    const zoom = 1 + zoomProgress * 2.8;

    const rect = canvas.getBoundingClientRect();

    ctx.save();

    ctx.translate(
      x + (width / 2 - x) * zoomProgress,
      y + (height / 2 - y) * zoomProgress,
    );

    ctx.scale(zoom, zoom);
    ctx.translate(-x, -y);

    ctx.drawImage(canvas, rect.left, rect.top, rect.width, rect.height);

    ctx.restore();

    // PHASE 2: Darken the surroundings
    const darkness = smooth(t / 0.5) * 0.75;

    ctx.fillStyle = `rgba(2, 8, 22, ${darkness})`;
    ctx.fillRect(0, 0, width, height);

    const centerX = x + (width / 2 - x) * zoomProgress;
    const centerY = y + (height / 2 - y) * zoomProgress;

    // PHASE 3: Form the magical portal
    const portalProgress = smooth((t - 0.2) / 0.55);

    const portalRadius = 10 + portalProgress * Math.hypot(width, height) * 0.65;

    const glow = ctx.createRadialGradient(
      centerX,
      centerY,
      0,
      centerX,
      centerY,
      portalRadius,
    );

    glow.addColorStop(0, `rgba(255, 250, 220, ${portalProgress})`);
    glow.addColorStop(0.2, `rgba(255, 213, 110, ${portalProgress * 0.6})`);
    glow.addColorStop(0.6, `rgba(110, 185, 255, ${portalProgress * 0.15})`);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");

    ctx.fillStyle = glow;

    ctx.fillRect(0, 0, width, height);

    // PHASE 4: Swirling ASCII particles
    const particleOpacity = smooth((t - 0.08) / 0.25);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const particle of particles) {
      const angle =
        particle.angle + seconds * particle.speed * (1 + portalProgress * 2);

      const radius = particle.radius * (0.25 + portalProgress * 4);

      const px = centerX + Math.cos(angle) * radius;
      const py = centerY + Math.sin(angle) * radius * 0.8;

      const twinkle = 0.45 + Math.sin(seconds * 5 + particle.phase) * 0.35;

      ctx.globalAlpha = particleOpacity * twinkle;
      ctx.fillStyle = particle.color;

      ctx.font = `${particle.size}px monospace`;

      ctx.fillText(particle.symbol, px, py);
    }

    ctx.restore();

    // PHASE 5: Expand the portal ring
    if (t > 0.25) {
      ctx.save();

      ctx.globalAlpha = portalProgress * 0.8;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "12px monospace";

      const ringRadius = portalRadius * 0.65;

      for (let i = 0; i < 180; i++) {
        const angle = (i / 180) * Math.PI * 2 + seconds * 0.7;

        const px = centerX + Math.cos(angle) * ringRadius;
        const py = centerY + Math.sin(angle) * ringRadius;

        ctx.fillStyle = colors[i % colors.length];

        ctx.fillText(symbols[i % symbols.length], px, py);
      }

      ctx.restore();
    }

    // PHASE 6: Fade into white light
    const whiteFade = smooth((t - 0.72) / 0.28);

    ctx.fillStyle = `rgba(255, 255, 255, ${whiteFade})`;
    ctx.fillRect(0, 0, width, height);

    if (t < 1) {
      frameId = requestAnimationFrame(render);
    } else {
      onComplete?.();
    }
  }

  frameId = requestAnimationFrame(render);

  return {
    destroy() {
      cancelled = true;
      cancelAnimationFrame(frameId);
      overlay.remove();
    },
  };
}
