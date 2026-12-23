import { SceneManager } from "./engine/sceneManager.js";
import { createHyperspaceScene } from "./hyperspace.js";
import { createVillageScene } from "./scenes/christmasVillage.js";
import { createForestScene } from "./scenes/enchantedForest.js";
import { createGrandTreeScene } from "./scenes/grandChristmasTree.js";
import { createWelcomeScene } from "./welcomeGate.js";

const sceneManager = new SceneManager();

// ======================================
// MAIN CHRISTMAS JOURNEY
// ======================================

sceneManager.register("welcome", createWelcomeScene());
sceneManager.register("hyperspace", createHyperspaceScene());
sceneManager.register("forest", createForestScene());
sceneManager.register("village", createVillageScene());
sceneManager.register("tree", createGrandTreeScene());

// ======================================
// START CHRISTMAS EXPERIENCE
// ======================================

sceneManager.goTo("welcome");
