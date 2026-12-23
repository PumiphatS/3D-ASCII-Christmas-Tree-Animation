import * as THREE from "three";

import { ChristmasPresent } from "./ChristmasPresent.js";
import { PRESENT_DATA } from "./PresentData.js";

export class PresentManager {
  constructor(scene, memoryManager, options = {}) {
    this.scene = scene;
    this.memoryManager = memoryManager;

    this.config = {
      storageKey: "snoopy_christmas_quests_v1",

      debug: true,

      canInteract: () => true,

      onBeforeOpen: () => {},

      onCinematicStart: () => {},

      onCinematicEnd: () => {},

      ...options,
    };

    this.presents = new Map();

    this.completedQuests = new Set();

    this.activePresent = null;

    this.phase = "idle";

    this.initialized = false;

    this.interactionSystem = null;
    this.presentCamera = null;
    this.memoryUI = null;

    this.unsubscribe = null;

    this.loadQuestProgress();
  }

  // ==========================================
  // 1. CONNECT GAME SYSTEMS
  // ==========================================

  connect({ interactionSystem, presentCamera, memoryUI }) {
    this.interactionSystem = interactionSystem;
    this.presentCamera = presentCamera;
    this.memoryUI = memoryUI;
  }

  // ==========================================
  // 2. INITIALIZE ALL PRESENTS
  // ==========================================

  async initialize() {
    if (this.initialized) return;

    for (const data of PRESENT_DATA) {
      await this.createPresent(data);
    }

    this.initialized = true;

    this.refreshAvailability();

    this.unsubscribe = this.memoryManager.on("progressChanged", () =>
      this.refreshAvailability(),
    );

    this.log(`${this.presents.size} Christmas presents initialized`);
  }

  // ==========================================
  // 3. CREATE INDIVIDUAL PRESENT
  // ==========================================

  async createPresent(data) {
    const memory = this.memoryManager.getMemory(data.memoryId);

    if (!memory) {
      console.warn("Present memory not found:", data.memoryId);

      return null;
    }

    const present = new ChristmasPresent(this.scene, {
      id: data.id,

      position: new THREE.Vector3(...data.position),

      rotation: data.rotation ?? 0,

      scale: data.scale ?? 1,

      boxColor: memory.boxColor,

      ribbonColor: memory.ribbonColor,

      autoDissolve: false,

      onOpened: (openedPresent) => {
        this.handlePresentOpened(data.id, openedPresent);
      },
    });

    // Prevent locked presents from appearing
    // while their models are loading.

    present.group.visible = false;

    try {
      await present.initialize();
    } catch (error) {
      present.destroy();

      throw error;
    }

    const record = {
      id: data.id,

      data,

      memory,

      present,

      available: false,

      interactionRegistered: false,
    };

    this.presents.set(data.id, record);

    this.log("Present created:", data.id);

    return record;
  }

  // ==========================================
  // 4. CHECK PRESENT AVAILABILITY
  // ==========================================

  isAvailable(id) {
    const record = this.presents.get(id);

    if (!record) return false;

    const { data } = record;

    // Collected memories cannot be opened again.

    if (this.memoryManager.isCollected(data.memoryId)) {
      return false;
    }

    switch (data.unlockType) {
      case "free":
        return true;

      case "quest":
        return this.completedQuests.has(data.questId);

      case "final":
        return this.memoryManager.isFinalUnlocked();

      default:
        return false;
    }
  }

  // ==========================================
  // 5. REFRESH PRESENT VISIBILITY
  // ==========================================

  refreshAvailability() {
    for (const record of this.presents.values()) {
      const available = this.isAvailable(record.id);

      record.available = available;

      // The active present must remain visible
      // until its disappearance animation ends.

      if (this.activePresent === record) {
        continue;
      }

      record.present.group.visible = available && !record.present.isDissolved;
    }
  }

  // ==========================================
  // 6. REGISTER ALL INTERACTIONS
  // ==========================================

  registerInteractions() {
    if (!this.interactionSystem) {
      console.warn("PresentManager: InteractionSystem not connected");

      return;
    }

    for (const record of this.presents.values()) {
      if (record.interactionRegistered) {
        continue;
      }

      this.interactionSystem.register({
        id: record.id,

        object: record.present.getInteractionObject(),

        title:
          record.data.unlockType === "final"
            ? "The Final Christmas Surprise"
            : "Christmas Present",

        action: "Open Present",

        distance: 2.5,

        offset: new THREE.Vector3(0, 0.5, 0),

        enabled: () => this.canOpen(record.id),

        showPrompt: () => this.canOpen(record.id),

        onInteract: () => {
          this.openPresent(record.id);
        },
      });

      record.interactionRegistered = true;
    }

    this.log("Present interactions registered");
  }

  // ==========================================
  // 7. CHECK WHETHER PRESENT CAN OPEN
  // ==========================================

  canOpen(id) {
    const record = this.presents.get(id);

    if (!record) return false;

    if (!this.initialized) return false;

    if (!this.presentCamera) return false;

    if (!this.memoryUI) return false;

    if (this.activePresent) return false;

    if (this.presentCamera.active) return false;

    if (this.memoryUI.isVisible()) return false;

    if (!this.isAvailable(id)) return false;

    if (!record.present.canInteract()) {
      return false;
    }

    if (!this.memoryManager.canCollect(record.data.memoryId)) {
      return false;
    }

    return this.config.canInteract(record);
  }

  // ==========================================
  // 8. BEGIN PRESENT CINEMATIC
  // ==========================================

  openPresent(id) {
    if (!this.canOpen(id)) return false;

    const record = this.presents.get(id);

    this.activePresent = record;

    this.phase = "entering";

    record.present.audio?.unlock();

    this.config.onBeforeOpen(record);

    this.interactionSystem?.hidePrompt();

    this.config.onCinematicStart(record);

    this.presentCamera.begin(record.present, () => {
      if (this.activePresent !== record) {
        return;
      }

      this.phase = "opening";

      const opened = record.present.open();

      if (!opened) {
        this.returnToGameplay();
      }
    });

    // Recover if the camera failed to start.

    if (!this.presentCamera.active) {
      this.finishCinematic();

      return false;
    }

    this.log("Opening present:", id);

    return true;
  }

  // ==========================================
  // 9. PRESENT OPENING COMPLETED
  // ==========================================

  handlePresentOpened(id, present) {
    const record = this.activePresent;

    if (!record || record.id !== id) {
      return;
    }

    this.phase = "reading";

    const shown = this.memoryUI.show(
      record.data.memoryId,

      () => {
        this.beginDissolve(record);
      },
    );

    // Normally the memory interface should open.
    // If it cannot, preserve collected progress.

    if (!shown) {
      if (this.memoryManager.isCollected(record.data.memoryId)) {
        this.beginDissolve(record);
      } else {
        console.warn("Unable to reveal memory:", record.data.memoryId);

        present.reset();

        this.returnToGameplay();
      }
    }
  }

  // ==========================================
  // 10. MAGICAL DISAPPEARANCE
  // ==========================================

  beginDissolve(record) {
    if (this.activePresent !== record) {
      return;
    }

    if (this.phase === "dissolving") {
      return;
    }

    this.phase = "dissolving";

    record.present.startDissolve();

    this.log("Memory collected:", record.data.memoryId);
  }

  // ==========================================
  // 11. RETURN CAMERA TO GAMEPLAY
  // ==========================================

  returnToGameplay() {
    this.phase = "returning";

    if (this.presentCamera?.active) {
      this.presentCamera.returnToGameplay();
    } else {
      this.finishCinematic();
    }
  }

  // ==========================================
  // 12. FINISH CINEMATIC
  // ==========================================

  finishCinematic() {
    const record = this.activePresent;

    this.activePresent = null;

    this.phase = "idle";

    this.refreshAvailability();

    this.config.onCinematicEnd(record);

    this.log("Returned to gameplay");
  }

  // ==========================================
  // 13. UPDATE ALL PRESENTS
  // ==========================================

  update(deltaTime) {
    if (!this.initialized) return;

    // Only update visible or active presents.
    // Hidden quest rewards do not need updates.

    for (const record of this.presents.values()) {
      if (record.present.group.visible || record === this.activePresent) {
        record.present.update(deltaTime);
      }
    }

    // ======================================
    // UPDATE ACTIVE CINEMATIC
    // ======================================

    if (!this.activePresent) return;

    if (this.phase === "dissolving" && this.activePresent.present.isDissolved) {
      this.returnToGameplay();
    }

    if (this.presentCamera?.active) {
      this.presentCamera.update(deltaTime);
    }

    if (this.phase === "returning" && !this.presentCamera?.active) {
      this.finishCinematic();
    }
  }

  // ==========================================
  // 14. UNLOCK QUEST REWARD
  // ==========================================

  unlockQuest(questId) {
    const exists = PRESENT_DATA.some(
      (data) => data.unlockType === "quest" && data.questId === questId,
    );

    if (!exists) {
      console.warn("Unknown quest:", questId);

      return false;
    }

    if (this.completedQuests.has(questId)) {
      return false;
    }

    this.completedQuests.add(questId);

    this.saveQuestProgress();

    this.refreshAvailability();

    this.log("Quest completed:", questId);

    return true;
  }

  isQuestCompleted(questId) {
    return this.completedQuests.has(questId);
  }

  // ==========================================
  // 15. SAVE QUEST PROGRESS
  // ==========================================

  saveQuestProgress() {
    try {
      localStorage.setItem(
        this.config.storageKey,

        JSON.stringify({
          version: 1,

          completedQuests: [...this.completedQuests],
        }),
      );
    } catch (error) {
      console.warn("Unable to save quest progress:", error);
    }
  }

  // ==========================================
  // 16. LOAD QUEST PROGRESS
  // ==========================================

  loadQuestProgress() {
    try {
      const saved = localStorage.getItem(this.config.storageKey);

      if (!saved) return;

      const data = JSON.parse(saved);

      if (!Array.isArray(data.completedQuests)) {
        return;
      }

      const validQuestIds = new Set(
        PRESENT_DATA.filter((present) => present.unlockType === "quest").map(
          (present) => present.questId,
        ),
      );

      this.completedQuests = new Set(
        data.completedQuests.filter((id) => validQuestIds.has(id)),
      );
    } catch (error) {
      console.warn("Unable to load quest progress:", error);
    }
  }

  // ==========================================
  // 17. GET PRESENT INFORMATION
  // ==========================================

  getPresent(id) {
    return this.presents.get(id)?.present ?? null;
  }

  getPresentRecord(id) {
    return this.presents.get(id) ?? null;
  }

  getAllPresents() {
    return [...this.presents.values()];
  }

  getAvailablePresents() {
    return this.getAllPresents().filter((record) =>
      this.isAvailable(record.id),
    );
  }

  getActivePresent() {
    return this.activePresent?.present ?? null;
  }

  getPhase() {
    return this.phase;
  }

  isCinematicActive() {
    return this.activePresent !== null;
  }

  // ==========================================
  // 18. DEBUG TOOLS
  // ==========================================

  debugUnlockAllQuests() {
    for (const data of PRESENT_DATA) {
      if (data.unlockType === "quest") {
        this.unlockQuest(data.questId);
      }
    }
  }

  debugPrintStatus() {
    console.table(
      this.getAllPresents().map((record) => ({
        id: record.id,

        memory: record.data.memoryId,

        location: record.data.location,

        type: record.data.unlockType,

        available: this.isAvailable(record.id),

        collected: this.memoryManager.isCollected(record.data.memoryId),

        visible: record.present.group.visible,
      })),
    );
  }

  resetQuestProgress() {
    this.completedQuests.clear();

    try {
      localStorage.removeItem(this.config.storageKey);
    } catch (error) {
      console.warn(error);
    }

    this.refreshAvailability();
  }

  log(...args) {
    if (this.config.debug) {
      console.log("[PresentManager]", ...args);
    }
  }

  // ==========================================
  // 19. CLEANUP
  // ==========================================

  destroy() {
    this.unsubscribe?.();

    if (this.presentCamera?.active) {
      this.presentCamera.destroy();
    }

    if (this.activePresent) {
      this.memoryUI?.hide();
    }

    for (const record of this.presents.values()) {
      this.interactionSystem?.unregister?.(record.id);

      record.present.destroy();
    }

    this.presents.clear();

    this.activePresent = null;

    this.phase = "idle";

    this.initialized = false;
  }
}
