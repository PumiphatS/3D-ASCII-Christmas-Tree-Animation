import * as THREE from "three";
import { Capsule } from "three/addons/math/Capsule.js";
import { Octree } from "three/addons/math/Octree.js";

export class CollisionSystem {
  constructor() {
    this.colliders = [];
    this.worldOctree = new Octree();
    this.staticMeshes = new Set();
    this.octreeReady = false;

    // Moving collision objects
    this.dynamicColliders = new Set();
  }

  // ======================================
  // DYNAMIC COLLISION REGISTRATION
  // ======================================

  addDynamicCollider(collider) {
    this.dynamicColliders.add(collider);
  }

  removeDynamicCollider(collider) {
    this.dynamicColliders.delete(collider);
  }

  // ======================================
  // DYNAMIC CAPSULE COLLISION
  // ======================================

  resolveDynamicCapsule(capsule, velocity) {
    let collided = false;

    for (const collider of this.dynamicColliders) {
      for (let i = 0; i < 6; i++) {
        const hit = collider.checkCapsule(capsule);

        if (!hit || hit.depth <= 0.00001) {
          break;
        }

        collided = true;

        // Transfer movement into the tire
        if (i === 0) {
          collider.pushFromPlayer?.(velocity, hit);
        }

        // Prevent Snoopy from passing through
        capsule.translate(hit.normal.clone().multiplyScalar(hit.depth + 0.001));
      }
    }

    return collided;
  }

  // ======================================
  // BOUNDING BOX COLLISIONS
  // Woodstock and snowballs
  // ======================================

  add(object) {
    object.updateWorldMatrix(true, true);

    const box = new THREE.Box3().setFromObject(object);

    this.colliders.push({ object, box });
  }

  remove(object) {
    this.colliders = this.colliders.filter(
      (collider) => collider.object !== object,
    );
  }

  overlapsXZ(position, radius, box) {
    const closestX = THREE.MathUtils.clamp(position.x, box.min.x, box.max.x);

    const closestZ = THREE.MathUtils.clamp(position.z, box.min.z, box.max.z);

    const dx = position.x - closestX;
    const dz = position.z - closestZ;

    return dx * dx + dz * dz < radius * radius;
  }

  checkCollision(position, radius, halfHeight) {
    const bottom = position.y - halfHeight;
    const top = position.y + halfHeight;

    for (const { box } of this.colliders) {
      if (bottom >= box.max.y || top <= box.min.y) {
        continue;
      }

      if (this.overlapsXZ(position, radius, box)) {
        return true;
      }
    }

    return false;
  }

  move(player, displacement, radius, halfHeight) {
    const position = player.position;

    for (const axis of ["x", "z"]) {
      const original = position[axis];

      position[axis] += displacement[axis];

      if (this.checkCollision(position, radius, halfHeight)) {
        position[axis] = original;
      }
    }
  }

  isPathBlocked(start, end, radius, height) {
    const direction = new THREE.Vector3().subVectors(end, start);
    const distance = direction.length();

    if (distance < 0.0001) return false;

    direction.normalize();

    const ray = new THREE.Ray(start, direction);
    const hit = new THREE.Vector3();

    for (const { box } of this.colliders) {
      if (start.y >= box.max.y || start.y + height <= box.min.y) {
        continue;
      }

      const expandedBox = box.clone();

      expandedBox.min.x -= radius;
      expandedBox.max.x += radius;

      expandedBox.min.z -= radius;
      expandedBox.max.z += radius;

      expandedBox.min.y = start.y - 1;
      expandedBox.max.y = start.y + 1;

      if (expandedBox.containsPoint(start)) {
        return true;
      }

      const intersection = ray.intersectBox(expandedBox, hit);

      if (intersection && start.distanceTo(hit) <= distance) {
        return true;
      }
    }

    return false;
  }

  // ======================================
  // STATIC GEOMETRY REGISTRATION
  // ======================================

  addStaticMesh(object) {
    object.updateWorldMatrix(true, true);

    this.staticMeshes.add(object);
    this.octreeReady = false;
  }

  removeStaticMesh(object) {
    this.staticMeshes.delete(object);
    this.octreeReady = false;
  }

  // ======================================
  // BUILD THREE.JS OCTREE
  // ======================================

  buildOctree() {
    this.worldOctree = new Octree();
    this.octreeReady = false;

    const visited = new Set();

    let triangleCount = 0;

    for (const object of this.staticMeshes) {
      object.updateWorldMatrix(true, true);

      object.traverse((child) => {
        if (!child.isMesh || visited.has(child)) {
          return;
        }

        visited.add(child);

        const geometry = child.geometry;
        const positions = geometry.getAttribute("position");

        if (!positions) return;

        const index = geometry.index;

        const count = index ? index.count : positions.count;

        const vertex = (i) =>
          new THREE.Vector3()
            .fromBufferAttribute(positions, index ? index.getX(i) : i)
            .applyMatrix4(child.matrixWorld);

        const mirrored = child.matrixWorld.determinant() < 0;

        for (let i = 0; i + 2 < count; i += 3) {
          const a = vertex(i);
          const b = vertex(i + 1);
          const c = vertex(i + 2);

          const triangle = mirrored
            ? new THREE.Triangle(a, c, b)
            : new THREE.Triangle(a, b, c);

          if (triangle.getArea() < 1e-10) {
            continue;
          }

          this.worldOctree.addTriangle(triangle);

          triangleCount++;
        }
      });
    }

    if (triangleCount > 0) {
      this.worldOctree.build();
      this.octreeReady = true;
    }

    console.log("Octree initialized:", {
      objects: this.staticMeshes.size,
      triangles: triangleCount,
      ready: this.octreeReady,
    });
  }

  // ======================================
  // PLAYER CAPSULE
  // ======================================

  createCapsule(feetPosition, radius, height) {
    if (height < radius * 2) {
      throw new Error("Invalid capsule dimensions");
    }

    return new Capsule(
      new THREE.Vector3(
        feetPosition.x,
        feetPosition.y + radius,
        feetPosition.z,
      ),

      new THREE.Vector3(
        feetPosition.x,
        feetPosition.y + height - radius,
        feetPosition.z,
      ),

      radius,
    );
  }

  checkCapsule(capsule) {
    if (!this.octreeReady) return false;

    return this.worldOctree.capsuleIntersect(capsule);
  }

  raycast(origin, direction) {
    if (!this.octreeReady) return false;

    const ray = new THREE.Ray(origin, direction.clone().normalize());

    return this.worldOctree.rayIntersect(ray);
  }

  // ======================================
  // CAPSULE COLLISION RESOLUTION
  // ======================================

  resolveCapsule(capsule, velocity) {
    let grounded = false;
    let hitCeiling = false;
    let collided = false;

    if (!this.octreeReady) {
      return { grounded, hitCeiling, collided };
    }

    for (let i = 0; i < 8; i++) {
      const result = this.checkCapsule(capsule);

      if (!result || result.depth <= 0.00001) {
        break;
      }

      collided = true;

      const normal = result.normal;

      // Ground or walkable slope
      if (normal.y > 0.5) {
        grounded = true;
      }

      // Ceiling or underside of roof
      if (normal.y < -0.25) {
        hitCeiling = true;
      }

      const velocityIntoSurface = velocity.dot(normal);

      if (velocityIntoSurface < 0) {
        velocity.addScaledVector(normal, -velocityIntoSurface);
      }

      capsule.translate(normal.clone().multiplyScalar(result.depth + 0.0001));
    }

    return {
      grounded,
      hitCeiling,
      collided,
    };
  }

  // ======================================
  // HORIZONTAL MOVEMENT AND STEP CLIMBING
  // ======================================

  // ======================================
  // HORIZONTAL MOVEMENT AND AUTO STEP-UP
  // ======================================

  // ======================================
  // HORIZONTAL MOVEMENT AND AUTO STEP-UP
  // ======================================

  moveCapsuleHorizontal(capsule, displacement, stepHeight, grounded) {
    const distance = displacement.length();

    if (distance < 0.000001) return;

    const original = capsule.clone();
    const direction = displacement.clone().normalize();

    const skin = 0.001;
    const up = new THREE.Vector3(0, 1, 0);

    // ======================================
    // NORMAL HORIZONTAL MOVEMENT
    // ======================================

    capsule.translate(displacement);

    const result = this.resolveCapsule(capsule, new THREE.Vector3());

    const normalProgress = new THREE.Vector3()
      .subVectors(capsule.start, original.start)
      .dot(direction);

    const normalRise = capsule.start.y - original.start.y;

    // Already moving normally
    if (!result.collided || !grounded) {
      return;
    }

    if (normalProgress >= distance * 0.98 && normalRise <= skin) {
      return;
    }

    // ======================================
    // SPEED-INDEPENDENT STEP DETECTION
    // ======================================

    const probeDistance = Math.max(distance, 0.08);
    const heightIncrement = 0.01;

    const isBlocked = (testCapsule) => {
      const hit = this.checkCapsule(testCapsule);
      return hit && hit.depth > skin;
    };

    for (
      let height = heightIncrement;
      height <= stepHeight + 0.00001;
      height += heightIncrement
    ) {
      const raised = original.clone();

      raised.translate(up.clone().multiplyScalar(height + skin));

      // Prevent climbing through ceilings
      if (isBlocked(raised)) {
        break;
      }

      // Check ahead in small increments
      const probe = raised.clone();
      const probeSteps = Math.ceil(probeDistance / 0.01);
      const probeStep = direction
        .clone()
        .multiplyScalar(probeDistance / probeSteps);

      let blocked = false;

      for (let i = 0; i < probeSteps; i++) {
        probe.translate(probeStep);

        if (isBlocked(probe)) {
          blocked = true;
          break;
        }
      }

      if (blocked) continue;

      // ======================================
      // FIND WALKABLE SUPPORT
      // ======================================

      const landing = probe.clone();

      const dropIncrement = 0.005;
      const maxDrop = height + 0.02;

      for (let dropped = 0; dropped <= maxDrop; dropped += dropIncrement) {
        landing.translate(new THREE.Vector3(0, -dropIncrement, 0));

        const hit = this.checkCapsule(landing);

        if (!hit || hit.depth <= 0.00001) {
          continue;
        }

        // Reject walls and ceilings as support
        if (hit.normal.y <= 0.5) {
          break;
        }

        const support = this.resolveCapsule(
          landing,
          new THREE.Vector3(0, -1, 0),
        );

        if (!support.grounded || support.hitCeiling) {
          break;
        }

        const rise = landing.start.y - original.start.y;

        if (rise <= skin || rise > stepHeight + skin || isBlocked(landing)) {
          break;
        }

        // ======================================
        // APPLY STEP WITHOUT EXTRA FORWARD SPEED
        // ======================================

        const candidate = raised.clone();

        candidate.translate(displacement);

        if (isBlocked(candidate)) {
          break;
        }

        // Use the detected floor height
        candidate.translate(
          new THREE.Vector3(0, landing.start.y - candidate.start.y, 0),
        );

        if (isBlocked(candidate)) {
          break;
        }

        capsule.copy(candidate);

        return;
      }
    }
  }

  // ======================================
  // LEGACY VERTICAL MOVEMENT
  // ======================================

  moveVertical(player, amount, radius, halfHeight) {
    const position = player.position;
    const oldY = position.y;

    let targetY = oldY + amount;
    let grounded = false;
    let hitCeiling = false;

    for (const { box } of this.colliders) {
      if (!this.overlapsXZ(position, radius, box)) {
        continue;
      }

      if (amount <= 0) {
        const surfaceY = box.max.y + halfHeight;

        if (oldY >= surfaceY - 0.001 && targetY <= surfaceY) {
          targetY = Math.max(targetY, surfaceY);
          grounded = true;
        }
      } else {
        const ceilingY = box.min.y - halfHeight;

        if (oldY <= ceilingY + 0.001 && targetY >= ceilingY) {
          targetY = Math.min(targetY, ceilingY);
          hitCeiling = true;
        }
      }
    }

    if (targetY <= halfHeight) {
      targetY = halfHeight;
      grounded = true;
    }

    position.y = targetY;

    return { grounded, hitCeiling };
  }

  moveWithStep(player, displacement, radius, halfHeight, stepHeight, grounded) {
    const position = player.position;

    for (const axis of ["x", "z"]) {
      const original = position.clone();

      position[axis] += displacement[axis];

      if (!this.checkCollision(position, radius, halfHeight)) {
        continue;
      }

      position.copy(original);

      if (!grounded) continue;

      const candidate = original.clone();
      candidate[axis] += displacement[axis];

      const feetY = original.y - halfHeight;

      let requiredStep = 0;

      for (const { box } of this.colliders) {
        if (!this.overlapsXZ(candidate, radius, box)) {
          continue;
        }

        const height = box.max.y - feetY;

        if (height > 0 && height <= stepHeight) {
          requiredStep = Math.max(requiredStep, height);
        }
      }

      if (requiredStep <= 0) continue;

      const raised = original.clone();
      raised.y += requiredStep + 0.001;

      if (this.checkCollision(raised, radius, halfHeight)) {
        continue;
      }

      candidate.y = raised.y;

      if (!this.checkCollision(candidate, radius, halfHeight)) {
        position.copy(candidate);
      }
    }
  }

  clear() {
    this.colliders = [];
    this.staticMeshes.clear();
    this.dynamicColliders.clear();

    this.worldOctree = new Octree();
    this.octreeReady = false;
  }
}
