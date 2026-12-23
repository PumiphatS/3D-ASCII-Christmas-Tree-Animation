import {
  FINAL_MEMORY,
  MEMORY_DATA,
  TOTAL_MEMORIES,
  getMemoryById,
} from "./MemoryData.js";

export class MemoryManager {
  constructor(options = {}) {
    this.config = {
      storageKey: "snoopy_winter_wonderland_memories_v1",
      autoSave: true,
      debug: true,

      ...options,
    };

    // Collected memory IDs

    this.collectedMemories = new Set();

    // Event listeners

    this.listeners = new Map();

    // Restore previously saved progress

    this.load();

    this.log("Memory Manager initialized");

    this.log(
      `Memories collected: ${this.getCollectedCount()}/${TOTAL_MEMORIES}`,
    );
  }

  // ==========================================
  // 1. DEBUG LOGGING
  // ==========================================

  log(...args) {
    if (this.config.debug) {
      console.log("[MemoryManager]", ...args);
    }
  }

  // ==========================================
  // 2. GET MEMORY DATA
  // ==========================================

  getMemory(id) {
    return getMemoryById(id);
  }

  getAllMemories() {
    return [...MEMORY_DATA];
  }

  getFinalMemory() {
    return FINAL_MEMORY;
  }

  // ==========================================
  // 3. CHECK COLLECTION STATUS
  // ==========================================

  isCollected(id) {
    return this.collectedMemories.has(id);
  }

  canCollect(id) {
    const memory = this.getMemory(id);

    if (!memory) return false;

    if (this.isCollected(id)) {
      return false;
    }

    // Final present requires all nine memories

    if (id === FINAL_MEMORY.id) {
      return this.isFinalUnlocked();
    }

    return true;
  }

  // ==========================================
  // 4. COLLECT A MEMORY
  // ==========================================

  collect(id) {
    const memory = this.getMemory(id);

    if (!memory) {
      this.log("Memory not found:", id);

      return false;
    }

    if (!this.canCollect(id)) {
      this.log("Memory cannot be collected:", id);

      return false;
    }

    const wasFinalUnlocked = this.isFinalUnlocked();

    // Add memory to collection

    this.collectedMemories.add(id);

    // Save progress

    if (this.config.autoSave) {
      this.save();
    }

    this.log("Memory collected:", memory.title);

    this.log(`Progress: ${this.getCollectedCount()}/${TOTAL_MEMORIES}`);

    // Notify other systems

    this.emit("memoryCollected", {
      memory,
      progress: this.getProgress(),
    });

    this.emit("progressChanged", this.getProgress());

    // Check whether the final present
    // has just been unlocked

    if (!wasFinalUnlocked && this.isFinalUnlocked()) {
      this.log("Grand Christmas present unlocked!");

      this.emit("finalUnlocked", {
        memory: FINAL_MEMORY,
      });
    }

    // Check whether the game is completed

    if (id === FINAL_MEMORY.id) {
      this.log("Christmas adventure completed!");

      this.emit("gameCompleted", {
        memory: FINAL_MEMORY,
        progress: this.getProgress(),
      });
    }

    return true;
  }

  // ==========================================
  // 5. COLLECTION PROGRESS
  // ==========================================

  getCollectedCount() {
    return MEMORY_DATA.filter((memory) => this.isCollected(memory.id)).length;
  }

  getTotalCount() {
    return TOTAL_MEMORIES;
  }

  getRemainingCount() {
    return TOTAL_MEMORIES - this.getCollectedCount();
  }

  getProgressPercentage() {
    if (TOTAL_MEMORIES === 0) return 0;

    return Math.round((this.getCollectedCount() / TOTAL_MEMORIES) * 100);
  }

  getProgress() {
    return {
      collected: this.getCollectedCount(),

      total: TOTAL_MEMORIES,

      remaining: this.getRemainingCount(),

      percentage: this.getProgressPercentage(),

      finalUnlocked: this.isFinalUnlocked(),

      finalCollected: this.isFinalCollected(),

      completed: this.isGameCompleted(),
    };
  }

  // ==========================================
  // 6. GET COLLECTED MEMORIES
  // ==========================================

  getCollectedMemories() {
    const memories = MEMORY_DATA.filter((memory) =>
      this.isCollected(memory.id),
    );

    if (this.isFinalCollected()) {
      memories.push(FINAL_MEMORY);
    }

    return memories;
  }

  getUncollectedMemories() {
    return MEMORY_DATA.filter((memory) => !this.isCollected(memory.id));
  }

  // ==========================================
  // 7. FINAL CHRISTMAS PRESENT
  // ==========================================

  isFinalUnlocked() {
    return MEMORY_DATA.every((memory) => this.isCollected(memory.id));
  }

  isFinalCollected() {
    return this.isCollected(FINAL_MEMORY.id);
  }

  isGameCompleted() {
    return this.isFinalUnlocked() && this.isFinalCollected();
  }

  // ==========================================
  // 8. SAVE PROGRESS
  // ==========================================

  save() {
    try {
      const saveData = {
        version: 1,

        collectedMemories: [...this.collectedMemories],

        updatedAt: new Date().toISOString(),
      };

      localStorage.setItem(this.config.storageKey, JSON.stringify(saveData));

      this.log("Progress saved");

      return true;
    } catch (error) {
      console.warn("Could not save memory progress:", error);

      return false;
    }
  }

  // ==========================================
  // 9. LOAD SAVED PROGRESS
  // ==========================================

  load() {
    try {
      const savedData = localStorage.getItem(this.config.storageKey);

      if (!savedData) {
        this.log("No saved progress found");

        return false;
      }

      const data = JSON.parse(savedData);

      if (data.version !== 1 || !Array.isArray(data.collectedMemories)) {
        return false;
      }

      // Only restore valid memory IDs

      this.collectedMemories = new Set(
        data.collectedMemories.filter((id) => getMemoryById(id) !== null),
      );

      // Prevent an invalid final unlock

      if (!this.isFinalUnlocked()) {
        this.collectedMemories.delete(FINAL_MEMORY.id);
      }

      this.log("Saved progress restored");

      return true;
    } catch (error) {
      console.warn("Could not load memory progress:", error);

      return false;
    }
  }

  // ==========================================
  // 10. EVENT SYSTEM
  // ==========================================

  on(eventName, callback) {
    if (typeof callback !== "function") {
      return () => {};
    }

    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }

    this.listeners.get(eventName).add(callback);

    // Return an unsubscribe function

    return () => {
      this.off(eventName, callback);
    };
  }

  off(eventName, callback) {
    const callbacks = this.listeners.get(eventName);

    if (!callbacks) return;

    callbacks.delete(callback);

    if (callbacks.size === 0) {
      this.listeners.delete(eventName);
    }
  }

  emit(eventName, data) {
    const callbacks = this.listeners.get(eventName);

    if (!callbacks) return;

    for (const callback of [...callbacks]) {
      try {
        callback(data);
      } catch (error) {
        console.error(`Memory event error: ${eventName}`, error);
      }
    }
  }

  // ==========================================
  // 11. RESET PROGRESS
  // ==========================================

  reset() {
    this.collectedMemories.clear();

    try {
      localStorage.removeItem(this.config.storageKey);
    } catch (error) {
      console.warn("Could not remove saved progress:", error);
    }

    this.log("Memory progress reset");

    this.emit("progressChanged", this.getProgress());

    this.emit("reset", {
      progress: this.getProgress(),
    });
  }

  // ==========================================
  // 12. DEBUG: UNLOCK ALL REGULAR MEMORIES
  // ==========================================

  debugCollectAll() {
    if (!this.config.debug) return;

    for (const memory of MEMORY_DATA) {
      if (!this.isCollected(memory.id)) {
        this.collect(memory.id);
      }
    }
  }

  // ==========================================
  // 13. CLEANUP
  // ==========================================

  destroy() {
    this.listeners.clear();
  }
}
