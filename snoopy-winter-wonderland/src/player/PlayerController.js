import * as THREE from "three";

export class PlayerController {
  constructor(player, input, camera, collisionSystem) {
    this.player = player;
    this.input = input;
    this.camera = camera;
    this.collisionSystem = collisionSystem;

    // ======================================
    // CHARACTER DIMENSIONS
    // ======================================

    this.radius = 0.38;
    this.collisionHeight = 1.82;
    this.visualHalfHeight = 1;
    this.stepHeight = 0.3;

    // ======================================
    // MOVEMENT SETTINGS
    // ======================================

    this.walkSpeed = 4;
    this.runSpeed = 8;

    this.gravity = 20;
    this.jumpForce = 14;

    this.grounded = true;
    this.jumpHeld = false;

    this.isMoving = false;
    this.isRunning = false;

    // ======================================
    // MOVEMENT VECTORS
    // ======================================

    this.velocity = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.displacement = new THREE.Vector3();

    this.forward = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);

    // ======================================
    // TIRE SWING SETTINGS
    // ======================================

    this.isRiding = false;
    this.currentSwing = null;

    // ======================================
    // ROOFTOP SLEEPING SETTINGS
    // ======================================

    this.isSleeping = false;
    this.currentSleep = null;

    this.sleepPosition = new THREE.Vector3();
    this.sleepQuaternion = new THREE.Quaternion();

    // ======================================
    // MOMENTUM SETTINGS
    // ======================================

    this.airMomentum = new THREE.Vector3();
    this.airMomentumDamping = 1.5;

    this.dynamicCollisionCooldown = 0;

    this.skatingController = null;
    this.isSkating = false;

    this.horizontalVelocity = new THREE.Vector3();

    // ======================================
    // CREATE PLAYER CAPSULE
    // ======================================

    const feetPosition = player.position.clone();

    feetPosition.y -= this.visualHalfHeight;

    this.capsule = collisionSystem.createCapsule(
      feetPosition,
      this.radius,
      this.collisionHeight,
    );

    this.maxPhysicsStep = 1 / 180;
  }

  setSkatingController(controller) {
    this.skatingController = controller;
  }

  updateSkatingState() {
    if (!this.skatingController) return;

    const insidePond = this.skatingController.containsPosition(
      this.capsule.start,
    );

    const canSkate = insidePond && !this.isRiding && !this.isSleeping;

    if (canSkate && this.grounded && !this.isSkating) {
      const speed = this.isRunning ? this.runSpeed : this.walkSpeed;

      this.skatingController.enter(this.direction, speed);

      this.isSkating = true;
    }

    if (!canSkate && this.isSkating) {
      this.skatingController.exit();

      this.isSkating = false;
      this.isMoving = this.direction.lengthSq() > 0.0001;
      this.isRunning =
        this.isMoving &&
        (this.input.isPressed("ShiftLeft") ||
          this.input.isPressed("ShiftRight"));
    }
  }

  // ======================================
  // MOUNT TIRE SWING
  // ======================================

  mountSwing(swing) {
    if (!swing || this.isRiding || this.isSleeping) {
      return false;
    }

    if (!this.grounded) return false;

    if (!swing.mount(this)) return false;

    this.currentSwing = swing;
    this.isRiding = true;

    this.velocity.set(0, 0, 0);
    this.direction.set(0, 0, 0);
    this.airMomentum.set(0, 0, 0);

    this.isMoving = false;
    this.isRunning = false;
    this.grounded = false;

    this.jumpHeld = this.input.isPressed("Space");

    this.syncRidingPosition();

    console.log("Snoopy mounted the tire swing!");

    return true;
  }

  // ======================================
  // FOLLOW MOVING TIRE
  // ======================================

  syncRidingPosition() {
    if (!this.currentSwing) return;

    const position = this.currentSwing.getSeatPosition();

    this.player.position.copy(position);

    this.player.quaternion.copy(this.currentSwing.getSeatQuaternion());

    const capsuleStart = position.clone();

    capsuleStart.y += this.radius - this.visualHalfHeight;

    this.capsule.translate(capsuleStart.sub(this.capsule.start));

    this.player.updateMatrixWorld(true);
  }

  // ======================================
  // RIDING INPUT
  // ======================================

  updateRiding() {
    if (!this.currentSwing) return;

    let swingInput = 0;

    if (this.input.isPressed("KeyW")) {
      swingInput += 1;
    }

    if (this.input.isPressed("KeyS")) {
      swingInput -= 1;
    }

    this.currentSwing.setRiderInput(swingInput);

    this.syncRidingPosition();

    const jumpPressed = this.input.isPressed("Space");

    if (jumpPressed && !this.jumpHeld) {
      this.dismountSwing(true);
    }

    this.jumpHeld = jumpPressed;
  }

  // ======================================
  // DISMOUNT / JUMP OFF TIRE SWING
  // ======================================

  dismountSwing(jumpOff = false) {
    if (!this.isRiding || !this.currentSwing) {
      return false;
    }

    const swing = this.currentSwing;

    const seatVelocity = swing.getSeatVelocity();

    const exitDirection = swing.getWorldAxis();

    exitDirection.y = 0;
    exitDirection.normalize();

    const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(
      this.player.quaternion,
    );

    const yaw = Math.atan2(facing.x, facing.z);

    // Find a safe exit beside the tire

    const originalCapsule = this.capsule.clone();

    const exitOffsets = [1.1, -1.1, 1.6, -1.6];

    let safeExit = false;

    for (const offset of exitOffsets) {
      const candidate = originalCapsule.clone();

      candidate.translate(exitDirection.clone().multiplyScalar(offset));

      if (candidate.start.y < this.radius) {
        candidate.translate(
          new THREE.Vector3(0, this.radius - candidate.start.y, 0),
        );
      }

      if (!this.collisionSystem.checkCapsule(candidate)) {
        this.capsule.start.copy(candidate.start);
        this.capsule.end.copy(candidate.end);

        safeExit = true;
        break;
      }
    }

    if (!safeExit) {
      console.warn("No safe swing exit available");
      return false;
    }

    swing.dismount();

    this.currentSwing = null;
    this.isRiding = false;

    // Restore upright rotation

    this.player.rotation.set(0, yaw, 0);

    this.velocity.set(0, seatVelocity.y + (jumpOff ? this.jumpForce : 0), 0);

    this.airMomentum.set(seatVelocity.x, 0, seatVelocity.z);

    this.airMomentum.clampLength(0, 8);

    this.grounded = false;

    this.dynamicCollisionCooldown = 0.35;

    this.jumpHeld = this.input.isPressed("Space");

    this.syncPlayerPosition();

    console.log(
      jumpOff ? "Snoopy jumped off the swing!" : "Snoopy dismounted the swing!",
    );

    return true;
  }

  // ======================================
  // START ROOFTOP SLEEPING
  // ======================================

  startSleeping(sleepSystem, model) {
    if (
      !sleepSystem ||
      !model ||
      this.isSleeping ||
      this.isRiding ||
      !this.grounded
    ) {
      return false;
    }

    this.currentSleep = sleepSystem;
    this.isSleeping = true;

    this.velocity.set(0, 0, 0);
    this.direction.set(0, 0, 0);
    this.airMomentum.set(0, 0, 0);

    this.isMoving = false;
    this.isRunning = false;
    this.grounded = false;

    this.jumpHeld = this.input.isPressed("Space");

    // Position Snoopy using his sleeping pose

    sleepSystem.place(this.player, model);

    // Store the sleeping transform

    this.sleepPosition.copy(this.player.position);

    this.sleepQuaternion.copy(this.player.quaternion);

    this.syncSleepingPosition();

    console.log("Snoopy is sleeping on the roof!");

    return true;
  }

  // ======================================
  // MAINTAIN SLEEPING POSITION
  // ======================================

  syncSleepingPosition() {
    if (!this.currentSleep) return;

    this.player.position.copy(this.sleepPosition);

    this.player.quaternion.copy(this.sleepQuaternion);

    // Synchronize the player capsule

    const capsuleStart = this.sleepPosition.clone();

    capsuleStart.y += this.radius - this.visualHalfHeight;

    this.capsule.translate(capsuleStart.sub(this.capsule.start));

    this.player.updateMatrixWorld(true);
  }

  // ======================================
  // UPDATE SLEEPING STATE
  // ======================================

  updateSleeping() {
    if (!this.currentSleep) return;

    this.syncSleepingPosition();

    const jumpPressed = this.input.isPressed("Space");

    // Space wakes Snoopy and jumps off

    if (jumpPressed && !this.jumpHeld) {
      this.stopSleeping(true);
    }

    this.jumpHeld = jumpPressed;
  }

  // ======================================
  // WAKE UP / JUMP OFF ROOF
  // ======================================

  stopSleeping(jumpOff = false) {
    if (!this.isSleeping || !this.currentSleep) {
      return false;
    }

    const sleepSystem = this.currentSleep;

    const exitPositions = sleepSystem.getExitPositions();

    // Prefer the closest available exit

    exitPositions.sort(
      (a, b) =>
        a.distanceToSquared(this.player.position) -
        b.distanceToSquared(this.player.position),
    );

    let safeExit = null;

    // Check each exit against static geometry

    for (const position of exitPositions) {
      const candidate = this.capsule.clone();

      const targetStart = position.clone();

      targetStart.y += this.radius;

      candidate.translate(targetStart.sub(candidate.start));

      if (!this.collisionSystem.checkCapsule(candidate)) {
        safeExit = {
          capsule: candidate,
          position: position.clone(),
        };

        break;
      }
    }

    if (!safeExit) {
      console.warn("No safe rooftop exit available");

      return false;
    }

    // Calculate outward movement direction

    const exitDirection = safeExit.position.clone().sub(sleepSystem.roofPoint);

    exitDirection.y = 0;
    exitDirection.normalize();

    // Move the capsule to the safe exit

    this.capsule.start.copy(safeExit.capsule.start);

    this.capsule.end.copy(safeExit.capsule.end);

    // Clear sleeping state

    this.isSleeping = false;
    this.currentSleep = null;

    // Restore upright orientation

    const yaw = Math.atan2(exitDirection.x, exitDirection.z);

    this.player.rotation.set(0, yaw, 0);

    this.direction.set(0, 0, 0);

    this.velocity.set(0, jumpOff ? this.jumpForce : 0, 0);

    // Add outward momentum when jumping

    this.airMomentum.copy(exitDirection).multiplyScalar(jumpOff ? 3 : 0);

    this.isMoving = false;
    this.isRunning = false;
    this.grounded = false;

    this.dynamicCollisionCooldown = 0.35;

    this.jumpHeld = this.input.isPressed("Space");

    this.syncPlayerPosition();

    this.player.updateMatrixWorld(true);

    console.log(
      jumpOff ? "Snoopy jumped off the doghouse!" : "Snoopy woke up!",
    );

    return true;
  }

  // ======================================
  // NORMAL MOVEMENT INPUT
  // ======================================

  updateInput(deltaTime) {
    this.direction.set(0, 0, 0);

    this.camera.getWorldDirection(this.forward);

    this.forward.y = 0;
    this.forward.normalize();

    this.right.crossVectors(this.forward, this.up).normalize();

    if (this.input.isPressed("KeyW")) {
      this.direction.add(this.forward);
    }

    if (this.input.isPressed("KeyS")) {
      this.direction.sub(this.forward);
    }

    if (this.input.isPressed("KeyD")) {
      this.direction.add(this.right);
    }

    if (this.input.isPressed("KeyA")) {
      this.direction.sub(this.right);
    }

    this.isMoving = this.direction.lengthSq() > 0;

    this.isRunning =
      this.isMoving &&
      (this.input.isPressed("ShiftLeft") || this.input.isPressed("ShiftRight"));

    if (this.isMoving) {
      this.direction.normalize();

      if (this.isSkating) return;

      const targetRotation = Math.atan2(this.direction.x, this.direction.z);

      const difference = Math.atan2(
        Math.sin(targetRotation - this.player.rotation.y),
        Math.cos(targetRotation - this.player.rotation.y),
      );

      this.player.rotation.y += difference * (1 - Math.exp(-12 * deltaTime));
    }
  }

  // ======================================
  // NORMAL JUMP
  // ======================================

  updateJump() {
    const jumpPressed = this.input.isPressed("Space");

    if (jumpPressed && !this.jumpHeld && this.grounded) {
      this.velocity.y = this.isSkating
        ? this.skatingController.config.jumpForce
        : this.jumpForce;
      this.grounded = false;
    }

    this.jumpHeld = jumpPressed;
  }

  // ======================================
  // NORMAL PHYSICS
  // ======================================

  updatePhysics(deltaTime) {
    const speed = this.isRunning ? this.runSpeed : this.walkSpeed;

    this.dynamicCollisionCooldown = Math.max(
      0,
      this.dynamicCollisionCooldown - deltaTime,
    );

    // Walking plus inherited momentum

    if (this.isSkating) {
      this.horizontalVelocity.copy(this.skatingController.velocity);
    } else {
      this.horizontalVelocity.copy(this.direction).multiplyScalar(speed);
    }

    this.horizontalVelocity.add(this.airMomentum);

    this.displacement.copy(this.horizontalVelocity).multiplyScalar(deltaTime);

    this.collisionSystem.moveCapsuleHorizontal(
      this.capsule,
      this.displacement,
      this.stepHeight,
      this.grounded,
    );

    // ======================================
    // GRAVITY
    // ======================================

    this.velocity.y -= this.gravity * deltaTime;

    const falling = this.velocity.y <= 0;

    this.capsule.translate(
      new THREE.Vector3(0, this.velocity.y * deltaTime, 0),
    );

    // ======================================
    // STATIC COLLISIONS
    // ======================================

    const result = this.collisionSystem.resolveCapsule(
      this.capsule,
      this.velocity,
    );

    // ======================================
    // DYNAMIC COLLISIONS
    // ======================================

    const movementVelocity = this.horizontalVelocity.clone();

    movementVelocity.y = this.velocity.y;

    let hitDynamic = false;

    if (this.dynamicCollisionCooldown <= 0) {
      hitDynamic = this.collisionSystem.resolveDynamicCapsule(
        this.capsule,
        movementVelocity,
      );
    }

    if (hitDynamic) {
      const correction = this.collisionSystem.resolveCapsule(
        this.capsule,
        this.velocity,
      );

      result.grounded ||= correction.grounded;
      result.hitCeiling ||= correction.hitCeiling;
    }

    this.grounded = falling && result.grounded;

    // ======================================
    // GROUND SUPPORT PROBE
    // ======================================

    if (falling && !this.grounded) {
      const probe = this.capsule.clone();

      probe.translate(new THREE.Vector3(0, -0.012, 0));

      const support = this.collisionSystem.checkCapsule(probe);

      if (support && support.normal.y > 0.5) {
        this.grounded = true;
      }
    }

    if (this.grounded) {
      this.velocity.y = 0;
    }

    if (result.hitCeiling && this.velocity.y > 0) {
      this.velocity.y = 0;
    }

    // ======================================
    // PREVENT FALLING THROUGH TERRAIN
    // ======================================

    if (this.capsule.start.y < this.radius) {
      this.capsule.translate(
        new THREE.Vector3(0, this.radius - this.capsule.start.y, 0),
      );

      this.velocity.y = 0;
      this.grounded = true;
    }

    // ======================================
    // REDUCE INHERITED MOMENTUM
    // ======================================

    if (this.grounded) {
      this.airMomentum.set(0, 0, 0);
    } else {
      this.airMomentum.multiplyScalar(
        Math.exp(-this.airMomentumDamping * deltaTime),
      );
    }

    // ======================================
    // WORLD BOUNDARIES
    // ======================================

    const x = THREE.MathUtils.clamp(this.capsule.start.x, -95, 95);

    const z = THREE.MathUtils.clamp(this.capsule.start.z, -95, 95);

    this.capsule.translate(
      new THREE.Vector3(x - this.capsule.start.x, 0, z - this.capsule.start.z),
    );
  }

  // ======================================
  // SYNCHRONIZE VISUAL MODEL
  // ======================================

  syncPlayerPosition() {
    const feetY = this.capsule.start.y - this.radius;

    this.player.position.set(
      this.capsule.start.x,
      feetY + this.visualHalfHeight,
      this.capsule.start.z,
    );
  }

  // ======================================
  // MAIN UPDATE
  // ======================================

  update(deltaTime) {
    if (!this.collisionSystem.octreeReady) {
      return;
    }

    deltaTime = Math.min(deltaTime, 0.05);

    if (deltaTime <= 0) return;

    // STATE 1: ROOFTOP SLEEPING

    if (this.isSleeping) {
      this.updateSleeping();
      return;
    }

    // STATE 2: TIRE SWING RIDING

    if (this.isRiding) {
      this.updateRiding();
      return;
    }

    // STATE 3: NORMAL MOVEMENT

    // STATE 3: WALKING OR ICE SKATING

    this.updateInput(deltaTime);

    this.updateSkatingState();

    this.updateJump();

    const steps = Math.max(1, Math.ceil(deltaTime / this.maxPhysicsStep));

    const stepTime = deltaTime / steps;

    for (let i = 0; i < steps; i++) {
      if (this.isSkating) {
        const boosting =
          this.input.isPressed("ShiftLeft") ||
          this.input.isPressed("ShiftRight");

        this.skatingController.update(
          stepTime,
          this.direction,
          boosting,
          this.grounded,
        );
      }

      this.updatePhysics(stepTime);

      this.updateSkatingState();
    }

    if (this.isSkating) {
      this.skatingController.updateRotation(this.player, deltaTime);

      this.isMoving = this.skatingController.isMoving();

      this.isRunning =
        this.skatingController.getSpeed() >
        this.skatingController.config.skateSpeed;
    }

    this.syncPlayerPosition();
  }
}
