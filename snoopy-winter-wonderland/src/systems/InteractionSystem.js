import * as THREE from "three";

export class InteractionSystem {
  constructor(camera, player, input, canvas) {
    this.camera = camera;
    this.player = player;
    this.input = input;
    this.canvas = canvas;

    this.interactions = new Map();

    this.activeInteraction = null;
    this.interactHeld = false;

    this.worldPosition = new THREE.Vector3();
    this.playerPosition = new THREE.Vector3();
    this.screenPosition = new THREE.Vector3();
    this.cameraPosition = new THREE.Vector3();
    this.objectBounds = new THREE.Box3();

    this.createPrompt();
  }

  // ======================================
  // CREATE PROXIMITY PROMPT
  // ======================================

  createPrompt() {
    this.prompt = document.createElement("button");

    this.prompt.type = "button";
    this.prompt.className = "interaction-prompt";

    this.prompt.innerHTML = `
      <span class="interaction-key">R</span>

      <span class="interaction-content">
        <span class="interaction-title"></span>
        <span class="interaction-action"></span>
      </span>
    `;

    this.titleElement = this.prompt.querySelector(".interaction-title");

    this.actionElement = this.prompt.querySelector(".interaction-action");

    // Prevent clicking the prompt from rotating
    // the third-person camera.
    this.stopPointer = (event) => {
      event.stopPropagation();
    };

    this.onClick = (event) => {
      event.preventDefault();
      event.stopPropagation();

      this.triggerInteraction();
    };

    this.prompt.addEventListener("pointerdown", this.stopPointer);

    this.prompt.addEventListener("mousedown", this.stopPointer);

    this.prompt.addEventListener("click", this.onClick);

    document.body.appendChild(this.prompt);
  }

  // ======================================
  // REGISTER INTERACTIVE OBJECT
  // ======================================

  register({
    id,
    object,
    title = "Object",
    action = "Interact",
    distance = 2.5,
    offset = new THREE.Vector3(),
    enabled = () => true,
    showPrompt = () => true,
    onInteract = () => {},
  }) {
    if (!object) {
      console.warn("Interaction object missing:", id);
      return;
    }

    this.interactions.set(id, {
      id,
      object,
      title,
      action,
      distance,
      offset: offset.clone(),
      enabled,
      showPrompt,
      onInteract,
    });
  }

  unregister(id) {
    if (this.activeInteraction?.id === id) {
      this.hidePrompt();
    }

    this.interactions.delete(id);
  }

  // Get the actual visual center of the object
  getInteractionPosition(interaction) {
    interaction.object.updateWorldMatrix(true, true);

    this.objectBounds.setFromObject(interaction.object);

    if (this.objectBounds.isEmpty()) {
      interaction.object.getWorldPosition(this.worldPosition);
    } else {
      this.objectBounds.getCenter(this.worldPosition);
    }

    return this.worldPosition;
  }

  // ======================================
  // FIND NEAREST INTERACTIVE OBJECT
  // ======================================

  findNearestInteraction() {
    let nearest = null;
    let nearestDistance = Infinity;

    this.player.getWorldPosition(this.playerPosition);

    for (const interaction of this.interactions.values()) {
      if (!interaction.enabled()) continue;

      this.getInteractionPosition(interaction);

      const distance = this.playerPosition.distanceTo(this.worldPosition);

      if (distance <= interaction.distance && distance < nearestDistance) {
        nearest = interaction;
        nearestDistance = distance;
      }
    }

    return nearest;
  }

  // ======================================
  // PROJECT 3D POSITION ONTO SCREEN
  // ======================================

  updatePromptPosition(interaction) {
    this.getInteractionPosition(interaction);

    this.worldPosition.add(interaction.offset);

    this.camera.updateWorldMatrix(true, false);

    this.cameraPosition
      .copy(this.worldPosition)
      .applyMatrix4(this.camera.matrixWorldInverse);

    if (this.cameraPosition.z >= 0) {
      return false;
    }

    this.screenPosition.copy(this.worldPosition).project(this.camera);

    if (
      Math.abs(this.screenPosition.x) > 1 ||
      Math.abs(this.screenPosition.y) > 1 ||
      Math.abs(this.screenPosition.z) > 1
    ) {
      return false;
    }

    const rect = this.canvas.getBoundingClientRect();

    const x = rect.left + (this.screenPosition.x * 0.5 + 0.5) * rect.width;

    const y = rect.top + (-this.screenPosition.y * 0.5 + 0.5) * rect.height;

    this.prompt.style.left = `${x}px`;
    this.prompt.style.top = `${y}px`;

    return true;
  }

  // ======================================
  // SHOW / HIDE PROMPT
  // ======================================

  showPrompt(interaction) {
    this.activeInteraction = interaction;

    this.titleElement.textContent =
      typeof interaction.title === "function"
        ? interaction.title()
        : interaction.title;

    this.actionElement.textContent =
      typeof interaction.action === "function"
        ? interaction.action()
        : interaction.action;

    this.prompt.classList.add("visible");
  }

  hidePrompt() {
    this.activeInteraction = null;

    this.prompt.classList.remove("visible");
  }

  // ======================================
  // ACTIVATE INTERACTION
  // ======================================

  triggerInteraction() {
    console.log("[Interaction] Trigger received");

    const interaction = this.activeInteraction;

    if (!interaction) {
      console.warn("[Interaction] No active interaction");
      return;
    }

    if (!interaction.enabled()) {
      console.warn("[Interaction] Object disabled");
      return;
    }

    this.getInteractionPosition(interaction);

    this.player.getWorldPosition(this.playerPosition);

    const distance = this.playerPosition.distanceTo(this.worldPosition);

    console.log("[Interaction] Distance:", distance);

    if (distance > interaction.distance) {
      console.warn("[Interaction] Player too far away");
      return;
    }

    console.log("[Interaction] Activated:", interaction.id);

    interaction.onInteract();
  }

  // ======================================
  // MAIN UPDATE
  // ======================================

  update() {
    const pressed = this.input.isPressed("KeyR");

    const triggered = pressed && !this.interactHeld;

    this.interactHeld = pressed;

    const nearest = this.findNearestInteraction();

    if (!nearest) {
      this.hidePrompt();
      return;
    }

    // Control prompt visibility independently
    // from keyboard interaction.
    if (nearest.showPrompt() && this.updatePromptPosition(nearest)) {
      this.showPrompt(nearest);
    } else {
      this.hidePrompt();
    }

    // R remains functional even when
    // the floating prompt is hidden.
    if (triggered) {
      this.activeInteraction = nearest;

      this.triggerInteraction();

      if (!nearest.showPrompt()) {
        this.hidePrompt();
      }
    }
  }

  // ======================================
  // CLEANUP
  // ======================================

  destroy() {
    this.prompt.removeEventListener("pointerdown", this.stopPointer);

    this.prompt.removeEventListener("mousedown", this.stopPointer);

    this.prompt.removeEventListener("click", this.onClick);

    this.prompt.remove();

    this.interactions.clear();

    this.activeInteraction = null;
  }
}
