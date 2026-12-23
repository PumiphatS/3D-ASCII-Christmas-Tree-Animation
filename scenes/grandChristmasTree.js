import { playSnoopyTransition } from "../engine/snoopyTransition.js";
import { createTreeRenderer } from "../index.js";

export function createGrandTreeScene() {
  let renderer = null;
  let container = null;
  let transition = null;
  let isTransitioning = false;

  return {
    init(manager) {
      isTransitioning = false;

      container = document.getElementById("tree-scene");
      container.hidden = false;

      renderer = createTreeRenderer((characterId, position) => {
        // Only Snoopy can unlock another universe.
        if (characterId !== "snoopy") return;
        if (isTransitioning) return;

        isTransitioning = true;

        console.log("Entering Snoopy's Winter Wonderland");

        renderer.beginTransition();

        const canvas = document.getElementById("scene");

        transition = playSnoopyTransition({
          canvas,

          x: position?.x ?? window.innerWidth / 2,
          y: position?.y ?? window.innerHeight / 2,

          duration: 4000,

          onComplete() {
            window.location.href = new URL(
              "../snoopy-winter-wonderland/dist/index.html",
              import.meta.url,
            ).href;
          },
        });
      });
    },

    update(deltaTime) {},

    render() {
      renderer?.render();
    },

    destroy() {
      transition?.destroy();
      transition = null;

      renderer?.destroy();
      renderer = null;

      if (container) {
        container.hidden = true;
      }
    },
  };
}
