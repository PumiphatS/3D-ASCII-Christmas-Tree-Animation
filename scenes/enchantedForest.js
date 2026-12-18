export function createForestScene() {
  const CONFIG = {
    cols: 320,
    rows: 180,
    duration: 29,
    walkSpeed: 2.0,
    fps: 30,
    viewDistance: 30,
    snowCount: 180,
    cameraHeight: 1.65,
  };

  const C = {
    snow: "#dce9f5",
    snowDark: "#9aafc5",
    ice: "#66859f",
    wood: "#795b43",
    bark: "#493b34",
    pine: "#294d43",
    pineLight: "#466b5a",
    gold: "#ffcc78",
    flame: "#fff0b4",
    red: "#b83b46",
    white: "#fff5e8",
    skin: "#e8b894",
    brown: "#96704e",
    black: "#252733",
    fairy: "#ffe4a0",
    wings: "#a5e5ff",
  };

  const RAMP = ".:-=+*#%@";
  const SIZE = CONFIG.cols * CONFIG.rows;

  const depth = new Float32Array(SIZE);
  const glyph = new Uint8Array(SIZE);
  const colors = new Uint16Array(SIZE);

  const palette = [];
  const colorMap = new Map();
  const occupied = [];

  let root, canvas, ctx, atlas, manager;
  let caption, progressBar, pauseButton, skipButton;

  let W, H, cw, ch, focal;
  let time = 0;
  let frameTime = 0;
  let finished = false;
  let paused = false;

  let cameraX = 0;
  let cameraY = CONFIG.cameraHeight;
  let cameraZ = 0;
  let yawCos = 1;
  let yawSin = 0;

  let seed = 2026;

  let objects = [];
  let creatures = [];
  let lights = [];
  let snowflakes = [];
  let stars = [];
  let fairies = [];

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const lerp = (a, b, t) => a + (b - a) * t;

  function random() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function smoothstep(a, b, value) {
    const t = clamp((value - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  // ==========================================
  // VECTOR MATHEMATICS
  // ==========================================

  function subtract(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }

  function cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
  }

  function normalize(v) {
    const length = Math.hypot(...v) || 1;
    return v.map((x) => x / length);
  }

  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  // ==========================================
  // COLOR AND LIGHTING
  // ==========================================

  function colorId(hex, light = 1, warmth = 0) {
    const n = parseInt(hex.slice(1), 16);

    const q = Math.round(clamp(light, 0.25, 1.4) * 6) / 6;

    const w = Math.round(clamp(warmth, 0, 1) * 4) / 4;

    const r = clamp(Math.round((n >> 16) * q + w * 55), 0, 255);

    const g = clamp(Math.round(((n >> 8) & 255) * q + w * 25), 0, 255);

    const b = clamp(Math.round((n & 255) * q - w * 12), 0, 255);

    const key = `rgb(${r},${g},${b})`;

    if (!colorMap.has(key)) {
      colorMap.set(key, palette.length);
      palette.push(key);
    }

    return colorMap.get(key);
  }

  const moonDirection = normalize([-0.5, 1, -0.4]);

  // ==========================================
  // TRIANGLE MESH ENGINE
  // ==========================================

  function triangle(mesh, a, b, c, color, emissive = false) {
    const normal = normalize(cross(subtract(b, a), subtract(c, a)));

    const light = emissive
      ? 1.3
      : 0.68 + Math.abs(dot(normal, moonDirection)) * 0.38;

    mesh.push({
      a,
      b,
      c,
      color,
      light,
      emissive,
      id: 0,
      g: Math.round(clamp(light * 7, 2, 8)),
    });
  }

  function quad(mesh, a, b, c, d, color, emissive = false) {
    triangle(mesh, a, b, c, color, emissive);
    triangle(mesh, a, c, d, color, emissive);
  }

  // ==========================================
  // SOLID 3D BOX
  // ==========================================

  function box(mesh, x, y, z, sx, sy, sz, color, emissive = false) {
    const a = [x - sx / 2, y - sy / 2, z - sz / 2];
    const b = [x + sx / 2, y - sy / 2, z - sz / 2];
    const c = [x + sx / 2, y + sy / 2, z - sz / 2];
    const d = [x - sx / 2, y + sy / 2, z - sz / 2];

    const e = [x - sx / 2, y - sy / 2, z + sz / 2];
    const f = [x + sx / 2, y - sy / 2, z + sz / 2];
    const g = [x + sx / 2, y + sy / 2, z + sz / 2];
    const h = [x - sx / 2, y + sy / 2, z + sz / 2];

    quad(mesh, a, b, c, d, color, emissive);
    quad(mesh, f, e, h, g, color, emissive);
    quad(mesh, e, a, d, h, color, emissive);
    quad(mesh, b, f, g, c, color, emissive);
    quad(mesh, d, c, g, h, color, emissive);
    quad(mesh, e, f, b, a, color, emissive);
  }

  // ==========================================
  // SOLID 3D ELLIPSOID
  // ==========================================

  function ellipsoid(
    mesh,
    x,
    y,
    z,
    rx,
    ry,
    rz,
    color,
    segments = 16,
    rings = 10,
    emissive = false,
  ) {
    function vertex(i, j) {
      const p = (i / rings) * Math.PI;
      const t = (j / segments) * Math.PI * 2;

      return [
        x + rx * Math.sin(p) * Math.cos(t),
        y + ry * Math.cos(p),
        z + rz * Math.sin(p) * Math.sin(t),
      ];
    }

    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < segments; j++) {
        quad(
          mesh,
          vertex(i, j),
          vertex(i, j + 1),
          vertex(i + 1, j + 1),
          vertex(i + 1, j),
          color,
          emissive,
        );
      }
    }
  }

  // ==========================================
  // SOLID 3D TUBES AND BRANCHES
  // ==========================================

  function tube(mesh, A, B, r1, r2, color, sides = 10, emissive = false) {
    const u = normalize(subtract(B, A));

    const reference = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];

    const v = normalize(cross(u, reference));
    const w = normalize(cross(u, v));

    function vertex(center, radius, i) {
      const t = (i / sides) * Math.PI * 2;

      return center.map(
        (value, k) =>
          value + radius * (v[k] * Math.cos(t) + w[k] * Math.sin(t)),
      );
    }

    for (let i = 0; i < sides; i++) {
      quad(
        mesh,
        vertex(A, r1, i),
        vertex(A, r1, i + 1),
        vertex(B, r2, i + 1),
        vertex(B, r2, i),
        color,
        emissive,
      );

      triangle(
        mesh,
        A,
        vertex(A, r1, i),
        vertex(A, r1, i + 1),
        color,
        emissive,
      );

      triangle(
        mesh,
        B,
        vertex(B, r2, i + 1),
        vertex(B, r2, i),
        color,
        emissive,
      );
    }
  }

  function curve(mesh, fn, radius, color, segments = 16, sides = 8) {
    for (let i = 0; i < segments; i++) {
      tube(
        mesh,
        fn(i / segments),
        fn((i + 1) / segments),
        radius,
        radius,
        color,
        sides,
      );
    }
  }

  // ==========================================
  // WORLD LAYOUT
  // ==========================================

  function pathX(z) {
    return Math.sin(z * 0.095) * 1.8;
  }

  function terrainY(x, z) {
    const d = Math.abs(x - pathX(z));

    return (
      (Math.sin(x * 0.5 + z * 0.13) * 0.22 + Math.cos(z * 0.27) * 0.16) *
      smoothstep(1.5, 5, d)
    );
  }

  function addObject(
    mesh,
    x = 0,
    y = 0,
    z = 0,
    scale = 1,
    radius = 4,
    rotation = 0,
  ) {
    const object = {
      mesh,
      x,
      y,
      z,
      scale,
      radius,
      rotation,
      baseY: y,
      baseX: x,
      baseZ: z,
    };

    objects.push(object);
    return object;
  }

  function addLight(x, y, z, radius = 4) {
    lights.push({ x, y, z, radius });
  }

  // ==========================================
  // SNOWY TERRAIN
  // ==========================================

  function buildTerrain() {
    const step = 1;

    for (let start = -6; start < 65; start += 6) {
      const mesh = [];

      // Generate snowy terrain.
      for (let z = start; z < start + 6; z += step) {
        if (z >= 28 && z < 38) continue;

        for (let x = -20; x < 20; x += step) {
          const d = Math.abs(x + 0.5 - pathX(z));

          const color =
            d < 1.65 ? "#a9bdce" : random() > 0.3 ? C.snow : "#c8d9e9";

          quad(
            mesh,
            [x, terrainY(x, z), z],
            [x + step, terrainY(x + step, z), z],
            [x + step, terrainY(x + step, z + step), z + step],
            [x, terrainY(x, z + step), z + step],
            color,
          );
        }
      }

      // PERFORMANCE OPTIMIZATION
      const centerZ = start + 3;

      // Convert world vertices into local coordinates.
      for (const triangle of mesh) {
        triangle.a = [triangle.a[0], triangle.a[1], triangle.a[2] - centerZ];

        triangle.b = [triangle.b[0], triangle.b[1], triangle.b[2] - centerZ];

        triangle.c = [triangle.c[0], triangle.c[1], triangle.c[2] - centerZ];
      }

      // Register terrain with a finite bounding radius.
      addObject(mesh, 0, 0, centerZ, 1, 21);
    }
  }

  // ==========================================
  // DETAILED SNOW-COVERED PINE
  // ==========================================

  function buildPine() {
    const mesh = [];

    tube(mesh, [0, 0, 0], [0, 5.4, 0], 0.23, 0.08, C.bark, 10);

    for (let tier = 0; tier < 7; tier++) {
      const y = 0.7 + tier * 0.64;
      const radius = 1.85 - tier * 0.23;
      const height = 1.65 - tier * 0.08;

      const count = 24;

      for (let j = 0; j < count; j++) {
        const a = (j / count) * Math.PI * 2;
        const b = ((j + 1) / count) * Math.PI * 2;

        const ra = radius * (1 + 0.13 * Math.sin(a * 7 + tier));

        const rb = radius * (1 + 0.13 * Math.sin(b * 7 + tier));

        const A = [
          Math.cos(a) * ra,
          y + Math.sin(a * 5) * 0.12,
          Math.sin(a) * ra,
        ];

        const B = [
          Math.cos(b) * rb,
          y + Math.sin(b * 5) * 0.12,
          Math.sin(b) * rb,
        ];

        const top = [0, y + height, 0];

        triangle(mesh, A, B, top, j % 3 === 0 ? C.pineLight : C.pine);

        triangle(mesh, B, A, [0, y - 0.12, 0], C.pine);

        // Snow resting above the foliage.
        const snowA = [A[0] * 0.82, A[1] + height * 0.18 + 0.045, A[2] * 0.82];

        const snowB = [B[0] * 0.82, B[1] + height * 0.18 + 0.045, B[2] * 0.82];

        if (j % 5 !== 0) {
          triangle(
            mesh,
            snowA,
            snowB,
            [0, y + height + 0.06, 0],
            j % 4 === 0 ? C.snowDark : C.snow,
          );
        }
      }
    }

    return mesh;
  }

  // ==========================================
  // LARGE FAIRY-TALE TREES
  // ==========================================

  function buildAncientTree(side) {
    const mesh = [];

    const trunk = [
      [0, 0, 0],
      [0.12 * side, 1.6, 0],
      [-0.1 * side, 3.3, 0.15],
      [0.3 * side, 5.1, 0.2],
      [0.8 * side, 7.1, 0.1],
    ];

    const radii = [0.65, 0.52, 0.39, 0.25, 0.09];

    for (let i = 0; i < trunk.length - 1; i++) {
      tube(mesh, trunk[i], trunk[i + 1], radii[i], radii[i + 1], C.bark, 14);
    }

    // Exposed roots.
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;

      tube(
        mesh,
        [0, 0.5, 0],
        [Math.cos(a) * 1.5, 0.05, Math.sin(a) * 1.5],
        0.25,
        0.045,
        C.bark,
      );
    }

    // Curved branches extending over the path.
    for (let branch = 0; branch < 5; branch++) {
      const y = 3.2 + branch * 0.7;

      const direction = branch < 3 ? side : -side;

      const length = 2.5 + random() * 2;

      const A = [0, y, 0];

      const B = [direction * length * 0.45, y + 0.65, (random() - 0.5) * 1.5];

      const D = [direction * length, y + 1.1, B[2] + (random() - 0.5) * 2];

      tube(mesh, A, B, 0.24, 0.13, C.bark, 12);
      tube(mesh, B, D, 0.13, 0.035, C.bark, 10);

      // Snow caps on branches.
      tube(
        mesh,
        [A[0], A[1] + 0.19, A[2]],
        [B[0], B[1] + 0.11, B[2]],
        0.14,
        0.09,
        C.snow,
        8,
      );

      tube(
        mesh,
        [B[0], B[1] + 0.11, B[2]],
        [D[0], D[1] + 0.03, D[2]],
        0.09,
        0.025,
        C.snow,
        8,
      );

      for (let twig = 0; twig < 3; twig++) {
        const t = 0.35 + twig * 0.22;

        const start = B.map((v, i) => lerp(v, D[i], t));

        const end = [
          start[0] + direction * (0.5 + random()),
          start[1] + 0.3 + random() * 0.8,
          start[2] + (random() - 0.5) * 2,
        ];

        tube(mesh, start, end, 0.045, 0.009, C.bark, 6);
      }
    }

    return mesh;
  }

  // ==========================================
  // GOLDEN LANTERNS
  // ==========================================

  function buildLantern(height = 1.8) {
    const mesh = [];

    tube(mesh, [0, 0, 0], [0, height, 0], 0.09, 0.065, C.wood);

    box(mesh, 0, height, 0, 0.34, 0.08, 0.34, C.gold);

    ellipsoid(
      mesh,
      0,
      height + 0.23,
      0,
      0.13,
      0.23,
      0.13,
      C.flame,
      12,
      8,
      true,
    );

    for (const x of [-0.16, 0.16]) {
      for (const z of [-0.16, 0.16]) {
        tube(
          mesh,
          [x, height, z],
          [x, height + 0.45, z],
          0.018,
          0.018,
          C.gold,
          6,
        );
      }
    }

    tube(
      mesh,
      [0, height + 0.45, 0],
      [0, height + 0.64, 0],
      0.24,
      0.04,
      C.wood,
      12,
    );

    ellipsoid(mesh, 0, height + 0.66, 0, 0.09, 0.07, 0.09, C.snow, 10, 6);

    return mesh;
  }

  // ==========================================
  // FROZEN RIVER
  // ==========================================

  function buildRiver() {
    const mesh = [];

    for (let z = 28; z < 38; z += 0.5) {
      for (let x = -20; x < 20; x += 1) {
        quad(
          mesh,
          [x, -0.35, z],
          [x + 1, -0.35, z],
          [x + 1, -0.35, z + 0.5],
          [x, -0.35, z + 0.5],
          random() > 0.8 ? "#a2b8cc" : C.ice,
        );
      }
    }

    // Irregular ice cracks.
    for (let i = 0; i < 35; i++) {
      const x = (random() - 0.5) * 38;
      const z = 28 + random() * 10;

      tube(
        mesh,
        [x, -0.33, z],
        [x + random() * 2, -0.33, z + random()],
        0.012,
        0.012,
        "#c6d9e8",
        4,
      );
    }

    addObject(mesh, 0, 0, 0, 1, Infinity);
  }

  // ==========================================
  // ORNATE WOODEN BRIDGE
  // ==========================================

  function bridgeY(z) {
    const t = clamp((z - 27) / 12, 0, 1);
    return Math.sin(t * Math.PI) * 0.42;
  }

  function buildBridge() {
    const mesh = [];

    for (let z = 27; z < 39; z += 0.28) {
      const x = pathX(z);
      const y = bridgeY(z);

      // Individual wooden floorboards.
      box(
        mesh,
        x,
        y - 0.08,
        z,
        3.4,
        0.16,
        0.27,
        random() > 0.5 ? "#856b55" : "#6e5645",
      );

      // Uneven snow on the bridge.
      for (const side of [-1, 1]) {
        box(
          mesh,
          x + side * 1.45,
          y + 0.018,
          z,
          0.43 + random() * 0.2,
          0.045,
          0.27,
          C.snow,
        );
      }
    }

    for (const side of [-1, 1]) {
      for (let z = 27; z < 39; z += 1.5) {
        const next = Math.min(z + 1.5, 39);

        const x1 = pathX(z) + side * 1.65;
        const x2 = pathX(next) + side * 1.65;

        const y1 = bridgeY(z);
        const y2 = bridgeY(next);

        // Vertical posts.
        box(mesh, x1, y1 + 0.6, z, 0.16, 1.2, 0.16, C.wood);

        // Upper railing.
        tube(
          mesh,
          [x1, y1 + 1.1, z],
          [x2, y2 + 1.1, next],
          0.085,
          0.085,
          C.wood,
        );

        // Snow accumulated along railing.
        tube(
          mesh,
          [x1, y1 + 1.19, z],
          [x2, y2 + 1.19, next],
          0.065,
          0.065,
          C.snow,
        );

        // Crossed wooden lattice.
        tube(
          mesh,
          [x1, y1 + 0.15, z],
          [x2, y2 + 1.05, next],
          0.045,
          0.045,
          C.wood,
          6,
        );

        tube(
          mesh,
          [x1, y1 + 1.05, z],
          [x2, y2 + 0.15, next],
          0.045,
          0.045,
          C.wood,
          6,
        );

        if (Math.round((z - 27) / 1.5) % 2 === 0) {
          const lamp = buildLantern(0.25);

          addObject(lamp, x1, y1 + 1.15, z, 0.8, 1);

          addLight(x1, y1 + 1.55, z, 3.5);
        }
      }
    }

    addObject(mesh, 0, 0, 0, 1, Infinity);
  }

  // ==========================================
  // DECORATIVE BRIDGE ARCH
  // ==========================================

  function buildArch() {
    const mesh = [];

    for (const side of [-1, 1]) {
      box(mesh, side * 1.85, 1.7, 0, 0.23, 3.4, 0.23, C.wood);

      ellipsoid(mesh, side * 1.85, 3.48, 0, 0.17, 0.17, 0.17, C.snow, 12, 8);
    }

    curve(
      mesh,
      (t) => {
        const a = t * Math.PI;

        return [Math.cos(a) * 1.85, 2.5 + Math.sin(a) * 1.2, 0];
      },
      0.09,
      C.wood,
      28,
    );

    curve(
      mesh,
      (t) => {
        const a = t * Math.PI;

        return [Math.cos(a) * 1.85, 2.64 + Math.sin(a) * 1.2, 0];
      },
      0.05,
      C.snow,
      28,
    );

    box(mesh, 0, 3.35, 0, 3.7, 0.12, 0.14, C.wood);

    for (let x = -1.6; x <= 1.6; x += 0.25) {
      const y = 2.5 + Math.sqrt(Math.max(0, 1 - (x / 1.85) ** 2)) * 1.2;

      if (y > 3.35) {
        tube(mesh, [x, 3.35, 0], [x, y, 0], 0.025, 0.025, C.gold, 6);
      }
    }

    // Hanging lights beneath the arch.
    for (let x = -1.4; x <= 1.4; x += 0.7) {
      tube(mesh, [x, 3.35, 0], [x, 3.12, 0], 0.012, 0.012, C.gold, 6);

      ellipsoid(mesh, x, 3.06, 0, 0.055, 0.09, 0.055, C.flame, 10, 6, true);
    }

    return mesh;
  }

  // ==========================================
  // MAGICAL WHITE DEER
  // ==========================================

  function buildDeer() {
    const mesh = [];

    ellipsoid(mesh, 0, 1.15, 0, 0.38, 0.45, 0.82, C.white, 20, 12);

    tube(mesh, [0, 1.3, 0.55], [0, 1.98, 0.8], 0.26, 0.17, C.white, 14);

    ellipsoid(mesh, 0, 2.02, 0.93, 0.22, 0.25, 0.34, C.white, 16, 10);

    ellipsoid(mesh, 0, 1.94, 1.19, 0.14, 0.13, 0.16, C.snowDark, 12, 8);

    for (const side of [-1, 1]) {
      ellipsoid(mesh, side * 0.22, 2.2, 0.87, 0.19, 0.07, 0.1, C.white, 12, 8);

      ellipsoid(
        mesh,
        side * 0.19,
        2.07,
        1.03,
        0.035,
        0.04,
        0.035,
        C.black,
        8,
        6,
      );

      // Glowing antlers.
      const A = [side * 0.12, 2.23, 0.86];
      const B = [side * 0.28, 2.65, 0.75];
      const D = [side * 0.43, 3.03, 0.65];

      tube(mesh, A, B, 0.045, 0.032, C.gold, 8, true);
      tube(mesh, B, D, 0.032, 0.014, C.gold, 8, true);

      tube(mesh, B, [side * 0.58, 2.88, 0.8], 0.025, 0.012, C.gold, 8, true);

      tube(
        mesh,
        [side * 0.35, 2.82, 0.7],
        [side * 0.22, 3.1, 0.9],
        0.02,
        0.01,
        C.gold,
        8,
        true,
      );

      // Four legs.
      for (const z of [-0.5, 0.48]) {
        tube(
          mesh,
          [side * 0.25, 1.0, z],
          [side * 0.23, 0.48, z - 0.08],
          0.11,
          0.065,
          C.white,
        );

        tube(
          mesh,
          [side * 0.23, 0.48, z - 0.08],
          [side * 0.23, 0.12, z],
          0.065,
          0.045,
          C.white,
        );

        box(mesh, side * 0.23, 0.08, z, 0.13, 0.13, 0.19, C.black);
      }
    }

    ellipsoid(mesh, 0, 1.32, -0.83, 0.13, 0.15, 0.2, C.white, 12, 8);

    return mesh;
  }

  // ==========================================
  // CHRISTMAS GNOME
  // ==========================================

  function buildGnome() {
    const mesh = [];

    ellipsoid(mesh, 0, 0.43, 0, 0.29, 0.37, 0.24, C.pineLight, 16, 10);

    ellipsoid(mesh, 0, 0.86, 0, 0.23, 0.25, 0.22, C.skin, 16, 10);

    // Long white beard.
    ellipsoid(mesh, 0, 0.63, -0.17, 0.24, 0.35, 0.14, C.white, 16, 10);

    // Round nose.
    ellipsoid(mesh, 0, 0.85, -0.25, 0.1, 0.08, 0.1, C.skin, 12, 8);

    // Tall curved red hat.
    tube(mesh, [0, 0.97, 0], [0.08, 1.4, 0.03], 0.29, 0.13, C.red, 16);

    tube(mesh, [0.08, 1.4, 0.03], [0.24, 1.62, 0.02], 0.13, 0.015, C.red, 12);

    ellipsoid(mesh, 0.24, 1.62, 0.02, 0.07, 0.07, 0.07, C.white, 10, 6);

    for (const side of [-1, 1]) {
      ellipsoid(
        mesh,
        side * 0.16,
        0.12,
        -0.07,
        0.14,
        0.12,
        0.22,
        C.black,
        12,
        8,
      );

      tube(
        mesh,
        [side * 0.23, 0.65, 0],
        [side * 0.39, 0.5, -0.1],
        0.1,
        0.075,
        C.pineLight,
      );

      ellipsoid(mesh, side * 0.39, 0.5, -0.1, 0.08, 0.08, 0.08, C.skin, 10, 6);
    }

    // Small magical lantern.
    ellipsoid(mesh, 0.42, 0.32, -0.12, 0.1, 0.15, 0.1, C.flame, 12, 8, true);

    return mesh;
  }

  // ==========================================
  // SNOW RABBIT
  // ==========================================

  function buildRabbit() {
    const mesh = [];

    ellipsoid(mesh, 0, 0.25, 0, 0.2, 0.24, 0.33, C.white, 16, 10);

    ellipsoid(mesh, 0, 0.39, -0.24, 0.17, 0.19, 0.17, C.white, 16, 10);

    for (const side of [-1, 1]) {
      ellipsoid(
        mesh,
        side * 0.09,
        0.68,
        -0.23,
        0.055,
        0.23,
        0.055,
        C.white,
        12,
        8,
      );

      ellipsoid(
        mesh,
        side * 0.09,
        0.68,
        -0.275,
        0.027,
        0.16,
        0.016,
        "#e5a9b8",
        10,
        6,
      );

      ellipsoid(
        mesh,
        side * 0.12,
        0.43,
        -0.34,
        0.028,
        0.03,
        0.025,
        C.black,
        8,
        6,
      );

      ellipsoid(mesh, side * 0.13, 0.08, 0.05, 0.12, 0.08, 0.2, C.white, 12, 8);
    }

    ellipsoid(mesh, 0, 0.24, 0.32, 0.11, 0.11, 0.11, C.white, 12, 8);

    return mesh;
  }

  // ==========================================
  // SNOWY OWL
  // ==========================================

  function buildOwl() {
    const mesh = [];

    ellipsoid(mesh, 0, 0.32, 0, 0.23, 0.32, 0.22, C.white, 16, 10);

    ellipsoid(mesh, 0, 0.64, -0.03, 0.24, 0.22, 0.22, C.white, 16, 10);

    for (const side of [-1, 1]) {
      ellipsoid(
        mesh,
        side * 0.1,
        0.66,
        -0.22,
        0.095,
        0.1,
        0.045,
        C.snowDark,
        12,
        8,
      );

      ellipsoid(
        mesh,
        side * 0.1,
        0.66,
        -0.26,
        0.055,
        0.06,
        0.025,
        C.gold,
        10,
        8,
      );

      ellipsoid(
        mesh,
        side * 0.1,
        0.66,
        -0.285,
        0.025,
        0.03,
        0.02,
        C.black,
        8,
        6,
      );

      ellipsoid(
        mesh,
        side * 0.19,
        0.32,
        0.02,
        0.09,
        0.26,
        0.19,
        C.snowDark,
        12,
        8,
      );
    }

    tube(mesh, [0, 0.6, -0.22], [0, 0.54, -0.33], 0.055, 0.008, C.gold, 8);

    return mesh;
  }

  // ==========================================
  // WOODLAND FAIRIES
  // ==========================================

  function buildFairy() {
    const mesh = [];

    ellipsoid(mesh, 0, 0.12, 0, 0.065, 0.13, 0.055, C.fairy, 12, 8, true);

    ellipsoid(mesh, 0, 0.28, 0, 0.065, 0.065, 0.065, C.skin, 12, 8, true);

    tube(mesh, [0, 0.12, 0], [0, -0.08, 0], 0.055, 0.12, C.gold, 12, true);

    return mesh;
  }

  function buildWing(side) {
    const mesh = [];

    ellipsoid(
      mesh,
      side * 0.15,
      0.23,
      0.04,
      0.15,
      0.24,
      0.025,
      C.wings,
      12,
      8,
      true,
    );

    ellipsoid(
      mesh,
      side * 0.11,
      0.02,
      0.04,
      0.11,
      0.15,
      0.025,
      "#d6b9ff",
      12,
      8,
      true,
    );

    return mesh;
  }

  // ==========================================
  // DISTANT CHRISTMAS VILLAGE
  // ==========================================

  function buildCottage() {
    const mesh = [];

    box(mesh, 0, 1.25, 0, 3.5, 2.5, 3, C.wood);

    for (const side of [-1, 1]) {
      quad(
        mesh,
        [0, 3.9, -1.8],
        [side * 2.05, 2.4, -1.8],
        [side * 2.05, 2.4, 1.8],
        [0, 3.9, 1.8],
        C.red,
      );

      quad(
        mesh,
        [0, 4.0, -1.85],
        [side * 2.1, 2.5, -1.85],
        [side * 2.1, 2.5, 1.85],
        [0, 4.0, 1.85],
        C.snow,
      );
    }

    triangle(
      mesh,
      [-1.75, 2.5, -1.5],
      [1.75, 2.5, -1.5],
      [0, 3.9, -1.5],
      C.wood,
    );

    box(mesh, 0, 0.8, -1.54, 0.8, 1.6, 0.1, C.bark);

    for (const side of [-1, 1]) {
      box(mesh, side * 1.1, 1.4, -1.55, 0.75, 0.8, 0.1, C.flame, true);

      box(mesh, side * 1.1, 1.4, -1.62, 0.055, 0.85, 0.05, C.wood);

      box(mesh, side * 1.1, 1.4, -1.62, 0.8, 0.055, 0.05, C.wood);
    }

    box(mesh, 0.9, 3.65, 0.6, 0.5, 1.1, 0.5, C.red);

    return mesh;
  }

  // ==========================================
  // GENERATE THE COMPLETE WORLD
  // ==========================================

  function buildWorld() {
    seed = 2026;

    objects = [];
    lights = [];
    creatures = [];
    fairies = [];

    buildTerrain();
    buildRiver();
    buildBridge();

    const pine = buildPine();

    // Dense background forest.
    for (let i = 0; i < 45; i++) {
      const z = 2 + random() * 59;

      if (z > 26 && z < 40) continue;

      const side = random() > 0.5 ? 1 : -1;

      const x = pathX(z) + side * (4.5 + random() * 14);

      addObject(
        pine,
        x,
        terrainY(x, z),
        z,
        0.8 + random() * 0.9,
        4.5,
        random() * Math.PI * 2,
      );
    }

    // Foreground pine trees.
    for (let z = 4; z < 52; z += 5) {
      if (z > 25 && z < 40) continue;

      for (const side of [-1, 1]) {
        const x = pathX(z) + side * 3.7;

        addObject(pine, x, terrainY(x, z), z, 0.9 + random() * 0.45, 4.5);
      }
    }

    // Overhanging fairy-tale trees.
    for (const z of [3, 11, 21, 26, 40, 46]) {
      for (const side of [-1, 1]) {
        const x = pathX(z) + side * 3.5;

        addObject(buildAncientTree(-side), x, terrainY(x, z), z, 1, 8);

        // Suspended golden lights.
        const hanging = [];

        for (let i = 0; i < 4; i++) {
          const lx = -side * (0.65 + i * 0.65);
          const ly = 4.0 + i * 0.22;
          const lz = (i % 2) * 0.35;

          tube(
            hanging,
            [lx, ly + 0.45, lz],
            [lx, ly, lz],
            0.009,
            0.009,
            C.gold,
            6,
          );

          ellipsoid(
            hanging,
            lx,
            ly,
            lz,
            0.045,
            0.09,
            0.045,
            C.flame,
            10,
            6,
            true,
          );

          addLight(x + lx, ly, z + lz, 2.6);
        }

        addObject(hanging, x, 0, z, 1, 6);
      }
    }

    // Snowbanks and rounded rocks.
    for (let i = 0; i < 35; i++) {
      const z = 1 + random() * 52;

      if (z > 27 && z < 39) continue;

      const side = random() > 0.5 ? 1 : -1;
      const x = pathX(z) + side * (2.1 + random() * 2.5);

      const mesh = [];
      const r = 0.3 + random() * 0.65;

      ellipsoid(
        mesh,
        0,
        0,
        0,
        r,
        r * 0.55,
        r * 0.8,
        random() > 0.3 ? C.snow : C.snowDark,
        12,
        8,
      );

      addObject(mesh, x, terrainY(x, z), z, 1, 1.5);
    }

    // Lantern-lined walking path.
    const lamp = buildLantern();

    for (let z = 4; z < 52; z += 5) {
      if (z > 25 && z < 40) continue;

      for (const side of [-1, 1]) {
        const x = pathX(z) + side * 2.15;
        const y = terrainY(x, z);

        addObject(lamp, x, y, z, 1, 3);
        addLight(x, y + 2.03, z, 4.5);
      }
    }

    // Ornate arch at the end of the bridge.
    addObject(buildArch(), pathX(38.5), bridgeY(38.5), 38.5, 1, 4);

    // Gnomes beside the path.
    const gnome = buildGnome();

    for (const [z, side] of [
      [9, -1],
      [17, 1],
      [43, -1],
    ]) {
      const x = pathX(z) + side * 2.8;

      const object = addObject(
        gnome,
        x,
        terrainY(x, z),
        z,
        1,
        1.8,
        -side * 0.35,
      );

      creatures.push({
        object,
        type: "gnome",
        phase: random() * 6,
      });

      addLight(x, 0.4, z, 1.8);
    }

    // Enchanted white stag.
    const deerX = pathX(23) + 3.2;

    const deer = addObject(
      buildDeer(),
      deerX,
      terrainY(deerX, 23),
      23,
      1,
      3.5,
      -1.2,
    );

    creatures.push({
      object: deer,
      type: "deer",
      phase: 0,
    });

    addLight(deerX, 2.8, 23, 3.5);

    // Snow rabbits.
    const rabbit = buildRabbit();

    for (const [z, side] of [
      [7, 1],
      [15, -1],
      [24, -1],
      [44, 1],
    ]) {
      const x = pathX(z) + side * 2.7;

      const object = addObject(rabbit, x, terrainY(x, z), z, 1, 1, side * 0.5);

      creatures.push({
        object,
        type: "rabbit",
        phase: random() * 6,
      });
    }

    // Owls resting in the branches.
    const owl = buildOwl();

    for (const z of [11, 21, 40]) {
      const object = addObject(owl, pathX(z) - 2.4, 4.1, z, 1, 1, 0.25);

      creatures.push({
        object,
        type: "owl",
        phase: random() * 6,
      });
    }

    // Flying fairies.
    const fairyMesh = buildFairy();
    const leftWing = buildWing(-1);
    const rightWing = buildWing(1);

    for (let i = 0; i < 14; i++) {
      const z = 4 + i * 3.1;
      const side = i % 2 === 0 ? -1 : 1;

      const x = pathX(z) + side * 2.3;
      const y = 1.4 + random() * 1.8;

      const body = addObject(fairyMesh, x, y, z, 1, 0.8);

      const left = addObject(leftWing, x, y, z, 1, 0.8);

      const right = addObject(rightWing, x, y, z, 1, 0.8);

      fairies.push({
        x,
        y,
        z,
        body,
        left,
        right,
        phase: random() * Math.PI * 2,
      });
    }

    // Distant village.
    const cottage = buildCottage();

    for (let i = 0; i < 6; i++) {
      const z = 53 + Math.floor(i / 2) * 5;
      const side = i % 2 === 0 ? -1 : 1;

      const x = pathX(z) + side * 4.8;

      addObject(cottage, x, 0, z, 1.1, 4);

      addLight(x, 1.5, z - 1.5, 4);
    }
  }

  // ==========================================
  // BAKE LOCAL LIGHTING INTO THE MESHES
  // ==========================================

  function bakeLighting() {
    for (const object of objects) {
      // Clone triangle records because models
      // can be shared by multiple objects.
      object.mesh = object.mesh.map((t) => {
        const x = object.x + ((t.a[0] + t.b[0] + t.c[0]) / 3) * object.scale;

        const y = object.y + ((t.a[1] + t.b[1] + t.c[1]) / 3) * object.scale;

        const z = object.z + ((t.a[2] + t.b[2] + t.c[2]) / 3) * object.scale;

        let warmth = 0;

        for (const light of lights) {
          const dx = x - light.x;
          const dz = z - light.z;

          if (Math.abs(dx) > light.radius || Math.abs(dz) > light.radius)
            continue;

          const distance = Math.hypot(dx, y - light.y, dz);

          warmth += Math.max(0, 1 - distance / light.radius) * 0.65;
        }

        warmth = clamp(warmth, 0, 1);

        const brightness = t.emissive ? 1.3 : t.light + warmth * 0.3;

        return {
          ...t,
          id: colorId(t.color, brightness, warmth),
        };
      });
    }
  }

  // ==========================================
  // CACHED ASCII CHARACTER ATLAS
  // ==========================================

  function makeAtlas() {
    atlas = document.createElement("canvas");

    atlas.width = RAMP.length * 16;
    atlas.height = palette.length * 16;

    const g = atlas.getContext("2d");

    g.font = "bold 16px monospace";
    g.textAlign = "center";
    g.textBaseline = "middle";

    palette.forEach((color, i) => {
      g.fillStyle = color;

      for (let j = 0; j < RAMP.length; j++) {
        g.fillText(RAMP[j], j * 16 + 8, i * 16 + 8);
      }
    });
  }

  // ==========================================
  // 3D CAMERA TRANSFORMATION
  // ==========================================

  function cameraSpace(x, y, z) {
    const dx = x - cameraX;
    const dz = z - cameraZ;

    return [dx * yawCos - dz * yawSin, y - cameraY, dx * yawSin + dz * yawCos];
  }

  function transformVertex(v, object, cos, sin) {
    const x = v[0] * object.scale;
    const y = v[1] * object.scale;
    const z = v[2] * object.scale;

    return cameraSpace(
      object.x + x * cos + z * sin,
      object.y + y,
      object.z - x * sin + z * cos,
    );
  }

  function screen(v) {
    return [
      CONFIG.cols * 0.5 + (v[0] * focal) / v[2] / cw,
      CONFIG.rows * 0.43 - (v[1] * focal) / v[2] / ch,
      1 / v[2],
    ];
  }

  // ==========================================
  // NEAR-PLANE CLIPPING
  // ==========================================

  function clipTriangle(a, b, c) {
    const near = 0.25;
    const input = [a, b, c];
    const output = [];

    for (let i = 0; i < input.length; i++) {
      const A = input[i];
      const B = input[(i + 1) % input.length];

      const insideA = A[2] >= near;
      const insideB = B[2] >= near;

      if (insideA) output.push(A);

      if (insideA !== insideB) {
        const t = (near - A[2]) / (B[2] - A[2]);

        output.push([lerp(A[0], B[0], t), lerp(A[1], B[1], t), near]);
      }
    }

    return output;
  }

  // ==========================================
  // SOLID ASCII TRIANGLE RASTERIZATION
  // ==========================================

  function edge(a, b, x, y) {
    return (x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0]);
  }

  function rasterize(a, b, c, color, character) {
    const area = edge(a, b, c[0], c[1]);

    if (Math.abs(area) < 0.00001) return;

    const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));

    const maxX = Math.min(
      CONFIG.cols - 1,
      Math.ceil(Math.max(a[0], b[0], c[0])),
    );

    const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));

    const maxY = Math.min(
      CONFIG.rows - 1,
      Math.ceil(Math.max(a[1], b[1], c[1])),
    );

    if (minX > maxX || minY > maxY) return;

    const invArea = 1 / area;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const py = y + 0.5;

        const u = edge(b, c, px, py) * invArea;
        const v = edge(c, a, px, py) * invArea;
        const w = 1 - u - v;

        if (u < 0 || v < 0 || w < 0) continue;

        const inverseZ = u * a[2] + v * b[2] + w * c[2];

        if (inverseZ <= 0) continue;

        const z = 1 / inverseZ;

        if (z > CONFIG.viewDistance) continue;

        const index = y * CONFIG.cols + x;

        if (z >= depth[index]) continue;

        if (depth[index] === Infinity) {
          occupied.push(index);
        }

        depth[index] = z;
        colors[index] = color;
        glyph[index] = character;
      }
    }
  }

  // ==========================================
  // DRAW 3D WORLD
  // ==========================================

  function drawObjects() {
    for (const object of objects) {
      const [x, y, z] = cameraSpace(object.x, object.y, object.z);

      const radius = object.radius * object.scale;

      if (z < -radius || z > CONFIG.viewDistance + radius) continue;

      if (Math.abs(x) > (Math.max(0, z) * W) / (2 * focal) + radius) continue;

      const cos = Math.cos(object.rotation);
      const sin = Math.sin(object.rotation);

      for (const t of object.mesh) {
        const a = transformVertex(t.a, object, cos, sin);
        const b = transformVertex(t.b, object, cos, sin);
        const c = transformVertex(t.c, object, cos, sin);

        if (a[2] < 0.25 && b[2] < 0.25 && c[2] < 0.25) continue;

        if (
          a[2] > CONFIG.viewDistance &&
          b[2] > CONFIG.viewDistance &&
          c[2] > CONFIG.viewDistance
        )
          continue;

        if (a[2] >= 0.25 && b[2] >= 0.25 && c[2] >= 0.25) {
          rasterize(screen(a), screen(b), screen(c), t.id, t.g);
        } else {
          const polygon = clipTriangle(a, b, c);

          for (let i = 1; i < polygon.length - 1; i++) {
            rasterize(
              screen(polygon[0]),
              screen(polygon[i]),
              screen(polygon[i + 1]),
              t.id,
              t.g,
            );
          }
        }
      }
    }
  }

  function drawAsciiWorld() {
    for (const index of occupied) {
      depth[index] = Infinity;
    }

    occupied.length = 0;

    drawObjects();

    for (const index of occupied) {
      const z = depth[index];

      // Atmospheric distance fog.
      ctx.globalAlpha = clamp(Math.exp(-z * 0.023), 0.2, 1);

      ctx.drawImage(
        atlas,
        glyph[index] * 16,
        colors[index] * 16,
        16,
        16,
        (index % CONFIG.cols) * cw,
        Math.floor(index / CONFIG.cols) * ch,
        cw * 1.3,
        ch * 1.25,
      );
    }

    ctx.globalAlpha = 1;
  }

  // ==========================================
  // NIGHT SKY
  // ==========================================

  function drawSky() {
    const gradient = ctx.createLinearGradient(0, 0, 0, H);

    gradient.addColorStop(0, "#101b30");
    gradient.addColorStop(0.43, "#43566b");
    gradient.addColorStop(1, "#172433");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const star of stars) {
      ctx.fillStyle = "#d9e8ff";
      ctx.font = `${star.size}px monospace`;

      ctx.globalAlpha = 0.4 + Math.sin(time * 0.8 + star.phase) * 0.2;

      ctx.fillText(star.char, star.x * W, star.y * H);
    }

    ctx.globalAlpha = 1;
  }

  // ==========================================
  // MAGICAL ASCII LIGHT HALOS
  // ==========================================

  function drawGlow(x, y, z, size, color, strength) {
    const p = cameraSpace(x, y, z);

    if (p[2] < 0.4 || p[2] > 35) return;

    const sx = W * 0.5 + (p[0] * focal) / p[2];
    const sy = H * 0.43 - (p[1] * focal) / p[2];

    if (sx < 0 || sx >= W || sy < 0 || sy >= H) return;

    const col = Math.floor(sx / cw);
    const row = Math.floor(sy / ch);

    if (depth[row * CONFIG.cols + col] < p[2] - 0.35) return;

    const radius = clamp((size * focal) / p[2], 3, 65);

    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `${clamp(radius * 0.22, 3, 10)}px monospace`;

    for (let i = 0; i < 48; i++) {
      const angle = i * 2.39996 + time * 0.1;
      const r = Math.sqrt(i / 48) * radius;

      ctx.globalAlpha = (1 - i / 48) * strength;

      ctx.fillText(
        i % 5 === 0 ? "+" : ".",
        sx + Math.cos(angle) * r,
        sy + Math.sin(angle) * r,
      );
    }

    ctx.globalAlpha = 1;
  }

  function drawLights() {
    for (const light of lights) {
      drawGlow(
        light.x,
        light.y,
        light.z,
        0.45,
        "#ffcf83",
        0.38 + Math.sin(time * 2) * 0.025,
      );
    }

    for (const fairy of fairies) {
      drawGlow(
        fairy.body.x,
        fairy.body.y + 0.15,
        fairy.body.z,
        0.35,
        "#ffe5a5",
        0.5,
      );
    }
  }

  // ==========================================
  // CREATURE ANIMATION
  // ==========================================

  function updateCreatures() {
    for (const creature of creatures) {
      const o = creature.object;
      const p = time + creature.phase;

      if (creature.type === "rabbit") {
        const hop = Math.max(0, Math.sin(p * 2.2));

        o.y = o.baseY + hop * 0.16;

        o.x = o.baseX + Math.sin(p * 0.65) * 0.35;

        o.z = o.baseZ + Math.sin(p * 0.5) * 0.2;
      }

      if (creature.type === "gnome") {
        o.y = o.baseY + Math.sin(p * 1.8) * 0.018;

        o.rotation = Math.sin(p * 0.65) * 0.18;
      }

      if (creature.type === "deer") {
        o.y = o.baseY + Math.sin(p * 1.2) * 0.012;

        o.rotation = -1.2 + Math.sin(p * 0.35) * 0.12;
      }

      if (creature.type === "owl") {
        o.rotation = Math.sin(p * 0.6) * 0.45;
      }
    }

    for (const fairy of fairies) {
      const p = time + fairy.phase;

      const x = fairy.x + Math.sin(p * 1.2) * 0.5;

      const y = fairy.y + Math.sin(p * 1.8) * 0.25;

      const z = fairy.z + Math.cos(p * 0.9) * 0.35;

      for (const o of [fairy.body, fairy.left, fairy.right]) {
        o.x = x;
        o.y = y;
        o.z = z;
      }

      const flap = Math.sin(p * 18) * 0.9;

      fairy.left.rotation = flap;
      fairy.right.rotation = -flap;
    }
  }

  // ==========================================
  // GENTLE 3D SNOWFALL
  // ==========================================

  function createSnowflake() {
    return {
      x: cameraX + (random() - 0.5) * 24,
      y: random() * 9,
      z: cameraZ + random() * 28 + 0.5,
      speed: 0.25 + random() * 0.5,
      phase: random() * Math.PI * 2,
    };
  }

  function updateSnow(dt) {
    for (let i = 0; i < snowflakes.length; i++) {
      const snow = snowflakes[i];

      snow.y -= snow.speed * dt;

      snow.x += Math.sin(time * 0.7 + snow.phase) * dt * 0.08;

      if (snow.y < 0 || snow.z < cameraZ - 1) {
        snowflakes[i] = createSnowflake();
        snowflakes[i].y = 7 + random() * 2;
      }
    }
  }

  function drawSnow() {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#edf6ff";

    for (const snow of snowflakes) {
      const [x, y, z] = cameraSpace(snow.x, snow.y, snow.z);

      if (z < 0.5 || z > 30) continue;

      const sx = W * 0.5 + (x * focal) / z;
      const sy = H * 0.43 - (y * focal) / z;

      if (sx < 0 || sx >= W || sy < 0 || sy >= H) continue;

      const col = Math.floor(sx / cw);
      const row = Math.floor(sy / ch);

      if (z > depth[row * CONFIG.cols + col]) continue;

      ctx.font = `${clamp(25 / z, 3, 10)}px monospace`;

      ctx.globalAlpha = clamp(1 - z / 40, 0.2, 0.85);

      ctx.fillText(z < 5 ? "*" : ".", sx, sy);
    }

    ctx.globalAlpha = 1;
  }

  // ==========================================
  // NATURAL HUMAN WALKING CAMERA
  // ==========================================

  function updateCamera() {
    cameraZ = 1 + time * CONFIG.walkSpeed;

    cameraX = pathX(cameraZ);

    const lookAhead = 5;

    const yaw = Math.atan2(pathX(cameraZ + lookAhead) - cameraX, lookAhead);

    // Relaxed walking head movement.
    const cycle = time * Math.PI * 2 * 0.85;

    cameraX += Math.sin(cycle) * 0.018;

    cameraY = CONFIG.cameraHeight + Math.sin(cycle * 2) * 0.012;

    if (cameraZ >= 27 && cameraZ <= 39) {
      cameraY += bridgeY(cameraZ);
    }

    yawCos = Math.cos(yaw);
    yawSin = Math.sin(yaw);
  }

  // ==========================================
  // CANVAS AND SCENE MANAGEMENT
  // ==========================================

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    cw = W / CONFIG.cols;
    ch = H / CONFIG.rows;

    focal = Math.min(W * 0.8, H * 0.92);
  }

  function nextScene() {
    if (finished) return;

    finished = true;
    manager.goTo("village");
  }

  function togglePause() {
    paused = !paused;

    pauseButton.textContent = paused ? "RESUME WALK" : "PAUSE WALK";
  }

  function makeButton(text, right) {
    const button = document.createElement("button");

    button.textContent = text;

    button.style.cssText = `
      position:absolute;
      bottom:24px;
      right:${right}px;
      background:#101b2cdd;
      color:#ffe4b0;
      border:1px solid #b49b70;
      border-radius:20px;
      padding:9px 16px;
      font-family:monospace;
      cursor:pointer;
    `;

    return button;
  }

  return {
    init(m) {
      manager = m;

      time = 0;
      frameTime = 0;
      finished = false;
      paused = false;

      palette.length = 0;
      colorMap.clear();
      occupied.length = 0;

      depth.fill(Infinity);

      root = document.createElement("div");

      root.style.cssText = `
        position:fixed;
        inset:0;
        z-index:99999;
        background:#101b30;
        overflow:hidden;
        font-family:monospace;
      `;

      canvas = document.createElement("canvas");

      canvas.style.cssText = `
        position:absolute;
        inset:0;
        width:100%;
        height:100%;
      `;

      ctx = canvas.getContext("2d");

      caption = document.createElement("div");

      caption.style.cssText = `
        position:absolute;
        top:5%;
        width:100%;
        text-align:center;
        color:#ffe6b8;
        font-size:clamp(12px,2vw,22px);
        letter-spacing:4px;
        pointer-events:none;
        text-shadow:0 0 15px #eabf64;
      `;

      caption.textContent = "THE FAIRY TALE FOREST";

      progressBar = document.createElement("div");

      progressBar.style.cssText = `
        position:absolute;
        bottom:0;
        left:0;
        height:3px;
        width:0%;
        background:#e9c578;
      `;

      skipButton = makeButton("SKIP >>", 20);
      pauseButton = makeButton("PAUSE WALK", 115);

      skipButton.addEventListener("click", nextScene);

      pauseButton.addEventListener("click", togglePause);

      root.append(canvas, caption, progressBar, pauseButton, skipButton);

      document.body.appendChild(root);

      console.log("Building fairy tale forest...");

      buildWorld();

      console.log("Baking forest lighting...");

      bakeLighting();
      makeAtlas();

      resize();
      updateCamera();

      snowflakes = Array.from({ length: CONFIG.snowCount }, () =>
        createSnowflake(),
      );

      stars = Array.from({ length: 140 }, () => ({
        x: random(),
        y: random() * 0.43,
        size: 3 + random() * 4,
        phase: random() * 6,
        char: random() > 0.8 ? "*" : ".",
      }));

      window.addEventListener("resize", resize);

      console.log("Fairy tale forest ready.");
      console.log("World objects:", objects.length);
      console.log(
        "Triangles:",
        objects.reduce((sum, o) => sum + o.mesh.length, 0),
      );
    },

    update(dt) {
      if (finished) return;

      frameTime += dt;

      if (paused) return;

      time += dt;

      updateCamera();
      updateCreatures();
      updateSnow(dt);

      const p = clamp(time / CONFIG.duration, 0, 1);

      progressBar.style.width = `${p * 100}%`;

      if (time < 7) {
        caption.textContent = "THE FAIRY TALE FOREST";
      } else if (time < 19) {
        caption.textContent = "A LITTLE CHRISTMAS MAGIC";
      } else if (time < 27) {
        caption.textContent = "THE ENCHANTED WOODLAND";
      } else if (time < 39) {
        caption.textContent = "THE BRIDGE OF WISHES";
      } else if (time < 45) {
        caption.textContent = "FOLLOW THE GOLDEN LIGHTS";
      } else {
        caption.textContent = "CHRISTMAS VILLAGE";
      }

      if (time >= CONFIG.duration) {
        nextScene();
      }
    },

    render() {
      if (finished || frameTime < 1 / CONFIG.fps) return;

      frameTime %= 1 / CONFIG.fps;

      drawSky();
      drawAsciiWorld();
      drawLights();
      drawSnow();

      const fadeIn = 1 - smoothstep(0, 1.5, time);

      const fadeOut = smoothstep(CONFIG.duration - 1.5, CONFIG.duration, time);

      const fade = Math.max(fadeIn, fadeOut);

      if (fade > 0) {
        ctx.globalAlpha = fade;
        ctx.fillStyle = "#101b30";
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
    },

    destroy() {
      window.removeEventListener("resize", resize);

      skipButton?.removeEventListener("click", nextScene);

      pauseButton?.removeEventListener("click", togglePause);

      root?.remove();

      objects = [];
      creatures = [];
      lights = [];
      fairies = [];
      snowflakes = [];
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
