import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export class EnvironmentLoader {
  constructor() {
    this.loader = new GLTFLoader();

    // Store loaded models for future reuse
    this.cache = new Map();
  }

  async load(path) {
    // Resolve the asset relative to the game page
    const resolvedPath = new URL(path, window.location.href).href;

    console.log("[EnvironmentLoader] Loading:", resolvedPath);

    // Reuse previously loaded assets
    if (!this.cache.has(resolvedPath)) {
      const promise = this.loader
        .loadAsync(resolvedPath)
        .then((gltf) => gltf.scene)
        .catch((error) => {
          this.cache.delete(resolvedPath);
          throw error;
        });

      this.cache.set(resolvedPath, promise);
    }

    const original = await this.cache.get(resolvedPath);

    const model = original.clone(true);

    model.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    return model;
  }

  alignToGround(model) {
    model.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(model);

    model.position.y -= box.min.y;

    model.updateMatrixWorld(true);
  }

  getDimensions(model) {
    model.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(model);

    return box.getSize(new THREE.Vector3());
  }
}
