import * as THREE from "three";

export class DoghouseSleep {
  constructor(doghouse, roofMeshes) {
    this.doghouse = doghouse;

    // ======================================
    // PLACEMENT SETTINGS
    // ======================================

    // Debugging flag to visualize the sleep anchor
    this.debug = false;

    this.heightOffset = -0.45;
    this.lengthOffset = 0;
    this.sideOffset = 0;
    this.rotationOffset = 0;

    doghouse.updateMatrixWorld(true);

    // ======================================
    // CALCULATE ROOF BOUNDS
    // ======================================

    this.bounds = new THREE.Box3();

    for (const mesh of roofMeshes) {
      mesh.updateMatrixWorld(true);
      this.bounds.expandByObject(mesh, true);
    }

    if (this.bounds.isEmpty()) {
      throw new Error("Missing doghouse roof geometry");
    }

    // ======================================
    // FIND ACTUAL ROOF SURFACE
    // ======================================

    const center = this.bounds.getCenter(new THREE.Vector3());

    // The roof ridge is centered at local X = 0.
    // The ridge runs along the local Z-axis.

    const ridgeCenter = doghouse.localToWorld(new THREE.Vector3(0, 0, 0));

    const raycaster = new THREE.Raycaster(
      new THREE.Vector3(ridgeCenter.x, this.bounds.max.y + 5, ridgeCenter.z),
      new THREE.Vector3(0, -1, 0),
    );

    const hits = raycaster.intersectObjects(roofMeshes, false);

    this.roofPoint = new THREE.Vector3(
      ridgeCenter.x,
      hits.length > 0 ? hits[0].point.y : this.bounds.max.y,
      ridgeCenter.z,
    );

    // ======================================
    // CREATE PERMANENT SLEEP ANCHOR
    // ======================================

    this.anchor = new THREE.Object3D();

    this.anchor.name = "Sleep_Anchor";

    this.anchor.position.copy(doghouse.worldToLocal(this.roofPoint.clone()));

    doghouse.add(this.anchor);

    doghouse.updateMatrixWorld(true);

    // ======================================
    // DETERMINE ROOF DIRECTION
    // ======================================

    const direction = new THREE.Vector3(0, 0, 1).transformDirection(
      doghouse.matrixWorld,
    );

    this.yaw = Math.atan2(direction.x, direction.z);

    // ======================================
    // DEBUG VISUALIZATION
    // ======================================

    if (this.debug) {
      this.createDebugMarker();
    }

    console.log("Sleep anchor initialized:", this.roofPoint.toArray());

    console.log("Roof surface raycast:", hits.length > 0 ? "Hit" : "Fallback");
  }

  // ======================================
  // DEBUG MARKER
  // ======================================

  createDebugMarker() {
    const geometry = new THREE.SphereGeometry(0.12, 16, 16);

    const material = new THREE.MeshBasicMaterial({
      color: 0x00ff00,
      depthTest: false,
    });

    const marker = new THREE.Mesh(geometry, material);

    marker.name = "Sleep_Anchor_Debug";

    marker.renderOrder = 999;

    this.anchor.add(marker);

    const axes = new THREE.AxesHelper(0.8);

    this.anchor.add(axes);
  }

  // ======================================
  // UPDATE SKINNED MESH MATRICES
  // ======================================

  updateModelMatrices(player, model) {
    player.updateWorldMatrix(true, false);

    // Important:
    // updateMatrixWorld also updates the
    // attached skinned mesh bind matrices.

    player.updateMatrixWorld(true);

    model.traverse((object) => {
      if (object.isSkinnedMesh) {
        object.skeleton.update();
      }
    });
  }

  // ======================================
  // GET ANIMATED MESH BOUNDS
  // ======================================

  getAnimatedBounds(model) {
    const bounds = new THREE.Box3();

    const vertex = new THREE.Vector3();

    model.traverse((object) => {
      if (!object.isMesh) return;

      const positions = object.geometry?.attributes?.position;

      if (!positions) return;

      for (let i = 0; i < positions.count; i++) {
        object.getVertexPosition(i, vertex);

        vertex.applyMatrix4(object.matrixWorld);

        bounds.expandByPoint(vertex);
      }
    });

    return bounds;
  }

  // ======================================
  // FIND SNOOPY'S SPINE BONE
  // ======================================

  getSpineBone(model) {
    let spine = null;

    model.traverse((object) => {
      if (object.isBone && object.name === "Spine") {
        spine = object;
      }
    });

    return spine;
  }

  // ======================================
  // POSITION SNOOPY ON THE ROOF
  // ======================================

  place(player, model) {
    // Refresh the fixed anchor position.

    this.anchor.getWorldPosition(this.roofPoint);

    // Reset Snoopy's orientation completely.

    player.rotation.set(0, this.yaw + this.rotationOffset, 0);

    // Discard his previous world position.

    player.position.copy(this.roofPoint);

    // Update all bones and skinned meshes.

    this.updateModelMatrices(player, model);

    // Find the actual sleeping geometry.

    const bounds = this.getAnimatedBounds(model);

    if (bounds.isEmpty()) {
      console.warn("Cannot calculate sleeping geometry");

      return;
    }

    const center = bounds.getCenter(new THREE.Vector3());

    const spine = this.getSpineBone(model);

    const spinePosition = spine
      ? spine.getWorldPosition(new THREE.Vector3())
      : center.clone();

    // ======================================
    // ALIGN SNOOPY WITH THE ROOF RIDGE
    // ======================================

    const roofRight = new THREE.Vector3(1, 0, 0).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      this.yaw,
    );

    const roofForward = new THREE.Vector3(0, 0, 1).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      this.yaw,
    );

    // Center the spine across the roof.

    const sideCorrection = this.roofPoint
      .clone()
      .sub(spinePosition)
      .dot(roofRight);

    // Center the full body along the roof.

    const lengthCorrection = this.roofPoint
      .clone()
      .sub(center)
      .dot(roofForward);

    player.position.addScaledVector(
      roofRight,
      sideCorrection + this.sideOffset,
    );

    player.position.addScaledVector(
      roofForward,
      lengthCorrection + this.lengthOffset,
    );

    // Align the lowest animated vertex
    // with the actual roof surface.

    player.position.y += this.roofPoint.y - bounds.min.y + this.heightOffset;

    // Refresh matrices after positioning.

    this.updateModelMatrices(player, model);

    console.log("Roof anchor:", this.roofPoint.toArray());

    console.log("Sleeping player position:", player.position.toArray());

    console.log("Sleeping model bounds:", this.getAnimatedBounds(model));
  }

  // ======================================
  // SAFE ROOFTOP EXIT POSITIONS
  // ======================================

  getExitPositions() {
    const b = this.bounds;

    const c = b.getCenter(new THREE.Vector3());

    const y = b.max.y + 0.15;

    return [
      new THREE.Vector3(b.max.x + 0.8, y, c.z),

      new THREE.Vector3(b.min.x - 0.8, y, c.z),

      new THREE.Vector3(c.x, y, b.max.z + 0.8),

      new THREE.Vector3(c.x, y, b.min.z - 0.8),
    ];
  }
}
