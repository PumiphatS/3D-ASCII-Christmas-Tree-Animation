export class MemoryScrapbook {
  constructor(memoryManager, options = {}) {
    this.memoryManager = memoryManager;

    this.config = {
      canOpen: () => true,
      onOpen: () => {},
      onClose: () => {},
      ...options,
    };

    this.isOpen = false;
    this.selectedMemory = null;

    this.createStyles();
    this.createInterface();

    this.unsubscribe = this.memoryManager.on("progressChanged", () => {
      if (this.isOpen) this.render();
    });

    this.onKeyDown = (event) => {
      if (event.repeat) return;

      if (event.code === "KeyM") {
        if (this.isOpen) {
          this.close();
        } else {
          this.open();
        }
      }

      if (event.code === "Escape" && this.isOpen) {
        if (this.selectedMemory) {
          this.selectedMemory = null;
          this.render();
        } else {
          this.close();
        }
      }
    };

    window.addEventListener("keydown", this.onKeyDown);
  }

  // ==========================================
  // 1. SCRAPBOOK STYLES
  // ==========================================

  createStyles() {
    this.style = document.createElement("style");

    this.style.textContent = `
      .scrapbook-overlay {
        position: fixed;
        inset: 0;
        z-index: 9500;

        display: flex;
        align-items: center;
        justify-content: center;

        padding: 24px;
        box-sizing: border-box;

        background: rgba(10, 22, 35, 0.72);

        opacity: 0;
        visibility: hidden;
        pointer-events: none;

        transition: opacity 0.35s,
                    visibility 0.35s;
      }

      .scrapbook-overlay.visible {
        opacity: 1;
        visibility: visible;
        pointer-events: auto;
      }

      .scrapbook-book {
        position: relative;

        width: min(760px, 100%);
        max-height: 90dvh;
        overflow-y: auto;

        box-sizing: border-box;
        padding: 32px;

        background: linear-gradient(
          135deg,
          #fffdf5,
          #f3e5cf
        );

        border: 1px solid #d5b783;
        border-radius: 18px;

        box-shadow: 0 20px 70px
          rgba(0, 0, 0, 0.4);

        color: #795348;
        font-family: Georgia, serif;

        transform: translateY(20px)
                   scale(0.97);

        transition: transform 0.35s;
      }

      .scrapbook-overlay.visible
      .scrapbook-book {
        transform: translateY(0) scale(1);
      }

      .scrapbook-header {
        text-align: center;
        padding: 10px 20px 24px;
      }

      .scrapbook-decoration {
        color: #b99560;
        font-size: 23px;
        letter-spacing: 8px;
      }

      .scrapbook-heading {
        margin: 12px 0;
        font-size: clamp(25px, 4vw, 38px);
        font-weight: normal;
      }

      .scrapbook-subtitle {
        color: #a18a71;
        font-size: 15px;
        font-style: italic;
      }

      .scrapbook-close {
        position: absolute;
        top: 14px;
        right: 16px;

        width: 36px;
        height: 36px;

        border: 1px solid #d8c4a6;
        border-radius: 50%;

        background: transparent;
        color: #92765e;

        font-size: 24px;
        cursor: pointer;
      }

      .scrapbook-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 18px;
      }

      .scrapbook-tile {
        display: flex;
        flex-direction: column;
        gap: 10px;

        min-width: 0;
        padding: 10px 10px 15px;

        border: 1px solid #e1d4be;
        border-radius: 5px;

        background: #ffffff;
        color: #795348;

        font-family: Georgia, serif;
        cursor: pointer;

        box-shadow: 0 4px 10px
          rgba(80, 50, 30, 0.08);

        transition: transform 0.2s,
                    box-shadow 0.2s;
      }

      .scrapbook-tile:hover {
        transform: translateY(-4px);

        box-shadow: 0 8px 20px
          rgba(80, 50, 30, 0.15);
      }

      .scrapbook-tile.locked {
        background: #eae1d3;
        color: #aa9881;
        box-shadow: none;
      }

      .scrapbook-picture {
        position: relative;
        width: 100%;
        aspect-ratio: 4 / 3;

        display: flex;
        align-items: center;
        justify-content: center;

        overflow: hidden;

        background: #e4d9c8;
        border-radius: 3px;
      }

      .scrapbook-picture img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }

      .scrapbook-picture-icon {
        color: #b6a087;
        font-size: 32px;
      }

      .scrapbook-tile-title {
        font-size: 14px;
        line-height: 1.4;
        text-align: center;
      }

      .scrapbook-tile-number {
        color: #b19a7b;
        font-size: 10px;
        letter-spacing: 2px;
        text-align: center;
      }

      .scrapbook-final {
        display: block;
        width: 100%;

        margin-top: 24px;
        padding: 22px;

        border: 1px solid #d5b783;
        border-radius: 10px;

        background: rgba(255, 255, 255, 0.4);
        color: #92765e;

        font-family: Georgia, serif;
        text-align: center;
        cursor: pointer;
      }

      .scrapbook-final-icon {
        font-size: 30px;
        margin-bottom: 10px;
      }

      .scrapbook-final-title {
        font-size: 19px;
      }

      .scrapbook-final-description {
        margin-top: 8px;
        font-size: 12px;
        color: #a58c6d;
      }

      .scrapbook-progress {
        margin-top: 25px;
        text-align: center;
      }

      .scrapbook-progress-track {
        height: 6px;
        background: #e2d5c0;
        border-radius: 10px;
        overflow: hidden;
      }

      .scrapbook-progress-fill {
        height: 100%;

        background: linear-gradient(
          90deg,
          #b58d51,
          #e4c88d
        );

        border-radius: 10px;
        transition: width 0.4s;
      }

      .scrapbook-progress-text {
        margin-top: 12px;
        color: #a58c6d;
        font-size: 13px;
      }

      .scrapbook-detail {
        text-align: center;
      }

      .scrapbook-detail-photo {
        max-width: 440px;
        margin: 10px auto 25px;
        padding: 10px 10px 24px;

        background: #ffffff;
        border-radius: 4px;

        box-shadow: 0 5px 20px
          rgba(80, 50, 30, 0.15);
      }

      .scrapbook-detail-photo
      .scrapbook-picture {
        aspect-ratio: auto;
        min-height: 180px;
      }

      .scrapbook-detail-photo img {
        display: block;
        width: 100%;
        height: auto;
        max-height: 380px;
        object-fit: contain;
      }

      .scrapbook-detail-message {
        max-width: 520px;
        margin: 24px auto;

        font-size: 19px;
        line-height: 1.8;
        font-style: italic;

        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }

      .scrapbook-back {
        padding: 12px 26px;

        border: 1px solid #b99560;
        border-radius: 30px;

        background: #b99560;
        color: white;

        font-family: Georgia, serif;
        font-size: 15px;

        cursor: pointer;
      }

      .scrapbook-hint {
        margin-top: 20px;
        text-align: center;
        color: #aa9478;
        font-size: 11px;
      }

      .scrapbook-book button:focus-visible {
        outline: 3px solid #795348;
        outline-offset: 3px;
      }

      @media (max-width: 600px) {
        .scrapbook-overlay {
          padding: 12px;
        }

        .scrapbook-book {
          padding: 22px 16px;
        }

        .scrapbook-grid {
          gap: 10px;
        }

        .scrapbook-tile {
          padding: 6px;
        }

        .scrapbook-tile-title {
          font-size: 11px;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .scrapbook-overlay,
        .scrapbook-book,
        .scrapbook-tile,
        .scrapbook-progress-fill {
          transition: none;
        }
      }
    `;

    document.head.appendChild(this.style);
  }

  // ==========================================
  // 2. CREATE INTERFACE
  // ==========================================

  createInterface() {
    this.overlay = document.createElement("div");

    this.overlay.className = "scrapbook-overlay";

    this.overlay.inert = true;

    this.overlay.setAttribute("aria-hidden", "true");

    this.overlay.innerHTML = `
      <div
        class="scrapbook-book"
        role="dialog"
        aria-modal="true"
        aria-label="Christmas Memory Scrapbook"
      >
        <button
          class="scrapbook-close"
          type="button"
          aria-label="Close scrapbook"
        >
          ×
        </button>

        <div class="scrapbook-content"></div>
      </div>
    `;

    document.body.appendChild(this.overlay);

    this.book = this.overlay.querySelector(".scrapbook-book");

    this.content = this.overlay.querySelector(".scrapbook-content");

    this.closeButton = this.overlay.querySelector(".scrapbook-close");

    this.closeButton.addEventListener("click", () => this.close());

    // Keep keyboard focus inside the scrapbook

    this.overlay.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") return;

      const buttons = Array.from(this.overlay.querySelectorAll("button"));

      const first = buttons[0];
      const last = buttons[buttons.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    });
  }

  // ==========================================
  // 3. ELEMENT HELPER
  // ==========================================

  createElement(tag, className, text = "") {
    const element = document.createElement(tag);

    element.className = className;
    element.textContent = text;

    return element;
  }

  // ==========================================
  // 4. CREATE PHOTOGRAPH
  // ==========================================

  createPicture(memory, collected) {
    const picture = this.createElement("div", "scrapbook-picture");

    const placeholder = this.createElement(
      "span",
      "scrapbook-picture-icon",
      collected ? "♡" : "🔒",
    );

    picture.appendChild(placeholder);

    // Never reveal undiscovered photographs

    if (!collected || !memory.image) {
      return picture;
    }

    const image = document.createElement("img");

    image.alt = memory.title;
    image.loading = "lazy";

    image.style.display = "none";

    image.addEventListener("load", () => {
      placeholder.style.display = "none";
      image.style.display = "block";
    });

    image.addEventListener("error", () => {
      image.style.display = "none";
      placeholder.style.display = "";
    });

    picture.appendChild(image);

    image.src = memory.image;

    return picture;
  }

  // ==========================================
  // 5. CREATE MEMORY TILE
  // ==========================================

  createMemoryTile(memory) {
    const collected = this.memoryManager.isCollected(memory.id);

    const tile = this.createElement(
      "button",
      collected ? "scrapbook-tile" : "scrapbook-tile locked",
    );

    tile.type = "button";

    const number = String(memory.number).padStart(2, "0");

    tile.appendChild(this.createPicture(memory, collected));

    tile.appendChild(
      this.createElement("div", "scrapbook-tile-number", `MEMORY ${number}`),
    );

    tile.appendChild(
      this.createElement(
        "div",
        "scrapbook-tile-title",
        collected ? memory.title : "Undiscovered",
      ),
    );

    tile.addEventListener("click", () => {
      this.selectedMemory = memory;
      this.render();
    });

    return tile;
  }

  // ==========================================
  // 6. CREATE HEADER
  // ==========================================

  createHeader(title, subtitle) {
    const header = this.createElement("div", "scrapbook-header");

    header.appendChild(
      this.createElement("div", "scrapbook-decoration", "✧ ❄ ✧"),
    );

    header.appendChild(this.createElement("h2", "scrapbook-heading", title));

    header.appendChild(
      this.createElement("div", "scrapbook-subtitle", subtitle),
    );

    return header;
  }

  // ==========================================
  // 7. CREATE PROGRESS BAR
  // ==========================================

  createProgress() {
    const progress = this.memoryManager.getProgress();

    const container = this.createElement("div", "scrapbook-progress");

    const track = this.createElement("div", "scrapbook-progress-track");

    const fill = this.createElement("div", "scrapbook-progress-fill");

    fill.style.width = `${progress.percentage}%`;

    track.appendChild(fill);
    container.appendChild(track);

    container.appendChild(
      this.createElement(
        "div",
        "scrapbook-progress-text",
        progress.completed
          ? "Our Christmas story is complete ♡"
          : `${progress.collected} of ${progress.total} memories discovered`,
      ),
    );

    return container;
  }

  // ==========================================
  // 8. FINAL CHRISTMAS MEMORY
  // ==========================================

  createFinalTile() {
    const progress = this.memoryManager.getProgress();

    const finalMemory = this.memoryManager.getFinalMemory();

    const tile = this.createElement("button", "scrapbook-final");

    tile.type = "button";

    tile.appendChild(
      this.createElement(
        "div",
        "scrapbook-final-icon",
        progress.finalCollected ? "♡" : "🎁",
      ),
    );

    tile.appendChild(
      this.createElement(
        "div",
        "scrapbook-final-title",
        "The Final Christmas Surprise",
      ),
    );

    let description = "Collect all 9 memories to unlock";

    if (progress.finalUnlocked) {
      description = "Your final surprise is waiting for you.";
    }

    if (progress.finalCollected) {
      description = "Revisit our final Christmas memory ♡";
    }

    tile.appendChild(
      this.createElement("div", "scrapbook-final-description", description),
    );

    tile.addEventListener("click", () => {
      this.selectedMemory = finalMemory;
      this.render();
    });

    return tile;
  }

  // ==========================================
  // 9. RENDER COLLECTION
  // ==========================================

  renderCollection() {
    this.content.appendChild(
      this.createHeader(
        "Our Christmas Memories",
        "A little collection of our beautiful moments.",
      ),
    );

    const grid = this.createElement("div", "scrapbook-grid");

    for (const memory of this.memoryManager.getAllMemories()) {
      grid.appendChild(this.createMemoryTile(memory));
    }

    this.content.appendChild(grid);

    this.content.appendChild(this.createFinalTile());

    this.content.appendChild(this.createProgress());
  }

  // ==========================================
  // 10. RENDER INDIVIDUAL MEMORY
  // ==========================================

  renderMemory(memory) {
    const collected = this.memoryManager.isCollected(memory.id);

    const isFinal = memory.id === this.memoryManager.getFinalMemory().id;

    const detail = this.createElement("div", "scrapbook-detail");

    const title = collected
      ? memory.title
      : isFinal
        ? "The Final Christmas Surprise"
        : `Memory ${String(memory.number).padStart(2, "0")}`;

    detail.appendChild(
      this.createHeader(
        title,
        collected
          ? "A little piece of our story."
          : "A memory waiting to be discovered.",
      ),
    );

    const frame = this.createElement("div", "scrapbook-detail-photo");

    frame.appendChild(this.createPicture(memory, collected));

    detail.appendChild(frame);

    let message = collected
      ? memory.message
      : "This little memory is still waiting for you somewhere in our Christmas world.";

    if (!collected && isFinal) {
      message = this.memoryManager.isFinalUnlocked()
        ? "Your final Christmas surprise is ready. Continue your adventure to discover it."
        : "Discover all nine Christmas memories to unlock your final surprise.";
    }

    detail.appendChild(
      this.createElement("div", "scrapbook-detail-message", message),
    );

    const back = this.createElement(
      "button",
      "scrapbook-back",
      "← Back to scrapbook",
    );

    back.type = "button";

    back.addEventListener("click", () => {
      this.selectedMemory = null;
      this.render();
    });

    detail.appendChild(back);

    this.content.appendChild(detail);
  }

  // ==========================================
  // 11. MAIN RENDER
  // ==========================================

  render() {
    this.content.replaceChildren();

    if (this.selectedMemory) {
      this.renderMemory(this.selectedMemory);
    } else {
      this.renderCollection();
    }

    this.content.appendChild(
      this.createElement("div", "scrapbook-hint", "Press M or ESC to return"),
    );

    this.book.scrollTop = 0;

    this.closeButton.focus({
      preventScroll: true,
    });
  }

  // ==========================================
  // 12. OPEN SCRAPBOOK
  // ==========================================

  open() {
    if (this.isOpen) return false;

    if (!this.config.canOpen()) {
      return false;
    }

    this.previousFocus = document.activeElement;

    this.isOpen = true;
    this.selectedMemory = null;

    this.overlay.inert = false;

    this.overlay.setAttribute("aria-hidden", "false");

    this.overlay.classList.add("visible");

    this.render();

    this.config.onOpen();

    return true;
  }

  // ==========================================
  // 13. CLOSE SCRAPBOOK
  // ==========================================

  close() {
    if (!this.isOpen) return false;

    this.isOpen = false;
    this.selectedMemory = null;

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

    this.config.onClose();

    return true;
  }

  toggle() {
    return this.isOpen ? this.close() : this.open();
  }

  isVisible() {
    return this.isOpen;
  }

  // ==========================================
  // 14. CLEANUP
  // ==========================================

  destroy() {
    this.close();

    window.removeEventListener("keydown", this.onKeyDown);

    this.unsubscribe?.();

    this.overlay.remove();
    this.style.remove();
  }
}
