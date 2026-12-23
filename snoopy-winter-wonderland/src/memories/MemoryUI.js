export class MemoryUI {
  constructor(memoryManager, options = {}) {
    this.memoryManager = memoryManager;

    this.config = {
      onOpen: () => {},
      onClose: () => {},
      onScrapbook: () => {},

      ...options,
    };

    this.isOpen = false;
    this.currentMemory = null;
    this.currentOnConfirm = null;

    this.overlay = null;
    this.card = null;
    this.hud = null;
    this.style = null;

    this.createStyles();
    this.createHUD();
    this.createInterface();

    // Automatically update collection progress

    this.unsubscribe = this.memoryManager.on("progressChanged", () => {
      this.updateHUD();
    });

    this.updateHUD();
  }

  // ==========================================
  // 1. CREATE STYLES
  // ==========================================

  createStyles() {
    this.style = document.createElement("style");

    this.style.textContent = `
      .memory-hud {
        position: fixed;
        top: 24px;
        right: 24px;

        z-index: 900;

        min-width: 190px;
        padding: 14px 18px;

        color: #fff1d1;
        background: rgba(20, 35, 50, 0.78);

        border: 1px solid rgba(255, 220, 150, 0.35);
        border-radius: 16px;

        backdrop-filter: blur(8px);

        font-family: Georgia, serif;

        pointer-events: none;
        user-select: none;
      }

      .memory-hud-title {
        font-size: 13px;
        letter-spacing: 1px;
        opacity: 0.85;
      }

      .memory-hud-count {
        margin-top: 6px;
        font-size: 23px;
      }

      .memory-progress-track {
        width: 100%;
        height: 5px;

        margin-top: 10px;

        background: rgba(255, 255, 255, 0.15);
        border-radius: 10px;

        overflow: hidden;
      }

      .memory-progress-fill {
        width: 0%;
        height: 100%;

        background: linear-gradient(
          90deg,
          #c89a4d,
          #ffe4a3
        );

        border-radius: 10px;

        transition: width 0.6s ease;
      }

      .memory-scrapbook-button {
        pointer-events: auto;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        width: 100%;
        margin-top: 12px;
        padding: 9px 10px;
        border: 1px solid rgba(255, 220, 150, 0.35);
        border-radius: 8px;
        background: rgba(255, 255, 255, 0.08);
        color: inherit;
        font: inherit;
        font-size: 13px;
        cursor: pointer;
      }
      .memory-scrapbook-button:hover:not(:disabled) {
        background: rgba(255, 255, 255, 0.17);
      }
      .memory-scrapbook-button:disabled {
        opacity: 0.45;
        cursor: default;
      }
      .memory-scrapbook-button:focus-visible {
        outline: 2px solid #ffe4a3;
        outline-offset: 3px;
      }
      .memory-scrapbook-button kbd {
        border: 1px solid currentColor;
        border-radius: 4px;
        padding: 2px 5px;
      }

      .memory-overlay {
        position: fixed;
        inset: 0;

        z-index: 10000;

        display: flex;
        align-items: center;
        justify-content: center;

        padding: 24px;
        box-sizing: border-box;

        background: rgba(8, 18, 30, 0.65);

        opacity: 0;
        visibility: hidden;

        transition:
          opacity 0.35s ease,
          visibility 0.35s ease;

        pointer-events: none;
      }

      .memory-overlay.visible {
        opacity: 1;
        visibility: visible;

        pointer-events: auto;
      }

      .memory-card {
        position: relative;

        width: min(440px, 100%);
        max-height: 90dvh;

        overflow-y: auto;

        box-sizing: border-box;
        padding: 32px;

        background: linear-gradient(
          145deg,
          #fffdf5,
          #f7ead7
        );

        border: 1px solid #d8bc8b;
        border-radius: 20px;

        box-shadow:
          0 20px 80px rgba(0, 0, 0, 0.35),
          0 0 45px rgba(255, 211, 107, 0.15);

        text-align: center;

        color: #745247;
        font-family: Georgia, serif;

        transform: translateY(25px) scale(0.96);

        transition: transform 0.45s ease;
      }

      .memory-overlay.visible .memory-card {
        transform: translateY(0) scale(1);
      }

      .memory-decoration {
        color: #c4a064;
        font-size: 23px;

        letter-spacing: 8px;

        margin-bottom: 10px;
      }

      .memory-label {
        font-size: 11px;

        letter-spacing: 3px;
        text-transform: uppercase;

        color: #a98b5d;
      }

      .memory-title {
        margin: 14px 0 22px;

        font-size: clamp(24px, 5vw, 32px);
        font-weight: normal;

        line-height: 1.2;

        color: #795348;
      }

      .memory-photo-frame {
        position: relative;

        width: 100%;
        min-height: 150px;

        box-sizing: border-box;

        padding: 8px 8px 22px;

        background: #ffffff;

        border-radius: 4px;

        box-shadow:
          0 5px 16px rgba(90, 60, 40, 0.15);

        transform: rotate(-1.5deg);
      }

      .memory-photo {
        display: block;

        width: 100%;
        max-height: 280px;

        object-fit: contain;

        background: #eee5d8;

        border-radius: 2px;
      }

      .memory-photo-placeholder {
        min-height: 180px;

        display: flex;
        flex-direction: column;

        justify-content: center;
        align-items: center;

        gap: 10px;

        background: #eee5d8;
        color: #ad9780;

        font-size: 13px;
      }

      .memory-photo-placeholder[hidden],
      .memory-photo[hidden] {
        display: none;
      }

      .memory-placeholder-icon {
        font-size: 36px;
      }

      .memory-message {
        margin: 28px 0 22px;

        font-size: 18px;
        font-style: italic;

        line-height: 1.7;

        color: #79594d;

        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }

      .memory-number {
        margin-bottom: 18px;

        font-size: 12px;
        letter-spacing: 2px;

        color: #aa8b60;
      }

      .memory-confirm {
        display: block;

        width: 100%;

        padding: 14px 20px;

        border: 1px solid #b8955d;
        border-radius: 30px;

        background: linear-gradient(
          135deg,
          #c6a16b,
          #aa824c
        );

        color: white;

        font-family: Georgia, serif;
        font-size: 16px;

        cursor: pointer;

        transition:
          transform 0.2s ease,
          box-shadow 0.2s ease;
      }

      .memory-confirm:hover {
        transform: translateY(-2px);

        box-shadow:
          0 5px 15px rgba(160, 120, 60, 0.25);
      }

      .memory-confirm:active {
        transform: scale(0.98);
      }

      .memory-confirm:focus-visible {
        outline: 3px solid #795348;
        outline-offset: 4px;
      }

      .memory-footer {
        margin-top: 14px;

        color: #aa9478;

        font-size: 11px;
        font-style: italic;
      }

      @media (max-width: 600px) {
        .memory-card {
          padding: 22px;
        }

        .memory-hud {
          top: 12px;
          right: 12px;

          min-width: 140px;
          padding: 10px 14px;
        }

        .memory-message {
          font-size: 16px;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .memory-overlay,
        .memory-card,
        .memory-progress-fill,
        .memory-confirm {
          transition: none;
        }
      }
    `;

    document.head.appendChild(this.style);
  }

  // ==========================================
  // 2. CREATE COLLECTION HUD
  // ==========================================

  createHUD() {
    this.hud = document.createElement("div");

    this.hud.className = "memory-hud";

    this.hud.innerHTML = `
      <div class="memory-hud-title">
        ✦ CHRISTMAS MEMORIES
      </div>

      <div class="memory-hud-count">
        🎁 0 / 9
      </div>

      <div class="memory-progress-track">
        <div class="memory-progress-fill"></div>
      </div>
      <button class="memory-scrapbook-button" type="button" disabled>
        <span>♡ Open Scrapbook</span><kbd>M</kbd>
      </button>
    `;

    document.body.appendChild(this.hud);

    this.hudCount = this.hud.querySelector(".memory-hud-count");

    this.progressFill = this.hud.querySelector(".memory-progress-fill");
    this.scrapbookButton = this.hud.querySelector(".memory-scrapbook-button");
    this.scrapbookButton.addEventListener("click", () => {
      this.config.onScrapbook();
    });
  }

  // ==========================================
  // 3. CREATE MEMORY INTERFACE
  // ==========================================

  createInterface() {
    this.overlay = document.createElement("div");

    this.overlay.className = "memory-overlay";

    this.overlay.setAttribute("aria-hidden", "true");

    this.overlay.inert = true;

    this.overlay.innerHTML = `
      <div
        class="memory-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="memory-dialog-title"
      >

        <div class="memory-decoration">
          ✧ ❄ ✧
        </div>

        <div class="memory-label">
          A Christmas Memory
        </div>

        <h2
          class="memory-title"
          id="memory-dialog-title"
        ></h2>

        <div class="memory-photo-frame">

          <img
            class="memory-photo"
            alt="A special memory"
            hidden
          />

          <div class="memory-photo-placeholder">

            <div class="memory-placeholder-icon">
              ♡
            </div>

            <span>
              A special moment together
            </span>

          </div>

        </div>

        <div class="memory-message"></div>

        <div class="memory-number"></div>

        <button
          class="memory-confirm"
          type="button"
        >
          Keep this memory ♡
        </button>

        <div class="memory-footer">
          A little piece of our story.
        </div>

      </div>
    `;

    document.body.appendChild(this.overlay);

    this.card = this.overlay.querySelector(".memory-card");

    this.titleElement = this.overlay.querySelector(".memory-title");

    this.messageElement = this.overlay.querySelector(".memory-message");

    this.numberElement = this.overlay.querySelector(".memory-number");

    this.photoElement = this.overlay.querySelector(".memory-photo");

    this.photoPlaceholder = this.overlay.querySelector(
      ".memory-photo-placeholder",
    );

    this.confirmButton = this.overlay.querySelector(".memory-confirm");

    this.confirmButton.addEventListener("click", () => this.confirm());

    // Handle missing photographs

    this.photoElement.addEventListener("load", () => {
      this.photoElement.hidden = false;
      this.photoPlaceholder.hidden = true;
    });

    this.photoElement.addEventListener("error", () => {
      this.photoElement.hidden = true;
      this.photoPlaceholder.hidden = false;
    });

    // Keep keyboard focus inside the memory card

    this.overlay.addEventListener("keydown", (event) => {
      if (event.key === "Tab") {
        event.preventDefault();
        this.confirmButton.focus();
      }
    });
  }

  // ==========================================
  // 4. REVEAL A MEMORY
  // ==========================================

  show(memoryId, onConfirm = null) {
    if (this.isOpen) {
      return false;
    }

    const memory = this.memoryManager.getMemory(memoryId);

    if (!memory) {
      console.warn("Memory not found:", memoryId);

      return false;
    }

    if (!this.memoryManager.canCollect(memoryId)) {
      return false;
    }

    this.currentMemory = memory;
    this.currentOnConfirm = onConfirm;

    this.isOpen = true;

    this.previousFocus = document.activeElement;

    // Update memory content

    this.titleElement.textContent = memory.title;

    this.messageElement.textContent = memory.message;

    const isFinal = memory.id === this.memoryManager.getFinalMemory().id;

    this.numberElement.textContent = isFinal
      ? "THE FINAL CHRISTMAS MEMORY"
      : `MEMORY ${String(memory.number).padStart(2, "0")} OF ${String(this.memoryManager.getTotalCount()).padStart(2, "0")}`;

    this.confirmButton.textContent = isFinal
      ? "Keep this forever ♡"
      : "Keep this memory ♡";

    // Load photograph

    this.photoElement.hidden = true;
    this.photoPlaceholder.hidden = false;

    this.photoElement.removeAttribute("src");

    if (memory.image) {
      this.photoElement.src = memory.image;
    }

    // Display interface

    this.card.scrollTop = 0;

    this.overlay.inert = false;

    this.overlay.setAttribute("aria-hidden", "false");

    this.overlay.classList.add("visible");

    this.confirmButton.focus({
      preventScroll: true,
    });

    // Notify main.js

    this.config.onOpen(memory);

    return true;
  }

  // ==========================================
  // 5. CONFIRM MEMORY COLLECTION
  // ==========================================

  confirm() {
    if (!this.isOpen || !this.currentMemory) {
      return false;
    }

    const memory = this.currentMemory;
    const callback = this.currentOnConfirm;

    const collected = this.memoryManager.collect(memory.id);

    if (!collected) {
      return false;
    }

    // Close interface

    this.hide();

    // Trigger present disappearance

    if (typeof callback === "function") {
      callback(memory);
    }

    return true;
  }

  // ==========================================
  // 6. HIDE MEMORY INTERFACE
  // ==========================================

  hide() {
    if (!this.isOpen) return;

    const memory = this.currentMemory;

    this.isOpen = false;

    this.currentMemory = null;
    this.currentOnConfirm = null;

    this.overlay.classList.remove("visible");

    this.overlay.inert = true;

    this.overlay.setAttribute("aria-hidden", "true");

    if (
      this.previousFocus instanceof HTMLElement &&
      this.previousFocus.isConnected
    ) {
      this.previousFocus.focus({
        preventScroll: true,
      });
    }

    this.config.onClose(memory);
  }

  // ==========================================
  // 7. UPDATE COLLECTION HUD
  // ==========================================

  updateHUD() {
    const progress = this.memoryManager.getProgress();

    if (progress.completed) {
      this.hudCount.textContent = "♡ All memories collected";
    } else if (progress.finalUnlocked) {
      this.hudCount.textContent = "✦ Final present unlocked!";
    } else {
      this.hudCount.textContent = `🎁 ${progress.collected} / ${progress.total}`;
    }

    this.progressFill.style.width = `${progress.percentage}%`;
  }

  // ==========================================
  // 8. HUD VISIBILITY
  // ==========================================

  setScrapbookEnabled(enabled) {
    this.scrapbookButton.disabled = !enabled;
  }

  setHUDVisible(visible) {
    this.hud.style.display = visible ? "" : "none";
  }

  // ==========================================
  // 9. CHECK INTERFACE STATE
  // ==========================================

  isVisible() {
    return this.isOpen;
  }

  // ==========================================
  // 10. CLEANUP
  // ==========================================

  destroy() {
    if (this.isOpen) {
      this.hide();
    }

    if (this.unsubscribe) {
      this.unsubscribe();
    }

    this.overlay?.remove();
    this.hud?.remove();
    this.style?.remove();

    this.overlay = null;
    this.hud = null;
    this.style = null;
  }
}
