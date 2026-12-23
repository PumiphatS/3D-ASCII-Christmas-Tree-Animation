import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { PresentAudio } from "./PresentAudio.js";

export class ChristmasPresent {
  constructor(scene, options = {}) {
    this.scene = scene;

    this.config = {
      id: "present_01",

      position: new THREE.Vector3(0, 0, 0),
      rotation: 0,
      scale: 1,

      // Magical audio settings

      audioEnabled: true,
      audioVolume: 0.65,

      boxColor: 0xb72d3d,
      ribbonColor: 0xe6bb55,

      liftHeight: 0.55,
      tiltAngle: THREE.MathUtils.degToRad(30),

      animationDuration: 1.8,

      modelPath: `${import.meta.env.BASE_URL}assets/models/props/Christmas_Present.glb`,

      // Magical effect settings

      magicEnabled: true,
      magicColor: 0xffd36b,
      magicDuration: 3.5,
      magicIntensity: 5,

      starCount: 12,
      sparkleCount: 24,

      // Dissolution settings
      dissolveEnabled: true,
      autoDissolve: false,
      dissolveDelay: 1.2,
      dissolveDuration: 2.0,
      dissolveColor: 0xffd36b,
      dissolveEdgeWidth: 0.075,

      onOpened: () => {},

      ...options,
    };

    this.audio = new PresentAudio({
      enabled: this.config.audioEnabled,
      volume: this.config.audioVolume,
    });

    // ==========================================
    // MAIN PRESENT GROUP
    // ==========================================

    this.group = new THREE.Group();

    this.group.name = this.config.id;

    this.group.position.copy(this.config.position);

    this.group.rotation.y = this.config.rotation;

    this.group.scale.setScalar(this.config.scale);

    this.scene.add(this.group);

    this.loader = new GLTFLoader();

    this.model = null;
    this.lidPivot = null;

    this.closedPosition = new THREE.Vector3();
    this.closedRotation = new THREE.Quaternion();

    this.tiltRotation = new THREE.Quaternion();
    this.targetRotation = new THREE.Quaternion();

    this.materials = new Set();

    // ==========================================
    // ANIMATION STATE
    // ==========================================

    this.elapsed = 0;

    this.initialized = false;
    this.isOpening = false;
    this.isOpened = false;

    // ==========================================
    // MAGICAL EFFECT STATE
    // ==========================================

    this.magicActive = false;
    this.magicStarted = false;
    this.magicElapsed = 0;

    this.magicGroup = new THREE.Group();

    this.magicGroup.name = "Present_Magic";

    this.magicGroup.visible = false;

    this.group.add(this.magicGroup);

    this.magicOrigin = new THREE.Vector3();

    this.magicLight = null;
    this.magicGlow = null;

    this.starTexture = null;
    this.sparkleTexture = null;
    this.glowTexture = null;

    this.particles = [];

    this.isDissolving = false;
    this.isDissolved = false;

    this.dissolveElapsed = 0;
    this.openedElapsed = 0;

    this.dissolveUniforms = {
      uDissolve: { value: 0 },
      uDissolveColor: {
        value: new THREE.Color(this.config.dissolveColor),
      },
      uDissolveEdge: {
        value: this.config.dissolveEdgeWidth,
      },
    };
  }

  // ==========================================
  // 1. LOAD MODEL
  // ==========================================

  async initialize() {
    if (this.initialized) return this;

    const gltf = await this.loader.loadAsync(this.config.modelPath);

    this.model = gltf.scene;

    this.lidPivot = this.model.getObjectByName("Lid_Pivot");

    if (!this.lidPivot) {
      throw new Error("Lid_Pivot not found in Christmas present GLB");
    }

    this.group.add(this.model);

    // Preserve original Blender transforms

    this.closedPosition.copy(this.lidPivot.position);

    this.closedRotation.copy(this.lidPivot.quaternion);

    this.tiltRotation.setFromAxisAngle(
      new THREE.Vector3(1, 0, 0),
      this.config.tiltAngle,
    );

    this.targetRotation.copy(this.closedRotation).multiply(this.tiltRotation);

    this.prepareMaterials();

    // Locate the opening of the present

    this.group.updateWorldMatrix(true, true);

    this.lidPivot.getWorldPosition(this.magicOrigin);

    this.group.worldToLocal(this.magicOrigin);

    this.magicOrigin.y -= 0.04;

    // Prepare magical effects

    if (this.config.magicEnabled) {
      this.initializeMagic();
    }

    this.initialized = true;

    console.log("Christmas present loaded:", this.config.id);

    return this;
  }

  // ==========================================
  // 2. PREPARE CUSTOMIZABLE MATERIALS
  // ==========================================

  prepareMaterials() {
    const materialCache = new Map();

    const prepare = (original) => {
      if (materialCache.has(original)) {
        return materialCache.get(original);
      }

      const material = original.clone();

      const name = material.name.toLowerCase();

      if (name.includes("present_wrapping")) {
        material.color.set(this.config.boxColor);
      }

      if (name.includes("present_ribbon")) {
        material.color.set(this.config.ribbonColor);
      }

      materialCache.set(original, material);

      this.materials.add(material);

      return material;
    };

    this.model.traverse((object) => {
      if (!object.isMesh) return;

      object.castShadow = true;
      object.receiveShadow = true;

      if (!object.material) return;

      object.material = Array.isArray(object.material)
        ? object.material.map(prepare)
        : prepare(object.material);
    });
  }

  // ==========================================
  // 3. CHANGE PRESENT COLORS
  // ==========================================

  setColors(boxColor, ribbonColor) {
    this.config.boxColor = boxColor;
    this.config.ribbonColor = ribbonColor;

    for (const material of this.materials) {
      const name = material.name.toLowerCase();

      if (name.includes("present_wrapping")) {
        material.color.set(boxColor);
      }

      if (name.includes("present_ribbon")) {
        material.color.set(ribbonColor);
      }
    }
  }

  // ==========================================
  // 4. CREATE STAR TEXTURE
  // ==========================================

  createStarTexture() {
    const canvas = document.createElement("canvas");

    canvas.width = 128;
    canvas.height = 128;

    const ctx = canvas.getContext("2d");

    const center = 64;

    ctx.clearRect(0, 0, 128, 128);

    // Soft outer glow

    const glow = ctx.createRadialGradient(
      center,
      center,
      0,
      center,
      center,
      64,
    );

    glow.addColorStop(0, "rgba(255,255,255,0.9)");

    glow.addColorStop(0.25, "rgba(255,235,160,0.5)");

    glow.addColorStop(1, "rgba(255,210,100,0)");

    ctx.fillStyle = glow;

    ctx.fillRect(0, 0, 128, 128);

    // Five-pointed star

    ctx.beginPath();

    const outerRadius = 46;
    const innerRadius = 19;

    for (let i = 0; i < 10; i++) {
      const radius = i % 2 === 0 ? outerRadius : innerRadius;

      const angle = (i * Math.PI) / 5 - Math.PI / 2;

      const x = center + Math.cos(angle) * radius;

      const y = center + Math.sin(angle) * radius;

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }

    ctx.closePath();

    ctx.shadowColor = "#ffda75";
    ctx.shadowBlur = 15;

    ctx.fillStyle = "#ffffff";

    ctx.fill();

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;

    return texture;
  }

  // ==========================================
  // 5. CREATE SPARKLE TEXTURE
  // ==========================================

  createSparkleTexture() {
    const canvas = document.createElement("canvas");

    canvas.width = 64;
    canvas.height = 64;

    const ctx = canvas.getContext("2d");

    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);

    gradient.addColorStop(0, "rgba(255,255,255,1)");

    gradient.addColorStop(0.15, "rgba(255,255,255,0.95)");

    gradient.addColorStop(0.4, "rgba(255,225,140,0.55)");

    gradient.addColorStop(1, "rgba(255,200,80,0)");

    ctx.fillStyle = gradient;

    ctx.fillRect(0, 0, 64, 64);

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;

    return texture;
  }

  // ==========================================
  // 6. CREATE GOLDEN GLOW TEXTURE
  // ==========================================

  createGlowTexture() {
    const canvas = document.createElement("canvas");

    canvas.width = 256;
    canvas.height = 256;

    const ctx = canvas.getContext("2d");

    const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);

    gradient.addColorStop(0, "rgba(255,255,235,1)");

    gradient.addColorStop(0.12, "rgba(255,245,190,0.9)");

    gradient.addColorStop(0.35, "rgba(255,210,100,0.45)");

    gradient.addColorStop(0.65, "rgba(255,180,50,0.15)");

    gradient.addColorStop(1, "rgba(255,150,20,0)");

    ctx.fillStyle = gradient;

    ctx.fillRect(0, 0, 256, 256);

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;

    return texture;
  }

  // ==========================================
  // 7. INITIALIZE MAGICAL EFFECTS
  // ==========================================

  initializeMagic() {
    this.starTexture = this.createStarTexture();

    this.sparkleTexture = this.createSparkleTexture();

    this.glowTexture = this.createGlowTexture();

    // ======================================
    // DYNAMIC GOLDEN LIGHT
    // ======================================

    this.magicLight = new THREE.PointLight(this.config.magicColor, 0, 6, 2);

    this.magicLight.position.copy(this.magicOrigin);

    this.magicLight.position.y += 0.25;

    this.magicLight.castShadow = false;

    this.magicGroup.add(this.magicLight);

    // ======================================
    // VISIBLE GOLDEN GLOW
    // ======================================

    const glowMaterial = new THREE.SpriteMaterial({
      map: this.glowTexture,

      color: this.config.magicColor,

      transparent: true,

      opacity: 0,

      blending: THREE.AdditiveBlending,

      depthWrite: false,

      depthTest: true,

      toneMapped: false,
    });

    this.magicGlow = new THREE.Sprite(glowMaterial);

    this.magicGlow.position.copy(this.magicOrigin);

    this.magicGlow.position.y += 0.15;

    this.magicGlow.scale.set(1, 1, 1);

    this.magicGroup.add(this.magicGlow);

    // ======================================
    // PREPARE STAR PARTICLES
    // ======================================

    for (let i = 0; i < this.config.starCount; i++) {
      this.createParticle("star");
    }

    // ======================================
    // PREPARE SPARKLE PARTICLES
    // ======================================

    for (let i = 0; i < this.config.sparkleCount; i++) {
      this.createParticle("sparkle");
    }

    this.magicGroup.visible = false;
  }

  // ==========================================
  // 8. CREATE PARTICLE
  // ==========================================

  createParticle(type) {
    const isStar = type === "star";

    const colors = [0xffd36b, 0xffedaa, 0xffffff, 0xffb84d];

    const color = colors[Math.floor(Math.random() * colors.length)];

    const material = new THREE.SpriteMaterial({
      map: isStar ? this.starTexture : this.sparkleTexture,

      color,

      transparent: true,

      opacity: 0,

      blending: THREE.AdditiveBlending,

      depthWrite: false,

      depthTest: true,

      toneMapped: false,
    });

    const sprite = new THREE.Sprite(material);

    sprite.visible = false;

    this.magicGroup.add(sprite);

    const particle = {
      type,

      sprite,

      velocity: new THREE.Vector3(),

      age: 0,

      delay: 0,

      lifetime: 0,

      size: 0,

      rotationSpeed: 0,

      phase: 0,

      active: false,
    };

    this.particles.push(particle);
  }

  // ==========================================
  // 9. START MAGICAL EFFECTS
  // ==========================================

  startMagic() {
    if (!this.config.magicEnabled) return;

    if (this.magicStarted) return;

    this.magicStarted = true;

    this.magicActive = true;

    this.magicElapsed = 0;

    this.magicGroup.visible = true;

    for (const particle of this.particles) {
      const isStar = particle.type === "star";

      const angle = Math.random() * Math.PI * 2;

      const horizontalSpeed = isStar
        ? THREE.MathUtils.randFloat(0.3, 1.1)
        : THREE.MathUtils.randFloat(0.1, 0.8);

      particle.velocity.set(
        Math.cos(angle) * horizontalSpeed,

        isStar
          ? THREE.MathUtils.randFloat(0.9, 2.1)
          : THREE.MathUtils.randFloat(0.4, 1.6),

        Math.sin(angle) * horizontalSpeed,
      );

      particle.sprite.position.copy(this.magicOrigin);

      particle.sprite.position.x += THREE.MathUtils.randFloat(-0.18, 0.18);

      particle.sprite.position.z += THREE.MathUtils.randFloat(-0.18, 0.18);

      particle.age = 0;

      particle.delay = isStar
        ? THREE.MathUtils.randFloat(0.15, 0.8)
        : THREE.MathUtils.randFloat(0, 1.2);

      particle.lifetime = isStar
        ? THREE.MathUtils.randFloat(1.5, 2.5)
        : THREE.MathUtils.randFloat(0.8, 2.0);

      particle.size = isStar
        ? THREE.MathUtils.randFloat(0.12, 0.26)
        : THREE.MathUtils.randFloat(0.035, 0.11);

      particle.rotationSpeed = THREE.MathUtils.randFloat(-2.5, 2.5);

      particle.phase = Math.random() * Math.PI * 2;

      particle.active = true;

      particle.sprite.visible = false;

      particle.sprite.material.opacity = 0;

      particle.sprite.material.rotation = Math.random() * Math.PI * 2;

      particle.sprite.scale.setScalar(particle.size);
    }

    console.log("Magical present effects started!");
  }

  // ==========================================
  // 10. UPDATE MAGICAL EFFECTS
  // ==========================================

  updateMagic(deltaTime) {
    if (!this.magicActive) return;

    this.magicElapsed += deltaTime;

    const time = this.magicElapsed;

    const duration = Math.max(this.config.magicDuration, 0.01);

    const progress = THREE.MathUtils.clamp(time / duration, 0, 1);

    // Smoothly increase and decrease the light

    const fadeIn = this.smoothStep(THREE.MathUtils.clamp(time / 0.45, 0, 1));

    const fadeOut =
      1 - this.smoothStep(THREE.MathUtils.clamp((progress - 0.4) / 0.6, 0, 1));

    const pulse = 0.9 + Math.sin(time * 8) * 0.1;

    const strength = fadeIn * fadeOut * pulse;

    // ======================================
    // UPDATE DYNAMIC LIGHT
    // ======================================

    if (this.magicLight) {
      this.magicLight.intensity = this.config.magicIntensity * strength;
    }

    // ======================================
    // UPDATE GOLDEN GLOW
    // ======================================

    if (this.magicGlow) {
      const glowSize = 0.7 + fadeIn * 1.3;

      this.magicGlow.scale.set(glowSize, glowSize, 1);

      this.magicGlow.material.opacity = strength * 0.85;

      this.magicGlow.position.y =
        this.magicOrigin.y + 0.15 + Math.sin(time * 2) * 0.05;
    }

    // ======================================
    // UPDATE PARTICLES
    // ======================================

    for (const particle of this.particles) {
      if (!particle.active) continue;

      if (time < particle.delay) continue;

      const sprite = particle.sprite;

      const particleDelta = Math.min(deltaTime, time - particle.delay);

      sprite.visible = true;

      particle.age += particleDelta;

      const lifeProgress = particle.age / particle.lifetime;

      if (lifeProgress >= 1) {
        particle.active = false;

        sprite.visible = false;

        sprite.material.opacity = 0;

        continue;
      }

      // Gentle horizontal movement

      const driftX = Math.sin(particle.age * 3 + particle.phase) * 0.12;

      const driftZ = Math.cos(particle.age * 3 + particle.phase) * 0.12;

      sprite.position.x += (particle.velocity.x + driftX) * particleDelta;

      sprite.position.y += particle.velocity.y * particleDelta;

      sprite.position.z += (particle.velocity.z + driftZ) * particleDelta;

      // Slow the upward movement

      particle.velocity.y -= 0.35 * particleDelta;

      const damping = Math.exp(-0.7 * particleDelta);

      particle.velocity.x *= damping;
      particle.velocity.z *= damping;

      // Rotate stars

      sprite.material.rotation += particle.rotationSpeed * particleDelta;

      // Sparkling brightness

      const twinkle = 0.7 + Math.sin(particle.age * 12 + particle.phase) * 0.3;

      const particleFadeIn = THREE.MathUtils.clamp(particle.age / 0.12, 0, 1);

      const particleFadeOut =
        1 -
        this.smoothStep(
          THREE.MathUtils.clamp((lifeProgress - 0.5) / 0.5, 0, 1),
        );

      sprite.material.opacity = particleFadeIn * particleFadeOut * twinkle;

      // Gradually shrink particles

      const size = particle.size * (1 - lifeProgress * 0.45);

      sprite.scale.setScalar(size);
    }

    // ======================================
    // FINISH MAGICAL EFFECTS
    // ======================================

    if (progress >= 1) {
      this.stopMagic();
    }
  }

  // ==========================================
  // 11. STOP MAGICAL EFFECTS
  // ==========================================

  stopMagic() {
    this.magicActive = false;

    this.magicGroup.visible = false;

    if (this.magicLight) {
      this.magicLight.intensity = 0;
    }

    if (this.magicGlow) {
      this.magicGlow.material.opacity = 0;
    }

    for (const particle of this.particles) {
      particle.active = false;

      particle.sprite.visible = false;

      particle.sprite.material.opacity = 0;
    }
  }

  // ==========================================
  // 12. OPEN PRESENT
  // ==========================================

  open() {
    if (!this.initialized || this.isOpening || this.isOpened) {
      return false;
    }

    // Unlock browser audio

    this.audio.unlock();

    this.elapsed = 0;

    this.magicElapsed = 0;

    this.magicStarted = false;

    this.isOpening = true;

    console.log("Opening present:", this.config.id);

    return true;
  }

  // ==========================================
  // 13. ANIMATION HELPERS
  // ==========================================

  smoothStep(t) {
    return t * t * (3 - 2 * t);
  }

  easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  // ==========================================
  // 14. UPDATE OPENING ANIMATION
  // ==========================================

  update(deltaTime) {
    if (!this.initialized) return;

    // Opening animation
    if (this.isOpening) {
      this.updateOpening(deltaTime);
    }

    // Wait briefly after opening
    if (
      this.isOpened &&
      !this.isDissolving &&
      !this.isDissolved &&
      this.config.dissolveEnabled &&
      this.config.autoDissolve
    ) {
      this.openedElapsed += deltaTime;

      if (this.openedElapsed >= this.config.dissolveDelay) {
        this.startDissolve();
      }
    }

    // Dissolution animation
    if (this.isDissolving) {
      this.updateDissolve(deltaTime);
    }

    // Keep particles alive after the box disappears
    if (this.magicActive) {
      this.updateMagic(deltaTime);
    }
  }

  updateOpening(deltaTime) {
    this.elapsed += deltaTime;

    const duration = Math.max(this.config.animationDuration, 0.01);

    const progress = THREE.MathUtils.clamp(this.elapsed / duration, 0, 1);

    // ======================================
    // STAGE 1: ANTICIPATION SHAKE
    // ======================================

    if (progress < 0.2) {
      const t = progress / 0.2;

      const shake = Math.sin(t * Math.PI * 6) * 0.045 * Math.sin(t * Math.PI);

      this.group.rotation.y = this.config.rotation + shake;

      return;
    }

    this.group.rotation.y = this.config.rotation;

    // ======================================
    // STAGE 2: LIFT THE LID
    // ======================================

    const liftProgress = THREE.MathUtils.clamp((progress - 0.2) / 0.6, 0, 1);

    const lift = this.easeOutCubic(liftProgress);

    this.lidPivot.position.copy(this.closedPosition);

    this.lidPivot.position.y += this.config.liftHeight * lift;

    // ======================================
    // START GOLDEN MAGIC
    // ======================================

    if (progress >= 0.25 && !this.magicStarted) {
      this.startMagic();

      this.audio.playOpening();
    }

    // ======================================
    // STAGE 3: TILT THE LID
    // ======================================

    const tiltProgress = THREE.MathUtils.clamp((progress - 0.35) / 0.65, 0, 1);

    const tilt = this.smoothStep(tiltProgress);

    this.lidPivot.quaternion
      .copy(this.closedRotation)
      .slerp(this.targetRotation, tilt);

    // ======================================
    // FINISH OPENING
    // ======================================

    if (progress >= 1) {
      this.isOpening = false;

      this.isOpened = true;

      // Play the rewarding discovery sound

      this.audio.playDiscovery();

      console.log("Present opened:", this.config.id);

      this.config.onOpened(this);
    }
  }

  // ==========================================
  // 15. INTERACTION
  // ==========================================

  getInteractionObject() {
    return this.group;
  }

  canInteract() {
    return this.initialized && !this.isOpening && !this.isOpened;
  }

  // ==========================================
  // 16. RESET FOR TESTING
  // ==========================================

  reset() {
    if (!this.initialized) return;

    this.stopMagic();

    this.elapsed = 0;
    this.magicElapsed = 0;
    this.openedElapsed = 0;
    this.dissolveElapsed = 0;

    this.magicStarted = false;

    this.isOpening = false;
    this.isOpened = false;
    this.isDissolving = false;
    this.isDissolved = false;

    this.dissolveUniforms.uDissolve.value = 0;

    this.model.visible = true;

    if (this.dissolveStartScale) {
      this.model.scale.copy(this.dissolveStartScale);
    }

    for (const material of this.materials) {
      material.opacity = 1;
      material.transparent = false;
      material.depthWrite = true;
      material.needsUpdate = true;
    }

    this.model.traverse((object) => {
      if (object.isMesh) {
        object.castShadow = true;
      }
    });

    this.group.rotation.y = this.config.rotation;

    this.lidPivot.position.copy(this.closedPosition);

    this.lidPivot.quaternion.copy(this.closedRotation);
  }

  // ==========================================
  // 17. CLEANUP
  // ==========================================

  destroy() {
    this.stopMagic();

    for (const particle of this.particles) {
      particle.sprite.material.dispose();
    }

    this.particles.length = 0;

    if (this.magicGlow) {
      this.magicGlow.material.dispose();
    }

    if (this.starTexture) {
      this.starTexture.dispose();
    }

    if (this.sparkleTexture) {
      this.sparkleTexture.dispose();
    }

    if (this.glowTexture) {
      this.glowTexture.dispose();
    }

    const geometries = new Set();
    const textures = new Set();

    if (this.model) {
      this.model.traverse((object) => {
        if (object.isMesh && object.geometry) {
          geometries.add(object.geometry);
        }
      });
    }

    for (const material of this.materials) {
      for (const value of Object.values(material)) {
        if (value?.isTexture) {
          textures.add(value);
        }
      }

      material.dispose();
    }

    for (const geometry of geometries) {
      geometry.dispose();
    }

    for (const texture of textures) {
      texture.dispose();
    }

    this.materials.clear();

    this.group.removeFromParent();

    this.group.clear();

    this.initialized = false;
    this.isOpening = false;
    this.isOpened = false;
  }

  startDissolve() {
    if (
      !this.initialized ||
      !this.isOpened ||
      !this.config.dissolveEnabled ||
      this.isDissolving ||
      this.isDissolved
    ) {
      return;
    }

    this.isDissolving = true;
    this.dissolveElapsed = 0;
    this.audio.playDissolve();

    this.dissolveStartScale = this.model.scale.clone();

    // Prepare materials for smooth fading
    for (const material of this.materials) {
      material.transparent = true;
      material.depthWrite = false;
      material.opacity = 1;
      material.needsUpdate = true;
    }

    // Remove the solid shadow during dissolution
    this.model.traverse((object) => {
      if (object.isMesh) {
        object.castShadow = false;
      }
    });

    // Release another burst of magical particles
    this.stopMagic();
    this.magicStarted = false;
    this.startMagic();

    console.log("Present dissolving:", this.config.id);
  }

  updateDissolve(deltaTime) {
    if (!this.isDissolving) return;

    this.dissolveElapsed += deltaTime;

    const progress = THREE.MathUtils.clamp(
      this.dissolveElapsed / Math.max(this.config.dissolveDuration, 0.01),
      0,
      1,
    );

    const eased = this.smoothStep(progress);

    // Gradually fade the entire present
    for (const material of this.materials) {
      material.opacity = 1 - eased;
    }

    // Shrink the present while it disappears
    const shrink = Math.max(0.01, 1 - eased * 0.99);

    this.model.scale.copy(this.dissolveStartScale).multiplyScalar(shrink);

    // Finish dissolution
    if (progress >= 1) {
      this.isDissolving = false;
      this.isDissolved = true;

      this.model.visible = false;

      console.log("Present collected:", this.config.id);
    }
  }
}
