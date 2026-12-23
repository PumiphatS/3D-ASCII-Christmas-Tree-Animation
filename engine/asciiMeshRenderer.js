export class ASCIIMeshRenderer {
  constructor(cols, rows, fov = 220) {
    this.cols = cols;
    this.rows = rows;
    this.fov = fov;

    this.depthBuffer = null;
    this.cellBuffer = null;
    this.camera = null;
  }

  begin(camera, depthBuffer, cellBuffer) {
    this.camera = camera;
    this.depthBuffer = depthBuffer;
    this.cellBuffer = cellBuffer;
  }

  // Convert a 3D vertex into camera space.
  cameraSpace(v) {
    const c = this.camera;

    const dx = v.x - c.x;
    const dy = v.y - c.y;
    const dz = v.z - c.z;

    const x = dx * c.cosYaw - dz * c.sinYaw;
    const z = dx * c.sinYaw + dz * c.cosYaw;

    return {
      ...v,
      cx: x,
      cy: dy * c.cosPitch - z * c.sinPitch,
      cz: dy * c.sinPitch + z * c.cosPitch,
    };
  }

  // Perspective projection.
  project(v) {
    const scale = this.fov / v.cz;

    return {
      ...v,
      sx: this.cols / 2 + v.cx * scale,
      sy: this.rows * 0.48 - v.cy * scale * 0.55,
      invZ: 1 / v.cz,
    };
  }

  edge(ax, ay, bx, by, px, py) {
    return (px - ax) * (by - ay) - (py - ay) * (bx - ax);
  }

  // Clip triangles against the near camera plane.
  clipNear(vertices, near = 0.5) {
    const output = [];

    for (let i = 0; i < vertices.length; i++) {
      const a = vertices[i];
      const b = vertices[(i + 1) % vertices.length];

      const insideA = a.cz >= near;
      const insideB = b.cz >= near;

      if (insideA) output.push(a);

      if (insideA !== insideB) {
        const t = (near - a.cz) / (b.cz - a.cz);

        const lerp = (x, y) => x + (y - x) * t;

        output.push({
          cx: lerp(a.cx, b.cx),
          cy: lerp(a.cy, b.cy),
          cz: near,

          nx: lerp(a.nx, b.nx),
          ny: lerp(a.ny, b.ny),
          nz: lerp(a.nz, b.nz),
        });
      }
    }

    return output;
  }

  // Fill the complete projected triangle.
  rasterize(a, b, c, material) {
    const area = this.edge(a.sx, a.sy, b.sx, b.sy, c.sx, c.sy);

    if (Math.abs(area) < 0.00001) return;

    const minX = Math.max(0, Math.floor(Math.min(a.sx, b.sx, c.sx)));

    const maxX = Math.min(this.cols - 1, Math.ceil(Math.max(a.sx, b.sx, c.sx)));

    const minY = Math.max(0, Math.floor(Math.min(a.sy, b.sy, c.sy)));

    const maxY = Math.min(this.rows - 1, Math.ceil(Math.max(a.sy, b.sy, c.sy)));

    for (let row = minY; row <= maxY; row++) {
      for (let col = minX; col <= maxX; col++) {
        const px = col + 0.5;
        const py = row + 0.5;

        const w0 = this.edge(b.sx, b.sy, c.sx, c.sy, px, py) / area;

        const w1 = this.edge(c.sx, c.sy, a.sx, a.sy, px, py) / area;

        const w2 = 1 - w0 - w1;

        if (w0 < -0.00001 || w1 < -0.00001 || w2 < -0.00001) continue;

        // Perspective-correct depth.
        const invZ = w0 * a.invZ + w1 * b.invZ + w2 * c.invZ;

        if (invZ <= 0) continue;

        const depth = 1 / invZ;
        const idx = row * this.cols + col;

        if (depth >= this.depthBuffer[idx]) {
          continue;
        }

        // Smooth surface normals.
        let nx =
          (w0 * a.nx * a.invZ + w1 * b.nx * b.invZ + w2 * c.nx * c.invZ) *
          depth;

        let ny =
          (w0 * a.ny * a.invZ + w1 * b.ny * b.invZ + w2 * c.ny * c.invZ) *
          depth;

        let nz =
          (w0 * a.nz * a.invZ + w1 * b.nz * b.invZ + w2 * c.nz * c.invZ) *
          depth;

        const length = Math.hypot(nx, ny, nz) || 1;

        nx /= length;
        ny /= length;
        nz /= length;

        this.depthBuffer[idx] = depth;

        this.cellBuffer[idx] = {
          nx,
          ny,
          nz,
          material,
        };
      }
    }
  }

  triangle(a, b, c, material) {
    const clipped = this.clipNear([
      this.cameraSpace(a),
      this.cameraSpace(b),
      this.cameraSpace(c),
    ]);

    if (clipped.length < 3) return;

    const projected = clipped.map((v) => this.project(v));

    for (let i = 1; i < projected.length - 1; i++) {
      this.rasterize(projected[0], projected[i], projected[i + 1], material);
    }
  }

  // Generate a complete 3D ellipsoid mesh.
  ellipsoid(cx, cy, cz, rx, ry, rz, material, options = {}) {
    const {
      segments = 32,
      rings = 20,
      rotationX = 0,
      rotationY = 0,
      rotationZ = 0,
    } = options;

    const vertices = [];

    const rotate = (x, y, z) => {
      let c = Math.cos(rotationX);
      let s = Math.sin(rotationX);

      [y, z] = [y * c - z * s, y * s + z * c];

      c = Math.cos(rotationY);
      s = Math.sin(rotationY);

      [x, z] = [x * c - z * s, x * s + z * c];

      c = Math.cos(rotationZ);
      s = Math.sin(rotationZ);

      [x, y] = [x * c - y * s, x * s + y * c];

      return { x, y, z };
    };

    for (let i = 0; i <= rings; i++) {
      const phi = (i / rings) * Math.PI;

      for (let j = 0; j <= segments; j++) {
        const theta = (j / segments) * Math.PI * 2;

        const ux = Math.sin(phi) * Math.cos(theta);
        const uy = Math.cos(phi);
        const uz = Math.sin(phi) * Math.sin(theta);

        const p = rotate(ux * rx, uy * ry, uz * rz);

        const n = rotate(ux / rx, uy / ry, uz / rz);

        const len = Math.hypot(n.x, n.y, n.z) || 1;

        vertices.push({
          x: cx + p.x,
          y: cy + p.y,
          z: cz + p.z,

          nx: n.x / len,
          ny: n.y / len,
          nz: n.z / len,
        });
      }
    }

    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < segments; j++) {
        const a = i * (segments + 1) + j;
        const b = a + segments + 1;

        this.triangle(vertices[a], vertices[b], vertices[a + 1], material);

        this.triangle(vertices[a + 1], vertices[b], vertices[b + 1], material);
      }
    }
  }
}
