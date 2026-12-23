import * as THREE from "three";

export class GateCollision {
  constructor(gate, options = {}) {
    this.gate = gate;

    this.config = {
      padding: 0.015,
      debug: false,
      ...options,
    };

    this.boxes = [];
    this.debugMeshes = [];

    this.initialize();
  }

  // ==========================================
  // INITIALIZE COLLISION BOXES
  // ==========================================

  initialize() {
    this.createBox(this.gate.leftPivot);
    this.createBox(this.gate.rightPivot);
  }

  // ==========================================
  // CALCULATE PIVOT-LOCAL BOUNDS
  // ==========================================

  createBox(pivot) {
    pivot.updateWorldMatrix(true, true);

    const inverse = pivot.matrixWorld.clone().invert();

    const bounds = new THREE.Box3().makeEmpty();

    pivot.traverse((object) => {
      if (!object.isMesh) return;

      const geometry = object.geometry;

      if (!geometry.boundingBox) {
        geometry.computeBoundingBox();
      }

      const transform = new THREE.Matrix4().multiplyMatrices(
        inverse,
        object.matrixWorld,
      );

      const box = geometry.boundingBox.clone().applyMatrix4(transform);

      bounds.union(box);
    });

    if (bounds.isEmpty()) {
      throw new Error("Empty gate collider: " + pivot.name);
    }

    bounds.expandByScalar(this.config.padding);

    this.boxes.push({
      pivot,
      bounds,
    });

    // Optional collision visualization
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());

    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(size.x, size.y, size.z),
      new THREE.MeshBasicMaterial({
        color: 0x00ff88,
        wireframe: true,
        transparent: true,
        opacity: 0.65,
      }),
    );

    mesh.name = pivot.name + "_Collider";
    mesh.position.copy(center);
    mesh.visible = this.config.debug;

    pivot.add(mesh);

    this.debugMeshes.push(mesh);
  }

  // ==========================================
  // PLAYER CAPSULE COLLISION
  // ==========================================

  checkCapsule(capsule) {
    let deepestHit = null;

    for (const { pivot, bounds } of this.boxes) {
      pivot.updateWorldMatrix(true, false);

      const inverse = pivot.matrixWorld.clone().invert();

      const start = capsule.start.clone().applyMatrix4(inverse);

      const end = capsule.end.clone().applyMatrix4(inverse);

      const radius = capsule.radius;

      // Gate pivots rotate around the vertical axis.
      // The player's capsule remains vertical.

      const segmentMinY = Math.min(start.y, end.y);
      const segmentMaxY = Math.max(start.y, end.y);

      let segmentY;

      if (segmentMaxY < bounds.min.y) {
        segmentY = segmentMaxY;
      } else if (segmentMinY > bounds.max.y) {
        segmentY = segmentMinY;
      } else {
        segmentY = Math.max(segmentMinY, bounds.min.y);
      }

      const point = new THREE.Vector3(start.x, segmentY, start.z);

      const closest = bounds.clampPoint(point, new THREE.Vector3());

      const normal = point.clone().sub(closest);

      const distance = normal.length();

      if (distance >= radius) continue;

      let depth;

      if (distance > 0.000001) {
        normal.divideScalar(distance);
        depth = radius - distance;
      } else {
        // Capsule center is inside the box.
        // Find the nearest horizontal escape direction.

        const faces = [
          {
            distance: point.x - bounds.min.x,
            normal: new THREE.Vector3(-1, 0, 0),
          },
          {
            distance: bounds.max.x - point.x,
            normal: new THREE.Vector3(1, 0, 0),
          },
          {
            distance: point.z - bounds.min.z,
            normal: new THREE.Vector3(0, 0, -1),
          },
          {
            distance: bounds.max.z - point.z,
            normal: new THREE.Vector3(0, 0, 1),
          },
        ];

        faces.sort((a, b) => a.distance - b.distance);

        normal.copy(faces[0].normal);

        depth = radius + faces[0].distance;
      }

      normal.transformDirection(pivot.matrixWorld);

      const hit = {
        normal,
        depth,
        pivot,
      };

      if (!deepestHit || depth > deepestHit.depth) {
        deepestHit = hit;
      }
    }

    return deepestHit;
  }

  // ==========================================
  // REMOVE PLAYER VELOCITY INTO GATE
  // ==========================================

  pushFromPlayer(velocity, hit) {
    if (!velocity || !hit) return;

    const speed = velocity.dot(hit.normal);

    if (speed < 0) {
      velocity.addScaledVector(hit.normal, -speed);
    }
  }

  // ==========================================
  // SNOWBALL COLLISION
  // ==========================================

  checkSnowball(start, end, radius) {
    let closestHit = null;

    for (const { pivot, bounds } of this.boxes) {
      pivot.updateWorldMatrix(true, false);

      const inverse = pivot.matrixWorld.clone().invert();

      const localStart = start.clone().applyMatrix4(inverse);
      const localEnd = end.clone().applyMatrix4(inverse);

      const direction = localEnd.clone().sub(localStart);
      const length = direction.length();

      if (length < 0.000001) continue;

      direction.normalize();

      const expanded = bounds.clone().expandByScalar(radius);

      const ray = new THREE.Ray(localStart, direction);

      const localHit = expanded.containsPoint(localStart)
        ? localStart.clone()
        : ray.intersectBox(expanded, new THREE.Vector3());

      if (!localHit) continue;

      if (localStart.distanceTo(localHit) > length) {
        continue;
      }

      const position = localHit.applyMatrix4(pivot.matrixWorld);

      const distance = start.distanceTo(position);

      if (!closestHit || distance < closestHit.distance) {
        closestHit = {
          position,
          distance,
          pivot,
        };
      }
    }

    return closestHit;
  }

  // ==========================================
  // CHECK FUTURE GATE POSITION
  // ==========================================

  wouldHitPlayer(capsule, progress) {
    if (!capsule) return false;

    const originalProgress = this.gate.getProgress();

    try {
      this.gate.applyRotation(progress);

      return Boolean(this.checkCapsule(capsule));
    } finally {
      this.gate.applyRotation(originalProgress);
    }
  }

  // ==========================================
  // CHECK CLOSING PATH
  // ==========================================

  isClosingPathClear(capsule) {
    if (!capsule) return true;

    const current = this.gate.getProgress();

    const steps = Math.max(1, Math.ceil(current * 45));

    for (let i = 0; i <= steps; i++) {
      const progress = current * (1 - i / steps);

      if (this.wouldHitPlayer(capsule, progress)) {
        return false;
      }
    }

    return true;
  }

  // ==========================================
  // DEBUG VISIBILITY
  // ==========================================

  setDebug(enabled) {
    for (const mesh of this.debugMeshes) {
      mesh.visible = enabled;
    }
  }

  // ==========================================
  // CLEANUP
  // ==========================================

  destroy() {
    for (const mesh of this.debugMeshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }

    this.debugMeshes.length = 0;
    this.boxes.length = 0;
  }
}
