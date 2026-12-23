import * as THREE from "three";

export class WorldEntrance {
  constructor(camera, player, thirdPersonCamera, options = {}) {
    this.camera = camera;
    this.player = player;
    this.thirdPersonCamera = thirdPersonCamera;

    this.config = {
      duration: 5,
      fadeDuration: 1.8,
      ...options,
    };

    this.state = "loading";
    this.elapsed = 0;

    this.startPosition = new THREE.Vector3();
    this.endPosition = new THREE.Vector3();

    this.startQuaternion = new THREE.Quaternion();
    this.endQuaternion = new THREE.Quaternion();

    this.createOverlay();
  }

  get active() {
    return this.state !== "finished";
  }

  createOverlay() {
    this.overlay = document.createElement("div");

    this.overlay.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 2147483647;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      pointer-events: auto;
      opacity: 1;
      overflow: hidden;
    `;

    this.overlay.innerHTML = `
      <style>
        @keyframes entrancePulse {
          0%, 100% {
            opacity: 0.5;
            transform: scale(0.9);
          }
          50% {
            opacity: 1;
            transform: scale(1.1);
          }
        }

        @keyframes entranceLoading {
          0% { transform: translateX(-150%); }
          100% { transform: translateX(350%); }
        }
      </style>

      <div id="entrance-content" style="
        text-align: center;
        color: #9b8154;
        font-family: Georgia, serif;
        padding: 24px;
      ">

        <div style="
          font-size: 48px;
          margin-bottom: 24px;
          animation: entrancePulse 2s ease-in-out infinite;
        ">✦</div>

        <div style="
          font-size: clamp(12px, 2vw, 16px);
          letter-spacing: 5px;
          text-transform: uppercase;
          margin-bottom: 14px;
        ">A little Christmas magic</div>

        <div style="
          font-size: clamp(24px, 4vw, 42px);
          font-weight: normal;
          margin-bottom: 14px;
        ">Snoopy's Winter Wonderland</div>

        <div id="entrance-status" style="
          font-size: 14px;
          color: #a99b85;
          letter-spacing: 1px;
        ">Preparing your winter adventure...</div>

        <div style="
          width: 180px;
          height: 2px;
          background: #eee7dc;
          margin: 28px auto 0;
          overflow: hidden;
          border-radius: 2px;
        ">
          <div style="
            width: 40%;
            height: 100%;
            background: #c5a36a;
            animation: entranceLoading 1.5s ease-in-out infinite;
          "></div>
        </div>

      </div>
    `;

    document.body.appendChild(this.overlay);

    this.content = this.overlay.querySelector("#entrance-content");

    this.status = this.overlay.querySelector("#entrance-status");
  }

  setStatus(message) {
    if (this.status) {
      this.status.textContent = message;
    }
  }

  smoothStep(value) {
    const t = THREE.MathUtils.clamp(value, 0, 1);
    return t * t * (3 - 2 * t);
  }

  begin() {
    if (this.state !== "loading") return;

    // Establish the normal gameplay camera.
    this.thirdPersonCamera.update(1);

    this.endPosition.copy(this.camera.position);
    this.endQuaternion.copy(this.camera.quaternion);

    // Begin above and slightly beside Snoopy.
    this.startPosition.copy(this.player.position);

    this.startPosition.add(new THREE.Vector3(11, 8, 13));

    this.camera.position.copy(this.startPosition);

    this.camera.lookAt(
      this.player.position.clone().add(new THREE.Vector3(0, 0.5, 0)),
    );

    this.startQuaternion.copy(this.camera.quaternion);

    // Prevent mouse movement during the cinematic.
    this.thirdPersonCamera.setLocked(true);

    this.elapsed = 0;
    this.state = "entering";

    this.setStatus("Welcome to Wonderland");

    console.log("World entrance started");
  }

  update(deltaTime) {
    if (this.state !== "entering") return;

    this.elapsed += deltaTime;

    const progress = THREE.MathUtils.clamp(
      this.elapsed / this.config.duration,
      0,
      1,
    );

    const eased = this.smoothStep(progress);

    // Cinematic camera movement.
    this.camera.position.lerpVectors(
      this.startPosition,
      this.endPosition,
      eased,
    );

    this.camera.quaternion.slerpQuaternions(
      this.startQuaternion,
      this.endQuaternion,
      eased,
    );

    // Reveal the world gradually.
    const fadeProgress = this.smoothStep(
      this.elapsed / this.config.fadeDuration,
    );

    if (this.content) {
      this.content.style.opacity = String(
        1 - this.smoothStep(this.elapsed / 0.7),
      );
    }

    if (this.overlay) {
      this.overlay.style.opacity = String(1 - fadeProgress);
    }

    if (progress >= 1) {
      this.finish();
    }
  }

  finish() {
    this.camera.position.copy(this.endPosition);
    this.camera.quaternion.copy(this.endQuaternion);

    this.thirdPersonCamera.setLocked(false);

    this.overlay?.remove();

    this.overlay = null;
    this.state = "finished";

    console.log("World entrance completed");
  }

  showError(error) {
    this.state = "error";

    this.setStatus("Unable to load Wonderland. Please refresh the page.");

    console.error("World entrance failed:", error);
  }

  destroy() {
    this.overlay?.remove();
    this.overlay = null;

    this.thirdPersonCamera.setLocked(false);

    this.state = "finished";
  }
}
