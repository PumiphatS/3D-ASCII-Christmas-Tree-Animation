import * as THREE from "three";

export class WoodstockController {
  constructor(group, model, snoopy, collisionSystem) {
    this.group = group;
    this.model = model;
    this.snoopy = snoopy;
    this.collisionSystem = collisionSystem;

    // ======================================
    // Collision configuration
    // ======================================

    this.collisionRadius = 0.25;
    this.characterHeight = 0.75;
    this.safetyMargin = 0.1;
    this.detectionDistance = 2;

    this.avoidanceSide = 0;
    this.probeEnd = new THREE.Vector3();
    this.collisionCenter = new THREE.Vector3();

    // ======================================
    // Ground movement configuration
    // ======================================

    this.followDistance = 1.5;
    this.walkStartDistance = 2.0;
    this.runStartDistance = 4.5;
    this.runStopDistance = 3.0;

    this.walkSpeed = 3.5;
    this.runSpeed = 6.0;

    this.acceleration = 8;
    this.deceleration = 10;
    this.rotationSpeed = 6;

    // ======================================
    // Flight configuration
    // ======================================

    this.flyStartDistance = 8;
    this.flySpeed = 11;
    this.flightHeight = 3.0;

    // Adaptive flight altitude
    this.flightClearance = 0.8;
    this.flightLookAhead = 10.0;
    this.altitudeResponse = 5.0;

    this.flightProbe = new THREE.Vector3();
    this.landingProbe = new THREE.Vector3();

    this.hoverDistance = 3.0;
    this.hoverDuration = 0.35;
    this.landingDistance = 3.5;

    this.flightAcceleration = 10;
    this.flightDeceleration = 12;

    // ======================================
    // State management
    // ======================================

    this.state = "Idle";
    this.stateTime = 0;

    this.groundHeight = group.position.y;
    this.takeoffStartHeight = this.groundHeight;
    this.landingStartHeight = this.groundHeight;

    // ======================================
    // Movement physics
    // ======================================

    this.velocity = new THREE.Vector3();
    this.desiredVelocity = new THREE.Vector3();
    this.velocityChange = new THREE.Vector3();

    this.direction = new THREE.Vector3();
    this.targetPosition = new THREE.Vector3();

    this.targetQuaternion = new THREE.Quaternion();
    this.upAxis = new THREE.Vector3(0, 1, 0);

    // ======================================
    // Dance interaction
    // ======================================

    this.danceRequested = false;
    this.danceOffset = new THREE.Vector3(1.4, 0, 0);
    this.dancePosition = new THREE.Vector3();
    this.danceTolerance = 0.15;
    this.danceApproachSpeed = 2.5;
    this.danceFacing = new THREE.Quaternion();

    // ======================================
    // Companion reactions
    // ======================================

    this.reaction = null;
    this.reactionTime = 0;
    this.reactionStarted = false;

    this.reactionDirection = new THREE.Vector3();
    this.reactionQuaternion = new THREE.Quaternion();

    this.reactionDistance = 3.5;
    this.reactionRotationSpeed = 8;
  }

  // ==========================================
  // 1. Change state
  // ==========================================

  setState(newState) {
    if (this.state === newState) return;

    this.state = newState;
    this.stateTime = 0;

    if (newState === "Takeoff") {
      this.takeoffStartHeight = this.group.position.y;
    }

    if (newState === "Landing") {
      this.landingStartHeight = this.group.position.y;
    }

    this.model.play(newState);

    console.log("Woodstock state:", newState);
  }

  // ==========================================
  // 2. Get animation duration
  // ==========================================

  getAnimationDuration(name, fallback) {
    const action = this.model.animations[name];

    return action ? action.getClip().duration : fallback;
  }

  // ==========================================
  // 3. Smooth curved interpolation
  // ==========================================

  smootherStep(value) {
    const t = THREE.MathUtils.clamp(value, 0, 1);

    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  // ==========================================
  // 4. Obstacle detection
  // ==========================================

  isDirectionBlocked(direction, distance) {
    this.probeEnd
      .copy(this.group.position)
      .addScaledVector(direction, distance);

    const position = this.group.position;

    const paddedRadius = this.collisionRadius + this.safetyMargin;

    const insideMargin = this.collisionSystem.colliders.some(
      ({ box }) =>
        position.y < box.max.y &&
        position.y + this.characterHeight > box.min.y &&
        position.x >= box.min.x - paddedRadius &&
        position.x <= box.max.x + paddedRadius &&
        position.z >= box.min.z - paddedRadius &&
        position.z <= box.max.z + paddedRadius,
    );

    // Allow movement away from an obstacle
    // when already inside its safety margin.
    if (insideMargin) {
      const step = Math.min(distance, 0.2);

      this.collisionCenter.copy(position).addScaledVector(direction, step);

      this.collisionCenter.y += this.characterHeight / 2;

      return this.collisionSystem.checkCollision(
        this.collisionCenter,
        this.collisionRadius,
        this.characterHeight / 2,
      );
    }

    return this.collisionSystem.isPathBlocked(
      position,
      this.probeEnd,
      paddedRadius,
      this.characterHeight,
    );
  }

  // ==========================================
  // 5. Intelligent obstacle avoidance
  // ==========================================

  getAvoidanceDirection(direction, distance, braking) {
    const direct = direction.clone().normalize();

    const lookAhead = Math.min(
      distance,
      Math.max(
        this.detectionDistance,
        this.velocity.lengthSq() / (2 * braking) + 0.5,
      ),
    );

    // Direct path is clear
    if (!this.isDirectionBlocked(direct, lookAhead)) {
      this.avoidanceSide = 0;

      return direct;
    }

    // Prefer the previously selected side
    const sides = this.avoidanceSide
      ? [this.avoidanceSide, -this.avoidanceSide]
      : [1, -1];

    const angles = [30, 45, 60, 90, 120, 150];

    // Search for an alternative direction
    for (const side of sides) {
      for (const angle of angles) {
        const candidate = direct
          .clone()
          .applyAxisAngle(this.upAxis, THREE.MathUtils.degToRad(angle * side));

        if (!this.isDirectionBlocked(candidate, lookAhead)) {
          this.avoidanceSide = side;

          return candidate;
        }
      }
    }

    // No safe direction available
    return direct.set(0, 0, 0);
  }

  // ==========================================
  // Calculate safe flight altitude
  // ==========================================

  getRequiredFlightHeight() {
    let requiredHeight = this.groundHeight + this.flightHeight;

    const position = this.group.position;

    const direction = this.direction.clone().normalize();

    const lookAhead = Math.max(
      this.flightLookAhead,
      this.velocity.length() * 0.8,
    );

    const ray = new THREE.Ray(position, direction);

    const hit = new THREE.Vector3();

    for (const collider of this.collisionSystem.colliders) {
      const box = collider.box;

      const expandedBox = box.clone();

      // Horizontal safety clearance
      expandedBox.min.x -= 0.5;
      expandedBox.max.x += 0.5;

      expandedBox.min.z -= 0.5;
      expandedBox.max.z += 0.5;

      // Ignore current altitude when detecting
      // obstacles ahead.
      expandedBox.min.y = position.y - 1;
      expandedBox.max.y = position.y + 1;

      const inside = expandedBox.containsPoint(position);

      const intersection = ray.intersectBox(expandedBox, hit);

      if (inside || (intersection && position.distanceTo(hit) <= lookAhead)) {
        requiredHeight = Math.max(
          requiredHeight,
          box.max.y + this.flightClearance,
        );
      }
    }

    return requiredHeight;
  }

  // ==========================================
  // Smooth altitude adjustment
  // ==========================================

  updateFlightAltitude(deltaTime) {
    const targetHeight = this.getRequiredFlightHeight();

    this.group.position.y = THREE.MathUtils.lerp(
      this.group.position.y,
      targetHeight,
      1 - Math.exp(-this.altitudeResponse * deltaTime),
    );
  }

  // ==========================================
  // Check whether landing is safe
  // ==========================================

  canLandSafely() {
    const position = this.group.position;

    const halfHeight = this.characterHeight / 2;

    const direction = this.direction.clone().normalize();

    const landingTravel = Math.max(
      0,
      this.direction.length() - this.followDistance,
    );

    const steps = Math.max(1, Math.ceil(landingTravel / 0.2));

    // Check the ground beneath Woodstock
    // and along his intended landing path.
    for (let i = 0; i <= steps; i++) {
      const distance = landingTravel * (i / steps);

      this.landingProbe.copy(position).addScaledVector(direction, distance);

      this.landingProbe.y = this.groundHeight + halfHeight;

      if (
        this.collisionSystem.checkCollision(
          this.landingProbe,
          this.collisionRadius + 0.2,
          halfHeight,
        )
      ) {
        return false;
      }
    }

    return true;
  }

  // ==========================================
  // 6. Calculate desired movement
  // ==========================================

  calculateMovement(maxSpeed, distance, stopDistance, braking) {
    const flying =
      this.state === "Takeoff" ||
      this.state === "Fly" ||
      this.state === "Hover";

    // Do not stop above an obstacle
    if (flying && !this.canLandSafely()) {
      stopDistance = 0;
    }

    const remaining = Math.max(0, distance - stopDistance);

    const brakingSpeed = Math.sqrt(2 * braking * remaining);

    let speed = Math.min(maxSpeed, brakingSpeed);

    let safeDirection;

    if (flying) {
      // Airborne movement prioritizes
      // flying directly toward Snoopy.
      safeDirection = this.direction.clone().normalize();

      const requiredHeight = this.getRequiredFlightHeight();

      // Reduce forward speed while climbing
      if (this.group.position.y < requiredHeight - 0.15) {
        speed *= 0.35;
      }
    } else {
      // Ground movement avoids obstacles
      safeDirection = this.getAvoidanceDirection(
        this.direction,
        remaining,
        braking,
      );
    }

    this.desiredVelocity.copy(safeDirection).multiplyScalar(speed);
  }

  // ==========================================
  // 7. Apply acceleration and deceleration
  // ==========================================

  applyMovement(deltaTime, airborne = false) {
    const currentSpeed = this.velocity.length();

    const desiredSpeed = this.desiredVelocity.length();

    const accelerating = desiredSpeed > currentSpeed;

    const rate = airborne
      ? accelerating
        ? this.flightAcceleration
        : this.flightDeceleration
      : accelerating
        ? this.acceleration
        : this.deceleration;

    this.velocityChange.subVectors(this.desiredVelocity, this.velocity);

    const maxChange = rate * deltaTime;

    if (this.velocityChange.length() > maxChange) {
      this.velocityChange.setLength(maxChange);
    }

    this.velocity.add(this.velocityChange);

    // Stop completely when velocity is very small
    if (this.velocity.length() < 0.03 && desiredSpeed === 0) {
      this.velocity.set(0, 0, 0);
    }

    // ======================================
    // Physical collision prevention
    // ======================================

    const halfHeight = this.characterHeight / 2;

    const position = this.group.position;

    // Resolve horizontal movement separately
    // along the X and Z axes.
    for (const axis of ["x", "z"]) {
      const displacement = this.velocity[axis] * deltaTime;

      this.collisionCenter.copy(position);

      // Woodstock's origin is at his feet.
      // Collision detection requires body center.
      this.collisionCenter.y += halfHeight;

      this.collisionCenter[axis] += displacement;

      const colliding = this.collisionSystem.checkCollision(
        this.collisionCenter,
        this.collisionRadius,
        halfHeight,
      );

      if (!colliding) {
        position[axis] += displacement;
      } else {
        this.velocity[axis] = 0;
      }
    }

    // ======================================
    // Smooth character rotation
    // ======================================

    if (this.velocity.lengthSq() > 0.01) {
      const angle = Math.atan2(this.velocity.x, this.velocity.z);

      this.targetQuaternion.setFromAxisAngle(this.upAxis, angle);

      this.group.quaternion.slerp(
        this.targetQuaternion,
        1 - Math.exp(-this.rotationSpeed * deltaTime),
      );
    }
  }

  // ==========================================
  // 8. Main companion AI
  // ==========================================

  // ==========================================
  // Request or cancel synchronized dancing
  // ==========================================

  setDanceRequested(requested) {
    this.danceRequested = requested;

    if (!requested && this.state === "Dance") {
      this.setState("Idle");
    }
  }

  // ==========================================
  // Calculate dance formation
  // ==========================================

  getDancePosition() {
    this.dancePosition
      .copy(this.danceOffset)
      .applyQuaternion(this.snoopy.quaternion)
      .add(this.snoopy.position);

    this.dancePosition.y = this.groundHeight;

    return this.dancePosition;
  }

  // ==========================================
  // Handle dance interaction
  // ==========================================

  updateDance(deltaTime) {
    if (!this.danceRequested) return false;

    // Finish flying and landing first
    const airborne = ["Takeoff", "Fly", "Hover", "Landing"].includes(
      this.state,
    );

    if (airborne) return false;

    const target = this.getDancePosition();

    // Make sure the dance position is available
    this.collisionCenter.copy(target);

    this.collisionCenter.y += this.characterHeight / 2;

    if (
      this.collisionSystem.checkCollision(
        this.collisionCenter,
        this.collisionRadius,
        this.characterHeight / 2,
      )
    ) {
      if (this.state === "Dance") {
        this.setState("Idle");
      }

      return false;
    }

    this.direction.subVectors(target, this.group.position);

    this.direction.y = 0;

    const distance = this.direction.length();

    // Move beside Snoopy
    if (distance > this.danceTolerance) {
      this.setState("Walk");

      this.calculateMovement(
        this.danceApproachSpeed,
        distance,
        0,
        this.deceleration,
      );

      this.applyMovement(deltaTime);

      return true;
    }

    // Smoothly stop before dancing
    this.desiredVelocity.set(0, 0, 0);

    this.applyMovement(deltaTime);

    // Align with Snoopy's facing direction
    this.danceFacing.copy(this.snoopy.quaternion);

    this.group.quaternion.slerp(this.danceFacing, 1 - Math.exp(-8 * deltaTime));

    // Begin dancing after stopping and turning
    if (
      this.velocity.length() < 0.1 &&
      this.group.quaternion.angleTo(this.danceFacing) < 0.1
    ) {
      this.setState("Dance");
    }

    return true;
  }

  // ==========================================
  // Start a companion reaction
  // ==========================================

  triggerReaction(type) {
    if (!this.model.model) return;

    const airborne = ["Takeoff", "Fly", "Hover", "Landing"].includes(
      this.state,
    );

    // Do not interrupt flying or dancing
    if (airborne || this.danceRequested) return;

    const distance = Math.hypot(
      this.snoopy.position.x - this.group.position.x,
      this.snoopy.position.z - this.group.position.z,
    );

    // Only react when close enough to Snoopy
    if (distance > this.reactionDistance) return;

    this.reaction = type;
    this.reactionTime = 0;
    this.reactionStarted = false;

    console.log("Woodstock reaction:", type);
  }

  // ==========================================
  // Cancel the current reaction
  // ==========================================

  cancelReaction() {
    if (!this.reaction) return;

    this.reaction = null;
    this.reactionTime = 0;
    this.reactionStarted = false;

    if (this.state === "Celebrate") {
      this.setState("Idle");
    }
  }

  // ==========================================
  // Update companion reactions
  // ==========================================

  updateReaction(deltaTime) {
    if (!this.reaction) return false;

    // Dancing has higher priority
    if (this.danceRequested) {
      this.cancelReaction();
      return false;
    }

    const distance = Math.hypot(
      this.snoopy.position.x - this.group.position.x,
      this.snoopy.position.z - this.group.position.z,
    );

    // Resume following if Snoopy moves away
    if (distance > this.reactionDistance) {
      this.cancelReaction();
      return false;
    }

    // Gradually stop moving
    this.desiredVelocity.set(0, 0, 0);
    this.applyMovement(deltaTime);

    if (this.velocity.length() > 0.1) {
      return true;
    }

    // ======================================
    // WAVE REACTION
    // ======================================

    if (this.reaction === "Wave") {
      this.reactionDirection.subVectors(
        this.snoopy.position,
        this.group.position,
      );
    }

    // ======================================
    // SNOWBALL REACTION
    // ======================================

    if (this.reaction === "Throw") {
      this.reactionDirection
        .set(0, 0, 1)
        .applyQuaternion(this.snoopy.quaternion);
    }

    this.reactionDirection.y = 0;

    // Smoothly turn toward the target
    if (this.reactionDirection.lengthSq() > 0.001) {
      this.reactionDirection.normalize();

      const angle = Math.atan2(
        this.reactionDirection.x,
        this.reactionDirection.z,
      );

      this.reactionQuaternion.setFromAxisAngle(this.upAxis, angle);

      this.group.quaternion.slerp(
        this.reactionQuaternion,
        1 - Math.exp(-this.reactionRotationSpeed * deltaTime),
      );
    }

    // Start animation after turning
    if (!this.reactionStarted) {
      this.setState("Idle");

      if (this.group.quaternion.angleTo(this.reactionQuaternion) > 0.15) {
        return true;
      }

      this.reactionStarted = true;
      this.reactionTime = 0;

      if (this.reaction === "Wave") {
        this.setState("Celebrate");
      }
    }

    this.reactionTime += deltaTime;

    // Determine reaction duration
    const duration =
      this.reaction === "Wave"
        ? this.getAnimationDuration("Celebrate", 2)
        : 1.5;

    // Return to normal companion behavior
    if (this.reactionTime >= duration) {
      this.cancelReaction();
      return false;
    }

    return true;
  }

  update(deltaTime) {
    if (!this.model.model) return;

    deltaTime = Math.min(deltaTime, 0.05);

    this.stateTime += deltaTime;

    // Dance interaction takes priority
    // over normal ground following.

    // Priority 1: Synchronized dancing
    if (this.updateDance(deltaTime)) {
      return;
    }

    // Priority 2: Companion reactions
    if (this.updateReaction(deltaTime)) {
      return;
    }

    // Priority 3:
    // Normal following and flight

    this.targetPosition.copy(this.snoopy.position);

    this.direction.subVectors(this.targetPosition, this.group.position);

    this.direction.y = 0;

    const distance = this.direction.length();

    const airHeight = this.groundHeight + this.flightHeight;

    const currentSpeed = this.velocity.length();

    this.desiredVelocity.set(0, 0, 0);

    let airborne = false;

    switch (this.state) {
      // ======================================
      // IDLE
      // ======================================

      case "Idle":
        if (distance > this.flyStartDistance) {
          this.setState("Takeoff");
        } else if (distance > this.runStartDistance) {
          this.setState("Run");
        } else if (distance > this.walkStartDistance) {
          this.setState("Walk");
        }

        break;

      // ======================================
      // WALK
      // ======================================

      case "Walk":
        this.calculateMovement(
          this.walkSpeed,
          distance,
          this.followDistance,
          this.deceleration,
        );

        if (distance > this.flyStartDistance) {
          this.setState("Takeoff");
        } else if (distance > this.runStartDistance) {
          this.setState("Run");
        } else if (
          distance <= this.followDistance + 0.05 &&
          currentSpeed < 0.1
        ) {
          this.setState("Idle");
        }

        break;

      // ======================================
      // RUN
      // ======================================

      case "Run":
        this.calculateMovement(
          this.runSpeed,
          distance,
          this.followDistance,
          this.deceleration,
        );

        if (distance > this.flyStartDistance) {
          this.setState("Takeoff");
        } else if (distance < this.runStopDistance) {
          this.setState("Walk");
        }

        break;

      // ======================================
      // TAKEOFF
      // ======================================

      case "Takeoff": {
        airborne = true;

        const duration = this.getAnimationDuration("Takeoff", 0.83);

        const progress = this.smootherStep(this.stateTime / duration);

        // Determine safe altitude before takeoff
        const requiredHeight = this.getRequiredFlightHeight();

        this.group.position.y = THREE.MathUtils.lerp(
          this.takeoffStartHeight,
          requiredHeight,
          progress,
        );

        const speed = THREE.MathUtils.lerp(
          this.runSpeed,
          this.flySpeed,
          progress,
        );

        this.calculateMovement(
          speed,
          distance,
          this.followDistance,
          this.flightDeceleration,
        );

        if (this.stateTime >= duration) {
          this.setState("Fly");
        }

        break;
      }

      // ======================================
      // FLY
      // ======================================

      case "Fly":
        airborne = true;

        this.group.position.y = airHeight;

        this.calculateMovement(
          this.flySpeed,
          distance,
          this.followDistance,
          this.flightDeceleration,
        );

        if (distance <= this.landingDistance) {
          this.setState("Landing");
        }

        break;

      // ======================================
      // HOVER
      // ======================================

      case "Hover":
        airborne = true;

        this.group.position.y = airHeight;

        this.calculateMovement(
          2,
          distance,
          this.followDistance,
          this.flightDeceleration,
        );

        if (distance > this.hoverDistance + 1.5) {
          this.setState("Fly");
        } else if (this.stateTime >= this.hoverDuration) {
          this.setState("Landing");
        }

        break;

      // ======================================
      // LANDING
      // ======================================

      case "Landing": {
        airborne = true;

        const duration = this.getAnimationDuration("Landing", 1.0);

        const t = THREE.MathUtils.clamp(this.stateTime / duration, 0, 1);

        const curve = this.smootherStep(t);

        // Smooth vertical descent
        this.group.position.y = THREE.MathUtils.lerp(
          this.landingStartHeight,
          this.groundHeight,
          curve,
        );

        // Gradually reduce forward speed
        const landingSpeed = THREE.MathUtils.lerp(
          this.flySpeed,
          this.walkSpeed,
          curve,
        );

        this.calculateMovement(
          landingSpeed,
          distance,
          this.followDistance,
          this.flightDeceleration,
        );

        if (t >= 1) {
          this.group.position.y = this.groundHeight;

          if (distance > this.runStartDistance) {
            this.setState("Run");
          } else if (
            distance > this.followDistance + 0.05 ||
            currentSpeed > 0.1
          ) {
            this.setState("Walk");
          } else {
            this.setState("Idle");
          }
        }

        break;
      }
    }

    // Always update movement physics
    this.applyMovement(deltaTime, airborne);
  }
}
