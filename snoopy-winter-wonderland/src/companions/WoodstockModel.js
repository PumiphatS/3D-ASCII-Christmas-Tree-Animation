import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export class WoodstockModel {
  constructor() {
    this.model = null;
    this.mixer = null;
    this.animations = {};
    this.currentAction = null;

    this.expectedAnimations = [
      "Idle",
      "Walk",
      "Run",
      "Takeoff",
      "Fly",
      "Hover",
      "Landing",
      "Dance",
      "Celebrate",
    ];
  }

  // ==========================================
  // 1. Load Woodstock
  // ==========================================

  async load() {
    const loader = new GLTFLoader();

    const gltf = await loader.loadAsync(
      `${import.meta.env.BASE_URL}assets/models/characters/woodstock.glb`,
    );

    this.model = gltf.scene;

    console.log("WOODSTOCK ANIMATION COUNT:", gltf.animations.length);

    console.log(
      "WOODSTOCK ANIMATION NAMES:",
      gltf.animations.map((clip) => clip.name),
    );

    // ======================================
    // 2. Configure materials and shadows
    // ======================================

    this.model.traverse((object) => {
      if (object.isMesh) {
        object.castShadow = true;
        object.receiveShadow = false;

        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];

        materials.forEach((material) => {
          if (!material) return;

          if (material.isMeshStandardMaterial) {
            material.metalness = 0;
            material.roughness = 0.8;

            // Test for missing or inward-facing surfaces
            material.side = THREE.DoubleSide;

            material.needsUpdate = true;
          }
        });
      }
    });

    // ======================================
    // 3. Normalize character size
    // ======================================

    this.model.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(this.model);

    const size = box.getSize(new THREE.Vector3());

    const TARGET_HEIGHT = 0.75;

    const scale = TARGET_HEIGHT / size.y;

    this.model.scale.multiplyScalar(scale);

    this.model.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(this.model);

    const center = scaledBox.getCenter(new THREE.Vector3());

    // Center horizontally and align feet to ground

    this.model.position.x -= center.x;
    this.model.position.z -= center.z;
    this.model.position.y -= scaledBox.min.y;

    this.model.updateMatrixWorld(true);

    // ======================================
    // 4. Create animation mixer
    // ======================================

    this.mixer = new THREE.AnimationMixer(this.model);

    for (const clip of gltf.animations) {
      this.animations[clip.name] = this.mixer.clipAction(clip);
    }

    // ======================================
    // 5. Verify imported animations
    // ======================================

    console.log("Woodstock loaded successfully!");

    console.table(
      gltf.animations.map((clip) => ({
        name: clip.name,
        duration: clip.duration.toFixed(2),
        tracks: clip.tracks.length,
      })),
    );

    const missingAnimations = this.expectedAnimations.filter(
      (name) => !this.animations[name],
    );

    if (missingAnimations.length > 0) {
      console.warn("Missing Woodstock animations:", missingAnimations);
    } else {
      console.log("All 9 Woodstock animations loaded!");
    }

    // ======================================
    // 6. Start Idle animation
    // ======================================

    this.play("Idle");

    return this.model;
  }

  // ==========================================
  // 7. Play animation
  // ==========================================

  play(name, fadeDuration = 0.2) {
    const nextAction = this.animations[name];

    if (!nextAction) {
      console.warn(`Woodstock animation not found: ${name}`);

      return;
    }

    if (this.currentAction === nextAction && nextAction.isRunning()) {
      return;
    }

    nextAction.reset();

    nextAction.setEffectiveTimeScale(1);
    nextAction.setEffectiveWeight(1);

    const oneShot = ["Takeoff", "Landing", "Celebrate"].includes(name);

    nextAction.setLoop(
      oneShot ? THREE.LoopOnce : THREE.LoopRepeat,
      oneShot ? 1 : Infinity,
    );

    nextAction.clampWhenFinished = oneShot;

    nextAction.play();

    if (this.currentAction && this.currentAction !== nextAction) {
      nextAction.crossFadeFrom(this.currentAction, fadeDuration, false);
    }

    this.currentAction = nextAction;
  }

  // ==========================================
  // 8. Update animation
  // ==========================================

  update(deltaTime) {
    if (this.mixer) {
      this.mixer.update(deltaTime);
    }
  }
}
