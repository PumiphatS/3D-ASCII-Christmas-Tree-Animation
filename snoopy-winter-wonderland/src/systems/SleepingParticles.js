import * as THREE from "three";

export class SleepingParticles {
  constructor(scene, player, snoopy) {
    this.scene = scene;
    this.player = player;
    this.snoopy = snoopy;

    // ======================================
    // PARTICLE SETTINGS
    // ======================================

    this.particleCount = 3;
    this.lifetime = 3.0;

    this.riseHeight = 1.4;
    this.driftDistance = 0.45;

    this.startSize = 0.18;
    this.endSize = 0.48;

    this.headOffset = 0.35;

    this.elapsedTime = 0;
    this.wasSleeping = false;

    this.particles = [];

    this.headPosition = new THREE.Vector3();

    // ======================================
    // PARTICLE GROUP
    // ======================================

    this.group = new THREE.Group();

    this.group.name = "Sleeping_Zzz_Particles";

    this.group.visible = false;

    this.scene.add(this.group);

    // ======================================
    // CREATE TEXTURE AND PARTICLES
    // ======================================

    this.texture = this.createTexture();

    this.createParticles();
  }

  // ======================================
  // GENERATE Z LETTER TEXTURE
  // ======================================

  createTexture() {
    const canvas = document.createElement("canvas");

    canvas.width = 256;
    canvas.height = 256;

    const ctx = canvas.getContext("2d");

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.font = "bold 180px Arial";

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.lineJoin = "round";

    // Soft white outline

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 12;

    ctx.strokeText("Z", 128, 128);

    // Winter blue color

    ctx.fillStyle = "#528bc7";

    ctx.fillText("Z", 128, 128);

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;

    return texture;
  }

  // ======================================
  // CREATE PARTICLE SPRITES
  // ======================================

  createParticles() {
    for (let i = 0; i < this.particleCount; i++) {
      const material = new THREE.SpriteMaterial({
        map: this.texture,

        transparent: true,

        opacity: 0,

        depthWrite: false,

        depthTest: true,

        toneMapped: false,
      });

      const sprite = new THREE.Sprite(material);

      sprite.name = `Sleeping_Z_${i}`;

      sprite.scale.setScalar(this.startSize);

      sprite.visible = false;

      this.group.add(sprite);

      this.particles.push({
        sprite,

        delay: (i / this.particleCount) * this.lifetime,
      });
    }
  }

  // ======================================
  // FIND SNOOPY'S HEAD POSITION
  // ======================================

  getHeadPosition() {
    const model = this.snoopy.model;

    const head = model?.getObjectByName("Head");

    if (head) {
      head.getWorldPosition(this.headPosition);
    } else {
      this.player.getWorldPosition(this.headPosition);

      this.headPosition.y += 0.8;
    }

    this.headPosition.y += this.headOffset;

    return this.headPosition;
  }

  // ======================================
  // START PARTICLE EFFECT
  // ======================================

  start() {
    this.elapsedTime = 0;

    this.group.visible = true;

    for (const particle of this.particles) {
      particle.sprite.visible = false;

      particle.sprite.material.opacity = 0;
    }
  }

  // ======================================
  // STOP PARTICLE EFFECT
  // ======================================

  stop() {
    this.group.visible = false;

    this.elapsedTime = 0;

    for (const particle of this.particles) {
      particle.sprite.visible = false;

      particle.sprite.material.opacity = 0;
    }
  }

  // ======================================
  // UPDATE PARTICLE ANIMATION
  // ======================================

  update(deltaTime, isSleeping) {
    if (isSleeping && !this.wasSleeping) {
      this.start();
    }

    if (!isSleeping && this.wasSleeping) {
      this.stop();
    }

    this.wasSleeping = isSleeping;

    if (!isSleeping) return;

    this.elapsedTime += deltaTime;

    const origin = this.getHeadPosition();

    this.group.position.copy(origin);

    for (const particle of this.particles) {
      const sprite = particle.sprite;

      const age = this.elapsedTime - particle.delay;

      if (age < 0) {
        sprite.visible = false;

        continue;
      }

      sprite.visible = true;

      // Repeat continuously

      const progress = (age % this.lifetime) / this.lifetime;

      // Float upward with gentle sideways drift

      const x =
        progress * this.driftDistance + Math.sin(progress * Math.PI * 2) * 0.08;

      const y = progress * this.riseHeight;

      const z = 0;

      sprite.position.set(x, y, z);

      // Gradually increase size

      const size = THREE.MathUtils.lerp(this.startSize, this.endSize, progress);

      sprite.scale.set(size, size, 1);

      // Fade in and fade out

      const fadeIn = THREE.MathUtils.smoothstep(progress, 0, 0.15);

      const fadeOut = 1 - THREE.MathUtils.smoothstep(progress, 0.65, 1);

      sprite.material.opacity = fadeIn * fadeOut * 0.95;

      // Gentle rotation

      sprite.material.rotation = Math.sin(progress * Math.PI) * 0.15;
    }
  }

  // ======================================
  // CLEANUP
  // ======================================

  destroy() {
    for (const particle of this.particles) {
      particle.sprite.material.dispose();
    }

    this.texture.dispose();

    this.scene.remove(this.group);

    this.group.clear();

    this.particles = [];
  }
}
