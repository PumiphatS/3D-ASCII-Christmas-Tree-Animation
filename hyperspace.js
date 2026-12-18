export function createHyperspaceScene() {
  const CONFIG = {
    cols: 400,
    rows: 225,
    duration: 10,
    stars: 1400,
    fps: 45,
  };

  const C = {
    red: "#c52b42",
    darkRed: "#78182e",
    gold: "#ffcf76",
    brass: "#b68b48",
    white: "#fff4e5",
    black: "#292731",
    skin: "#e9b38c",
    brown: "#98633f",
    tan: "#d2a67b",
    darkBrown: "#493025",
    green: "#27965b",
    blue: "#427edb",
  };

  const RAMP = ".:-=+*#%@";
  const SIZE = CONFIG.cols * CONFIG.rows;

  const depth = new Float32Array(SIZE);
  const glyph = new Uint8Array(SIZE);
  const colors = new Uint16Array(SIZE);

  const palette = [];
  const colorMap = new Map();
  const occupied = [];

  let manager, root, canvas, ctx, atlas;
  let caption, progressBar, skipButton;
  let W, H, cw, ch, focal;
  let time = 0;
  let frameTime = 0;
  let finished = false;

  let sleigh = [];
  let reindeer = [];
  let stars = [];

  let flightY = 0;
  let flightZ = 0;
  let flightRoll = 0;
  let flightOpacity = 1;

  let legColor, hoofColor, reinColor;

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  const lerp = (a, b, t) => a + (b - a) * t;

  function smoothstep(a, b, value) {
    const t = clamp((value - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  // ========================================
  // 3D ASCII COLOR AND LIGHTING
  // ========================================

  function colorId(hex, light = 1) {
    const n = parseInt(hex.slice(1), 16);
    const q = Math.round(clamp(light, 0.25, 1.3) * 8) / 8;

    const rgb = [n >> 16, (n >> 8) & 255, n & 255].map((v) =>
      Math.min(255, Math.round(v * q)),
    );

    const key = `rgb(${rgb.join(",")})`;

    if (!colorMap.has(key)) {
      colorMap.set(key, palette.length);
      palette.push(key);
    }

    return colorMap.get(key);
  }

  function point(model, x, y, z, color, light = 1) {
    model.push({
      x,
      y,
      z,
      c: colorId(color, light),
      g: Math.round(clamp(light * 6, 1, 8)),
    });
  }

  // ========================================
  // PROCEDURAL 3D GEOMETRY
  // ========================================

  function ellipsoid(model, x, y, z, rx, ry, rz, color, step = 0.045) {
    const m = Math.max(12, Math.ceil((Math.PI * Math.max(rx, ry, rz)) / step));

    const n = m * 2;

    for (let i = 0; i <= m; i++) {
      const phi = (i * Math.PI) / m;
      const ny = Math.cos(phi);
      const r = Math.sin(phi);

      for (let j = 0; j < n; j++) {
        const theta = (j * Math.PI * 2) / n;

        const nx = r * Math.cos(theta);
        const nz = r * Math.sin(theta);

        const light = clamp(0.8 + ny * 0.3 - nz * 0.25 - nx * 0.12, 0.3, 1.25);

        point(model, x + rx * nx, y + ry * ny, z + rz * nz, color, light);
      }
    }
  }

  function box(model, x, y, z, sx, sy, sz, color, step = 0.045) {
    const sizes = [sx, sy, sz];
    const center = [x, y, z];

    for (let axis = 0; axis < 3; axis++) {
      const j = (axis + 1) % 3;
      const k = (axis + 2) % 3;

      const n = Math.ceil(sizes[j] / step);
      const m = Math.ceil(sizes[k] / step);

      for (const side of [-1, 1]) {
        for (let a = 0; a <= n; a++) {
          for (let b = 0; b <= m; b++) {
            const p = [...center];

            p[axis] += (side * sizes[axis]) / 2;
            p[j] += (a / n - 0.5) * sizes[j];
            p[k] += (b / m - 0.5) * sizes[k];

            const light =
              axis === 1 && side === 1
                ? 1.2
                : axis === 2 && side === -1
                  ? 1
                  : 0.65;

            point(model, ...p, color, light);
          }
        }
      }
    }
  }

  function tube(model, A, B, r1, r2, color, step = 0.045) {
    const d = B.map((v, i) => v - A[i]);
    const length = Math.hypot(...d);

    if (length === 0) return;

    const u = d.map((v) => v / length);

    const ref = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];

    let v = [
      u[1] * ref[2] - u[2] * ref[1],
      u[2] * ref[0] - u[0] * ref[2],
      u[0] * ref[1] - u[1] * ref[0],
    ];

    const vl = Math.hypot(...v);
    v = v.map((x) => x / vl);

    const w = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ];

    const n = Math.max(1, Math.ceil(length / step));

    const count = Math.max(
      10,
      Math.ceil((2 * Math.PI * Math.max(r1, r2)) / step),
    );

    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const radius = lerp(r1, r2, t);

      for (let j = 0; j < count; j++) {
        const a = (j * Math.PI * 2) / count;

        const offset = v.map(
          (value, h) => value * Math.cos(a) + w[h] * Math.sin(a),
        );

        const p = A.map((value, h) => value + d[h] * t + radius * offset[h]);

        point(model, ...p, color, 0.8 + offset[1] * 0.25 - offset[2] * 0.15);
      }
    }
  }

  function curve(model, fn, color, radius = 0.04, n = 60) {
    for (let i = 0; i < n; i++) {
      tube(model, fn(i / n), fn((i + 1) / n), radius, radius, color);
    }
  }

  // ========================================
  // CHRISTMAS PRESENTS
  // ========================================

  function gift(model, x, y, z, size, color) {
    box(model, x, y, z, size, size, size, color);

    box(model, x, y, z, size * 0.16, size + 0.025, size + 0.025, C.gold);

    box(model, x, y, z, size + 0.025, size + 0.025, size * 0.16, C.gold);

    for (const side of [-1, 1]) {
      ellipsoid(
        model,
        x + side * size * 0.18,
        y + size * 0.56,
        z,
        size * 0.2,
        size * 0.1,
        size * 0.13,
        C.gold,
      );
    }
  }

  // ========================================
  // COMPLETE 3D SANTA SLEIGH
  // ========================================

  function buildSleigh() {
    const a = [];

    // Main sleigh floor

    box(a, 0, -0.45, 0, 2.7, 0.25, 3.6, C.darkRed);

    // Curved side panels

    for (const side of [-1, 1]) {
      for (let z = -1.8; z <= 1.8; z += 0.035) {
        const t = (z + 1.8) / 3.6;

        const top = 0.2 + 0.65 * Math.pow(1 - t, 3) + 0.45 * Math.pow(t, 5);

        for (let y = -0.45; y <= top; y += 0.035) {
          point(
            a,
            side * (1.25 + 0.08 * Math.cos(z)),
            y,
            z,
            C.red,
            0.85 + 0.15 * Math.cos(z * 2),
          );
        }
      }

      // Golden side trim

      curve(
        a,
        (t) => {
          const z = -1.8 + t * 3.6;

          const y = 0.2 + 0.65 * Math.pow(1 - t, 3) + 0.45 * Math.pow(t, 5);

          return [side * (1.25 + 0.08 * Math.cos(z)), y, z];
        },
        C.gold,
        0.065,
      );

      // Golden runners

      curve(
        a,
        (t) => {
          const z = -2.1 + t * 4.7;

          const y = -1.05 + 0.75 * Math.pow(t, 8);

          return [side * 1.05, y, z];
        },
        C.gold,
        0.085,
        90,
      );

      // Runner supports

      for (const z of [-1.1, 1.1]) {
        tube(
          a,
          [side * 1.05, -1.05, z],
          [side * 1.05, -0.45, z],
          0.065,
          0.065,
          C.brass,
        );
      }
    }

    // Rounded rear panel

    for (let x = -1.3; x <= 1.3; x += 0.025) {
      const top = 0.85 + 0.15 * (1 - (x / 1.3) ** 2);

      for (let y = -0.45; y <= top; y += 0.025) {
        point(
          a,
          x,
          y,
          -1.8 - 0.15 * (1 - (x / 1.3) ** 2),
          C.darkRed,
          0.9 + 0.1 * Math.cos(x * 2),
        );
      }
    }

    // Golden rear border

    curve(
      a,
      (t) => {
        const x = -1.3 + 2.6 * t;

        return [
          x,
          0.85 + 0.15 * (1 - (x / 1.3) ** 2),
          -1.84 - 0.15 * (1 - (x / 1.3) ** 2),
        ];
      },
      C.gold,
      0.06,
    );

    // Rear decorative snowflake

    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3;

      const x = Math.cos(angle) * 0.35;
      const y = Math.sin(angle) * 0.35;

      tube(a, [0, 0.2, -1.99], [x, 0.2 + y, -1.99], 0.022, 0.022, C.gold);

      for (const side of [-1, 1]) {
        const b = angle + side * 2.35;

        tube(
          a,
          [x * 0.7, 0.2 + y * 0.7, -2],
          [
            x * 0.7 + Math.cos(b) * 0.13,
            0.2 + y * 0.7 + Math.sin(b) * 0.13,
            -2,
          ],
          0.016,
          0.016,
          C.gold,
        );
      }
    }

    // Decorative golden scrollwork

    for (const side of [-1, 1]) {
      curve(
        a,
        (t) => {
          const angle = t * Math.PI * 3;
          const radius = 0.25 * (1 - t) + 0.025;

          return [
            side * (0.85 + Math.cos(angle) * radius),
            0.2 + Math.sin(angle) * radius,
            -1.96,
          ];
        },
        C.gold,
        0.025,
      );
    }

    // Santa's seat

    box(a, 0, 0.05, 0.65, 1.65, 0.25, 1.0, C.black);

    // Santa's legs

    for (const side of [-1, 1]) {
      tube(
        a,
        [side * 0.28, 0.2, 0.6],
        [side * 0.4, 0.05, 1.25],
        0.27,
        0.23,
        C.red,
      );

      ellipsoid(a, side * 0.4, 0.02, 1.45, 0.24, 0.2, 0.35, C.black);
    }

    // Santa's large red coat

    ellipsoid(a, 0, 0.95, 0.65, 0.7, 0.8, 0.48, C.red, 0.035);

    // White coat trim and belt

    for (let angle = 0; angle < Math.PI * 2; angle += 0.025) {
      for (let y = 0.43; y <= 0.57; y += 0.025) {
        point(
          a,
          0.65 * Math.cos(angle),
          y,
          0.65 + 0.45 * Math.sin(angle),
          C.black,
          0.85,
        );
      }
    }

    // White fur collar

    for (let angle = 0; angle < Math.PI * 2; angle += 0.035) {
      ellipsoid(
        a,
        0.4 * Math.cos(angle),
        1.52,
        0.65 + 0.28 * Math.sin(angle),
        0.085,
        0.09,
        0.085,
        C.white,
        0.06,
      );
    }

    // Santa's head and hair

    ellipsoid(a, 0, 1.82, 0.65, 0.36, 0.39, 0.35, C.skin);

    ellipsoid(a, 0, 1.79, 0.48, 0.37, 0.33, 0.25, C.white);

    // Beard on the forward-facing side

    ellipsoid(a, 0, 1.64, 0.91, 0.34, 0.38, 0.23, C.white);

    // Santa hat

    tube(a, [0, 2.03, 0.65], [0.08, 2.42, 0.57], 0.4, 0.22, C.red, 0.025);

    tube(a, [0.08, 2.42, 0.57], [0.32, 2.58, 0.42], 0.22, 0.07, C.red, 0.025);

    // Hat's white fur brim

    for (let angle = 0; angle < Math.PI * 2; angle += 0.06) {
      ellipsoid(
        a,
        0.37 * Math.cos(angle),
        2.03,
        0.65 + 0.34 * Math.sin(angle),
        0.09,
        0.09,
        0.09,
        C.white,
        0.055,
      );
    }

    // White pom-pom

    ellipsoid(a, 0.34, 2.58, 0.4, 0.13, 0.13, 0.13, C.white, 0.025);

    // Arms holding the reins

    for (const side of [-1, 1]) {
      tube(
        a,
        [side * 0.53, 1.32, 0.65],
        [side * 0.78, 0.95, 1.12],
        0.25,
        0.2,
        C.red,
      );

      tube(
        a,
        [side * 0.78, 0.95, 1.12],
        [side * 0.62, 1.03, 1.6],
        0.2,
        0.15,
        C.red,
      );

      tube(
        a,
        [side * 0.62, 1.03, 1.6],
        [side * 0.62, 1.03, 1.72],
        0.18,
        0.17,
        C.white,
      );

      ellipsoid(a, side * 0.62, 1.03, 1.85, 0.16, 0.15, 0.22, C.black);
    }

    // Large Christmas gift sack

    ellipsoid(a, -0.65, 0.65, -0.65, 0.65, 0.85, 0.65, "#b68b55", 0.035);

    tube(a, [-0.65, 1.25, -0.65], [-0.65, 1.53, -0.65], 0.23, 0.13, "#b68b55");

    // Sack ribbon

    curve(
      a,
      (t) => {
        const angle = t * Math.PI * 2;

        return [
          -0.65 + 0.2 * Math.cos(angle),
          1.38,
          -0.65 + 0.2 * Math.sin(angle),
        ];
      },
      C.gold,
      0.035,
    );

    // Colorful presents behind Santa

    gift(a, 0.62, 0.55, -0.95, 0.72, C.green);
    gift(a, 0.75, 1.08, -0.95, 0.42, C.blue);
    gift(a, 0.1, 0.45, -1.15, 0.5, C.red);

    return a;
  }

  // ========================================
  // 3D REINDEER
  // ========================================

  function buildReindeer() {
    const a = [];

    ellipsoid(a, 0, 0, 0, 0.39, 0.46, 0.85, C.brown);

    ellipsoid(a, 0, 0.04, -0.57, 0.4, 0.43, 0.38, C.brown);

    ellipsoid(a, 0, 0.43, 0.66, 0.24, 0.52, 0.32, C.tan);

    ellipsoid(a, 0, 0.89, 0.94, 0.26, 0.3, 0.35, C.brown);

    ellipsoid(a, 0, 0.79, 1.24, 0.18, 0.17, 0.25, C.darkBrown);

    // Tail

    ellipsoid(a, 0, 0.25, -0.95, 0.12, 0.17, 0.22, C.white);

    for (const side of [-1, 1]) {
      // Ears

      ellipsoid(a, side * 0.29, 1.04, 0.88, 0.2, 0.08, 0.12, C.tan);

      // Branching antlers

      const A = [side * 0.15, 1.1, 0.86];
      const B = [side * 0.3, 1.55, 0.76];
      const D = [side * 0.48, 1.94, 0.65];

      tube(a, A, B, 0.045, 0.032, C.tan);
      tube(a, B, D, 0.032, 0.018, C.tan);

      tube(a, B, [side * 0.61, 1.76, 0.86], 0.028, 0.012, C.tan);

      tube(
        a,
        [side * 0.39, 1.73, 0.71],
        [side * 0.25, 2.04, 0.92],
        0.025,
        0.012,
        C.tan,
      );

      // Harness bells

      ellipsoid(a, side * 0.41, -0.04, -0.17, 0.085, 0.1, 0.085, C.gold);
    }

    // Red harness

    for (let z = -0.26; z < -0.05; z += 0.025) {
      for (let p = 0; p < Math.PI * 2; p += 0.04) {
        point(a, 0.405 * Math.cos(p), 0.47 * Math.sin(p), z, C.red, 0.95);
      }
    }

    return a;
  }

  // ========================================
  // ASCII GLYPH ATLAS
  // ========================================

  function makeAtlas() {
    atlas = document.createElement("canvas");

    atlas.width = RAMP.length * 20;
    atlas.height = palette.length * 20;

    const g = atlas.getContext("2d");

    g.font = "bold 18px monospace";
    g.textAlign = "center";
    g.textBaseline = "middle";

    palette.forEach((color, i) => {
      g.fillStyle = color;

      for (let j = 0; j < RAMP.length; j++) {
        g.fillText(RAMP[j], j * 20 + 10, i * 20 + 10);
      }
    });
  }

  // ========================================
  // PERSPECTIVE AND DEPTH BUFFER
  // ========================================

  function project(x, y, z, color, character) {
    if (z < 0.2) return;

    const sx = W * 0.5 + (x * focal) / z;
    const sy = H * 0.43 - (y * focal) / z;

    const col = Math.floor(sx / cw);
    const row = Math.floor(sy / ch);

    if (col < 0 || col >= CONFIG.cols || row < 0 || row >= CONFIG.rows) return;

    const index = row * CONFIG.cols + col;

    if (z >= depth[index]) return;

    if (depth[index] === Infinity) {
      occupied.push(index);
    }

    depth[index] = z;
    glyph[index] = character;
    colors[index] = color;
  }

  let rollCos = 1;
  let rollSin = 0;

  function flightPoint(x, y, z, color, character = 6) {
    const rx = x * rollCos - y * rollSin;
    const ry = x * rollSin + y * rollCos;

    project(rx, ry + flightY, z + flightZ, color, character);
  }

  function drawModel(model, x = 0, y = 0, z = 0) {
    for (const p of model) {
      flightPoint(p.x + x, p.y + y, p.z + z, p.c, p.g);
    }
  }

  function segment(A, B, color, radius = 0.025) {
    const d = B.map((v, i) => v - A[i]);

    const n = Math.max(1, Math.ceil(Math.hypot(...d) / 0.035));

    for (let i = 0; i <= n; i++) {
      const p = A.map((v, j) => v + (d[j] * i) / n);

      for (const x of [-radius, 0, radius]) {
        for (const z of [-radius, radius]) {
          flightPoint(p[0] + x, p[1], p[2] + z, color);
        }
      }
    }
  }

  // ========================================
  // ANIMATED REINDEER AND REINS
  // ========================================

  function drawReindeer() {
    const positions = [
      [-1.65, 0.2, 4.2],
      [1.65, 0.2, 4.2],
      [-1.9, 0.45, 7.3],
      [1.9, 0.45, 7.3],
    ];

    for (let i = 0; i < positions.length; i++) {
      const [x, baseY, z] = positions[i];

      const phase = time * 8 + i * 1.4;
      const y = baseY + Math.sin(phase) * 0.09;

      drawModel(reindeer, x, y, z);

      // Galloping legs

      for (const side of [-1, 1]) {
        for (const front of [-1, 1]) {
          const angle = phase + side * 0.9 + front * 1.6;

          const A = [x + side * 0.24, y - 0.27, z + front * 0.52];

          const B = [A[0], A[1] - 0.42, A[2] + 0.32 * Math.sin(angle)];

          const D = [A[0], B[1] - 0.38, B[2] + 0.28 * Math.sin(angle + 1.2)];

          segment(A, B, legColor, 0.065);
          segment(B, D, legColor, 0.045);

          segment(D, [D[0], D[1] - 0.08, D[2] + 0.12], hoofColor, 0.065);
        }
      }

      // Reins from Santa to rear reindeer

      if (i < 2) {
        const side = i === 0 ? -1 : 1;

        let A = [side * 0.62, 1.03, 1.85];

        for (let j = 1; j <= 35; j++) {
          const t = j / 35;

          const B = [
            lerp(side * 0.62, x, t),
            lerp(1.03, y + 0.2, t) - Math.sin(t * Math.PI) * 0.25,
            lerp(1.85, z - 0.2, t),
          ];

          segment(A, B, reinColor, 0.015);
          A = B;
        }
      } else {
        const rear = positions[i - 2];

        segment(
          [rear[0], rear[1], rear[2] + 0.5],
          [x, y, z - 0.5],
          reinColor,
          0.02,
        );
      }
    }
  }

  // ========================================
  // STAR FIELD
  // ========================================

  function createStar(fresh = false) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 1 + Math.random() * 38;

    return {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      z: fresh ? 100 : 2 + Math.random() * 98,
      speed: 0.6 + Math.random() * 0.8,
      color: ["#ffffff", "#c4ddff", "#81baff", "#b5a4ff", "#ffe4a0"][
        Math.floor(Math.random() * 5)
      ],
    };
  }

  function drawStars() {
    const warp = smoothstep(CONFIG.duration * 0.4, CONFIG.duration * 0.7, time);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const star of stars) {
      ctx.fillStyle = star.color;

      ctx.font = `${clamp(100 / star.z, 3, 13)}px monospace`;

      const trail = Math.floor(2 + warp * 14);

      for (let j = 0; j < trail; j++) {
        const z = star.z + j * (0.3 + warp * 1.5);

        const x = W * 0.5 + (star.x * focal) / z;
        const y = H * 0.43 - (star.y * focal) / z;

        if (x < 0 || x > W || y < 0 || y > H) {
          continue;
        }

        ctx.globalAlpha = (1 - j / trail) * 0.85;

        ctx.fillText(j === 0 ? "*" : ".", x, y);
      }
    }

    ctx.globalAlpha = 1;
  }

  // ========================================
  // 3D ASCII HYPERSPACE TUNNEL
  // ========================================

  function drawPortal() {
    const opening = smoothstep(
      CONFIG.duration * 0.4,
      CONFIG.duration * 0.65,
      time,
    );

    if (opening <= 0) return;

    const cx = W * 0.5;
    const cy = H * 0.43;

    const tunnelColors = [
      "#e7f6ff",
      "#93d7ff",
      "#559dff",
      "#3765e8",
      "#784dff",
    ];

    const rings = 32;

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let ring = rings - 1; ring >= 0; ring--) {
      const z = 3 + ((((ring * 2.4 - time * 20) % 76.8) + 76.8) % 76.8);

      const radius = ((4.8 * focal) / z) * opening;

      if (radius > Math.max(W, H) * 1.5) {
        continue;
      }

      const count = Math.min(360, Math.max(35, Math.floor(radius * 1.6)));

      ctx.font = `bold ${clamp(95 / z, 4, 15)}px monospace`;

      for (let j = 0; j < count; j++) {
        const angle = (j / count) * Math.PI * 2 + time * 0.45 + z * 0.06;

        const ripple = 1 + 0.07 * Math.sin(angle * 6 + time * 4);

        const x = cx + Math.cos(angle) * radius * ripple;

        const y = cy + Math.sin(angle) * radius * ripple;

        ctx.fillStyle = tunnelColors[(j + ring) % tunnelColors.length];

        ctx.globalAlpha = opening * (0.3 + 0.4 * (1 - z / 80));

        ctx.fillText(j % 5 === 0 ? "+" : "*", x, y);
      }
    }

    // Bright ASCII portal core

    ctx.globalAlpha = opening * 0.9;
    ctx.fillStyle = "#d9f4ff";
    ctx.font = "bold 14px monospace";

    for (let i = 0; i < 70; i++) {
      const angle = i * 2.39996 + time;
      const r = Math.sqrt(i / 70) * 22 * opening;

      ctx.fillText(
        i % 3 === 0 ? "+" : "*",
        cx + Math.cos(angle) * r,
        cy + Math.sin(angle) * r,
      );
    }

    ctx.globalAlpha = 1;
  }

  // ========================================
  // MAGICAL GOLDEN TRAIL
  // ========================================

  function drawMagicTrail() {
    const strength = smoothstep(
      CONFIG.duration * 0.3,
      CONFIG.duration * 0.65,
      time,
    );

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let i = 0; i < 150; i++) {
      const t = i / 150;
      const angle = i * 2.39996 + time * 3;

      const spread = 0.2 + t * 1.2;

      const x = Math.cos(angle) * spread;

      const y = flightY - 0.8 + Math.sin(angle) * spread;

      const z = flightZ - 2 - t * 4;

      if (z < 0.3) continue;

      const sx = W * 0.5 + (x * focal) / z;
      const sy = H * 0.43 - (y * focal) / z;

      ctx.globalAlpha = strength * flightOpacity * (1 - t) * 0.7;

      ctx.fillStyle = i % 3 === 0 ? "#fff3c2" : "#eabf64";

      ctx.font = `${clamp(65 / z, 3, 10)}px monospace`;

      ctx.fillText(i % 4 === 0 ? "+" : ".", sx, sy);
    }

    ctx.globalAlpha = 1;
  }

  // ========================================
  // CINEMATIC FLIGHT ANIMATION
  // ========================================

  function updateFlight() {
    const p = clamp(time / CONFIG.duration, 0, 1);

    // Slowly rise from below the screen.

    const entrance = smoothstep(0, 0.2, p);

    // Fly forward through the portal.

    const departure = smoothstep(0.45, 1, p);

    flightZ = 7.5 + 190 * Math.pow(departure, 3);

    flightY =
      lerp(-7.5, -0.3, entrance) + Math.sin(time * 2) * 0.08 * (1 - departure);

    flightRoll = Math.sin(time * 1.5) * 0.045 * (1 - departure);

    // Fade away only near the end.

    flightOpacity = smoothstep(0, 0.08, p) * (1 - smoothstep(0.8, 0.99, p));

    rollCos = Math.cos(flightRoll);
    rollSin = Math.sin(flightRoll);
  }

  // ========================================
  // CANVAS RENDERING
  // ========================================

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    cw = W / CONFIG.cols;
    ch = H / CONFIG.rows;

    focal = Math.min(W * 0.85, H * 1.15);
  }

  function drawBackground() {
    ctx.fillStyle = "#02040d";
    ctx.fillRect(0, 0, W, H);

    drawStars();
    drawPortal();
    drawMagicTrail();
  }

  function drawAsciiModel() {
    for (const index of occupied) {
      depth[index] = Infinity;
    }

    occupied.length = 0;

    drawReindeer();
    drawModel(sleigh);

    ctx.globalAlpha = flightOpacity;

    for (const index of occupied) {
      ctx.drawImage(
        atlas,
        glyph[index] * 20,
        colors[index] * 20,
        20,
        20,
        (index % CONFIG.cols) * cw,
        Math.floor(index / CONFIG.cols) * ch,
        cw * 1.15,
        ch * 1.15,
      );
    }

    ctx.globalAlpha = 1;
  }

  function nextScene() {
    if (finished) return;

    finished = true;
    manager.goTo("forest");
  }

  // ========================================
  // SCENE MANAGER INTERFACE
  // ========================================

  return {
    init(m) {
      manager = m;

      time = 0;
      frameTime = 0;
      finished = false;

      palette.length = 0;
      colorMap.clear();
      occupied.length = 0;

      depth.fill(Infinity);

      root = document.createElement("div");

      root.style.cssText = `
        position: fixed;
        inset: 0;
        z-index: 99999;
        background: #02040d;
        overflow: hidden;
        font-family: monospace;
      `;

      canvas = document.createElement("canvas");

      canvas.style.cssText = `
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
      `;

      ctx = canvas.getContext("2d");

      caption = document.createElement("div");

      caption.style.cssText = `
        position: absolute;
        top: 5%;
        width: 100%;
        text-align: center;
        color: #ffe3a0;
        letter-spacing: 4px;
        font-size: clamp(12px, 2vw, 22px);
        pointer-events: none;
        text-shadow: 0 0 15px #eabf64;
      `;

      caption.textContent = "THE CHRISTMAS EXPRESS";

      progressBar = document.createElement("div");

      progressBar.style.cssText = `
        position: absolute;
        bottom: 0;
        left: 0;
        height: 3px;
        width: 0%;
        background: #efbd68;
      `;

      skipButton = document.createElement("button");
      skipButton.textContent = "SKIP >>";

      skipButton.style.cssText = `
        position: absolute;
        bottom: 20px;
        right: 20px;
        color: white;
        background: #10182c;
        border: 1px solid #a98b55;
        border-radius: 16px;
        padding: 8px 14px;
        cursor: pointer;
      `;

      skipButton.addEventListener("click", nextScene);

      root.append(canvas, caption, progressBar, skipButton);

      document.body.appendChild(root);

      // Generate all 3D models.

      sleigh = buildSleigh();
      reindeer = buildReindeer();

      legColor = colorId(C.brown, 0.9);
      hoofColor = colorId(C.darkBrown, 0.85);
      reinColor = colorId(C.gold, 0.95);

      makeAtlas();

      stars = Array.from({ length: CONFIG.stars }, () => createStar());

      resize();
      updateFlight();

      window.addEventListener("resize", resize);
    },

    update(dt) {
      if (finished) return;

      time += dt;
      frameTime += dt;

      const p = clamp(time / CONFIG.duration, 0, 1);

      updateFlight();

      const warp = smoothstep(0.4, 0.7, p);

      const speed = lerp(5, 100, warp);

      for (let i = 0; i < stars.length; i++) {
        stars[i].z -= speed * dt * stars[i].speed;

        if (stars[i].z < 0.5) {
          stars[i] = createStar(true);
        }
      }

      progressBar.style.width = `${p * 100}%`;

      if (p < 0.4) {
        caption.textContent = "THE CHRISTMAS EXPRESS";
      } else if (p < 0.8) {
        caption.textContent = "ENTERING HYPERSPACE";
      } else {
        caption.textContent = "THE ENCHANTED FOREST AWAITS";
      }

      if (p >= 1) {
        nextScene();
      }
    },

    render() {
      if (finished || frameTime < 1 / CONFIG.fps) return;

      frameTime %= 1 / CONFIG.fps;

      drawBackground();
      drawAsciiModel();

      // Fade the entire scene before switching.

      const fade = smoothstep(CONFIG.duration * 0.94, CONFIG.duration, time);

      if (fade > 0) {
        ctx.globalAlpha = fade;
        ctx.fillStyle = "#030712";
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
    },

    destroy() {
      window.removeEventListener("resize", resize);

      skipButton?.removeEventListener("click", nextScene);

      root?.remove();

      sleigh = [];
      reindeer = [];
      stars = [];

      occupied.length = 0;

      atlas = null;
      canvas = null;
      ctx = null;
      root = null;
      manager = null;
    },
  };
}
