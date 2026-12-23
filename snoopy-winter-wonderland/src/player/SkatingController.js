import * as THREE from "three";

export class SkatingController {
  constructor(pond, options = {}) {
    this.pond = pond;
    this.config = {
      skateSpeed: 6,
      boostSpeed: 9,
      acceleration: 5.5,
      boostAcceleration: 8,
      turningAcceleration: 8,
      braking: 12,
      friction: 0.45,
      airFriction: 0.15,
      rotationSpeed: 6,
      jumpForce: 5,
      stopThreshold: 0.18,
      edgeTolerance: 0.15,
      maxLean: THREE.MathUtils.degToRad(10),
      ...options,
    };
    this.active = false;
    this.velocity = new THREE.Vector3();
    this.targetVelocity = new THREE.Vector3();
    this.velocityDifference = new THREE.Vector3();
    this.heading = new THREE.Vector3();
    this.inputDirection = new THREE.Vector3();
    this.lean = 0;
  }

  containsPosition(position) {
    const t = this.active ? this.config.edgeTolerance : 0;
    const x = (position.x - this.pond.x) / (this.pond.width / 2 + t);
    const z = (position.z - this.pond.z) / (this.pond.depth / 2 + t);
    return x * x + z * z <= 1;
  }

  enter(direction, speed) {
    if (this.active) return;
    this.active = true;
    this.velocity.copy(direction);
    this.velocity.y = 0;
    this.velocity
      .normalize()
      .multiplyScalar(Math.min(speed, this.config.boostSpeed));
    this.lean = 0;
  }

  exit() {
    this.active = false;
    this.stop();
  }

  stop() {
    this.velocity.set(0, 0, 0);
    this.targetVelocity.set(0, 0, 0);
    this.velocityDifference.set(0, 0, 0);
    this.lean = 0;
  }

  update(dt, direction, boosting, grounded) {
    if (!this.active || dt <= 0) return;
    const c = this.config;
    const maxSpeed = boosting ? c.boostSpeed : c.skateSpeed;
    this.inputDirection.copy(direction);
    this.inputDirection.y = 0;
    const hasInput = this.inputDirection.lengthSq() > 0.0001;
    if (grounded && hasInput) {
      this.inputDirection.normalize();
      const speed = this.getSpeed();
      this.heading.copy(this.velocity).normalize();
      const alignment = speed > 0.1 ? this.heading.dot(this.inputDirection) : 1;
      this.targetVelocity.copy(this.inputDirection).multiplyScalar(maxSpeed);
      // Opposite input brakes before accelerating in the new direction.
      if (alignment < -0.55 && speed > 0.25) {
        this.velocity.multiplyScalar(
          Math.max(0, speed - c.braking * dt) / speed,
        );
      } else {
        const acceleration =
          alignment < 0.85
            ? c.turningAcceleration
            : boosting
              ? c.boostAcceleration
              : c.acceleration;
        this.velocityDifference.copy(this.targetVelocity).sub(this.velocity);
        this.velocityDifference.clampLength(0, acceleration * dt);
        this.velocity.add(this.velocityDifference);
      }
    } else {
      this.velocity.multiplyScalar(
        Math.exp(-(grounded ? c.friction : c.airFriction) * dt),
      );
      if (this.getSpeed() < c.stopThreshold) this.velocity.set(0, 0, 0);
    }
    this.velocity.y = 0;
    this.velocity.clampLength(0, c.boostSpeed);
  }

  updateRotation(player, dt) {
    if (!this.active) return;
    let targetLean = 0;
    if (this.getSpeed() > 0.1) {
      const target = Math.atan2(this.velocity.x, this.velocity.z);
      const difference = Math.atan2(
        Math.sin(target - player.rotation.y),
        Math.cos(target - player.rotation.y),
      );
      player.rotation.y +=
        difference * (1 - Math.exp(-this.config.rotationSpeed * dt));
      targetLean =
        -THREE.MathUtils.clamp(
          difference * 0.45,
          -this.config.maxLean,
          this.config.maxLean,
        ) * Math.min(1, this.getSpeed() / 3);
    }
    this.lean = THREE.MathUtils.lerp(
      this.lean,
      targetLean,
      1 - Math.exp(-7 * dt),
    );
  }

  getSpeed() {
    return this.velocity.length();
  }
  isMoving() {
    return this.getSpeed() > this.config.stopThreshold;
  }
  getAnimationSpeed() {
    return THREE.MathUtils.clamp(this.getSpeed() / 5, 0.4, 1.65);
  }
}
