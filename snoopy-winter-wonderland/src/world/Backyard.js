import * as THREE from "three";
import { DoghouseSleep } from "./DoghouseSleep.js";
import { EnvironmentLoader } from "./EnvironmentLoader.js";
import { Fence } from "./Fence.js";
import { Gate } from "./Gate.js";
import { GateCollision } from "./GateCollision.js";
import { TireSwing } from "./TireSwing.js";

export class Backyard {
  constructor(scene, collisionSystem, snowballSystem) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this.snowballSystem = snowballSystem;

    this.loader = new EnvironmentLoader();

    this.group = new THREE.Group();
    this.group.name = "Snoopy_Backyard";

    this.scene.add(this.group);

    // Environment objects
    this.doghouse = null;
    this.doghouseSleep = null;
    this.tree = null;

    // Fence and gate
    this.fence = null;
    this.gate = null;
    this.gateCollision = null;

    // Tire swing objects
    this.swingPivot = null;
    this.swingTire = null;
    this.swingRope = null;
    this.tireSwing = null;

    this.colliders = [];

    // Set true to display collision geometry
    this.debugColliders = false;
  }

  // ======================================
  // INITIALIZE BACKYARD
  // ======================================

  async initialize() {
    await Promise.all([
      this.createDoghouse(),
      this.createWinterTree(),
      this.createFenceAndGate(),
    ]);

    console.log("Backyard initialized successfully");
  }

  // ======================================
  // FENCE AND FRONT GATE
  // ======================================

  async createFenceAndGate() {
    this.fence = new Fence(this.scene, {
      width: 24,
      depth: 30,
      sectionLength: 3,

      gateEnabled: true,
      gateSections: 1,

      debugColliders: this.debugColliders,
    });

    await this.fence.initialize();

    // Register static fence collisions
    for (const mesh of this.fence.getCollisionMeshes()) {
      this.collisionSystem.add(mesh);
      this.collisionSystem.addStaticMesh(mesh);
      this.snowballSystem.addCollider(mesh);
    }

    const info = this.fence.getGateInfo();

    if (!info) return;

    // Initialize front gate
    this.gate = new Gate(this.scene, {
      position: info.position,
      rotation: info.rotation,

      openingAngle: Math.PI / 2,
      animationDuration: 1.2,

      // Open inward into the backyard
      openingDirection: 1,
    });

    await this.gate.initialize();

    // ======================================
    // DYNAMIC GATE COLLISIONS
    // ======================================

    this.gateCollision = new GateCollision(this.gate, {
      padding: 0.015,

      // Temporarily enabled for testing
      debug: false,
    });

    // Snoopy collisions
    this.collisionSystem.addDynamicCollider(this.gateCollision);

    // Snowball collisions
    this.snowballSystem.addDynamicCollider(this.gateCollision);

    // ======================================
    // STATIC GATE SUPPORT COLLISIONS
    // ======================================

    // Register each post separately so the
    // entrance remains unobstructed.

    for (const side of [-1, 1]) {
      this.createCollider(
        `Gate_Post_${side}`,
        this.gate.group,
        new THREE.Vector3(0.22, 1.9, 0.26),
        new THREE.Vector3(side * 1.41, 0.95, 0),
      );
    }

    console.log("Fence and dynamic gate collisions initialized");
  }

  // ======================================
  // LOAD WINTER TREE
  // ======================================

  async createWinterTree() {
    const model = await this.loader.load(
      `${import.meta.env.BASE_URL}assets/models/environments/winter_tree.glb`,
    );

    model.name = "Winter_Tree";

    // Tree placement
    model.scale.setScalar(1);
    model.position.set(5, 0, 8);
    model.rotation.y = Math.PI;

    // Align roots with snow-covered ground
    this.loader.alignToGround(model);

    this.group.add(model);

    this.tree = model;

    // ======================================
    // WINTER TREE BARK MATERIAL
    // ======================================

    model.traverse((child) => {
      if (!child.isMesh) return;

      if (!child.name.includes("Painted_Wood")) return;

      const materials = Array.isArray(child.material)
        ? child.material
        : [child.material];

      for (const material of materials) {
        if (!material) continue;

        // Preserve the original bark texture
        if (material.map) {
          material.map.colorSpace = THREE.SRGBColorSpace;

          // Apply a warm brown tint
          material.color.set(0xd6a06c);
        } else {
          material.color.set(0x96653e);
        }

        // Natural wooden surface
        material.metalness = 0;
        material.roughness = 0.95;
        material.envMapIntensity = 0.3;

        material.needsUpdate = true;
      }
    });

    model.updateWorldMatrix(true, true);

    // Find tire swing components
    this.swingPivot = model.getObjectByName("Swing_Pivot");

    this.swingTire = model.getObjectByName("Swing_Tire");

    this.swingRope = model.getObjectByName("Continuous_Rope");

    if (this.swingPivot && this.swingTire) {
      this.tireSwing = new TireSwing(this.swingPivot, this.swingTire);

      // Snoopy physical collisions
      this.collisionSystem.addDynamicCollider(this.tireSwing);

      // Snowball physical collisions
      this.snowballSystem.addDynamicCollider(this.tireSwing);

      // Hide green collision geometry
      this.tireSwing.setDebugColliders(false);
    } else {
      console.warn("Tire swing components missing");
    }

    // Create static tree collisions
    this.createTreeColliders();

    const size = this.loader.getDimensions(model);

    console.log("Winter tree loaded successfully");

    console.log("Winter tree dimensions:", {
      width: size.x.toFixed(2),
      height: size.y.toFixed(2),
      depth: size.z.toFixed(2),
    });

    console.log("Swing components:", {
      pivot: !!this.swingPivot,
      tire: !!this.swingTire,
      rope: !!this.swingRope,
    });

    if (!this.swingPivot) {
      console.warn("Swing_Pivot not found. Check GLB hierarchy.");
    }
  }

  // ======================================
  // TREE COLLISION
  // ======================================

  createTreeColliders() {
    if (!this.tree) return;

    this.tree.updateWorldMatrix(true, true);

    // ======================================
    // COLLISION SETTINGS
    // ======================================

    const trunkHeight = 3.5;
    const verticalSegments = 35;
    const radialSegments = 24;
    const sliceHeight = trunkHeight / verticalSegments;

    const points = [];

    const inverseTreeMatrix = new THREE.Matrix4()
      .copy(this.tree.matrixWorld)
      .invert();

    const vertex = new THREE.Vector3();

    // ======================================
    // READ ACTUAL TREE GEOMETRY
    // ======================================

    this.tree.traverse((child) => {
      if (!child.isMesh) return;
      if (!child.name.includes("Painted_Wood")) return;

      const position = child.geometry.attributes.position;

      if (!position) return;

      const matrix = new THREE.Matrix4().multiplyMatrices(
        inverseTreeMatrix,
        child.matrixWorld,
      );

      for (let i = 0; i < position.count; i++) {
        vertex.fromBufferAttribute(position, i);
        vertex.applyMatrix4(matrix);

        // Only collect the lower trunk and roots
        if (
          vertex.y >= -0.05 &&
          vertex.y <= trunkHeight &&
          Math.hypot(vertex.x, vertex.z) < 1.5
        ) {
          points.push(vertex.clone());
        }
      }
    });

    if (points.length === 0) {
      console.warn("No trunk geometry found.");
      return;
    }

    // ======================================
    // MEASURE TRUNK CROSS-SECTIONS
    // ======================================

    const rings = [];

    for (let i = 0; i <= verticalSegments; i++) {
      const y = i * sliceHeight;

      let nearby = points.filter((p) => Math.abs(p.y - y) <= sliceHeight);

      if (nearby.length < 3) continue;

      const previous = rings[rings.length - 1];

      // Preserve the wide roots near ground level,
      // but reject distant branch vertices higher up.
      if (previous && y > 0.45) {
        const searchRadius = Math.max(
          0.45,
          Math.max(previous.radiusX, previous.radiusZ) + 0.12,
        );

        nearby = nearby.filter((p) => {
          return Math.hypot(p.x - previous.x, p.z - previous.z) <= searchRadius;
        });
      }

      if (nearby.length < 3) continue;

      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;

      for (const p of nearby) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minZ = Math.min(minZ, p.z);
        maxZ = Math.max(maxZ, p.z);
      }

      let centerX = (minX + maxX) / 2;
      let centerZ = (minZ + maxZ) / 2;

      let radiusX = Math.max(0.05, (maxX - minX) / 2);
      let radiusZ = Math.max(0.05, (maxZ - minZ) / 2);

      // Prevent sudden expansion caused by branches
      if (previous && y > 0.45) {
        const heightDifference = y - previous.y;

        const maxExpansion = heightDifference * 0.25;
        const maxCenterShift = heightDifference * 0.5;

        radiusX = Math.min(radiusX, previous.radiusX + maxExpansion);

        radiusZ = Math.min(radiusZ, previous.radiusZ + maxExpansion);

        centerX = THREE.MathUtils.clamp(
          centerX,
          previous.x - maxCenterShift,
          previous.x + maxCenterShift,
        );

        centerZ = THREE.MathUtils.clamp(
          centerZ,
          previous.z - maxCenterShift,
          previous.z + maxCenterShift,
        );
      }

      rings.push({
        y,
        x: centerX,
        z: centerZ,
        radiusX,
        radiusZ,
      });
    }

    if (rings.length < 2) {
      console.warn("Insufficient trunk cross-sections.");
      return;
    }

    // ======================================
    // GENERATE CURVED COLLISION MESH
    // ======================================

    const vertices = [];
    const indices = [];

    for (const ring of rings) {
      for (let j = 0; j < radialSegments; j++) {
        const angle = (j / radialSegments) * Math.PI * 2;

        vertices.push(
          ring.x + Math.cos(angle) * ring.radiusX,
          ring.y,
          ring.z + Math.sin(angle) * ring.radiusZ,
        );
      }
    }

    // Connect adjacent rings
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < radialSegments; j++) {
        const next = (j + 1) % radialSegments;

        const a = i * radialSegments + j;
        const b = i * radialSegments + next;

        const c = (i + 1) * radialSegments + j;
        const d = (i + 1) * radialSegments + next;

        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    // ======================================
    // CLOSE TOP AND BOTTOM
    // ======================================

    const bottom = rings[0];
    const top = rings[rings.length - 1];

    const bottomCenter = vertices.length / 3;

    vertices.push(bottom.x, bottom.y, bottom.z);

    const topCenter = vertices.length / 3;

    vertices.push(top.x, top.y, top.z);

    const topOffset = (rings.length - 1) * radialSegments;

    for (let j = 0; j < radialSegments; j++) {
      const next = (j + 1) % radialSegments;

      indices.push(bottomCenter, j, next);

      indices.push(topCenter, topOffset + next, topOffset + j);
    }

    // ======================================
    // CREATE COLLIDER
    // ======================================

    const geometry = new THREE.BufferGeometry();

    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(vertices, 3),
    );

    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const material = new THREE.MeshBasicMaterial({
      color: 0x00ff00,
      wireframe: true,
    });

    const collider = new THREE.Mesh(geometry, material);

    collider.name = "WinterTree_Curved_Collider";

    this.registerCollider(collider, this.tree);

    console.log("Curved tree collider registered", {
      sourceVertices: points.length,
      crossSections: rings.length,
      collisionTriangles: indices.length / 3,
    });
  }

  // ======================================
  // LOAD DOGHOUSE
  // ======================================

  async createDoghouse() {
    const model = await this.loader.load(
      `${import.meta.env.BASE_URL}assets/models/environments/doghouse.glb`,
    );

    model.name = "Snoopy_Doghouse";

    // Preserve existing placement
    model.scale.setScalar(1);
    model.position.set(-5, 0, 8);
    model.rotation.y = Math.PI;

    this.loader.alignToGround(model);

    this.group.add(model);

    this.doghouse = model;

    model.updateWorldMatrix(true, true);

    const size = this.loader.getDimensions(model);

    // ======================================
    // FIND ACTUAL ROOF GEOMETRY
    // ======================================

    const roofMeshes = [];

    model.traverse((child) => {
      if (
        child.isMesh &&
        /^(roof[_-]|continuous.?roof.?snow)/i.test(child.name)
      ) {
        roofMeshes.push(child);
      }
    });

    // Structural wall and floor collisions
    this.createDoghouseColliders();

    // Register actual roof triangles
    for (const mesh of roofMeshes) {
      this.collisionSystem.addStaticMesh(mesh);
    }

    // ======================================
    // INITIALIZE ROOFTOP SLEEPING SYSTEM
    // ======================================

    if (roofMeshes.length > 0) {
      this.doghouseSleep = new DoghouseSleep(model, roofMeshes);

      console.log("Doghouse sleeping system initialized!");
    } else {
      console.warn("No roof collision meshes found. Check GLB mesh names.");
    }

    // ======================================
    // DEBUG INFORMATION
    // ======================================

    console.log(
      "Doghouse roof meshes:",
      roofMeshes.map((mesh) => mesh.name),
    );

    console.log("Doghouse loaded successfully");

    console.log("Doghouse dimensions:", {
      width: size.x.toFixed(2),
      height: size.y.toFixed(2),
      depth: size.z.toFixed(2),
    });
  }

  // ======================================
  // REGISTER COLLIDER
  // ======================================

  registerCollider(collider, parent) {
    collider.visible = this.debugColliders;

    collider.castShadow = false;
    collider.receiveShadow = false;

    parent.add(collider);

    collider.updateWorldMatrix(true, true);

    // Woodstock bounding-box collisions
    this.collisionSystem.add(collider);

    // Snoopy geometry-based collisions
    this.collisionSystem.addStaticMesh(collider);

    // Snowball collisions
    this.snowballSystem.addCollider(collider);

    this.colliders.push(collider);

    return collider;
  }

  // ======================================
  // CREATE BOX COLLIDER
  // ======================================

  createCollider(name, parent, size, position) {
    const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);

    const material = new THREE.MeshBasicMaterial({
      color: 0x00ff00,
      wireframe: true,
    });

    const collider = new THREE.Mesh(geometry, material);

    collider.name = name;
    collider.position.copy(position);

    return this.registerCollider(collider, parent);
  }

  // ======================================
  // DOGHOUSE STRUCTURAL COLLIDERS
  // ======================================

  createDoghouseColliders() {
    const model = this.doghouse;

    const wallHeight = 2.338;
    const wallThickness = 0.16;
    const centerY = wallHeight / 2;

    // Left wall
    this.createCollider(
      "Doghouse_LeftWall",
      model,
      new THREE.Vector3(wallThickness, wallHeight, 4),
      new THREE.Vector3(-1.62, centerY, 0),
    );

    // Right wall
    this.createCollider(
      "Doghouse_RightWall",
      model,
      new THREE.Vector3(wallThickness, wallHeight, 4),
      new THREE.Vector3(1.62, centerY, 0),
    );

    // Back wall
    this.createCollider(
      "Doghouse_BackWall",
      model,
      new THREE.Vector3(3.08, wallHeight, wallThickness),
      new THREE.Vector3(0, centerY, -1.92),
    );

    // Front left wall
    this.createCollider(
      "Doghouse_FrontLeft",
      model,
      new THREE.Vector3(0.64, wallHeight, wallThickness),
      new THREE.Vector3(-1.22, centerY, 1.92),
    );

    // Front right wall
    this.createCollider(
      "Doghouse_FrontRight",
      model,
      new THREE.Vector3(0.64, wallHeight, wallThickness),
      new THREE.Vector3(1.22, centerY, 1.92),
    );

    // Wooden floor
    this.createCollider(
      "Doghouse_Floor",
      model,
      new THREE.Vector3(3.4, 0.2, 4),
      new THREE.Vector3(0, 0.1, 0),
    );

    // Upper front wall above entrance
    this.createCollider(
      "Doghouse_UpperFront",
      model,
      new THREE.Vector3(3.08, 0.257, 0.16),
      new THREE.Vector3(0, 2.2095, 1.92),
    );

    // ======================================
    // SOLID TRIANGULAR GABLES
    // ======================================

    const shape = new THREE.Shape();

    shape.moveTo(-1.7, 2.338);
    shape.lineTo(1.7, 2.338);
    shape.lineTo(0, 3.391);
    shape.closePath();

    for (const side of [-1, 1]) {
      const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: 0.16,
        bevelEnabled: false,
      });

      const material = new THREE.MeshBasicMaterial({
        color: 0x00ff00,
        wireframe: true,
      });

      const collider = new THREE.Mesh(geometry, material);

      collider.name = `Doghouse_Gable_${side}`;

      collider.position.z = side * 1.92 - 0.08;

      this.registerCollider(collider, model);
    }

    console.log(
      "Doghouse colliders registered:",
      this.colliders.filter((collider) => collider.name.startsWith("Doghouse_"))
        .length,
    );
  }

  // ======================================
  // UPDATE ENVIRONMENT PHYSICS
  // ======================================

  update(deltaTime) {
    // Update tire swing physics
    if (this.tireSwing) {
      this.tireSwing.update(deltaTime);
    }

    // Update fence
    if (this.fence) {
      this.fence.update(deltaTime);
    }

    // Update gate animation
    if (this.gate) {
      this.gate.update(deltaTime);
    }
  }

  // ======================================
  // COLLISION DEBUGGING
  // ======================================

  setDebugColliders(enabled) {
    this.debugColliders = enabled;

    // Fence collision visualization
    this.fence?.setDebugColliders(enabled);

    // Gate collision visualization
    this.gateCollision?.setDebug(enabled);

    // Static environment collision visualization
    for (const collider of this.colliders) {
      collider.visible = enabled;
    }
  }
}
