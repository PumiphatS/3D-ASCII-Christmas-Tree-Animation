import { getSnoopyAndWoodstockVoxels } from "../../characters/snoopy.js";

export function createSnoopyWorld() {
  const CONFIG = {
    cols: 320,
    rows: 180,
    fps: 30,
    snowCount: 220,

    cameraHeight: 4.2,
    cameraDistance: 17,

    fov: 220,
  };

  const player = {
    x: 1.5,
    y: 0,
    z: -2,
    rotation: 0,
    scale: 0.48,
    moving: false,
    speed: 3.5,
    runSpeed: 6.0,
  };

  const RAMP = ":-=+*#%@@";

  let container;
  let canvas;
  let ctx;
  let title;
  let elapsed = 0;
  let lastFrame = -1;
  let width, height;
  let cellW, cellH;

  let voxels = [];
  let snowflakes = [];
  let depthBuffer;
  let cellBuffer;

  const COLORS = {
    snow: [245, 250, 255],
    snowShade: [140, 170, 203],

    red: [224, 28, 32],
    darkRed: [120, 12, 18],
    roof: [240, 44, 40],

    wood: [152, 112, 75],
    darkWood: [79, 52, 32],
    bark: [91, 65, 43],
    branch: [110, 80, 53],
    pine: [34, 92, 53],
    door: [15, 10, 8],

    snoopy_white: [255, 255, 255],
    snoopy_black: [8, 9, 12],
    snoopy_collar: [240, 20, 30],

    woodstock_yellow: [255, 204, 0],

    santa_red: [235, 20, 30],
    ribbon_white: [255, 255, 255],
    bauble_red: [240, 25, 35],
  };

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function random(seed) {
    const x = Math.sin(seed * 127.1) * 43758.5453;
    return x - Math.floor(x);
  }

  function add(x, y, z, nx, ny, nz, material) {
    const len = Math.hypot(nx, ny, nz) || 1;

    voxels.push({
      x,
      y,
      z,
      nx: nx / len,
      ny: ny / len,
      nz: nz / len,
      material,
    });
  }

  // ==========================================
  // 3D GEOMETRY
  // ==========================================

  function box(cx, cy, cz, w, h, d, material, step = 0.12) {
    for (let x = -w / 2; x <= w / 2; x += step) {
      for (let y = 0; y <= h; y += step) {
        add(cx + x, cy + y, cz - d / 2, 0, 0, -1, material);

        add(cx + x, cy + y, cz + d / 2, 0, 0, 1, material);
      }
    }

    for (let z = -d / 2; z <= d / 2; z += step) {
      for (let y = 0; y <= h; y += step) {
        add(cx - w / 2, cy + y, cz + z, -1, 0, 0, material);

        add(cx + w / 2, cy + y, cz + z, 1, 0, 0, material);
      }
    }

    for (let x = -w / 2; x <= w / 2; x += step) {
      for (let z = -d / 2; z <= d / 2; z += step) {
        add(cx + x, cy + h, cz + z, 0, 1, 0, material);
      }
    }
  }

  function ellipsoid(cx, cy, cz, rx, ry, rz, material, resolution = 24) {
    for (let i = 0; i <= resolution; i++) {
      const phi = (i / resolution) * Math.PI;

      for (let j = 0; j < resolution * 2; j++) {
        const theta = (j / (resolution * 2)) * Math.PI * 2;

        const nx = Math.sin(phi) * Math.cos(theta);
        const ny = Math.cos(phi);
        const nz = Math.sin(phi) * Math.sin(theta);

        add(
          cx + nx * rx,
          cy + ny * ry,
          cz + nz * rz,
          nx / rx,
          ny / ry,
          nz / rz,
          material,
        );
      }
    }
  }

  function branch(ax, ay, az, bx, by, bz, radius, material) {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;

    const length = Math.hypot(dx, dy, dz);
    const steps = Math.max(1, Math.ceil(length / 0.22));

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const r = radius * (1 - t * 0.65);

      ellipsoid(ax + dx * t, ay + dy * t, az + dz * t, r, r, r, material, 6);
    }
  }

  // ==========================================
  // SNOW TERRAIN
  // ==========================================

  function groundHeight(x, z) {
    return (
      Math.sin(x * 0.31) * Math.cos(z * 0.24) * 0.1 +
      Math.sin((x + z) * 0.4) * 0.06
    );
  }

  function createSnowGround() {
    for (let x = -65; x <= 65; x += 0.24) {
      for (let z = -22; z <= 70; z += 0.24) {
        const y = groundHeight(x, z);

        const texture = Math.sin(x * 3.2) * Math.cos(z * 4.1);

        add(x, y, z, 0, 1, 0, texture > 0.84 ? "snowShade" : "snow");
      }
    }
  }

  // ==========================================
  // SNOOPY'S RED DOGHOUSE
  // ==========================================

  function createDoghouse() {
    const cx = -6.2;
    const cz = 1.5;

    const w = 5.2;
    const h = 3.8;
    const d = 4.2;
    const roofHeight = 2.4;

    // Main wooden walls.
    box(cx, 0.05, cz, w, h, d, "red", 0.09);

    // Horizontal wooden plank seams.
    for (let y = 0.55; y < h; y += 0.65) {
      for (let x = -w / 2; x <= w / 2; x += 0.08) {
        add(cx + x, y, cz - d / 2 - 0.025, 0, 0, -1, "darkRed");
      }

      for (let z = -d / 2; z <= d / 2; z += 0.08) {
        add(cx + w / 2 + 0.025, y, cz + z, 1, 0, 0, "darkRed");
      }
    }

    // Arched entrance.
    for (let x = -1.05; x <= 1.05; x += 0.065) {
      for (let y = 0.08; y <= 2.65; y += 0.065) {
        const insideArch = y <= 1.65 || x * x + (y - 1.65) ** 2 <= 1.05 ** 2;

        if (insideArch) {
          add(cx + x, y, cz - d / 2 - 0.06, 0, 0, -1, "door");
        }
      }
    }

    // Red triangular gables.
    for (let x = -w / 2; x <= w / 2; x += 0.09) {
      const top = h + roofHeight * (1 - Math.abs(x) / (w / 2));

      for (let y = h; y <= top; y += 0.09) {
        add(cx + x, y, cz - d / 2, 0, 0, -1, "red");

        add(cx + x, y, cz + d / 2, 0, 0, 1, "red");
      }
    }

    // Sloped 3D roof with snow accumulation.
    for (let x = -3.05; x <= 3.05; x += 0.075) {
      for (let z = -2.55; z <= 2.55; z += 0.075) {
        const y = h + roofHeight * (1 - Math.abs(x) / 3.05);

        add(cx + x, y, cz + z, Math.sign(x), 1.25, 0, "roof");

        const snowThickness = 0.18 + Math.sin(x * 2.2 + z * 1.6) * 0.08;

        const snowCoverage = Math.sin(x * 3.1) + Math.cos(z * 2.5 + x);

        if (snowCoverage > -0.65 || Math.abs(x) < 0.35) {
          add(cx + x, y + snowThickness, cz + z, Math.sign(x), 1.25, 0, "snow");
        }
      }
    }

    // Thick snow along the roof ridge.
    for (let z = -2.5; z <= 2.5; z += 0.32) {
      ellipsoid(cx, h + roofHeight + 0.14, cz + z, 0.4, 0.23, 0.35, "snow", 10);
    }

    // Snow gathered around the foundation.
    for (let i = 0; i < 22; i++) {
      const x = cx - 3.0 + random(i + 80) * 6;

      ellipsoid(x, 0.12, cz - 2.3, 0.45, 0.22, 0.4, "snow", 9);
    }
  }

  // ==========================================
  // WOODEN BACKYARD FENCE
  // ==========================================

  function createFence() {
    for (let x = -38; x <= 38; x += 0.78) {
      const h = 4.8 + random(x + 50) * 0.24;

      box(x, 0, 12, 0.71, h, 0.22, "wood", 0.14);

      ellipsoid(x, h, 12, 0.43, 0.19, 0.24, "snow", 8);
    }

    for (let x = -38; x <= 38; x += 3.9) {
      box(x, 0, 11.9, 0.42, 5.25, 0.42, "darkWood", 0.14);

      ellipsoid(x, 5.25, 11.9, 0.34, 0.2, 0.34, "snow", 8);
    }
  }

  // ==========================================
  // WINTER TREES
  // ==========================================

  function createWinterTree(x, z, height, seed) {
    branch(x, 0, z, x + 0.35, height, z, 0.48, "bark");

    for (let i = 0; i < 8; i++) {
      const angle = i * 2.399 + seed;
      const y = height * (0.38 + i * 0.065);
      const length = 2.0 + random(seed + i) * 2.3;

      const bx = x + Math.cos(angle) * length;
      const bz = z + Math.sin(angle) * length;
      const by = y + length * 0.85;

      branch(x, y, z, bx, by, bz, 0.21, "branch");

      for (let j = 0; j < 3; j++) {
        const t = 0.4 + j * 0.22;

        const tx = x + (bx - x) * t;
        const ty = y + (by - y) * t;
        const tz = z + (bz - z) * t;

        branch(
          tx,
          ty,
          tz,
          tx + Math.cos(angle + j) * 1.3,
          ty + 1.8,
          tz + Math.sin(angle + j) * 1.3,
          0.08,
          "branch",
        );

        ellipsoid(tx, ty + 0.13, tz, 0.32, 0.13, 0.3, "snow", 7);
      }
    }
  }

  function createBushes() {
    for (let i = 0; i < 34; i++) {
      const x = -27 + i * 1.65;
      const z = 10.4 + random(i + 100) * 0.8;
      const r = 0.65 + random(i + 200) * 0.55;

      ellipsoid(x, r * 0.55, z, r, r * 0.8, r, "pine", 12);

      ellipsoid(x, r * 1.05, z, r * 0.85, r * 0.4, r * 0.85, "snow", 12);
    }
  }

  function generateEnvironment() {
    voxels = [];

    createSnowGround();
    createDoghouse();
    createFence();
    createBushes();

    createWinterTree(10, 10, 12, 1);
    createWinterTree(19, 15, 15, 2);
    createWinterTree(-19, 15, 13, 3);
    createWinterTree(-29, 18, 16, 4);
    createWinterTree(29, 20, 14, 5);
  }

  // ==========================================
  // ASCII PROJECTION AND LIGHTING
  // ==========================================

  function project(v, camera) {
    const dx = v.x - camera.x;
    const dy = v.y - camera.y;
    const dz = v.z - camera.z;

    const x = dx * camera.cosYaw - dz * camera.sinYaw;
    const z = dx * camera.sinYaw + dz * camera.cosYaw;

    const y = dy * camera.cosPitch - z * camera.sinPitch;

    const depth = dy * camera.sinPitch + z * camera.cosPitch;

    if (depth <= 0.5 || depth > 100) return;

    const scale = CONFIG.fov / depth;

    const col = Math.floor(CONFIG.cols / 2 + x * scale);

    const row = Math.floor(CONFIG.rows * 0.48 - y * scale * 0.55);

    if (col < 0 || col >= CONFIG.cols || row < 0 || row >= CONFIG.rows) return;

    const idx = row * CONFIG.cols + col;

    if (depth < depthBuffer[idx]) {
      depthBuffer[idx] = depth;
      cellBuffer[idx] = v;
    }
  }

  function shade(v, depth) {
    const base = COLORS[v.material] || COLORS.snow;

    const light = clamp(v.nx * -0.48 + v.ny * 0.78 + v.nz * -0.4, 0, 1);

    // Stronger ambient lighting.
    const brightness = 0.68 + light * 0.42;

    // Reduce fog on nearby objects.
    const fog = clamp((depth - 45) / 100, 0, 0.35);

    const sky = [166, 197, 229];

    // Increase color saturation.
    const average = (base[0] + base[1] + base[2]) / 3;

    const saturation = 1.35;

    const color = base.map((c, i) => {
      const saturated = average + (c - average) * saturation;

      return Math.round(
        clamp(saturated * brightness * (1 - fog) + sky[i] * fog, 0, 255),
      );
    });

    // Use denser ASCII characters.
    const density = clamp(
      Math.floor((0.65 + light * 0.35) * RAMP.length),
      0,
      RAMP.length - 1,
    );

    return {
      ch: RAMP[density],
      color: `rgb(${color.join(",")})`,
    };
  }

  // ==========================================
  // SNOWFALL
  // ==========================================

  function createSnowflakes() {
    snowflakes = Array.from({ length: CONFIG.snowCount }, () => ({
      x: Math.random(),
      y: Math.random(),
      speed: 0.025 + Math.random() * 0.07,
      phase: Math.random() * Math.PI * 2,
      size: Math.random(),
    }));
  }

  function drawSnow() {
    ctx.fillStyle = "rgba(255,255,255,0.85)";

    for (const flake of snowflakes) {
      const x =
        (flake.x + Math.sin(elapsed * 0.7 + flake.phase) * 0.015) * width;

      const y = flake.y * height;

      ctx.fillText(flake.size > 0.75 ? "*" : ".", x, y);
    }
  }

  // ==========================================
  // CAMERA AND RENDERING
  // ==========================================

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    cellW = width / CONFIG.cols;
    cellH = height / CONFIG.rows;
  }

  function getCamera() {
    // Gentle cinematic arrival.
    const progress = Math.min(elapsed / 7, 1);
    const ease = progress * progress * (3 - 2 * progress);

    const yaw = -0.1 + ease * 0.1;
    const pitch = -0.035;

    return {
      x: 2.2 - ease * 1.0,
      y: CONFIG.cameraHeight,
      z: -CONFIG.cameraDistance + ease * 4.0,

      cosYaw: Math.cos(yaw),
      sinYaw: Math.sin(yaw),
      cosPitch: Math.cos(pitch),
      sinPitch: Math.sin(pitch),
    };
  }

  function renderFrame() {
    const sky = ctx.createLinearGradient(0, 0, 0, height);

    sky.addColorStop(0, "#729dcc");
    sky.addColorStop(0.45, "#b3d0ec");
    sky.addColorStop(0.72, "#dbe7f4");
    sky.addColorStop(1, "#a9c2df");

    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    depthBuffer.fill(Infinity);
    cellBuffer.fill(null);

    const camera = getCamera();

    // Render the static environment.
    for (const v of voxels) {
      project(v, camera);
    }

    // Keep Snoopy above the snow terrain.
    player.y = groundHeight(player.x, player.z);

    // Generate animated character geometry.
    const characterVoxels = getSnoopyAndWoodstockVoxels(elapsed, {
      x: player.x,
      y: player.y,
      z: player.z,
      rotation: player.rotation,
      scale: player.scale,
      moving: player.moving,
    });

    // Render the characters using the same 3D depth buffer.
    for (const v of characterVoxels) {
      project(v, camera);
    }

    ctx.font = `900 ${cellH * 1.45}px "JetBrains Mono", Consolas, monospace`;

    ctx.textBaseline = "top";

    let lastColor = "";

    for (let row = 0; row < CONFIG.rows; row++) {
      for (let col = 0; col < CONFIG.cols; col++) {
        const idx = row * CONFIG.cols + col;
        const v = cellBuffer[idx];

        if (!v) continue;

        const styled = shade(v, depthBuffer[idx]);

        if (styled.color !== lastColor) {
          ctx.fillStyle = styled.color;
          lastColor = styled.color;
        }

        ctx.fillText(styled.ch, col * cellW, row * cellH, cellW * 1.35);
      }
    }

    drawSnow();

    title.style.opacity = String(clamp((elapsed - 1) / 2, 0, 1));
  }

  // ==========================================
  // SCENE MANAGER INTERFACE
  // ==========================================

  return {
    init(manager) {
      elapsed = 0;
      lastFrame = -1;

      container = document.createElement("div");

      container.style.cssText = `
            position: fixed;
            inset: 0;
            overflow: hidden;
            background: #a9c2df;
            z-index: 100;
        `;

      canvas = document.createElement("canvas");
      canvas.style.display = "block";
      ctx = canvas.getContext("2d");

      title = document.createElement("div");

      title.style.cssText = `
            position: absolute;
            top: 7%;
            left: 50%;
            transform: translateX(-50%);
            text-align: center;
            width: 90%;
            color: #fff;
            text-shadow: 0 3px 14px #41658b;
            font-family: Georgia, serif;
            opacity: 0;
            pointer-events: none;
        `;

      title.innerHTML = `
            <div style="
            font-size: clamp(24px, 4vw, 52px);
            letter-spacing: 3px;
            ">
            Snoopy's Winter Wonderland
            </div>

            <div style="
            font-size: 14px;
            letter-spacing: 4px;
            margin-top: 12px;
            ">
            A LITTLE CHRISTMAS MAGIC
            </div>
        `;

      const backButton = document.createElement("button");

      backButton.textContent = "← Return to Christmas Tree";

      backButton.style.cssText = `
            position: absolute;
            bottom: 28px;
            left: 50%;
            transform: translateX(-50%);
            padding: 14px 24px;
            border: 1px solid rgba(255,255,255,.7);
            border-radius: 30px;
            background: rgba(26,52,82,.75);
            color: white;
            cursor: pointer;
            font-size: 13px;
            backdrop-filter: blur(12px);
        `;

      backButton.addEventListener("click", () => {
        manager.goTo("tree");
      });

      container.append(canvas, title, backButton);
      document.body.appendChild(container);

      depthBuffer = new Float32Array(CONFIG.cols * CONFIG.rows);

      cellBuffer = new Array(CONFIG.cols * CONFIG.rows);

      generateEnvironment();
      createSnowflakes();
      resize();

      window.addEventListener("resize", resize);
    },

    update(deltaTime) {
      elapsed += deltaTime;

      for (const flake of snowflakes) {
        flake.y += flake.speed * deltaTime;

        if (flake.y > 1) {
          flake.y = 0;
          flake.x = Math.random();
        }
      }
    },

    render() {
      const frame = Math.floor(elapsed * CONFIG.fps);

      if (frame === lastFrame) return;

      lastFrame = frame;
      renderFrame();
    },

    destroy() {
      window.removeEventListener("resize", resize);

      container?.remove();

      voxels = [];
      snowflakes = [];

      depthBuffer = null;
      cellBuffer = null;

      container = null;
      canvas = null;
      ctx = null;
    },
  };
}
