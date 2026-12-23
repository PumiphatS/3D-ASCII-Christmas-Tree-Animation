function normalize3(v) {
  const len = Math.hypot(v.x, v.y, v.z) || 1;

  return {
    x: v.x / len,
    y: v.y / len,
    z: v.z / len,
  };
}

export function getSnoopyAndWoodstockVoxels(time, options = {}) {
  const voxels = [];

  const {
    x = 0,
    y = 0,
    z = 0,
    rotation = 0,
    scale = 1,
    moving = false,
  } = options;

  const sx0 = 0;
  const sz0 = 0;
  const groundY = 0;

  const playBeat = time * (moving ? 7.5 : 2.0);

  const bounce = Math.abs(Math.sin(playBeat)) * (moving ? 0.45 : 0.08);

  const sway = Math.sin(playBeat * 0.5) * (moving ? 0.18 : 0.05);

  const yaw = 0.55 + Math.sin(playBeat * 0.5) * 0.15;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  function addS(lx, ly, lz, nx, ny, nz, type) {
    const rx = lx * cosY + lz * sinY;
    const rz = -lx * sinY + lz * cosY;
    const rnx = nx * cosY + nz * sinY;
    const rnz = -nx * sinY + nz * cosY;
    const n = normalize3({ x: rnx, y: ny, z: rnz });

    voxels.push({
      x: sx0 + rx + sway,
      y: groundY + ly + bounce,
      z: sz0 + rz,
      nx: n.x,
      ny: n.y,
      nz: n.z,
      type,
    });
  }

  for (let side of [-1, 1]) {
    const footLift =
      side === 1
        ? Math.max(0, Math.sin(playBeat)) * 0.65
        : Math.max(0, -Math.sin(playBeat)) * 0.65;
    for (let fx = -0.6; fx <= 1.55; fx += 0.18) {
      for (let fz = -0.58; fz <= 0.58; fz += 0.18) {
        for (let fy = 0.0; fy <= 0.72; fy += 0.18) {
          if (Math.hypot((fx - 0.45) / 1.15, fz / 0.65) <= 1.02) {
            addS(
              fx,
              fy + footLift,
              side * 1.15 + fz,
              fx * 0.3,
              fy > 0.4 ? 1 : 0.2,
              side * 0.4,
              "snoopy_white",
            );
          }
        }
      }
    }
    addS(1.52, 0.35 + footLift, side * 1.15 - 0.24, 1, 0, 0, "snoopy_black");
    addS(1.52, 0.35 + footLift, side * 1.15 + 0.24, 1, 0, 0, "snoopy_black");
  }

  for (let side of [-1, 1]) {
    const footLift =
      side === 1
        ? Math.max(0, Math.sin(playBeat)) * 0.55
        : Math.max(0, -Math.sin(playBeat)) * 0.55;
    for (let ly = 0.7; ly <= 2.5; ly += 0.18) {
      const legR = 0.58;
      for (let a = 0; a < Math.PI * 2; a += 0.32) {
        addS(
          Math.cos(a) * legR,
          ly + footLift * (1 - ly / 2.6),
          side * 1.05 + Math.sin(a) * legR,
          Math.cos(a),
          0,
          Math.sin(a),
          "snoopy_white",
        );
      }
    }
  }

  for (let ty = 2.3; ty <= 6.2; ty += 0.18) {
    const t = (ty - 2.3) / 3.9;
    const rx = 1.65 * (1 - t * 0.42);
    const rz = 1.75 * (1 - t * 0.42);
    const steps = 32;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const lx = Math.cos(a) * rx;
      const lz = Math.sin(a) * rz;
      const isBackSpot =
        lx < -0.62 && ty > 3.25 && ty < 5.35 && Math.abs(lz) < 1.08;
      addS(
        lx,
        ty,
        lz,
        Math.cos(a),
        0.1,
        Math.sin(a),
        isBackSpot ? "snoopy_black" : "snoopy_white",
      );
    }
  }

  for (let a = 0; a < Math.PI * 2; a += 0.18) {
    addS(
      Math.cos(a) * 1.03,
      6.22,
      Math.sin(a) * 1.06,
      Math.cos(a),
      0.2,
      Math.sin(a),
      "snoopy_collar",
    );
    addS(
      Math.cos(a) * 1.01,
      6.36,
      Math.sin(a) * 1.04,
      Math.cos(a),
      0.2,
      Math.sin(a),
      "snoopy_collar",
    );
  }

  const tailWag = Math.sin(time * 16) * 0.65;
  for (let ti = 0; ti <= 10; ti++) {
    const tf = ti / 10;
    addS(
      -1.55 - tf * 1.15,
      2.7 + tf * 1.35,
      tailWag * tf,
      -0.7,
      0.7,
      tailWag,
      ti >= 7 ? "snoopy_black" : "snoopy_white",
    );
  }

  for (let side of [-1, 1]) {
    const armWave =
      side === 1
        ? Math.sin(playBeat * 1.8) * 0.65
        : -Math.cos(playBeat * 1.8) * 0.55;
    for (let ai = 0; ai <= 10; ai++) {
      const af = ai / 10;
      const ax = 0.45 + af * 1.48;
      const ay = 5.4 + af * (0.85 + armWave);
      const az = side * (1.15 + af * 0.65);
      for (let r = 0; r < Math.PI * 2; r += 0.6) {
        addS(
          ax,
          ay + Math.sin(r) * 0.34,
          az + Math.cos(r) * 0.34,
          0.3,
          Math.sin(r),
          Math.cos(r),
          "snoopy_white",
        );
      }
    }
  }

  const headCenterY = 8.15;
  for (let la = 0; la <= 14; la++) {
    const phi = (la / 14) * Math.PI;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    for (let lo = 0; lo < 28; lo++) {
      const theta = (lo / 28) * Math.PI * 2;
      const hx = sinP * Math.cos(theta) * 1.55 - 0.25;
      const hy = cosP * 1.55;
      const hz = sinP * Math.sin(theta) * 1.5;
      addS(hx, headCenterY + hy, hz, hx + 0.25, hy, hz, "snoopy_white");
    }
  }

  for (let sx = 0.6; sx <= 3.05; sx += 0.16) {
    const st = (sx - 0.6) / 2.45;
    const sRadY = 1.15 * (1 - st * 0.15);
    const sRadZ = 1.22 * (1 - st * 0.15);
    for (let a = 0; a < Math.PI * 2; a += 0.2) {
      const sy = Math.sin(a) * sRadY - 0.18;
      const sz = Math.cos(a) * sRadZ;
      const isSmile =
        sx > 1.0 &&
        sx < 2.35 &&
        Math.abs(sy + 0.55 - Math.pow((sx - 1.65) * 0.65, 2)) < 0.16 &&
        Math.abs(sz) > 0.85;
      addS(
        sx,
        headCenterY + sy,
        sz,
        0.35,
        Math.sin(a),
        Math.cos(a),
        isSmile ? "snoopy_black" : "snoopy_white",
      );
    }
  }
  for (let a = 0; a < Math.PI * 2; a += 0.25) {
    for (let r = 0.15; r <= 0.92; r += 0.16) {
      addS(
        3.12,
        headCenterY - 0.18 + Math.sin(a) * r,
        Math.cos(a) * r,
        1,
        Math.sin(a) * 0.3,
        Math.cos(a) * 0.3,
        "snoopy_white",
      );
    }
  }

  for (let la = 0; la <= 6; la++) {
    const phi = (la / 6) * Math.PI;
    for (let lo = 0; lo < 12; lo++) {
      const theta = (lo / 12) * Math.PI * 2;
      addS(
        3.25 + Math.sin(phi) * Math.cos(theta) * 0.46,
        headCenterY + 0.35 + Math.cos(phi) * 0.44,
        Math.sin(phi) * Math.sin(theta) * 0.46,
        1,
        0.4,
        0,
        "snoopy_black",
      );
    }
  }

  for (let side of [-1, 1]) {
    addS(1.15, headCenterY + 0.68, side * 1.19, 0.4, 0.4, side, "snoopy_black");
    addS(1.15, headCenterY + 0.88, side * 1.17, 0.4, 0.5, side, "snoopy_black");
    addS(0.95, headCenterY + 1.25, side * 1.03, 0.3, 0.7, side, "snoopy_black");
    addS(1.08, headCenterY + 1.28, side * 1.03, 0.3, 0.7, side, "snoopy_black");
  }

  const earFlap = Math.sin(playBeat * 2) * 0.35;
  for (let side of [-1, 1]) {
    for (let ex = -1.1; ex <= 0.15; ex += 0.15) {
      for (let ey = -1.65; ey <= 0.15; ey += 0.15) {
        if (Math.hypot((ex + 0.48) / 0.72, (ey + 0.75) / 1.0) <= 1.04) {
          addS(
            ex - 0.35,
            headCenterY + ey,
            side * (1.52 - ey * 0.18 + earFlap),
            0,
            -0.2,
            side,
            "snoopy_black",
          );
        }
      }
    }
  }

  for (let h = 0; h <= 1.68; h += 0.16) {
    const hr = 0.94 * (1 - h / 1.85);
    for (let a = 0; a < Math.PI * 2; a += 0.28) {
      addS(
        -0.3 - h * 0.55 + Math.cos(a) * hr,
        headCenterY + 1.48 + h,
        Math.sin(a) * hr,
        Math.cos(a) * 0.4,
        1,
        Math.sin(a) * 0.4,
        h < 0.32 ? "ribbon_white" : "santa_red",
      );
    }
  }
  for (let la = 0; la <= 4; la++) {
    const phi = (la / 4) * Math.PI;
    for (let lo = 0; lo < 8; lo++) {
      const theta = (lo / 8) * Math.PI * 2;
      addS(
        -1.35 + Math.sin(phi) * Math.cos(theta) * 0.34,
        headCenterY + 3.12 + Math.cos(phi) * 0.34,
        Math.sin(phi) * Math.sin(theta) * 0.34,
        -0.5,
        1,
        0,
        "ribbon_white",
      );
    }
  }

  // SNOOPY: extra facial definition

  // Rounder white cheeks
  for (const side of [-1, 1]) {
    for (let a = 0; a < Math.PI * 2; a += 0.24) {
      addS(
        0.6 + Math.cos(a) * 0.52,
        headCenterY - 0.65 + Math.sin(a) * 0.46,
        side * 1.13,
        Math.cos(a),
        Math.sin(a),
        side,
        "snoopy_white",
      );
    }
  }

  // More prominent black oval nose
  for (let a = 0; a < Math.PI * 2; a += 0.18) {
    addS(
      3.58,
      headCenterY + 0.3 + Math.sin(a) * 0.35,
      Math.cos(a) * 0.4,
      1,
      Math.sin(a),
      Math.cos(a),
      "snoopy_black",
    );
  }

  // Curved smile visible on both sides
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;

      addS(
        0.75 + t * 1.65,
        headCenterY - 0.85 - Math.sin(t * Math.PI) * 0.17,
        side * (1.17 - t * 0.15),
        0,
        -0.2,
        side,
        "snoopy_black",
      );
    }
  }

  // Small black eyebrow details
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;

      addS(
        0.85 + t * 0.35,
        headCenterY + 1.46 + Math.sin(t * Math.PI) * 0.1,
        side * 1.08,
        0,
        1,
        side,
        "snoopy_black",
      );
    }
  }

  const wx0 = sx0 + 4.8;
  const wz0 = sz0 + 2.4;
  const woodHop = Math.abs(Math.cos(playBeat * 1.4)) * 1.3;

  function addW(lx, ly, lz, nx, ny, nz, type) {
    const n = normalize3({ x: nx, y: ny, z: nz });
    voxels.push({
      x: wx0 + lx,
      y: groundY + ly + woodHop,
      z: wz0 + lz,
      nx: n.x,
      ny: n.y,
      nz: n.z,
      type,
    });
  }

  for (let fx = -0.25; fx <= 0.25; fx += 0.12) {
    addW(fx, 0.1, -0.35, 0, 1, 0, "woodstock_yellow");
    addW(fx, 0.1, 0.35, 0, 1, 0, "woodstock_yellow");
  }

  for (let wy = 0.45; wy <= 2.95; wy += 0.16) {
    const isHead = wy > 1.65;
    const rad = isHead
      ? 0.86 * Math.sin(((wy - 1.55) / 1.5) * Math.PI)
      : 0.68 * Math.sin(((wy - 0.35) / 1.45) * Math.PI);
    const r = Math.max(0.24, rad);
    for (let a = 0; a < Math.PI * 2; a += 0.3) {
      addW(
        Math.cos(a) * r,
        wy,
        Math.sin(a) * r,
        Math.cos(a),
        0.2,
        Math.sin(a),
        "woodstock_yellow",
      );
    }
  }
  for (let f = 0; f <= 0.55; f += 0.14) {
    addW(0.0, 3.0 + f, 0, 0, 1, 0, "woodstock_yellow");
    addW(
      -0.22 - f * 0.3,
      3.0 + f * 0.9,
      0.12,
      -0.4,
      1,
      0.2,
      "woodstock_yellow",
    );
    addW(
      0.18 + f * 0.3,
      3.0 + f * 0.9,
      -0.12,
      0.4,
      1,
      -0.2,
      "woodstock_yellow",
    );
  }

  for (let bx = -0.82; bx >= -1.25; bx -= 0.12) {
    addW(bx, 2.22, 0, -1, 0.2, 0, "woodstock_yellow");
    addW(bx, 2.12, 0, -1, -0.2, 0, "woodstock_yellow");
  }
  addW(-0.58, 2.45, 0.48, -0.5, 0.3, 1, "snoopy_black");
  addW(-0.58, 2.45, -0.48, -0.5, 0.3, -1, "snoopy_black");

  const wingFlap = Math.sin(time * 20) * 0.55;
  for (let side of [-1, 1]) {
    for (let wi = 0.2; wi <= 1.0; wi += 0.15) {
      addW(
        0.1,
        1.35 + wingFlap * wi,
        side * (0.65 + wi * 0.55),
        0,
        0.5,
        side,
        "woodstock_yellow",
      );
    }
  }

  // WOODSTOCK: spiky cartoon silhouette

  // Distinctive zigzag feather crest
  const featherTips = [
    [-0.75, 3.25],
    [-0.55, 3.9],
    [-0.2, 3.45],
    [0.05, 4.05],
    [0.28, 3.48],
    [0.58, 3.85],
    [0.7, 3.2],
  ];

  for (const [fx, fy] of featherTips) {
    const rootX = fx * 0.55;

    for (let i = 0; i <= 10; i++) {
      const t = i / 10;

      addW(
        rootX + (fx - rootX) * t,
        2.85 + (fy - 2.85) * t,
        0,
        fx,
        1,
        0,
        "woodstock_yellow",
      );
    }
  }

  // Fuller yellow head
  for (let a = 0; a < Math.PI * 2; a += 0.2) {
    addW(
      Math.cos(a) * 0.93,
      2.35 + Math.sin(a) * 0.85,
      0.12,
      Math.cos(a),
      Math.sin(a),
      0.3,
      "woodstock_yellow",
    );
  }

  // Tiny pointed beak
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;

    addW(-0.8 - t * 0.65, 2.18 + t * 0.08, 0, -1, 0, 0, "woodstock_yellow");
  }

  // Thin black eyes
  addW(-0.58, 2.52, 0.56, -0.2, 0.2, 1, "snoopy_black");
  addW(-0.58, 2.52, -0.56, -0.2, 0.2, -1, "snoopy_black");

  // Small three-feather tail
  for (let i = -1; i <= 1; i++) {
    for (let t = 0; t <= 1; t += 0.15) {
      addW(
        0.45 + t * 0.9,
        0.95 + i * 0.22 + t * 0.25,
        0,
        1,
        i * 0.3,
        0,
        "woodstock_yellow",
      );
    }
  }

  const ballT = (Math.sin(playBeat) + 1) * 0.5;
  const bx = wx0 - 1.2 - ballT * 2.2;
  const bz = wz0 - 0.6 - ballT * 0.8;
  const by = groundY + 2.5 + Math.sin(ballT * Math.PI) * 3.0;
  const ballR = 0.62;
  for (let la = 0; la <= 8; la++) {
    const phi = (la / 8) * Math.PI;
    for (let lo = 0; lo < 14; lo++) {
      const theta = (lo / 14) * Math.PI * 2;
      const nx = Math.sin(phi) * Math.cos(theta);
      const ny = Math.cos(phi);
      const nz = Math.sin(phi) * Math.sin(theta);
      const n = normalize3({ x: nx, y: ny, z: nz });
      voxels.push({
        x: bx + nx * ballR,
        y: by + ny * ballR,
        z: bz + nz * ballR,
        nx: n.x,
        ny: n.y,
        nz: n.z,
        type: "bauble_red",
        phase: 1.2,
      });
    }
  }

  const cosR = Math.cos(rotation);
  const sinR = Math.sin(rotation);

  return voxels.map((v) => ({
    ...v,

    x: x + (v.x * cosR - v.z * sinR) * scale,
    y: y + v.y * scale,
    z: z + (v.x * sinR + v.z * cosR) * scale,

    nx: v.nx * cosR - v.nz * sinR,
    ny: v.ny,
    nz: v.nx * sinR + v.nz * cosR,

    material: v.type,
  }));
}
