import { createTreeRenderer } from "../index.js";

export function createGrandTreeScene() {
  let renderer = null;
  let container = null;

  return {
    init(manager) {
      container = document.getElementById("tree-scene");
      container.hidden = false;

      renderer = createTreeRenderer();
    },

    update(deltaTime) {},

    render() {
      renderer?.render();
    },

    destroy() {
      renderer?.destroy();
      renderer = null;

      if (container) {
        container.hidden = true;
      }
    },
  };
}
