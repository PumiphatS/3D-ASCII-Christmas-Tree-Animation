import { SceneManager } from "./engine/sceneManager.js";
import { createHyperspaceScene } from "./hyperspace.js";
import { createVillageScene } from "./scenes/christmasVillage.js";
import { createForestScene } from "./scenes/enchantedForest.js";
import { createGrandTreeScene } from "./scenes/grandChristmasTree.js";
import { createWelcomeScene } from "./welcomeGate.js";

const sceneManager = new SceneManager();

// Temporary scenes
function createTestScene(title, nextScene, background) {
  let container;

  return {
    init(manager) {
      container = document.createElement("div");

      container.style.cssText = `
        position: fixed;
        inset: 0;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
        gap: 25px;
        background: ${background};
        color: white;
        z-index: 99999;
      `;

      const heading = document.createElement("h1");
      heading.textContent = title;

      const button = document.createElement("button");
      button.textContent = "Continue Journey →";

      button.addEventListener("click", () => {
        manager.goTo(nextScene);
      });

      container.append(heading, button);
      document.body.appendChild(container);
    },

    update(deltaTime) {},

    render() {},

    destroy() {
      container?.remove();
    },
  };
}

// Register completed scenes
sceneManager.register("welcome", createWelcomeScene());

sceneManager.register("hyperspace", createHyperspaceScene());

// Register temporary scenes
sceneManager.register("forest", createForestScene());

sceneManager.register("village", createVillageScene());

sceneManager.register("tree", createGrandTreeScene());

sceneManager.register(
  "surprise",
  createTestScene("Christmas Surprise", "welcome", "#351823"),
);

// Start the journey
sceneManager.goTo("welcome");
