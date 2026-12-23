import * as THREE from "three";

export class TireSwing {
  constructor(pivot, tire) {
    this.pivot = pivot;
    this.tire = tire;

    this.restRotation = pivot.quaternion.clone();

    this.swingAxis = new THREE.Vector3(1, 0, 0);
    this.swingRotation = new THREE.Quaternion();

    this.snowballPushMultiplier = 0.08;

    // ======================================
    // PHYSICS SETTINGS
    // ======================================

    this.gravity = 9.81;
    this.damping = 0.25;

    const pivotPosition = new THREE.Vector3();
    pivot.getWorldPosition(pivotPosition);

    const tireCenter = new THREE.Box3()
      .setFromObject(tire)
      .getCenter(new THREE.Vector3());

    this.ropeLength = Math.max(0.1, pivotPosition.distanceTo(tireCenter));

    // ======================================
    // RIDING SETTINGS
    // ======================================

    this.rider = null;
    this.riderInput = 0;

    this.riderStrength = 2.8;

    this.seatCenter = this.pivot.worldToLocal(tireCenter.clone());

    // Fine-tune Snoopy's position on the tire
    this.seatHeight = 0.35;
    this.seatForwardOffset = 0.1;
    this.seatRotationOffset = 0;

    this.angle = THREE.MathUtils.degToRad(5);
    this.angularVelocity = 0;

    // Safety limit to prevent unrealistic full rotations
    this.safetyAngle = THREE.MathUtils.degToRad(85);

    this.windStrength = 0.035;
    this.elapsedTime = 0;

    this.maxPhysicsStep = 1 / 120;

    // ======================================
    // INTERACTION SETTINGS
    // ======================================

    this.pushMultiplier = 0.35;
    this.pushCooldown = 0;
    this.pushInterval = 0.35;

    // ======================================
    // DYNAMIC COLLISION
    // ======================================

    this.colliderCount = 16;
    this.collisionSpheres = [];

    this.debugColliders = false;
    this.debugGroup = new THREE.Group();
    this.debugGroup.name = "Tire_Debug_Colliders";
    this.debugGroup.visible = false;

    this.createCollisionSpheres();

    console.log(
      "Tire swing initialized:",
      this.ropeLength.toFixed(2),
      "meters",
    );
  }

  // ======================================
  // CREATE TIRE COLLISION RING
  // ======================================

  createCollisionSpheres() {
    this.tire.updateWorldMatrix(true, true);

    const inverse = this.tire.matrixWorld.clone().invert();

    const bounds = new THREE.Box3();
    const vertex = new THREE.Vector3();

    this.tire.traverse((child) => {
      if (!child.isMesh) return;

      const positions = child.geometry.getAttribute("position");

      if (!positions) return;

      const matrix = new THREE.Matrix4().multiplyMatrices(
        inverse,
        child.matrixWorld,
      );

      for (let i = 0; i < positions.count; i++) {
        vertex.fromBufferAttribute(positions, i);
        vertex.applyMatrix4(matrix);

        bounds.expandByPoint(vertex);
      }
    });

    if (bounds.isEmpty()) {
      console.warn("Tire geometry not found");
      return;
    }

    const center = bounds.getCenter(new THREE.Vector3());

    const size = bounds.getSize(new THREE.Vector3());

    // Find the thinnest tire axis
    const axes = ["x", "y", "z"].sort((a, b) => size[a] - size[b]);

    const thinAxis = axes[0];
    const axisA = axes[1];
    const axisB = axes[2];

    const outerRadius = (size[axisA] + size[axisB]) / 4;

    const tubeRadius = Math.max(size[thinAxis] / 2, outerRadius * 0.23);

    const ringRadius = Math.max(0.01, outerRadius - tubeRadius);

    const geometry = new THREE.SphereGeometry(tubeRadius, 10, 8);

    const material = new THREE.MeshBasicMaterial({
      color: 0x00ff00,
      wireframe: true,
    });

    for (let i = 0; i < this.colliderCount; i++) {
      const angle = (i / this.colliderCount) * Math.PI * 2;

      const position = center.clone();

      position[axisA] += Math.cos(angle) * ringRadius;

      position[axisB] += Math.sin(angle) * ringRadius;

      this.collisionSpheres.push({
        localCenter: position.clone(),
        radius: tubeRadius,
      });

      const debugMesh = new THREE.Mesh(geometry, material);

      debugMesh.position.copy(position);

      this.debugGroup.add(debugMesh);
    }

    this.tire.add(this.debugGroup);

    console.log("Dynamic tire colliders created:", {
      count: this.collisionSpheres.length,
      thinAxis,
      ringRadius,
      tubeRadius,
    });
  }

  // ======================================
  // CAPSULE COLLISION
  // ======================================

  checkCapsule(capsule) {
    this.tire.updateWorldMatrix(true, false);

    const scale = this.tire.getWorldScale(new THREE.Vector3());

    const maxScale = Math.max(
      Math.abs(scale.x),
      Math.abs(scale.y),
      Math.abs(scale.z),
    );

    const segment = new THREE.Vector3().subVectors(capsule.end, capsule.start);

    const lengthSq = segment.lengthSq();

    let deepestHit = null;

    for (const sphere of this.collisionSpheres) {
      const center = sphere.localCenter
        .clone()
        .applyMatrix4(this.tire.matrixWorld);

      const radius = sphere.radius * maxScale;

      const relative = center.clone().sub(capsule.start);

      const t =
        lengthSq > 0
          ? THREE.MathUtils.clamp(relative.dot(segment) / lengthSq, 0, 1)
          : 0;

      const closest = capsule.start.clone().addScaledVector(segment, t);

      const normal = closest.clone().sub(center);

      const distance = normal.length();

      const depth = capsule.radius + radius - distance;

      if (depth <= 0) continue;

      if (distance > 0.00001) {
        normal.divideScalar(distance);
      } else {
        normal.set(1, 0, 0);
      }

      if (!deepestHit || depth > deepestHit.depth) {
        deepestHit = {
          normal,
          depth,
          point: center,
        };
      }
    }

    return deepestHit;
  }

  // ======================================
  // SNOWBALL COLLISION DETECTION
  // ======================================

  checkSnowball(start, end, snowballRadius) {
    this.tire.updateWorldMatrix(true, false);

    const direction = end.clone().sub(start);
    const distance = direction.length();

    if (distance <= 0.000001) return null;

    direction.normalize();

    const ray = new THREE.Ray(start, direction);

    const scale = this.tire.getWorldScale(new THREE.Vector3());

    const maxScale = Math.max(
      Math.abs(scale.x),
      Math.abs(scale.y),
      Math.abs(scale.z),
    );

    let closestHit = null;
    let closestDistance = distance;

    for (const sphere of this.collisionSpheres) {
      const center = sphere.localCenter
        .clone()
        .applyMatrix4(this.tire.matrixWorld);

      const radius = sphere.radius * maxScale;

      // Include the snowball's own radius
      const expandedSphere = new THREE.Sphere(center, radius + snowballRadius);

      const hit = expandedSphere.containsPoint(start)
        ? start.clone()
        : ray.intersectSphere(expandedSphere, new THREE.Vector3());

      if (!hit) continue;

      const hitDistance = start.distanceTo(hit);

      if (hitDistance > closestDistance) continue;

      const normal = hit.clone().sub(center);

      if (normal.lengthSq() > 0.000001) {
        normal.normalize();
      } else {
        normal.copy(direction).negate();
      }

      closestDistance = hitDistance;

      closestHit = {
        position: hit,
        normal,
        distance: hitDistance,

        // Contact point on the rubber surface
        point: center.clone().addScaledVector(normal, radius),
      };
    }

    return closestHit;
  }

  // ======================================
  // TRANSFER SNOWBALL MOMENTUM
  // ======================================

  pushFromSnowball(velocity, hit) {
    const pivotPosition = this.pivot.getWorldPosition(new THREE.Vector3());

    const pivotRotation = this.pivot.getWorldQuaternion(new THREE.Quaternion());

    const worldAxis = this.swingAxis
      .clone()
      .applyQuaternion(pivotRotation)
      .normalize();

    const lever = hit.point.clone().sub(pivotPosition);

    // Tangential direction of the pendulum
    const tangent = new THREE.Vector3().crossVectors(worldAxis, lever);

    const effectiveRadius = tangent.length();

    if (effectiveRadius < 0.0001) return;

    tangent.normalize();

    // Current velocity of the moving tire
    const tireVelocity = tangent
      .clone()
      .multiplyScalar(this.angularVelocity * effectiveRadius);

    // Relative velocity at the contact point
    const relativeVelocity = velocity.clone().sub(tireVelocity);

    const impactSpeed = Math.max(0, -relativeVelocity.dot(hit.normal));

    if (impactSpeed < 0.1) return;

    // Impact direction into the rubber
    const impactDirection = hit.normal.clone().negate();

    const swingContribution = impactDirection.dot(tangent);

    // Convert impact into angular momentum
    const strength =
      (impactSpeed * swingContribution * this.snowballPushMultiplier) /
      effectiveRadius;

    this.push(strength);
  }

  // ======================================
  // TRANSFER PLAYER MOVEMENT TO SWING
  // ======================================

  pushFromPlayer(velocity, hit) {
    if (this.pushCooldown > 0) return;

    const impactSpeed = Math.max(0, -velocity.dot(hit.normal));

    if (impactSpeed < 0.1) return;

    const pivotPosition = this.pivot.getWorldPosition(new THREE.Vector3());

    const pivotRotation = this.pivot.getWorldQuaternion(new THREE.Quaternion());

    const worldAxis = this.swingAxis
      .clone()
      .applyQuaternion(pivotRotation)
      .normalize();

    const lever = hit.point.clone().sub(pivotPosition);

    const tangent = new THREE.Vector3().crossVectors(worldAxis, lever);

    if (tangent.lengthSq() < 0.00001) return;

    tangent.normalize();

    // Calculate the tire's current tangential speed
    const tireSpeed = this.angularVelocity * lever.length();

    // Calculate relative movement
    const swingSpeed = velocity.dot(tangent) - tireSpeed;

    if (Math.abs(swingSpeed) < 0.1) return;

    const strength = (swingSpeed * this.pushMultiplier) / this.ropeLength;

    this.push(strength);

    this.pushCooldown = this.pushInterval;
  }

  // ======================================
  // EXTERNAL PUSH
  // ======================================

  push(strength = 1) {
    this.angularVelocity += strength;

    this.angularVelocity = THREE.MathUtils.clamp(this.angularVelocity, -3, 3);
  }

  getWorldAxis() {
    return this.swingAxis
      .clone()
      .applyQuaternion(this.pivot.getWorldQuaternion(new THREE.Quaternion()))
      .normalize();
  }

  getSeatPosition() {
    const position = this.pivot.localToWorld(this.seatCenter.clone());

    const rotation = this.pivot.getWorldQuaternion(new THREE.Quaternion());

    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(rotation);

    position.addScaledVector(up, this.seatHeight);

    const forward = new THREE.Vector3()
      .crossVectors(this.getWorldAxis(), up)
      .normalize();

    position.addScaledVector(forward, this.seatForwardOffset);

    return position;
  }

  getSeatQuaternion() {
    const axis = this.getWorldAxis();

    const forward = new THREE.Vector3()
      .crossVectors(axis, new THREE.Vector3(0, 1, 0))
      .normalize();

    const yaw = Math.atan2(forward.x, forward.z) + this.seatRotationOffset;

    const facing = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      yaw,
    );

    const tilt = new THREE.Quaternion().setFromAxisAngle(axis, this.angle);

    return tilt.multiply(facing);
  }

  getSeatVelocity() {
    const lever = this.getSeatPosition().sub(
      this.pivot.getWorldPosition(new THREE.Vector3()),
    );

    return new THREE.Vector3()
      .crossVectors(this.getWorldAxis(), lever)
      .multiplyScalar(this.angularVelocity);
  }

  mount(rider) {
    if (this.rider) return false;

    this.rider = rider;
    this.riderInput = 0;

    return true;
  }

  dismount() {
    this.rider = null;
    this.riderInput = 0;
  }

  setRiderInput(value) {
    this.riderInput = THREE.MathUtils.clamp(value, -1, 1);
  }

  // ======================================
  // PENDULUM PHYSICS
  // ======================================

  updatePhysics(dt) {
    this.elapsedTime += dt;

    this.pushCooldown = Math.max(0, this.pushCooldown - dt);

    const wind =
      Math.sin(this.elapsedTime * 0.8) * this.windStrength +
      Math.sin(this.elapsedTime * 1.7) * this.windStrength * 0.3;

    // W/S apply force along the swing's path
    const riderForce = this.rider
      ? -this.riderInput * this.riderStrength * Math.cos(this.angle)
      : 0;

    const acceleration =
      -(this.gravity / this.ropeLength) * Math.sin(this.angle) -
      this.damping * this.angularVelocity +
      wind +
      riderForce;

    this.angularVelocity += acceleration * dt;

    this.angularVelocity = THREE.MathUtils.clamp(this.angularVelocity, -3, 3);

    this.angle += this.angularVelocity * dt;

    // Corrected safety limit
    if (Math.abs(this.angle) > this.safetyAngle) {
      this.angle = THREE.MathUtils.clamp(
        this.angle,
        -this.safetyAngle,
        this.safetyAngle,
      );

      this.angularVelocity *= -0.2;
    }
  }

  // ======================================
  // MAIN UPDATE
  // ======================================

  update(deltaTime) {
    if (!this.pivot) return;

    deltaTime = Math.min(deltaTime, 0.05);

    if (deltaTime <= 0) return;

    const steps = Math.max(1, Math.ceil(deltaTime / this.maxPhysicsStep));

    const dt = deltaTime / steps;

    for (let i = 0; i < steps; i++) {
      this.updatePhysics(dt);
    }

    this.swingRotation.setFromAxisAngle(this.swingAxis, this.angle);

    this.pivot.quaternion.copy(this.restRotation).multiply(this.swingRotation);

    this.pivot.updateWorldMatrix(true, true);
  }

  // ======================================
  // DEBUG COLLIDERS
  // ======================================

  setDebugColliders(enabled) {
    this.debugColliders = enabled;
    this.debugGroup.visible = enabled;
  }

  // ======================================
  // RESET SWING
  // ======================================

  reset() {
    this.angle = 0;
    this.angularVelocity = 0;
    this.pushCooldown = 0;

    this.pivot.quaternion.copy(this.restRotation);
    this.pivot.updateWorldMatrix(true, true);
  }
}
