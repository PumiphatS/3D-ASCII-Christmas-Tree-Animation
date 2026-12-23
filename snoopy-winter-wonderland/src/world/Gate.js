import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export class Gate {
  constructor(scene, options = {}) {
    this.scene = scene;

    // ==========================================
    // CONFIGURATION
    // ==========================================

    this.config = {
      position: new THREE.Vector3(0, 0, 15),

      rotation: 0,

      openingAngle: Math.PI / 2,

      animationDuration: 1.2,

      openingDirection: 1,

      modelPath: `${import.meta.env.BASE_URL}assets/models/environments/fence_gate.glb`,

      ...options,
    };

    this.group = new THREE.Group();
    this.group.name = "Backyard_Gate";

    this.group.position.copy(this.config.position);
    this.group.rotation.y = this.config.rotation;

    this.scene.add(this.group);

    this.loader = new GLTFLoader();

    this.model = null;

    this.leftPivot = null;
    this.rightPivot = null;
    this.staticFrame = null;

    this.leftClosedRotation = new THREE.Quaternion();
    this.rightClosedRotation = new THREE.Quaternion();

    this.rotationAxis = new THREE.Vector3(0, 1, 0);

    // ==========================================
    // ANIMATION STATE
    // ==========================================

    this.progress = 0;
    this.startProgress = 0;
    this.targetProgress = 0;

    this.elapsed = 0;
    this.duration = this.config.animationDuration;

    this.isOpen = false;
    this.isAnimating = false;
    this.initialized = false;

    // Future collision safety callback
    this.canClose = () => true;

    // Future sound callbacks
    this.onOpening = () => {};
    this.onClosing = () => {};
    this.onOpened = () => {};
    this.onClosed = () => {};
  }

  // ==========================================
  // INITIALIZATION
  // ==========================================

  async initialize() {
    if (this.initialized) return this;

    const gltf = await this.loader.loadAsync(this.config.modelPath);

    this.model = gltf.scene;

    console.log("========== GATE MODEL HIERARCHY ==========");

    this.model.traverse((object) => {
      console.log({
        name: object.name,
        type: object.type,
        parent: object.parent?.name,
        position: object.position.toArray(),
      });
    });

    console.log("========== END GATE HIERARCHY ==========");

    // Find the original Blender hierarchy
    this.leftPivot = this.model.getObjectByName("Gate_Left_Pivot");

    this.rightPivot = this.model.getObjectByName("Gate_Right_Pivot");

    this.staticFrame = this.model.getObjectByName("Gate_Static_Frame");

    if (!this.leftPivot || !this.rightPivot) {
      throw new Error("Gate hinge pivots were not found in fence_gate.glb");
    }

    if (!this.staticFrame) {
      throw new Error("Gate_Static_Frame was not found in fence_gate.glb");
    }

    // Preserve original GLB materials and textures
    this.model.traverse((object) => {
      if (!object.isMesh) return;

      object.castShadow = true;
      object.receiveShadow = true;
    });

    this.group.add(this.model);

    // Store original closed rotations
    this.leftClosedRotation.copy(this.leftPivot.quaternion);

    this.rightClosedRotation.copy(this.rightPivot.quaternion);

    this.applyRotation(0);

    this.group.updateMatrixWorld(true);

    this.initialized = true;

    console.log("Gate initialized successfully");

    console.log("Left pivot:", this.leftPivot.name);
    console.log("Right pivot:", this.rightPivot.name);
    console.log("Static frame:", this.staticFrame.name);

    return this;
  }

  // ==========================================
  // APPLY GATE ROTATION
  // ==========================================

  applyRotation(progress) {
    if (!this.leftPivot || !this.rightPivot) return;

    const angle =
      progress * this.config.openingAngle * this.config.openingDirection;

    const leftRotation = new THREE.Quaternion().setFromAxisAngle(
      this.rotationAxis,
      angle,
    );

    const rightRotation = new THREE.Quaternion().setFromAxisAngle(
      this.rotationAxis,
      -angle,
    );

    this.leftPivot.quaternion
      .copy(leftRotation)
      .multiply(this.leftClosedRotation);

    this.rightPivot.quaternion
      .copy(rightRotation)
      .multiply(this.rightClosedRotation);

    this.group.updateMatrixWorld(true);
  }

  // ==========================================
  // START ANIMATION
  // ==========================================

  animateTo(target) {
    if (!this.initialized) return false;

    if (target === this.targetProgress) {
      return false;
    }

    if (target === 0 && !this.canClose()) {
      return false;
    }

    this.startProgress = this.progress;
    this.targetProgress = target;

    this.elapsed = 0;

    this.duration = Math.max(
      0.05,
      this.config.animationDuration * Math.abs(target - this.progress),
    );

    this.isAnimating = true;

    if (target === 1) {
      this.onOpening();
    } else {
      this.onClosing();
    }

    return true;
  }

  // ==========================================
  // OPEN / CLOSE / TOGGLE
  // ==========================================

  open() {
    return this.animateTo(1);
  }

  close() {
    return this.animateTo(0);
  }

  toggle() {
    if (this.targetProgress === 1) {
      return this.close();
    }

    return this.open();
  }

  // ==========================================
  // ANIMATION EASING
  // ==========================================

  smoothStep(t) {
    return t * t * (3 - 2 * t);
  }

  // ==========================================
  // UPDATE
  // ==========================================

  update(deltaTime) {
    if (!this.initialized) return;
    if (!this.isAnimating) return;

    // Reopen if closing becomes unsafe.
    // Actual player safety checks will be
    // connected during collision integration.
    if (this.targetProgress === 0 && !this.canClose()) {
      this.open();
      return;
    }

    this.elapsed += Math.max(0, deltaTime);

    const t = THREE.MathUtils.clamp(this.elapsed / this.duration, 0, 1);

    const eased = this.smoothStep(t);

    this.progress = THREE.MathUtils.lerp(
      this.startProgress,
      this.targetProgress,
      eased,
    );

    this.applyRotation(this.progress);

    if (t >= 1) {
      this.progress = this.targetProgress;

      this.applyRotation(this.progress);

      this.isAnimating = false;
      this.isOpen = this.progress === 1;

      if (this.isOpen) {
        this.onOpened();
      } else {
        this.onClosed();
      }
    }
  }

  // ==========================================
  // GATE STATE
  // ==========================================

  getState() {
    if (this.isAnimating) {
      return this.targetProgress === 1 ? "opening" : "closing";
    }

    return this.isOpen ? "open" : "closed";
  }

  getInteractionAction() {
    return this.targetProgress === 1 ? "Close Gate" : "Open Gate";
  }

  getInteractionObject() {
    return this.group;
  }

  getProgress() {
    return this.progress;
  }

  // ==========================================
  // POSITION
  // ==========================================

  setPosition(x, y, z) {
    this.group.position.set(x, y, z);
    this.group.updateMatrixWorld(true);
  }

  setRotation(rotation) {
    this.group.rotation.y = rotation;
    this.group.updateMatrixWorld(true);
  }

  // ==========================================
  // COLLISION SAFETY CALLBACK
  // ==========================================

  setCanClose(callback) {
    this.canClose = typeof callback === "function" ? callback : () => true;
  }

  // ==========================================
  // CLEANUP
  // ==========================================

  destroy() {
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();

    this.group.traverse((object) => {
      if (!object.isMesh) return;

      if (object.geometry) {
        geometries.add(object.geometry);
      }

      const meshMaterials = Array.isArray(object.material)
        ? object.material
        : [object.material];

      for (const material of meshMaterials) {
        if (!material) continue;

        materials.add(material);

        for (const value of Object.values(material)) {
          if (value?.isTexture) {
            textures.add(value);
          }
        }
      }
    });

    for (const geometry of geometries) {
      geometry.dispose();
    }

    for (const material of materials) {
      material.dispose();
    }

    for (const texture of textures) {
      texture.dispose();
    }

    this.scene.remove(this.group);

    this.group.clear();

    this.model = null;
    this.leftPivot = null;
    this.rightPivot = null;
    this.staticFrame = null;

    this.progress = 0;
    this.targetProgress = 0;

    this.isOpen = false;
    this.isAnimating = false;
    this.initialized = false;
  }
}
