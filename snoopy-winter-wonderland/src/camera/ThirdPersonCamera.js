import * as THREE from "three";
export class ThirdPersonCamera {
  constructor(camera, player, domElement) {
    this.camera = camera;
    this.player = player;
    this.domElement = domElement;
    this.distance = 7;
    this.minDistance = 3;
    this.maxDistance = 12;
    this.yaw = Math.PI;
    this.pitch = 0.35;
    this.sensitivity = 0.005;
    this.isDragging = false;
    this.locked = false;
    this.target = new THREE.Vector3();
    this.desiredPosition = new THREE.Vector3();
    this.currentTarget = new THREE.Vector3();
    this.onPointerDown = (event) => {
      if (this.locked || event.button !== 0) return;
      event.preventDefault();
      this.isDragging = true;
      this.domElement.style.cursor = "grabbing";
      this.domElement.setPointerCapture(event.pointerId);
    };
    this.onPointerUp = () => {
      this.isDragging = false;
      this.domElement.style.cursor = "default";
    };
    this.onPointerMove = (event) => {
      if (this.locked) return;
      if ((event.buttons & 1) === 0) {
        this.onPointerUp();
        return;
      }
      if (!this.isDragging) return;
      this.yaw -= event.movementX * this.sensitivity;
      this.pitch += event.movementY * this.sensitivity;
      this.pitch = THREE.MathUtils.clamp(this.pitch, 0.1, 1.2);
    };
    this.onWheel = (event) => {
      event.preventDefault();
      if (this.locked) return;
      this.distance = THREE.MathUtils.clamp(
        this.distance + event.deltaY * 0.005,
        this.minDistance,
        this.maxDistance,
      );
    };
    domElement.addEventListener("pointerdown", this.onPointerDown);
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
      domElement.addEventListener(name, this.onPointerUp);
    domElement.addEventListener("pointermove", this.onPointerMove);
    domElement.addEventListener("wheel", this.onWheel, { passive: false });
    window.addEventListener("blur", this.onPointerUp);
    this.update(1);
  }
  setLocked(locked) {
    this.locked = locked;
    this.onPointerUp();
  }
  update(deltaTime) {
    if (this.locked) return;
    this.target.copy(this.player.position);
    this.target.y += 0.5;
    const horizontalDistance = this.distance * Math.cos(this.pitch);
    this.desiredPosition.set(
      this.target.x + Math.sin(this.yaw) * horizontalDistance,
      this.target.y + Math.sin(this.pitch) * this.distance,
      this.target.z + Math.cos(this.yaw) * horizontalDistance,
    );
    const smoothing = 1 - Math.exp(-10 * deltaTime);
    this.camera.position.lerp(this.desiredPosition, smoothing);
    this.currentTarget.lerp(this.target, smoothing);
    this.camera.lookAt(this.currentTarget);
  }
  destroy() {
    const el = this.domElement;
    el.removeEventListener("pointerdown", this.onPointerDown);
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
      el.removeEventListener(name, this.onPointerUp);
    el.removeEventListener("pointermove", this.onPointerMove);
    el.removeEventListener("wheel", this.onWheel);
    window.removeEventListener("blur", this.onPointerUp);
  }
}
