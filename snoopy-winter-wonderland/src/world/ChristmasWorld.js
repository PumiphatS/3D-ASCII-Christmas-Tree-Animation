import * as THREE from "three";

export class ChristmasWorld {
  constructor(scene, backyard) {
    this.scene = scene;
    this.backyard = backyard;

    this.group = new THREE.Group();
    this.group.name = "Christmas_World";

    this.scene.add(this.group);

    this.initialized = false;

    this.config = {
      groundY: 0,
      debugLabels: true,

      pond: {
        x: -25,
        z: -35,
        width: 22,
        depth: 16,
      },

      plaza: {
        x: 0,
        z: -35,
        radius: 10,
      },

      snowballArena: {
        x: 25,
        z: -35,
        width: 15,
        depth: 15,
      },

      woodstockGarden: {
        x: 0,
        z: -60,
        width: 20,
        depth: 20,
      },
    };
  }

  // ==========================================
  // INITIALIZATION
  // ==========================================

  initialize() {
    if (this.initialized) return;

    this.createPathways();
    this.createFrozenPond();
    this.createChristmasPlaza();
    this.createSnowballArena();
    this.createWoodstockGarden();

    this.initialized = true;

    console.log("Christmas World initialized!");
  }

  // ==========================================
  // PATHWAYS
  // ==========================================

  createPathways() {
    const gateInfo = this.backyard.fence.getGateInfo();

    if (!gateInfo) {
      console.warn("Front gate not found.");
      return;
    }

    const start = new THREE.Vector3(
      gateInfo.position.x,
      0,
      gateInfo.position.z - 0.12,
    );

    const end = new THREE.Vector3(
      this.config.plaza.x,
      0,
      this.config.plaza.z + this.config.plaza.radius - 0.3,
    );

    const direction = end.clone().sub(start);
    const center = start.clone().add(end).multiplyScalar(0.5);

    const road = this.createPath(
      center.x,
      center.z,
      gateInfo.width - 0.4,
      direction.length(),
    );

    road.rotation.order = "YXZ";
    road.rotation.y = Math.atan2(direction.x, direction.z);

    // Plaza to frozen pond
    this.createPath(-12, -35, 6, 3);

    // Plaza to snowball arena
    this.createPath(13.75, -35, 7.5, 3);

    // Plaza to Woodstock's garden
    this.createPath(0, -47.5, 3, 5);

    console.log("Actual gate position:", gateInfo.position);
    console.log("Road starting position:", start);
  }

  createPath(x, z, width, depth) {
    const geometry = new THREE.PlaneGeometry(width, depth);

    const material = new THREE.MeshStandardMaterial({
      color: 0xd4dce3,
      roughness: 0.95,
    });

    const path = new THREE.Mesh(geometry, material);

    path.rotation.x = -Math.PI / 2;

    path.position.set(x, this.config.groundY + 0.015, z);

    path.receiveShadow = true;

    this.group.add(path);

    return path;
  }

  // ==========================================
  // FROZEN POND
  // ==========================================

  createFrozenPond() {
    const { x, z, width, depth } = this.config.pond;

    const geometry = new THREE.CircleGeometry(1, 96);

    const material = new THREE.MeshPhysicalMaterial({
      color: 0xa8d9ef,
      roughness: 0.18,
      metalness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.15,
    });

    const pond = new THREE.Mesh(geometry, material);

    pond.name = "Frozen_Pond";

    pond.rotation.x = -Math.PI / 2;

    pond.scale.set(width / 2, depth / 2, 1);

    pond.position.set(x, this.config.groundY + 0.025, z);

    pond.receiveShadow = true;

    this.group.add(pond);

    this.pond = pond;

    // this.createLabel("ICE SKATING", x, 2.5, z);
  }

  // ==========================================
  // CENTRAL CHRISTMAS PLAZA
  // ==========================================

  createChristmasPlaza() {
    const { x, z, radius } = this.config.plaza;

    const geometry = new THREE.CircleGeometry(radius, 96);

    const material = new THREE.MeshStandardMaterial({
      color: 0xe8e2d4,
      roughness: 0.9,
    });

    const plaza = new THREE.Mesh(geometry, material);

    plaza.name = "Christmas_Plaza";

    plaza.rotation.x = -Math.PI / 2;

    plaza.position.set(x, this.config.groundY + 0.02, z);

    plaza.receiveShadow = true;

    this.group.add(plaza);

    // Temporary Christmas tree
    this.createPlaceholderTree(x, z);

    this.createLabel("CHRISTMAS PLAZA", x, 8.5, z);
  }

  createPlaceholderTree(x, z) {
    const tree = new THREE.Group();

    tree.name = "Placeholder_Christmas_Tree";

    tree.position.set(x, this.config.groundY, z);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.45, 1.5, 12),
      new THREE.MeshStandardMaterial({
        color: 0x795438,
      }),
    );

    trunk.position.y = 0.75;

    tree.add(trunk);

    const material = new THREE.MeshStandardMaterial({
      color: 0x285d40,
      roughness: 0.9,
    });

    for (let i = 0; i < 4; i++) {
      const radius = 2.8 - i * 0.55;

      const layer = new THREE.Mesh(
        new THREE.ConeGeometry(radius, 3, 24),
        material,
      );

      layer.position.y = 2.3 + i * 1.25;

      layer.castShadow = true;
      layer.receiveShadow = true;

      tree.add(layer);
    }

    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.4),
      new THREE.MeshStandardMaterial({
        color: 0xd9b54a,
        metalness: 0.4,
        roughness: 0.4,
      }),
    );

    star.position.y = 8;

    tree.add(star);

    this.group.add(tree);
  }

  // ==========================================
  // SNOWBALL ARENA
  // ==========================================

  createSnowballArena() {
    const { x, z, width, depth } = this.config.snowballArena;

    const arena = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshStandardMaterial({
        color: 0xc5d4df,
        roughness: 0.95,
      }),
    );

    arena.name = "Snowball_Arena";

    arena.rotation.x = -Math.PI / 2;

    arena.position.set(x, this.config.groundY + 0.02, z);

    arena.receiveShadow = true;

    this.group.add(arena);

    // Five temporary snowball targets
    for (let i = 0; i < 5; i++) {
      this.createPlaceholderTarget(x + (i - 2) * 2.5, z - 5);
    }

    this.createLabel("SNOWBALL CHALLENGE", x, 3.5, z);
  }

  createPlaceholderTarget(x, z) {
    const target = new THREE.Group();

    target.position.set(x, this.config.groundY, z);

    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 2, 0.15),
      new THREE.MeshStandardMaterial({
        color: 0x795438,
      }),
    );

    stand.position.y = 1;

    target.add(stand);

    const rings = [
      { radius: 0.65, color: 0xb93636 },
      { radius: 0.45, color: 0xffffff },
      { radius: 0.22, color: 0xb93636 },
    ];

    rings.forEach((ring, index) => {
      const mesh = new THREE.Mesh(
        new THREE.CircleGeometry(ring.radius, 48),
        new THREE.MeshStandardMaterial({
          color: ring.color,
          side: THREE.DoubleSide,
        }),
      );

      mesh.position.set(0, 2, 0.1 + index * 0.01);

      target.add(mesh);
    });

    this.group.add(target);
  }

  // ==========================================
  // WOODSTOCK'S GARDEN
  // ==========================================

  createWoodstockGarden() {
    const { x, z, width, depth } = this.config.woodstockGarden;

    const garden = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshStandardMaterial({
        color: 0xd5e2d7,
        roughness: 1,
      }),
    );

    garden.name = "Woodstock_Garden";

    garden.rotation.x = -Math.PI / 2;

    garden.position.set(x, this.config.groundY + 0.02, z);

    garden.receiveShadow = true;

    this.group.add(garden);

    // Temporary nest
    const nest = new THREE.Mesh(
      new THREE.TorusGeometry(1.4, 0.35, 16, 48),
      new THREE.MeshStandardMaterial({
        color: 0x967044,
        roughness: 1,
      }),
    );

    nest.rotation.x = -Math.PI / 2;

    nest.position.set(x, this.config.groundY + 0.5, z);

    nest.castShadow = true;

    this.group.add(nest);

    this.createLabel("WOODSTOCK'S GARDEN", x, 3, z);
  }

  // ==========================================
  // TEMPORARY DEBUG LABELS
  // ==========================================

  createLabel(text, x, y, z) {
    if (!this.config.debugLabels) return;

    const canvas = document.createElement("canvas");

    canvas.width = 1024;
    canvas.height = 256;

    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "rgba(25, 40, 55, 0.85)";

    ctx.fillRect(0, 40, 1024, 176);

    ctx.font = "bold 58px Arial";
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillText(text, 512, 128);

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;

    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
    });

    const sprite = new THREE.Sprite(material);

    sprite.position.set(x, y, z);
    sprite.scale.set(8, 2, 1);

    sprite.name = "World_Debug_Label";

    this.group.add(sprite);
  }

  // ==========================================
  // UPDATE
  // ==========================================

  update(deltaTime) {
    // Future world animations and effects
  }

  // ==========================================
  // CLEANUP
  // ==========================================

  destroy() {
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();

    this.group.traverse((object) => {
      if (object.geometry) {
        geometries.add(object.geometry);
      }

      if (!object.material) return;

      const objectMaterials = Array.isArray(object.material)
        ? object.material
        : [object.material];

      for (const material of objectMaterials) {
        materials.add(material);

        for (const value of Object.values(material)) {
          if (value?.isTexture) {
            textures.add(value);
          }
        }
      }
    });

    geometries.forEach((geometry) => {
      geometry.dispose();
    });

    materials.forEach((material) => {
      material.dispose();
    });

    textures.forEach((texture) => {
      texture.dispose();
    });

    this.scene.remove(this.group);

    this.group.clear();

    this.initialized = false;
  }
}
