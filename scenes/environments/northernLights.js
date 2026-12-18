export function createNorthernLights() {
  const particles = [];

  const CONFIG = {
    bands: 3,
    columns: 620,
    layers: 42,
    width: 680,
    depth: -160,
    height: 85,
    speed: 0.16,
  };

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  // Generate enormous 3D curtains.
  for (let band = 0; band < CONFIG.bands; band++) {
    for (let i = 0; i < CONFIG.columns; i++) {
      for (let j = 0; j < CONFIG.layers; j++) {
        const u = i / (CONFIG.columns - 1);
        const v = j / (CONFIG.layers - 1);

        particles.push({
          u,
          v,
          band,
          x: 0,
          y: 0,
          z: 0,
          nx: 0,
          ny: 0,
          nz: 1,
          type: "aurora",
          glyph: ".",
          brightness: 0,
          hue: 0,
        });
      }
    }
  }

  return {
    update(time) {
      const t = time * CONFIG.speed;

      for (const p of particles) {
        const { u, v, band } = p;

        // Large horizontal coverage.
        p.x = (u - 0.5) * CONFIG.width;

        // Flowing, irregular curtain shape.
        const wave =
          Math.sin(u * 10 + t + band * 1.8) * 19 +
          Math.sin(u * 23 - t * 0.6 + band) * 8 +
          Math.cos(u * 5 + band) * 13;

        // Different vertical ray lengths.
        const rayHeight =
          CONFIG.height * (0.75 + Math.sin(u * 17 + band) * 0.25);

        p.y = 22 + band * 22 + wave + v * rayHeight;

        // Actual 3D folds in the curtain.
        p.z =
          CONFIG.depth -
          band * 38 +
          Math.sin(u * 13 + t + band) * 35 +
          Math.cos(u * 24 - t * 0.5) * 12;

        // Vertical aurora rays.
        const rays =
          0.65 +
          Math.sin(u * 220 + t * 2 + band) * 0.2 +
          Math.sin(u * 87 - t) * 0.15;

        // Smoothly fade the top and bottom.
        const verticalFade = Math.pow(1 - v, 1.4) * Math.min(1, v * 12);

        // Avoid sharp horizontal boundaries.
        const edgeFade = Math.pow(Math.sin(u * Math.PI), 0.35);

        const pulse = 0.85 + Math.sin(u * 15 + t + band) * 0.15;

        const intensity = clamp(rays * verticalFade * edgeFade * pulse, 0, 1);

        p.brightness = Math.min(7, Math.floor(intensity * 9));

        // Emerald, cyan and violet transitions.
        p.hue = v > 0.65 ? 2 : Math.sin(u * 9 + band) > 0.25 ? 1 : 0;

        p.glyph =
          intensity > 0.7
            ? "|"
            : intensity > 0.5
              ? ":"
              : intensity > 0.3
                ? ";"
                : intensity > 0.15
                  ? "."
                  : ",";
      }

      // Do not plot nearly invisible particles.
      return particles.filter((p) => p.brightness > 0);
    },
  };
}

export function shadeAurora(v) {
  const palettes = [
    // Emerald green
    [
      "#103d49",
      "#145c59",
      "#16836b",
      "#20ad82",
      "#35dba0",
      "#55efb6",
      "#8bffd0",
      "#c0ffe7",
    ],

    // Turquoise and cyan
    [
      "#12394f",
      "#17536a",
      "#187e91",
      "#22a7b4",
      "#38cbd3",
      "#65e7ed",
      "#91f7ff",
      "#c4ffff",
    ],

    // Violet and pink
    [
      "#293451",
      "#40446c",
      "#59518a",
      "#7864a9",
      "#9a7ac8",
      "#b995e0",
      "#d6b6f4",
      "#f0d9ff",
    ],
  ];

  const palette = palettes[v.hue] || palettes[0];

  return {
    ch: v.glyph || ".",
    color: palette[v.brightness] || palette[0],
    glow: 0,
  };
}
