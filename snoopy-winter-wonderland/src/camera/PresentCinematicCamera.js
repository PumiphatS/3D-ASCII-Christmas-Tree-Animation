import * as THREE from "three";

export class PresentCinematicCamera {
  constructor(camera, player, orbit) {
    this.camera = camera;
    this.player = player;
    this.orbit = orbit;

    // ==========================================
    // CINEMATIC SETTINGS
    // ==========================================

    this.duration = 1.2;

    this.fov = 60;

    this.eyeHeight = 0.65;
    this.eyeForwardOffset = 0.15;

    this.focusHeight = 0.75;
    this.minimumDistance = 1.65;

    // ==========================================
    // FADE SETTINGS
    // ==========================================

    this.fadeOutStart = 0.15;
    this.fadeOutEnd = 0.55;

    this.fadeInStart = 0.55;
    this.fadeInEnd = 0.85;

    // ==========================================
    // CINEMATIC STATE
    // ==========================================

    this.state = "idle";

    this.elapsed = 0;

    this.saved = null;

    this.from = null;
    this.to = null;

    this.onArrive = null;

    this.originalPlayerVisibility = true;

    // ==========================================
    // MATERIAL FADE STATE
    // ==========================================

    this.fadeMaterials = new Map();

    this.fadeMeshes = [];

    this.currentOpacity = 1;
  }

  // ==========================================
  // CHECK CINEMATIC STATE
  // ==========================================

  get active() {
    return this.state !== "idle";
  }

  // ==========================================
  // SMOOTH STEP
  // ==========================================

  smoothStep(value) {
    const t = THREE.MathUtils.clamp(value, 0, 1);

    return t * t * (3 - 2 * t);
  }

  // ==========================================
  // SAVE CAMERA TRANSFORM
  // ==========================================

  capture() {
    return {
      position: this.camera.position.clone(),

      quaternion: this.camera.quaternion.clone(),

      fov: this.camera.fov,
    };
  }

  // ==========================================
  // PREPARE SNOOPY FADE MATERIALS
  // ==========================================

  prepareFadeMaterials() {
    this.restoreFadeMaterials();

    this.currentOpacity = 1;

    this.player.traverse((object) => {
      if (!object.isMesh || !object.material) {
        return;
      }

      // Preserve original mesh settings

      this.fadeMeshes.push({
        mesh: object,

        originalMaterial: object.material,

        originalCastShadow: object.castShadow,
      });

      const prepareMaterial = (original) => {
        if (this.fadeMaterials.has(original)) {
          return this.fadeMaterials.get(original).material;
        }

        // Clone so other objects are unaffected

        const material = original.clone();

        material.transparent = true;

        material.depthWrite = false;

        material.needsUpdate = true;

        this.fadeMaterials.set(original, {
          material,

          originalOpacity: original.opacity,
        });

        return material;
      };

      if (Array.isArray(object.material)) {
        object.material = object.material.map(prepareMaterial);
      } else {
        object.material = prepareMaterial(object.material);
      }
    });
  }

  // ==========================================
  // SET SNOOPY OPACITY
  // ==========================================

  setPlayerOpacity(opacity) {
    const alpha = THREE.MathUtils.clamp(opacity, 0, 1);

    this.currentOpacity = alpha;

    // Completely hide Snoopy at zero opacity

    this.player.visible = this.originalPlayerVisibility && alpha > 0.001;

    // Update cloned materials

    for (const entry of this.fadeMaterials.values()) {
      entry.material.opacity = entry.originalOpacity * alpha;
    }

    // Prevent a floating character shadow
    // while Snoopy is nearly invisible

    for (const entry of this.fadeMeshes) {
      entry.mesh.castShadow = entry.originalCastShadow && alpha > 0.5;
    }
  }

  // ==========================================
  // RESTORE ORIGINAL MATERIALS
  // ==========================================

  restoreFadeMaterials() {
    for (const entry of this.fadeMeshes) {
      entry.mesh.material = entry.originalMaterial;

      entry.mesh.castShadow = entry.originalCastShadow;
    }

    // Dispose only temporary material clones.
    // Original textures remain untouched.

    for (const entry of this.fadeMaterials.values()) {
      entry.material.dispose();
    }

    this.fadeMaterials.clear();

    this.fadeMeshes = [];

    this.currentOpacity = 1;
  }

  // ==========================================
  // START FIRST-PERSON CINEMATIC
  // ==========================================

  begin(present, onArrive) {
    if (this.active) return false;

    // Save original third-person camera

    this.saved = this.capture();

    this.originalPlayerVisibility = this.player.visible;

    // Prepare smooth character fading

    this.prepareFadeMaterials();

    // Lock normal camera controls

    this.orbit.setLocked(true);

    // ======================================
    // GET WORLD POSITIONS
    // ======================================

    const presentPosition = present.group.getWorldPosition(new THREE.Vector3());

    const playerPosition = this.player.getWorldPosition(new THREE.Vector3());

    // Direction from Snoopy to the present

    const direction = presentPosition.clone().sub(playerPosition);

    direction.y = 0;

    if (direction.lengthSq() < 0.001) {
      direction.set(0, 0, 1);
    }

    direction.normalize();

    // ======================================
    // FIRST-PERSON CAMERA POSITION
    // ======================================

    const position = playerPosition.clone();

    position.y += this.eyeHeight;

    position.addScaledVector(direction, this.eyeForwardOffset);

    // ======================================
    // MINIMUM VIEWING DISTANCE
    // ======================================

    const horizontalOffset = position.clone().sub(presentPosition);

    horizontalOffset.y = 0;

    const distance = horizontalOffset.length();

    if (distance < this.minimumDistance) {
      position.x = presentPosition.x - direction.x * this.minimumDistance;

      position.z = presentPosition.z - direction.z * this.minimumDistance;
    }

    // ======================================
    // CAMERA LOOK TARGET
    // ======================================

    const target = presentPosition.clone();

    target.y += this.focusHeight;

    const helper = new THREE.PerspectiveCamera();

    helper.position.copy(position);

    helper.lookAt(target);

    // ======================================
    // PREPARE CAMERA TRANSITION
    // ======================================

    this.from = this.saved;

    this.to = {
      position,

      quaternion: helper.quaternion.clone(),

      fov: this.fov,
    };

    this.elapsed = 0;

    this.state = "entering";

    this.onArrive = onArrive;

    return true;
  }

  // ==========================================
  // RETURN TO THIRD-PERSON
  // ==========================================

  returnToGameplay() {
    if (!this.active || this.state === "returning") {
      return;
    }

    this.from = this.capture();

    this.to = this.saved;

    this.returnStartOpacity = this.currentOpacity;

    this.elapsed = 0;

    this.state = "returning";
  }

  // ==========================================
  // UPDATE CHARACTER FADE
  // ==========================================

  updatePlayerFade(progress) {
    if (this.state === "entering") {
      const fadeProgress =
        (progress - this.fadeOutStart) /
        Math.max(0.001, this.fadeOutEnd - this.fadeOutStart);

      const opacity = 1 - this.smoothStep(fadeProgress);

      this.setPlayerOpacity(opacity);
    }

    if (this.state === "returning") {
      const fadeProgress =
        (progress - this.fadeInStart) /
        Math.max(0.001, this.fadeInEnd - this.fadeInStart);

      const opacity = THREE.MathUtils.lerp(
        this.returnStartOpacity,
        1,
        this.smoothStep(fadeProgress),
      );

      this.setPlayerOpacity(opacity);
    }
  }

  // ==========================================
  // UPDATE CINEMATIC
  // ==========================================

  update(deltaTime) {
    if (this.state !== "entering" && this.state !== "returning") {
      return;
    }

    this.elapsed += deltaTime;

    const progress = THREE.MathUtils.clamp(this.elapsed / this.duration, 0, 1);

    const eased = this.smoothStep(progress);

    // ======================================
    // CAMERA POSITION
    // ======================================

    this.camera.position.lerpVectors(
      this.from.position,
      this.to.position,
      eased,
    );

    // ======================================
    // CAMERA ROTATION
    // ======================================

    this.camera.quaternion
      .copy(this.from.quaternion)
      .slerp(this.to.quaternion, eased);

    // ======================================
    // CAMERA FIELD OF VIEW
    // ======================================

    this.camera.fov = THREE.MathUtils.lerp(this.from.fov, this.to.fov, eased);

    this.camera.updateProjectionMatrix();

    // ======================================
    // SMOOTH SNOOPY FADE
    // ======================================

    this.updatePlayerFade(progress);

    if (progress < 1) return;

    // ======================================
    // FIRST-PERSON CAMERA ARRIVED
    // ======================================

    if (this.state === "entering") {
      this.state = "holding";

      this.setPlayerOpacity(0);

      const callback = this.onArrive;

      this.onArrive = null;

      callback?.();

      return;
    }

    // ======================================
    // THIRD-PERSON CAMERA RESTORED
    // ======================================

    if (this.state === "returning") {
      this.setPlayerOpacity(1);

      this.restoreFadeMaterials();

      this.player.visible = this.originalPlayerVisibility;

      this.state = "idle";

      this.orbit.setLocked(false);

      this.saved = null;
      this.from = null;
      this.to = null;
    }
  }

  // ==========================================
  // CLEANUP
  // ==========================================

  destroy() {
    if (this.saved) {
      this.camera.position.copy(this.saved.position);

      this.camera.quaternion.copy(this.saved.quaternion);

      this.camera.fov = this.saved.fov;

      this.camera.updateProjectionMatrix();
    }

    if (this.active) {
      this.player.visible = this.originalPlayerVisibility;
    }

    this.restoreFadeMaterials();

    this.orbit.setLocked(false);

    this.state = "idle";

    this.onArrive = null;

    this.saved = null;
    this.from = null;
    this.to = null;
  }
}
