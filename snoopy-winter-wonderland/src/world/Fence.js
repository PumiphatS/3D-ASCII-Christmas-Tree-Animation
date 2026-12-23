import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export class Fence {
  constructor(scene, options = {}) {
    this.scene = scene;

    // ==========================================
    // CONFIGURATION
    // ==========================================

    this.config = {
      width: 33,
      depth: 30,

      sectionLength: 3,

      fenceHeight: 1.7,
      collisionThickness: 0.24,

      centerX: 0,
      centerZ: 0,

      groundY: 0,

      gateEnabled: true,
      gateSections: 1,

      debugColliders: false,

      modelPath: `${import.meta.env.BASE_URL}assets/models/environments/fence_section.glb`,

      ...options,
    };

    this.group = new THREE.Group();
    this.group.name = "Backyard_Fence";

    this.scene.add(this.group);

    this.loader = new GLTFLoader();

    this.model = null;

    this.placements = [];
    this.instancedMeshes = [];

    this.colliders = [];
    this.collisionMeshes = [];

    this.initialized = false;
  }

  // ==========================================
  // INITIALIZATION
  // ==========================================

  async initialize() {
    if (this.initialized) return;

    const gltf = await this.loader.loadAsync(this.config.modelPath);

    this.model = gltf.scene;

    this.model.updateMatrixWorld(true);

    // ==========================================
    // VALIDATE FENCE GLB MODEL
    // ==========================================

    let meshCount = 0;

    this.model.traverse((object) => {
      if (object.isMesh) {
        meshCount++;

        console.log("Fence source mesh:", {
          name: object.name,
          parent: object.parent?.name,
          position: object.position.toArray(),
        });
      }
    });

    if (meshCount === 0) {
      throw new Error("fence_section.glb contains no meshes.");
    }

    const modelBounds = new THREE.Box3().setFromObject(this.model);

    const modelSize = modelBounds.getSize(new THREE.Vector3());

    console.log("Fence model validation:", {
      meshCount,

      width: modelSize.x.toFixed(3),

      height: modelSize.y.toFixed(3),

      depth: modelSize.z.toFixed(3),
    });

    if (Math.abs(modelSize.x - this.config.sectionLength) > 0.15) {
      console.warn("Fence model width does not match section length.");
    }

    this.generatePlacements();

    this.createInstancedFence();

    this.createColliders();

    this.initialized = true;

    console.log("Backyard fence initialized");

    console.log("Fence sections:", this.placements.length);

    console.log("Instanced meshes:", this.instancedMeshes.length);

    console.log("Fence colliders:", this.colliders.length);

    return this;
  }

  // ==========================================
  // ADD FENCE SECTION
  // ==========================================

  addPlacement(x, z, rotation, side) {
    this.placements.push({
      position: new THREE.Vector3(x, this.config.groundY, z),

      rotation,

      side,
    });
  }

  // ==========================================
  // GENERATE BACKYARD PERIMETER
  // ==========================================

  generatePlacements() {
    this.placements.length = 0;

    const {
      width,
      depth,
      sectionLength,
      centerX,
      centerZ,
      gateEnabled,
      gateSections,
    } = this.config;

    const halfWidth = width / 2;
    const halfDepth = depth / 2;

    const countX = Math.round(width / sectionLength);
    const countZ = Math.round(depth / sectionLength);

    if (
      Math.abs(countX * sectionLength - width) > 0.001 ||
      Math.abs(countZ * sectionLength - depth) > 0.001
    ) {
      throw new Error("Fence dimensions must be multiples of sectionLength.");
    }

    const openingSections = gateEnabled
      ? Math.max(0, Math.min(countX, Math.floor(gateSections)))
      : 0;

    const gateStart = Math.floor((countX - openingSections) / 2);

    const gateEnd = gateStart + openingSections;

    // ========================================
    // FRONT FENCE WITH GATE OPENING
    // Negative Z boundary
    // ========================================

    for (let i = 0; i < countX; i++) {
      if (gateEnabled && i >= gateStart && i < gateEnd) {
        continue;
      }

      const x = centerX - halfWidth + sectionLength / 2 + i * sectionLength;

      this.addPlacement(x, centerZ - halfDepth, Math.PI, "front");
    }

    // ========================================
    // BACK FENCE
    // Positive Z boundary
    // ========================================

    for (let i = 0; i < countX; i++) {
      const x = centerX - halfWidth + sectionLength / 2 + i * sectionLength;

      this.addPlacement(x, centerZ + halfDepth, 0, "back");
    }

    // ========================================
    // LEFT FENCE
    // ========================================

    for (let i = 0; i < countZ; i++) {
      const z = centerZ - halfDepth + sectionLength / 2 + i * sectionLength;

      this.addPlacement(centerX - halfWidth, z, -Math.PI / 2, "left");
    }

    // ========================================
    // RIGHT FENCE
    // ========================================

    for (let i = 0; i < countZ; i++) {
      const z = centerZ - halfDepth + sectionLength / 2 + i * sectionLength;

      this.addPlacement(centerX + halfWidth, z, Math.PI / 2, "right");
    }

    console.log("Fence placements generated:", {
      front: this.placements.filter((p) => p.side === "front").length,

      back: this.placements.filter((p) => p.side === "back").length,

      left: this.placements.filter((p) => p.side === "left").length,

      right: this.placements.filter((p) => p.side === "right").length,

      total: this.placements.length,
    });
  }

  // ==========================================
  // CREATE OPTIMIZED INSTANCED FENCE
  // ==========================================

  createInstancedFence() {
    const sourceMeshes = [];

    this.model.traverse((object) => {
      if (object.isMesh && object.geometry && object.material) {
        sourceMeshes.push(object);
      }
    });

    const count = this.placements.length;

    const dummy = new THREE.Object3D();

    const instanceMatrix = new THREE.Matrix4();

    const rootInverse = new THREE.Matrix4()
      .copy(this.model.matrixWorld)
      .invert();

    for (const source of sourceMeshes) {
      // Preserve original GLB geometry and materials.
      // This includes the repaired UV coordinates.

      const instancedMesh = new THREE.InstancedMesh(
        source.geometry,
        source.material,
        count,
      );

      instancedMesh.name = `Instanced_${source.name}`;

      instancedMesh.castShadow = true;
      instancedMesh.receiveShadow = true;

      instancedMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);

      const localMatrix = new THREE.Matrix4().multiplyMatrices(
        rootInverse,
        source.matrixWorld,
      );

      for (let i = 0; i < count; i++) {
        const placement = this.placements[i];

        dummy.position.copy(placement.position);

        dummy.rotation.set(0, placement.rotation, 0);

        dummy.scale.set(1, 1, 1);

        dummy.updateMatrix();

        instanceMatrix.multiplyMatrices(dummy.matrix, localMatrix);

        instancedMesh.setMatrixAt(i, instanceMatrix);
      }

      instancedMesh.instanceMatrix.needsUpdate = true;

      instancedMesh.computeBoundingBox();
      instancedMesh.computeBoundingSphere();

      this.group.add(instancedMesh);

      this.instancedMeshes.push(instancedMesh);
    }
  }

  // ==========================================
  // CREATE SIMPLE FENCE COLLIDERS
  // ==========================================

  createColliders() {
    const { sectionLength, fenceHeight, collisionThickness, debugColliders } =
      this.config;

    const geometry = new THREE.BoxGeometry(
      sectionLength,
      fenceHeight,
      collisionThickness,
    );

    const material = new THREE.MeshBasicMaterial({
      color: 0x00ff88,
      wireframe: true,
      transparent: true,
      opacity: 0.5,
      visible: debugColliders,
    });

    for (const placement of this.placements) {
      const mesh = new THREE.Mesh(geometry, material);

      mesh.name = `Fence_Collider_${placement.side}`;

      mesh.position.copy(placement.position);

      mesh.position.y += fenceHeight / 2;

      mesh.rotation.y = placement.rotation;

      mesh.castShadow = false;
      mesh.receiveShadow = false;

      this.group.add(mesh);

      mesh.updateWorldMatrix(true, false);

      const box = new THREE.Box3().setFromObject(mesh);

      this.colliders.push(box);

      this.collisionMeshes.push(mesh);
    }
  }

  // ==========================================
  // COLLISION ACCESS
  // ==========================================

  getColliders() {
    return this.colliders;
  }

  getCollisionMeshes() {
    return this.collisionMeshes;
  }

  // ==========================================
  // DEBUG COLLISION VISIBILITY
  // ==========================================

  setDebugColliders(enabled) {
    this.config.debugColliders = enabled;

    for (const mesh of this.collisionMeshes) {
      mesh.material.visible = enabled;
    }
  }

  // ==========================================
  // GATE INFORMATION
  // ==========================================

  getGateInfo() {
    const {
      width,
      depth,
      sectionLength,
      gateSections,
      gateEnabled,
      centerX,
      centerZ,
      groundY,
    } = this.config;

    if (!gateEnabled) return null;

    const countX = Math.round(width / sectionLength);

    const openingSections = Math.max(
      0,
      Math.min(countX, Math.floor(gateSections)),
    );

    if (openingSections === 0) return null;

    const openingWidth = openingSections * sectionLength;

    const gateStart = Math.floor((countX - openingSections) / 2);

    const gateCenterX =
      centerX - width / 2 + gateStart * sectionLength + openingWidth / 2;

    return {
      position: new THREE.Vector3(gateCenterX, groundY, centerZ - depth / 2),

      width: openingWidth,

      rotation: Math.PI,
    };
  }

  // ==========================================
  // UPDATE
  // ==========================================

  update(deltaTime) {
    // Static fence.
    // Future gate animation can be added here.
  }

  // ==========================================
  // CLEANUP
  // ==========================================

  destroy() {
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();

    const collectResources = (object) => {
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
    };

    this.group.traverse(collectResources);

    if (this.model) {
      this.model.traverse(collectResources);
    }

    for (const mesh of this.instancedMeshes) {
      mesh.dispose();
    }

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

    this.placements.length = 0;
    this.instancedMeshes.length = 0;
    this.colliders.length = 0;
    this.collisionMeshes.length = 0;

    this.model = null;

    this.initialized = false;
  }
}
