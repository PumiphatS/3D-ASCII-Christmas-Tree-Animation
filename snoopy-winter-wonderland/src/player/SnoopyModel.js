import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export class SnoopyModel {
  constructor() {
    this.model = null;
    this.mixer = null;
    this.animations = {};
    this.currentAction = null;
    this.throwingHand = null;

    // Ice skating equipment
    this.leftSkate = null;
    this.rightSkate = null;
    this.isSkating = false;
  }

  async load() {
    const loader = new GLTFLoader();

    const gltf = await loader.loadAsync(
      `${import.meta.env.BASE_URL}assets/models/characters/snoopy_skating_final.glb`,
    );

    this.model = gltf.scene;

    // Find Snoopy's throwing arm
    this.throwingHand =
      this.model.getObjectByName("ForearmL") ||
      this.model.getObjectByName("Forearm.L");

    console.log("Throwing hand:", this.throwingHand);

    // Find skating boots
    this.leftSkate = this.model.getObjectByName("IceSkate_Left");

    this.rightSkate = this.model.getObjectByName("IceSkate_Right");

    console.log("Left skate:", this.leftSkate);
    console.log("Right skate:", this.rightSkate);

    if (!this.leftSkate || !this.rightSkate) {
      console.warn("Skating boots could not be found.");
    }

    // Inspect imported skeleton
    const bones = [];

    this.model.traverse((object) => {
      if (object.isBone) {
        bones.push({
          name: object.name,
          parent: object.parent?.name,
        });
      }
    });

    console.table(bones);

    // Configure shadows and materials
    this.model.traverse((object) => {
      if (!object.isMesh) return;

      object.castShadow = true;
      object.receiveShadow = false;

      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];

      materials.forEach((material) => {
        if (!material) return;

        // Preserve original skating boot materials
        if (material.name.startsWith("Skate_")) {
          return;
        }

        if (material.isMeshStandardMaterial) {
          material.metalness = 0;
          material.roughness = 0.8;
          material.needsUpdate = true;
        }
      });
    });

    // Create animation mixer
    this.mixer = new THREE.AnimationMixer(this.model);

    // Only load gameplay animations
    const allowedAnimations = new Set([
      "Idle",
      "Walk",
      "Run",
      "Jump",
      "Dance",
      "Wave",
      "Throw",
      "SwingSit",
      "SwingGrip",
      "RoofSleep",
      "SkateIdle",
      "SkateForward",
    ]);

    for (const clip of gltf.animations) {
      if (!allowedAnimations.has(clip.name)) {
        continue;
      }

      this.animations[clip.name] = this.mixer.clipAction(clip);
    }

    console.log("Snoopy loaded successfully!");

    console.table(
      Object.values(this.animations).map((action) => ({
        name: action.getClip().name,
        duration: action.getClip().duration.toFixed(2),
        tracks: action.getClip().tracks.length,
      })),
    );

    // Hide skating boots during normal gameplay
    this.setSkatesVisible(false);

    window.snoopyDebug = this;

    console.log("Left skate:", this.leftSkate);
    console.log("Right skate:", this.rightSkate);

    // Start normal idle animation
    this.play("Idle");

    return this.model;
  }

  // ========================================
  // ICE SKATING EQUIPMENT
  // ========================================

  setSkatesVisible(visible) {
    const skates = [this.leftSkate, this.rightSkate];

    for (const skate of skates) {
      if (!skate) continue;

      skate.traverse((object) => {
        object.visible = visible;

        if (object.isMesh) {
          object.frustumCulled = false;
        }
      });
    }
  }

  equipSkates() {
    this.isSkating = true;
    this.setSkatesVisible(true);
  }

  unequipSkates() {
    this.isSkating = false;
    this.setSkatesVisible(false);
  }

  hasSkates() {
    return Boolean(this.leftSkate && this.rightSkate);
  }

  // ========================================
  // ANIMATION SYSTEM
  // ========================================

  play(name, fadeDuration = 0.2) {
    const nextAction = this.animations[name];

    if (!nextAction) {
      console.warn(`Animation not found: ${name}`);
      return;
    }

    if (this.currentAction === nextAction) return;

    nextAction.reset();
    nextAction.setEffectiveTimeScale(1);
    nextAction.setEffectiveWeight(1);

    const oneShot = ["Jump", "Wave", "Throw"].includes(name);

    nextAction.setLoop(
      oneShot ? THREE.LoopOnce : THREE.LoopRepeat,
      oneShot ? 1 : Infinity,
    );

    nextAction.clampWhenFinished = oneShot;
    nextAction.play();

    if (this.currentAction) {
      nextAction.crossFadeFrom(this.currentAction, fadeDuration, false);
    }

    this.currentAction = nextAction;
  }

  update(deltaTime) {
    if (this.mixer) {
      this.mixer.update(deltaTime);
    }
  }
}
