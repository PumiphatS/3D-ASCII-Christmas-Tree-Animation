import * as THREE from "three";

export class SnowballSystem {
  constructor(scene) {
    this.scene = scene;

    this.snowballs = [];
    this.particles = [];
    this.colliders = [];

    // Moving environment objects
    this.dynamicColliders = new Set();

    // Projectile settings
    this.gravity = 9.8;
    this.throwSpeed = 12;
    this.upwardForce = 3.5;
    this.radius = 0.12;
    this.maxLifetime = 5;

    // Hand attachment
    this.heldSnowball = null;
    this.handOffset = new THREE.Vector3(0, 0.15, 0);

    // Snowball geometry and material
    this.geometry = new THREE.SphereGeometry(this.radius, 24, 16);

    this.material = new THREE.MeshStandardMaterial({
      color: 0xf5faff,
      roughness: 0.95,
      metalness: 0,
    });

    // Impact particle geometry
    this.particleGeometry = new THREE.SphereGeometry(0.045, 8, 6);

    this.particleMaterial = new THREE.MeshStandardMaterial({
      color: 0xf0f8ff,
      roughness: 1,
      metalness: 0,
    });
  }

  // ==========================================
  // Register solid obstacles
  // ==========================================

  addCollider(object) {
    object.updateWorldMatrix(true, true);

    const box = new THREE.Box3().setFromObject(object);

    this.colliders.push({
      object,
      box,
    });
  }

  // ==========================================
  // Register moving obstacles
  // ==========================================

  addDynamicCollider(collider) {
    this.dynamicColliders.add(collider);
  }

  removeDynamicCollider(collider) {
    this.dynamicColliders.delete(collider);
  }

  // ==========================================
  // Hold snowball
  // ==========================================

  hold(hand) {
    if (!hand || this.heldSnowball) return;

    const mesh = new THREE.Mesh(this.geometry, this.material);

    mesh.castShadow = true;

    this.scene.add(mesh);

    this.heldSnowball = {
      mesh,
      hand,
    };

    this.updateHeldSnowball();
  }

  updateHeldSnowball() {
    if (!this.heldSnowball) return;

    const { mesh, hand } = this.heldSnowball;

    hand.updateWorldMatrix(true, false);

    const position = this.handOffset.clone();

    hand.localToWorld(position);

    mesh.position.copy(position);
  }

  cancelHeldSnowball() {
    if (!this.heldSnowball) return;

    this.scene.remove(this.heldSnowball.mesh);

    this.heldSnowball = null;
  }

  // ==========================================
  // Release snowball
  // ==========================================

  release(direction) {
    if (!this.heldSnowball) return;

    this.updateHeldSnowball();

    const origin = this.heldSnowball.mesh.position.clone();

    this.cancelHeldSnowball();

    this.throw(origin, direction);
  }

  // ==========================================
  // Launch projectile
  // ==========================================

  throw(origin, direction) {
    const mesh = new THREE.Mesh(this.geometry, this.material);

    mesh.position.copy(origin);
    mesh.castShadow = true;

    this.scene.add(mesh);

    const velocity = direction
      .clone()
      .normalize()
      .multiplyScalar(this.throwSpeed);

    velocity.y += this.upwardForce;

    this.snowballs.push({
      mesh,
      velocity,
      lifetime: 0,
    });
  }

  // ==========================================
  // Collision detection
  // ==========================================

  checkCollision(start, end) {
    const direction = end.clone().sub(start);
    const distance = direction.length();

    if (distance <= 0.000001) return null;

    direction.normalize();

    const ray = new THREE.Ray(start, direction);

    let closestHit = null;
    let closestDistance = distance;

    // ==========================================
    // Ground collision
    // ==========================================

    if (end.y <= this.radius) {
      const verticalDistance = start.y - end.y;

      const t =
        verticalDistance > 0
          ? THREE.MathUtils.clamp(
              (start.y - this.radius) / verticalDistance,
              0,
              1,
            )
          : 0;

      const position = start.clone().lerp(end, t);

      position.y = this.radius;

      closestDistance = distance * t;

      closestHit = {
        position,
        distance: closestDistance,
        type: "ground",
      };
    }

    // ==========================================
    // Static obstacle collisions
    // ==========================================

    for (const collider of this.colliders) {
      const expandedBox = collider.box.clone().expandByScalar(this.radius);

      const hit = expandedBox.containsPoint(start)
        ? start.clone()
        : ray.intersectBox(expandedBox, new THREE.Vector3());

      if (!hit) continue;

      const hitDistance = start.distanceTo(hit);

      if (hitDistance <= closestDistance) {
        closestDistance = hitDistance;

        closestHit = {
          position: hit,
          distance: hitDistance,
          type: "static",
          collider,
        };
      }
    }

    // ==========================================
    // Dynamic obstacle collisions
    // ==========================================

    for (const collider of this.dynamicColliders) {
      const hit = collider.checkSnowball?.(start, end, this.radius);

      if (!hit) continue;

      if (hit.distance <= closestDistance) {
        closestDistance = hit.distance;

        closestHit = {
          ...hit,
          type: "dynamic",
          collider,
        };
      }
    }

    return closestHit;
  }

  // ==========================================
  // Snow impact effect
  // ==========================================

  createImpact(position) {
    const particleCount = 24;

    for (let i = 0; i < particleCount; i++) {
      const mesh = new THREE.Mesh(this.particleGeometry, this.particleMaterial);

      mesh.position.copy(position);

      const size = THREE.MathUtils.randFloat(0.5, 1.5);

      mesh.scale.setScalar(size);

      this.scene.add(mesh);

      const velocity = new THREE.Vector3(
        THREE.MathUtils.randFloat(-2.5, 2.5),
        THREE.MathUtils.randFloat(0.5, 3.5),
        THREE.MathUtils.randFloat(-2.5, 2.5),
      );

      this.particles.push({
        mesh,
        velocity,
        size,
        lifetime: 0,
        maxLifetime: THREE.MathUtils.randFloat(0.4, 0.9),
      });
    }
  }

  // ==========================================
  // Update snow particles
  // ==========================================

  updateParticles(deltaTime) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const particle = this.particles[i];

      particle.lifetime += deltaTime;

      particle.velocity.y -= this.gravity * deltaTime;

      particle.mesh.position.addScaledVector(particle.velocity, deltaTime);

      const progress = particle.lifetime / particle.maxLifetime;

      // Gradually shrink the snow particles
      particle.mesh.scale.setScalar(particle.size * Math.max(0, 1 - progress));

      // Prevent particles falling through the ground
      if (particle.mesh.position.y < 0.045) {
        particle.mesh.position.y = 0.045;
        particle.velocity.set(0, 0, 0);
      }

      if (progress >= 1) {
        this.scene.remove(particle.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  // ==========================================
  // Update projectiles
  // ==========================================

  update(deltaTime) {
    deltaTime = Math.min(deltaTime, 0.05);

    if (deltaTime <= 0) return;

    // Smaller steps improve projectile collision
    const steps = Math.max(1, Math.ceil(deltaTime / (1 / 120)));

    const dt = deltaTime / steps;

    for (let i = this.snowballs.length - 1; i >= 0; i--) {
      const snowball = this.snowballs[i];

      let removeSnowball = false;

      for (let step = 0; step < steps; step++) {
        snowball.lifetime += dt;

        const previousPosition = snowball.mesh.position.clone();

        // Apply gravity
        snowball.velocity.y -= this.gravity * dt;

        // Move projectile
        snowball.mesh.position.addScaledVector(snowball.velocity, dt);

        const hit = this.checkCollision(
          previousPosition,
          snowball.mesh.position,
        );

        if (hit) {
          // Transfer momentum to moving objects
          if (hit.type === "dynamic") {
            hit.collider.pushFromSnowball?.(snowball.velocity, hit);
          }

          // Existing snow explosion effect
          this.createImpact(hit.position);

          removeSnowball = true;
          break;
        }

        if (snowball.lifetime >= this.maxLifetime) {
          removeSnowball = true;
          break;
        }
      }

      if (removeSnowball) {
        this.scene.remove(snowball.mesh);
        this.snowballs.splice(i, 1);
      }
    }

    this.updateParticles(deltaTime);
  }

  // ==========================================
  // Cleanup
  // ==========================================

  destroy() {
    this.cancelHeldSnowball();

    for (const snowball of this.snowballs) {
      this.scene.remove(snowball.mesh);
    }

    for (const particle of this.particles) {
      this.scene.remove(particle.mesh);
    }

    this.snowballs.length = 0;
    this.particles.length = 0;
    this.colliders.length = 0;

    this.dynamicColliders.clear();

    this.geometry.dispose();
    this.material.dispose();

    this.particleGeometry.dispose();
    this.particleMaterial.dispose();
  }
}
