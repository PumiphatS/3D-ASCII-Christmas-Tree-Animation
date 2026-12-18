export function createVillageScene() {
  const CONFIG = {
    cols: 320,
    rows: 180,
    duration: 30,
    walkSpeed: 1.6,
    fps: 30,
    viewDistance: 30,
    snowCount: 180,
    cameraHeight: 1.65,
  };

  const C = {
    snow: "#e1ebf5",
    snowDark: "#9aafc5",

    wood: "#a66b38",
    bark: "#573019",

    pine: "#20583b",
    pineLight: "#397b48",

    gold: "#ffc34d",
    flame: "#fff1b5",

    red: "#d32f38",
    white: "#fff5e8",

    skin: "#e8b894",
    brown: "#96704e",
    black: "#252733",

    stone: "#9b9388",
    copper: "#b57836",
    roof: "#344353",
    amber: "#ff9e32",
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
  let seed = 2026;

  let objects = [];
  let creatures = [];
  let lights = [];
  let snowflakes = [];
  let stars = [];
  let gates = [];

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
  // 3D TRIANGLE MESH ENGINE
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

  function ellipsoid(
    mesh,
    x,
    y,
    z,
    rx,
    ry,
    rz,
    color,
    segments = 12,
    rings = 8,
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

  function tube(mesh, A, B, r1, r2, color, sides = 8, emissive = false) {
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
      const a = vertex(A, r1, i);
      const b = vertex(A, r1, i + 1);
      const c = vertex(B, r2, i + 1);
      const d = vertex(B, r2, i);

      quad(mesh, a, b, c, d, color, emissive);
      triangle(mesh, A, a, b, color, emissive);
      triangle(mesh, B, c, d, color, emissive);
    }
  }

  function curve(mesh, fn, radius, color, segments = 16, sides = 6) {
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
  // WORLD OBJECT MANAGEMENT
  // ==========================================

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
      baseX: x,
      baseY: y,
      baseZ: z,
      baseRotation: rotation,
    };

    objects.push(object);
    return object;
  }

  function addLight(x, y, z, radius = 4) {
    lights.push({ x, y, z, radius });
  }

  // ==========================================
  // SNOWY COBBLESTONE TERRAIN
  // ==========================================

  function buildTerrain() {
    const step = 0.4;

    for (let z = -5; z < 55; z += 4) {
      for (let x = -12; x < 12; x += 4) {
        const mesh = [];

        for (let i = 0; i < 10; i++) {
          for (let j = 0; j < 10; j++) {
            const px = i * step;
            const pz = j * step;

            const worldX = x + px;
            const road = Math.abs(worldX) < 3.4;

            let color;

            if (road) {
              const stoneColors = [
                "#666b70",
                "#777d83",
                "#8a8b89",
                "#555e68",
                "#96918a",
              ];

              color = stoneColors[Math.floor(random() * stoneColors.length)];

              // Simulated warm reflections near stalls.
              const reflection = Math.abs(worldX) > 1.1 && random() > 0.7;

              if (reflection) {
                color = ["#9c7950", "#b38a54", "#c29a60", "#8b7356"][
                  Math.floor(random() * 4)
                ];
              }
            } else {
              color = random() > 0.3 ? C.snow : C.snowDark;
            }

            const gap = road ? 0.012 : 0;

            quad(
              mesh,
              [px + gap, 0, pz + gap],
              [px + step - gap, 0, pz + gap],
              [px + step - gap, 0, pz + step - gap],
              [px + gap, 0, pz + step - gap],
              color,
            );
          }
        }

        addObject(mesh, x, 0, z, 1, 6);
      }
    }
  }

  // ==========================================
  // GOLDEN STREET LANTERN
  // ==========================================

  function buildLantern(height = 1.8) {
    const mesh = [];

    tube(mesh, [0, 0, 0], [0, height, 0], 0.09, 0.065, C.bark);

    box(mesh, 0, height, 0, 0.35, 0.08, 0.35, C.gold);

    ellipsoid(
      mesh,
      0,
      height + 0.23,
      0,
      0.13,
      0.23,
      0.13,
      C.flame,
      10,
      6,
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
          5,
        );
      }
    }

    tube(
      mesh,
      [0, height + 0.45, 0],
      [0, height + 0.65, 0],
      0.24,
      0.04,
      C.bark,
      10,
    );

    ellipsoid(mesh, 0, height + 0.67, 0, 0.09, 0.07, 0.09, C.snow, 8, 5);

    return mesh;
  }

  // ==========================================
  // TRADITIONAL EUROPEAN COTTAGE
  // ==========================================

  function buildCottage(wallColor, floors = 3, width = 3.8, depth = 3.6) {
    const mesh = [];

    const floorHeight = 1.65;
    const height = floors * floorHeight;
    const roofHeight = 2.1;
    const front = -depth / 2;

    const timber = "#61351f";
    const roofColor = "#394452";

    // ========================================
    // MAIN BUILDING STRUCTURE
    // ========================================

    box(mesh, 0, height / 2, 0, width, height, depth, wallColor);

    box(mesh, 0, 0.2, 0, width + 0.12, 0.4, depth + 0.12, C.stone);

    // ========================================
    // MULTI-STORY TIMBER FRAME
    // ========================================

    for (let floor = 0; floor <= floors; floor++) {
      const y = floor * floorHeight;

      box(mesh, 0, y, front - 0.06, width + 0.1, 0.13, 0.15, timber);

      // Projecting floor ledges.
      if (floor > 0) {
        box(mesh, 0, y + 0.05, front - 0.13, width + 0.2, 0.08, 0.24, timber);
      }
    }

    for (const x of [
      -width / 2 + 0.06,
      -width / 6,
      width / 6,
      width / 2 - 0.06,
    ]) {
      box(mesh, x, height / 2, front - 0.07, 0.12, height, 0.14, timber);
    }

    // Decorative diagonal cross beams.
    for (let floor = 1; floor < floors; floor++) {
      const y = floor * floorHeight;

      for (const side of [-1, 1]) {
        const a = (side * width) / 2;
        const b = (side * width) / 6;

        tube(
          mesh,
          [a, y + 0.1, front - 0.09],
          [b, y + 0.58, front - 0.09],
          0.045,
          0.045,
          timber,
          4,
        );

        tube(
          mesh,
          [b, y + 0.1, front - 0.09],
          [a, y + 0.58, front - 0.09],
          0.045,
          0.045,
          timber,
          4,
        );
      }
    }

    // ========================================
    // GLOWING MULTI-STORY WINDOWS
    // ========================================

    for (let floor = 0; floor < floors; floor++) {
      const y = floor * floorHeight + 1.05;

      for (const x of [-width / 3, 0, width / 3]) {
        // Reserve the ground-floor center for door.
        if (floor === 0 && x === 0) continue;

        const windowWidth = width * 0.21;

        // Outer wooden frame.
        box(mesh, x, y, front - 0.09, windowWidth + 0.12, 0.91, 0.16, timber);

        // Illuminated glass.
        box(
          mesh,
          x,
          y,
          front - 0.19,
          windowWidth,
          0.76,
          0.06,
          floor % 2 ? "#ffd477" : "#ffbd56",
          true,
        );

        // Window dividers.
        for (const dx of [-0.16, 0.16]) {
          box(mesh, x + dx, y, front - 0.24, 0.035, 0.78, 0.04, timber);
        }

        box(mesh, x, y + 0.12, front - 0.24, windowWidth, 0.045, 0.04, timber);

        // Window sill.
        box(
          mesh,
          x,
          y - 0.45,
          front - 0.22,
          windowWidth + 0.2,
          0.12,
          0.32,
          C.wood,
        );

        box(
          mesh,
          x,
          y - 0.37,
          front - 0.22,
          windowWidth + 0.18,
          0.045,
          0.28,
          C.snow,
        );

        // Decorative shutters.
        for (const side of [-1, 1]) {
          box(
            mesh,
            x + side * (windowWidth / 2 + 0.11),
            y,
            front - 0.13,
            0.15,
            0.85,
            0.08,
            "#496049",
          );
        }
      }
    }

    // ========================================
    // MAIN ENTRANCE
    // ========================================

    box(mesh, 0, 0.8, front - 0.12, 0.9, 1.6, 0.18, timber);

    box(mesh, 0, 1.15, front - 0.23, 0.58, 0.48, 0.05, C.flame, true);

    box(mesh, 0, 1.15, front - 0.27, 0.04, 0.48, 0.04, timber);

    box(mesh, 0, 0.08, front - 0.35, 1.1, 0.16, 0.5, C.stone);

    // ========================================
    // STEEP GERMAN GABLED ROOF
    // ========================================

    for (const side of [-1, 1]) {
      const edgeX = side * (width / 2 + 0.25);

      quad(
        mesh,
        [0, height + roofHeight, -depth / 2 - 0.3],
        [edgeX, height, -depth / 2 - 0.3],
        [edgeX, height, depth / 2 + 0.3],
        [0, height + roofHeight, depth / 2 + 0.3],
        roofColor,
      );

      // Thin layer of roof snow.
      quad(
        mesh,
        [0, height + roofHeight + 0.08, -depth / 2 - 0.33],
        [edgeX, height + 0.08, -depth / 2 - 0.33],
        [edgeX, height + 0.08, depth / 2 + 0.33],
        [0, height + roofHeight + 0.08, depth / 2 + 0.33],
        C.snow,
      );

      // Gable timber beams.
      tube(
        mesh,
        [(side * width) / 2, height, front - 0.09],
        [0, height + roofHeight, front - 0.09],
        0.075,
        0.075,
        timber,
        4,
      );
    }

    triangle(
      mesh,
      [-width / 2, height, front],
      [width / 2, height, front],
      [0, height + roofHeight, front],
      wallColor,
    );

    triangle(
      mesh,
      [-width / 2, height, -front],
      [width / 2, height, -front],
      [0, height + roofHeight, -front],
      wallColor,
    );

    box(
      mesh,
      0,
      height + roofHeight / 2,
      front - 0.08,
      0.12,
      roofHeight,
      0.12,
      timber,
    );

    // Attic windows.
    for (const x of [-0.55, 0.55]) {
      box(mesh, x, height + 0.55, front - 0.1, 0.46, 0.68, 0.12, timber);

      box(
        mesh,
        x,
        height + 0.55,
        front - 0.18,
        0.34,
        0.54,
        0.05,
        C.flame,
        true,
      );
    }

    // ========================================
    // CHRISTMAS GARLANDS
    // ========================================

    for (let floor = 1; floor < floors; floor++) {
      const y = floor * floorHeight + 0.12;

      curve(
        mesh,
        (t) => [
          -width / 2 + width * t,
          y - 0.16 * Math.sin(Math.PI * t),
          front - 0.24,
        ],
        0.085,
        C.pine,
        12,
        5,
      );

      for (let i = 0; i <= 16; i++) {
        const t = i / 16;

        box(
          mesh,
          -width / 2 + width * t,
          y - 0.16 * Math.sin(Math.PI * t),
          front - 0.33,
          0.055,
          0.07,
          0.055,
          i % 5 === 0 ? C.red : C.flame,
          true,
        );
      }
    }

    // Christmas wreath above entrance.
    curve(
      mesh,
      (t) => [
        0.28 * Math.cos(t * Math.PI * 2),
        1.9 + 0.28 * Math.sin(t * Math.PI * 2),
        front - 0.25,
      ],
      0.085,
      C.pine,
      16,
      5,
    );

    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;

      box(
        mesh,
        0.28 * Math.cos(a),
        1.9 + 0.28 * Math.sin(a),
        front - 0.34,
        0.075,
        0.075,
        0.075,
        i % 2 ? C.red : C.gold,
      );
    }

    // Chimney.
    box(mesh, width * 0.27, height + 1.7, 0.65, 0.55, 1.6, 0.55, "#9c5941");

    box(mesh, width * 0.27, height + 2.55, 0.65, 0.7, 0.15, 0.7, C.snow);

    return mesh;
  }

  // ==========================================
  // WRAPPED CHRISTMAS PRESENT
  // ==========================================

  function gift(mesh, x, y, z, size, color) {
    box(mesh, x, y, z, size, size, size, color);

    box(mesh, x, y, z - size / 2 - 0.012, size * 0.18, size, 0.025, C.gold);

    box(mesh, x, y + size / 2 + 0.012, z, size * 0.18, 0.025, size, C.gold);

    box(mesh, x, y + size / 2 + 0.014, z, size, 0.025, size * 0.18, C.gold);

    for (const side of [-1, 1]) {
      ellipsoid(
        mesh,
        x + side * size * 0.18,
        y + size * 0.58,
        z,
        size * 0.2,
        size * 0.1,
        size * 0.1,
        C.gold,
        8,
        5,
      );
    }
  }

  // ==========================================
  // CHRISTMAS MARKET STALL
  // ==========================================

  function buildMarketStall(awningColor) {
    const mesh = [];

    const width = 3.2;
    const depth = 2.2;
    const front = -depth / 2;

    // ========================================
    // WOODEN HUT STRUCTURE
    // ========================================

    box(mesh, 0, 0.1, 0, width, 0.2, depth, C.wood);

    box(mesh, 0, 1.35, depth / 2, width, 2.7, 0.12, C.wood);

    for (const side of [-1, 1]) {
      box(mesh, (side * width) / 2, 1.35, 0, 0.12, 2.7, depth, C.wood);

      box(mesh, (side * width) / 2, 1.5, front, 0.15, 3, 0.15, C.bark);
    }

    // Front counter.
    box(mesh, 0, 0.55, front, width, 1.1, 0.18, C.wood);

    box(mesh, 0, 1.15, front, width + 0.2, 0.14, 0.6, C.bark);

    // Vertical wooden panels.
    for (let x = -1.5; x <= 1.5; x += 0.25) {
      box(mesh, x, 0.55, front - 0.105, 0.025, 1.05, 0.035, C.bark);
    }

    // ========================================
    // PITCHED WOODEN ROOF
    // ========================================

    for (const side of [-1, 1]) {
      quad(
        mesh,
        [0, 3.65, -1.45],
        [side * 1.85, 2.7, -1.45],
        [side * 1.85, 2.7, 1.4],
        [0, 3.65, 1.4],
        "#77462c",
      );

      quad(
        mesh,
        [0, 3.71, -1.48],
        [side * 1.88, 2.76, -1.48],
        [side * 1.88, 2.76, 1.43],
        [0, 3.71, 1.43],
        C.snow,
      );
    }

    triangle(
      mesh,
      [-1.7, 2.7, front],
      [1.7, 2.7, front],
      [0, 3.65, front],
      C.wood,
    );

    // ========================================
    // SHELVES AND MERCHANDISE
    // ========================================

    for (const y of [1.35, 1.85, 2.35]) {
      box(mesh, 0, y, 0.7, 2.95, 0.09, 0.5, C.bark);

      for (let i = 0; i < 7; i++) {
        const x = -1.2 + i * 0.4;

        box(
          mesh,
          x,
          y + 0.17,
          0.62,
          0.24,
          0.3,
          0.25,
          [C.red, C.gold, C.pineLight, "#b76a42", "#e2d4ad"][i % 5],
        );

        box(mesh, x, y + 0.17, 0.475, 0.16, 0.1, 0.02, C.white);
      }
    }

    // Warm interior strip lighting.
    for (const y of [1.75, 2.25, 2.65]) {
      box(mesh, 0, y, 0.4, 2.9, 0.045, 0.045, C.flame, true);
    }

    // Presents displayed on the counter.
    for (let i = 0; i < 5; i++) {
      gift(
        mesh,
        -1.2 + i * 0.6,
        1.39,
        front,
        0.32,
        [C.red, C.pineLight, C.gold, "#526ca0"][i % 4],
      );
    }

    // ========================================
    // DENSE ROOF GARLANDS
    // ========================================

    for (const side of [-1, 1]) {
      const start = [0, 3.65, -1.5];
      const end = [side * 1.85, 2.7, -1.5];

      tube(mesh, start, end, 0.15, 0.15, C.pine, 8);

      for (let i = 0; i <= 16; i++) {
        const t = i / 16;

        const x = side * 1.85 * t;
        const y = 3.65 - 0.95 * t;

        // Small fir foliage clusters.
        ellipsoid(
          mesh,
          x,
          y,
          -1.5,
          0.15,
          0.14,
          0.13,
          i % 2 ? C.pine : C.pineLight,
          6,
          4,
        );

        // Golden fairy lights.
        box(mesh, x, y - 0.06, -1.65, 0.055, 0.065, 0.055, C.flame, true);

        if (i % 4 === 0) {
          ellipsoid(mesh, x, y - 0.14, -1.65, 0.085, 0.085, 0.085, C.red, 8, 5);
        }
      }
    }

    // ========================================
    // HANGING CHRISTMAS STARS
    // ========================================

    for (const x of [-1.1, 0, 1.1]) {
      const y = 2.35;

      tube(
        mesh,
        [x, 2.8, front - 0.2],
        [x, y + 0.3, front - 0.2],
        0.012,
        0.012,
        C.gold,
        4,
      );

      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5;
        const b = ((i + 1) * Math.PI) / 5;

        const r1 = i % 2 === 0 ? 0.28 : 0.11;
        const r2 = i % 2 === 0 ? 0.11 : 0.28;

        triangle(
          mesh,
          [x, y, front - 0.22],
          [x + Math.sin(a) * r1, y + Math.cos(a) * r1, front - 0.3],
          [x + Math.sin(b) * r2, y + Math.cos(b) * r2, front - 0.3],
          x === 0 ? C.flame : awningColor,
          true,
        );
      }
    }

    // Front counter garland.
    curve(
      mesh,
      (t) => [-1.5 + 3 * t, 1.05 - 0.15 * Math.sin(t * Math.PI), front - 0.2],
      0.1,
      C.pine,
      12,
      5,
    );

    for (let i = 0; i <= 16; i++) {
      box(
        mesh,
        -1.5 + (3 * i) / 16,
        1.05 - 0.15 * Math.sin((i / 16) * Math.PI),
        front - 0.32,
        0.05,
        0.05,
        0.05,
        C.flame,
        true,
      );
    }

    return mesh;
  }

  // ==========================================
  // CHRISTMAS GNOME
  // ==========================================

  function buildGnome() {
    const mesh = [];

    ellipsoid(mesh, 0, 0.43, 0, 0.29, 0.37, 0.24, C.pineLight);

    ellipsoid(mesh, 0, 0.86, 0, 0.23, 0.25, 0.22, C.skin);

    // Beard and nose.
    ellipsoid(mesh, 0, 0.63, -0.17, 0.24, 0.35, 0.14, C.white);

    ellipsoid(mesh, 0, 0.85, -0.25, 0.1, 0.08, 0.1, C.skin, 10, 6);

    // Curved red hat.
    tube(mesh, [0, 0.97, 0], [0.08, 1.4, 0.03], 0.29, 0.13, C.red, 12);

    tube(mesh, [0.08, 1.4, 0.03], [0.24, 1.62, 0.02], 0.13, 0.015, C.red, 10);

    ellipsoid(mesh, 0.24, 1.62, 0.02, 0.07, 0.07, 0.07, C.white, 8, 5);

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
        10,
        6,
      );

      tube(
        mesh,
        [side * 0.23, 0.65, 0],
        [side * 0.39, 0.5, -0.1],
        0.1,
        0.075,
        C.pineLight,
      );

      ellipsoid(mesh, side * 0.39, 0.5, -0.1, 0.08, 0.08, 0.08, C.skin, 8, 5);
    }

    ellipsoid(mesh, 0.42, 0.32, -0.12, 0.1, 0.15, 0.1, C.flame, 10, 6, true);

    return mesh;
  }

  // ==========================================
  // SNOWMAN
  // ==========================================

  function buildSnowman() {
    const mesh = [];

    for (const [y, r] of [
      [0.45, 0.45],
      [1.05, 0.33],
      [1.5, 0.24],
    ]) {
      ellipsoid(mesh, 0, y, 0, r, r, r, C.white);
    }

    for (const x of [-0.09, 0.09]) {
      ellipsoid(mesh, x, 1.56, -0.21, 0.035, 0.035, 0.035, C.black, 6, 4);
    }

    // Carrot nose.
    tube(mesh, [0, 1.48, -0.22], [0, 1.45, -0.49], 0.055, 0.008, "#ed9146", 8);

    // Top hat.
    tube(mesh, [0, 1.7, 0], [0, 1.95, 0], 0.19, 0.19, C.black, 10);

    tube(mesh, [0, 1.7, 0], [0, 1.73, 0], 0.3, 0.3, C.black, 10);

    // Red scarf.
    tube(mesh, [0, 1.25, 0], [0, 1.35, 0], 0.24, 0.24, C.red, 12);

    box(mesh, 0.15, 1.05, -0.27, 0.13, 0.5, 0.06, C.red);

    for (const side of [-1, 1]) {
      tube(
        mesh,
        [side * 0.28, 1.05, 0],
        [side * 0.7, 1.35, 0],
        0.045,
        0.015,
        C.bark,
        6,
      );
    }

    for (const y of [0.9, 1.05, 1.2]) {
      ellipsoid(mesh, 0, y, -0.3, 0.035, 0.035, 0.035, C.black, 6, 4);
    }

    return mesh;
  }

  // ==========================================
  // CHRISTMAS REINDEER
  // ==========================================

  function buildReindeer() {
    const mesh = [];

    ellipsoid(mesh, 0, 1.15, 0, 0.38, 0.45, 0.82, C.brown, 16, 10);

    tube(mesh, [0, 1.3, -0.55], [0, 1.98, -0.8], 0.26, 0.17, C.brown, 10);

    ellipsoid(mesh, 0, 2.02, -0.93, 0.22, 0.25, 0.34, C.brown);

    ellipsoid(mesh, 0, 1.94, -1.19, 0.14, 0.13, 0.16, C.snowDark);

    // Glowing red nose.
    ellipsoid(mesh, 0, 1.98, -1.34, 0.085, 0.085, 0.085, C.red, 10, 6, true);

    for (const side of [-1, 1]) {
      ellipsoid(mesh, side * 0.22, 2.2, -0.87, 0.19, 0.07, 0.1, C.brown, 10, 6);

      ellipsoid(
        mesh,
        side * 0.19,
        2.07,
        -1.03,
        0.035,
        0.04,
        0.035,
        C.black,
        8,
        5,
      );

      const A = [side * 0.12, 2.23, -0.86];
      const B = [side * 0.28, 2.65, -0.75];
      const D = [side * 0.43, 3.03, -0.65];

      tube(mesh, A, B, 0.045, 0.032, C.gold, 8);
      tube(mesh, B, D, 0.032, 0.014, C.gold, 8);

      tube(mesh, B, [side * 0.58, 2.88, -0.8], 0.025, 0.012, C.gold, 6);

      tube(
        mesh,
        [side * 0.35, 2.82, -0.7],
        [side * 0.22, 3.1, -0.9],
        0.02,
        0.01,
        C.gold,
        6,
      );

      for (const z of [-0.5, 0.48]) {
        tube(
          mesh,
          [side * 0.25, 1, z],
          [side * 0.23, 0.48, z - 0.08],
          0.11,
          0.065,
          C.brown,
          8,
        );

        tube(
          mesh,
          [side * 0.23, 0.48, z - 0.08],
          [side * 0.23, 0.12, z],
          0.065,
          0.045,
          C.brown,
          8,
        );

        box(mesh, side * 0.23, 0.08, z, 0.13, 0.13, 0.19, C.black);
      }
    }

    ellipsoid(mesh, 0, 1.32, 0.83, 0.13, 0.15, 0.2, C.brown, 10, 6);

    return mesh;
  }

  // ==========================================
  // SMALL DECORATIVE PINE TREES
  // ==========================================

  function buildPine() {
    const mesh = [];

    tube(mesh, [0, 0, 0], [0, 3.5, 0], 0.16, 0.04, C.bark);

    for (let i = 0; i < 6; i++) {
      const y = 0.4 + i * 0.45;
      const r = 1.05 * (1 - i / 7);
      const h = 1.1 - i * 0.055;

      tube(mesh, [0, y, 0], [0, y + h, 0], r, 0.01, C.pine, 12);

      tube(
        mesh,
        [0, y + 0.25, 0],
        [0, y + h + 0.05, 0],
        r * 0.78,
        0.01,
        C.snow,
        12,
      );
    }

    return mesh;
  }

  // ==========================================
  // GOLDEN GATEWAY
  // ==========================================

  function buildGoldenGateway() {
    const mesh = [];

    const gold = "#d8a94f";
    const bright = "#ffe19a";
    const gateZ = 45;

    for (const side of [-1, 1]) {
      const x = side * 3.1;

      // Stone foundation.
      box(mesh, x, 0.25, 0, 1.25, 0.5, 1.25, C.snowDark);

      // Main golden pillars.
      box(mesh, x, 2.65, 0, 0.85, 4.5, 0.85, gold);

      // Decorative horizontal rings.
      for (let y = 0.65; y < 5; y += 0.55) {
        box(mesh, x, y, 0, 1, 0.12, 1, bright);
      }

      box(mesh, x, 5, 0, 1.25, 0.3, 1.25, C.snow);

      ellipsoid(mesh, x, 5.45, 0, 0.32, 0.42, 0.32, bright, 12, 8, true);

      // Vertical golden detailing.
      for (const dx of [-0.33, 0.33]) {
        tube(
          mesh,
          [x + dx, 0.5, -0.47],
          [x + dx, 4.9, -0.47],
          0.045,
          0.045,
          bright,
          6,
        );
      }

      // Lanterns on both sides.
      addObject(buildLantern(2.5), side * 4.1, 0, gateZ - 0.7, 1, 4);

      addLight(side * 4.1, 2.75, gateZ - 0.7, 5);
      addLight(x, 4.5, gateZ, 6);
    }

    // Triple-layer curved golden arch.
    for (const r of [2.75, 3.05, 3.3]) {
      curve(
        mesh,
        (t) => [
          r * Math.cos(Math.PI * t),
          4.8 + r * 0.62 * Math.sin(Math.PI * t),
          0,
        ],
        0.11,
        gold,
        32,
        6,
      );
    }

    // Glowing ornaments around the arch.
    for (let i = 0; i <= 24; i++) {
      const a = (i * Math.PI) / 24;

      ellipsoid(
        mesh,
        3.05 * Math.cos(a),
        4.8 + 1.89 * Math.sin(a),
        -0.12,
        0.09,
        0.09,
        0.09,
        bright,
        8,
        5,
        true,
      );
    }

    // Large decorative star above the gateway.
    const starY = 6.95;

    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const b = ((i + 1) * Math.PI) / 5 - Math.PI / 2;

      const r1 = i % 2 === 0 ? 0.6 : 0.25;
      const r2 = i % 2 === 0 ? 0.25 : 0.6;

      triangle(
        mesh,
        [0, starY, -0.1],
        [Math.cos(a) * r1, starY - Math.sin(a) * r1, -0.1],
        [Math.cos(b) * r2, starY - Math.sin(b) * r2, -0.1],
        bright,
        true,
      );
    }

    addObject(mesh, 0, 0, gateZ, 1, 8);

    // Two independent animated gate doors.
    for (const side of [-1, 1]) {
      const door = [];

      // Vertical golden bars.
      for (let i = 0; i <= 9; i++) {
        const x = -side * i * 0.29;

        tube(door, [x, 0.2, 0], [x, 4.65, 0], 0.045, 0.045, gold, 6);

        ellipsoid(door, x, 4.72, 0, 0.075, 0.13, 0.075, bright, 6, 4, true);
      }

      // Horizontal supports.
      for (const y of [0.25, 1.15, 3.8, 4.65]) {
        tube(door, [0, y, 0], [-side * 2.65, y, 0], 0.07, 0.07, gold, 8);
      }

      // Ornate circular snowflake patterns.
      for (const y of [1.9, 3.05]) {
        curve(
          door,
          (t) => [
            -side * 1.32 + 0.62 * Math.cos(t * Math.PI * 2),
            y + 0.48 * Math.sin(t * Math.PI * 2),
            0,
          ],
          0.045,
          bright,
          24,
          6,
        );

        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;

          tube(
            door,
            [-side * 1.32, y, 0],
            [-side * 1.32 + 0.48 * Math.cos(a), y + 0.48 * Math.sin(a), 0],
            0.035,
            0.025,
            bright,
            5,
          );
        }
      }

      gates.push({
        side,
        object: addObject(door, side * 2.65, 0, gateZ, 1, 6),
      });
    }

    addLight(0, 2.5, gateZ + 1, 7);
  }

  // ==========================================
  // BUILD COMPLETE CHRISTMAS VILLAGE
  // ==========================================

  function buildWorld() {
    seed = 2026;

    objects = [];
    creatures = [];
    lights = [];
    gates = [];

    buildTerrain();

    const houseColors = [
      "#e0c39a",
      "#c9b49a",
      "#d4a48c",
      "#c9b8ad",
      "#dfcfaa",
      "#b7c3b1",
    ];

    const lantern = buildLantern(1.7);
    const pine = buildPine();

    // ========================================
    // MULTI-STORY GERMAN ARCHITECTURE
    // ========================================

    for (let z = 3; z <= 37; z += 5.5) {
      for (const side of [-1, 1]) {
        const floors = 2 + Math.floor(random() * 3);

        const house = buildCottage(
          houseColors[Math.floor(random() * houseColors.length)],
          floors,
          4.8,
          3.8,
        );

        addObject(house, side * 7.5, 0, z, 1, 10, (side * Math.PI) / 2);

        // Warm illumination on building facades.
        addLight(side * 5.3, 1.8, z, 5);
        addLight(side * 5.3, 4.2, z, 5);

        // Street lanterns.
        addObject(lantern, side * 2.65, 0, z + 1.5, 1, 3);

        addLight(side * 2.65, 1.93, z + 1.5, 5);
      }
    }

    // ========================================
    // DECORATIVE SNOW-COVERED TREES
    // ========================================

    for (const z of [1, 7, 37, 40, 42]) {
      for (const side of [-1, 1]) {
        addObject(pine, side * 4.3, 0, z, 0.7 + random() * 0.35, 4);
      }
    }

    // ========================================
    // CONTINUOUS CHRISTMAS MARKET
    // ========================================

    for (let z = 10; z <= 32; z += 3.7) {
      for (const side of [-1, 1]) {
        const stall = buildMarketStall(side === -1 ? C.red : C.gold);

        addObject(stall, side * 4.25, 0, z, 1, 5, (side * Math.PI) / 2);

        // Warm market stall lighting.
        addLight(side * 3.1, 1.5, z, 5);
        addLight(side * 3.1, 2.6, z, 4);
      }
    }

    // ========================================
    // OVERHEAD CHRISTMAS GARLANDS
    // ========================================

    for (let z = 4; z < 39; z += 4.5) {
      const mesh = [];

      curve(
        mesh,
        (t) => [-5.5 + 11 * t, 4.8 - 0.85 * Math.sin(Math.PI * t), 0],
        0.13,
        C.pine,
        18,
        5,
      );

      // Golden fairy lights and red ornaments.
      for (let i = 0; i <= 28; i++) {
        const t = i / 28;

        const x = -5.5 + 11 * t;
        const y = 4.8 - 0.85 * Math.sin(Math.PI * t);

        box(mesh, x, y - 0.13, 0, 0.075, 0.085, 0.075, C.flame, true);

        if (i % 4 === 0) {
          ellipsoid(mesh, x, y - 0.25, 0, 0.1, 0.1, 0.1, C.red, 6, 4);
        }
      }

      // Hanging illuminated star in the center.
      const starY = 3.55;

      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5;
        const b = ((i + 1) * Math.PI) / 5;

        const r1 = i % 2 === 0 ? 0.32 : 0.13;
        const r2 = i % 2 === 0 ? 0.13 : 0.32;

        triangle(
          mesh,
          [0, starY, 0],
          [Math.sin(a) * r1, starY + Math.cos(a) * r1, 0],
          [Math.sin(b) * r2, starY + Math.cos(b) * r2, 0],
          C.flame,
          true,
        );
      }

      tube(mesh, [0, 3.95, 0], [0, 3.87, 0], 0.015, 0.015, C.gold, 4);

      addObject(mesh, 0, 0, z, 1, 7);
      addLight(0, 3.6, z, 4);
    }

    // ========================================
    // ANIMATED CHRISTMAS GNOMES
    // ========================================

    const gnome = buildGnome();

    for (const [z, side] of [
      [8, -1],
      [13, 1],
      [18, -1],
      [24, 1],
      [31, -1],
      [37, 1],
    ]) {
      const object = addObject(
        gnome,
        side * 2.25,
        0,
        z,
        0.9,
        2,
        (side * Math.PI) / 4,
      );

      creatures.push({
        object,
        type: "gnome",
        phase: random() * 6,
      });

      addLight(side * 2.25, 0.5, z, 2);
    }

    // ========================================
    // SNOWMEN
    // ========================================

    const snowman = buildSnowman();

    addObject(snowman, -2.8, 0, 6, 0.9, 2, 0.4);

    addObject(snowman, 2.8, 0, 34, 1, 2, -0.4);

    addObject(snowman, -3.2, 0, 39, 1, 2, 0.5);

    // ========================================
    // CHRISTMAS REINDEER
    // ========================================

    const reindeerMesh = buildReindeer();

    for (const [z, side] of [
      [33.5, 1],
      [38, -1],
    ]) {
      const reindeer = addObject(
        reindeerMesh,
        side * 3.4,
        0,
        z,
        0.85,
        4,
        side * 0.8,
      );

      creatures.push({
        object: reindeer,
        type: "reindeer",
        phase: random() * 6,
      });
    }

    // ========================================
    // PRESENTS ALONG THE VILLAGE STREET
    // ========================================

    for (const z of [8, 16, 23, 30, 36, 42]) {
      for (const side of [-1, 1]) {
        const mesh = [];

        for (let i = 0; i < 4; i++) {
          const size = 0.3 + random() * 0.25;

          gift(
            mesh,
            (random() - 0.5) * 1.1,
            size / 2,
            (random() - 0.5) * 1.2,
            size,
            [C.red, C.pineLight, "#526ca0", C.gold][i % 4],
          );
        }

        addObject(mesh, side * 2.95, 0, z, 1, 2);
      }
    }

    // ========================================
    // GOLDEN GATEWAY
    // ========================================

    buildGoldenGateway();
  }

  // ==========================================
  // PRECOMPUTED LIGHTING
  // ==========================================

  function bakeLighting() {
    for (const object of objects) {
      const cos = Math.cos(object.rotation);
      const sin = Math.sin(object.rotation);

      object.mesh = object.mesh.map((t) => {
        const lx = ((t.a[0] + t.b[0] + t.c[0]) / 3) * object.scale;

        const ly = ((t.a[1] + t.b[1] + t.c[1]) / 3) * object.scale;

        const lz = ((t.a[2] + t.b[2] + t.c[2]) / 3) * object.scale;

        const x = object.x + lx * cos + lz * sin;
        const y = object.y + ly;
        const z = object.z - lx * sin + lz * cos;

        let warmth = 0;

        for (const light of lights) {
          const dx = x - light.x;
          const dz = z - light.z;

          if (Math.abs(dx) > light.radius || Math.abs(dz) > light.radius)
            continue;

          const distance = Math.hypot(dx, y - light.y, dz);

          warmth += Math.max(0, 1 - distance / light.radius) * 1.1;
        }

        warmth = clamp(warmth, 0, 1);

        const brightness = t.emissive ? 1.4 : t.light + warmth * 0.5;

        return {
          ...t,
          id: colorId(t.color, brightness, warmth),
        };
      });
    }
  }

  // ==========================================
  // CACHED ASCII GLYPH ATLAS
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
  // 3D CAMERA PROJECTION
  // ==========================================

  function cameraSpace(x, y, z) {
    return [x - cameraX, y - cameraY, z - cameraZ];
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
  // NEAR PLANE CLIPPING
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
  // ASCII TRIANGLE RASTERIZATION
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
  // RENDER 3D WORLD
  // ==========================================

  function drawObjects() {
    for (const object of objects) {
      const [x, y, z] = cameraSpace(object.x, object.y, object.z);

      const radius = object.radius * object.scale;

      // Distance and horizontal frustum culling.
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

      ctx.globalAlpha = clamp(Math.exp(-z * 0.012), 0.35, 1);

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
  // WINTER NIGHT SKY
  // ==========================================

  function drawSky() {
    const gradient = ctx.createLinearGradient(0, 0, 0, H);

    gradient.addColorStop(0, "#08264f");
    gradient.addColorStop(0.25, "#104b89");
    gradient.addColorStop(0.43, "#367eae");
    gradient.addColorStop(0.65, "#31465c");
    gradient.addColorStop(1, "#172433");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const star of stars) {
      ctx.fillStyle = "#d9e8ff";
      ctx.font = `${star.size}px monospace`;

      ctx.globalAlpha = 0.25 + Math.sin(time * 0.8 + star.phase) * 0.15;

      ctx.fillText(star.char, star.x * W, star.y * H);
    }

    ctx.globalAlpha = 1;
  }

  // ==========================================
  // GOLDEN ASCII LIGHT HALOS
  // ==========================================

  function drawGlow(x, y, z, size, color, strength) {
    const p = cameraSpace(x, y, z);

    if (p[2] < 0.4 || p[2] > 30) return;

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

    for (let i = 0; i < 32; i++) {
      const angle = i * 2.39996 + time * 0.1;
      const r = Math.sqrt(i / 32) * radius;

      ctx.globalAlpha = (1 - i / 32) * strength;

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
  }

  // ==========================================
  // ANIMATED CHARACTERS
  // ==========================================

  function updateCreatures() {
    for (const creature of creatures) {
      const o = creature.object;
      const p = time + creature.phase;

      if (creature.type === "gnome") {
        o.y = o.baseY + Math.sin(p * 1.8) * 0.025;

        o.rotation = o.baseRotation + Math.sin(p * 0.65) * 0.2;
      }

      if (creature.type === "reindeer") {
        o.y = o.baseY + Math.sin(p * 1.2) * 0.015;

        o.rotation = o.baseRotation + Math.sin(p * 0.5) * 0.18;
      }
    }
  }

  // ==========================================
  // 3D SNOWFALL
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
  // MAGICAL GATEWAY PARTICLES
  // ==========================================

  function drawGatewayParticles() {
    if (time < 23) return;

    const strength = smoothstep(23, 28, time);

    ctx.fillStyle = "#ffe3a0";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let i = 0; i < 80; i++) {
      const angle = i * 2.39996 + time * 0.35;

      const radius = 1.2 + (i % 9) * 0.24;

      const x = Math.cos(angle) * radius;

      const y = 0.5 + ((i * 0.37 + time * 0.65) % 6);

      const z = 45.5 + Math.sin(angle) * 0.7;

      const p = cameraSpace(x, y, z);

      if (p[2] < 0.3 || p[2] > 30) continue;

      const sx = W * 0.5 + (p[0] * focal) / p[2];
      const sy = H * 0.43 - (p[1] * focal) / p[2];

      if (sx < 0 || sx >= W || sy < 0 || sy >= H) continue;

      const col = Math.floor(sx / cw);
      const row = Math.floor(sy / ch);

      if (p[2] > depth[row * CONFIG.cols + col] + 0.15) {
        continue;
      }

      ctx.globalAlpha = strength * (0.4 + Math.sin(i + time * 3) * 0.25);

      ctx.font = `${clamp(35 / p[2], 4, 15)}px monospace`;

      ctx.fillText(i % 4 === 0 ? "*" : "+", sx, sy);
    }

    ctx.globalAlpha = 1;
  }

  // ==========================================
  // FIRST-PERSON WALKING CAMERA
  // ==========================================

  function updateCamera() {
    const t = Math.min(time, CONFIG.duration);

    // Walk through the village.
    // Gradually slow down near the gateway.
    const normalTime = Math.min(t, 24);
    const approachTime = clamp(t - 24, 0, 4);
    const finalTime = Math.max(0, t - 28);

    cameraZ =
      1 + normalTime * CONFIG.walkSpeed + approachTime * 0.9 + finalTime * 0.55;

    const bobStrength = 1 - smoothstep(24, 29, t) * 0.8;

    cameraX = Math.sin(t * 5) * 0.018 * bobStrength;

    cameraY = CONFIG.cameraHeight + Math.sin(t * 10) * 0.012 * bobStrength;

    // Animate both gate doors around their hinges.
    const opening = smoothstep(27, 29.7, t);

    for (const gate of gates) {
      gate.object.rotation = -gate.side * opening * Math.PI * 0.48;
    }
  }

  // ==========================================
  // CANVAS RESIZING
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

  // ==========================================
  // SCENE CONTROLS
  // ==========================================

  function nextScene() {
    if (finished) return;

    finished = true;

    manager.goTo("tree");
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

  // ==========================================
  // SCENE MANAGER INTERFACE
  // ==========================================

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

      caption.textContent = "CHRISTMAS VILLAGE";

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

      console.log("Building Christmas village...");

      buildWorld();

      console.log("Baking village lighting...");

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

      console.log("Christmas village ready.");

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

      caption.textContent =
        time < 4
          ? "CHRISTMAS VILLAGE"
          : time < 9
            ? "THE SNOWY COTTAGES"
            : time < 16
              ? "CHRISTMAS MARKET"
              : time < 22
                ? "CHRISTMAS MAGIC"
                : time < 27
                  ? "FOLLOW THE GOLDEN LIGHTS"
                  : "THE GOLDEN GATEWAY";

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
      drawGatewayParticles();

      // Fade in from the forest.
      const fadeIn = 1 - smoothstep(0, 1.5, time);

      // Golden transition into Chapter 5.
      const fadeOut = smoothstep(CONFIG.duration - 1.2, CONFIG.duration, time);

      const fade = Math.max(fadeIn, fadeOut);

      if (fade > 0) {
        ctx.globalAlpha = fade;

        ctx.fillStyle = fadeOut > fadeIn ? "#ffe5a0" : "#101b30";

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
      gates = [];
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
