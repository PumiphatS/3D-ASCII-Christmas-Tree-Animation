export class InputManager {
  constructor() {
    this.keys = new Set();

    this.onKeyDown = (event) => {
      this.keys.add(event.code);

      if (event.code === "Space") {
        event.preventDefault();
      }
    };

    this.onKeyUp = (event) => {
      this.keys.delete(event.code);
    };

    this.onBlur = () => {
      this.keys.clear();
    };

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
  }

  isPressed(key) {
    return this.keys.has(key);
  }

  destroy() {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);

    this.keys.clear();
  }
}
