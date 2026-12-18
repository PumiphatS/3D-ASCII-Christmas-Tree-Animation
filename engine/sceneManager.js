export class SceneManager {
  constructor() {
    this.scenes = new Map();
    this.currentScene = null;
    this.currentSceneName = null;
    this.animationId = null;
    this.lastTime = 0;
    this.isTransitioning = false;
  }

  // Register a new scene
  register(name, scene) {
    this.scenes.set(name, scene);
  }

  // Switch between scenes
  async goTo(name) {
    if (this.isTransitioning) return;

    if (!this.scenes.has(name)) {
      console.error(`Scene "${name}" does not exist.`);
      return;
    }

    this.isTransitioning = true;

    try {
      this.stop();

      // Clean up the previous scene
      if (this.currentScene) {
        await this.currentScene.destroy?.();
      }

      // Load the next scene
      this.currentScene = this.scenes.get(name);
      this.currentSceneName = name;

      console.log(`Entering scene: ${name}`);

      await this.currentScene.init?.(this);

      this.start();
    } finally {
      this.isTransitioning = false;
    }
  }

  // Start the animation loop
  start() {
    this.stop();
    this.lastTime = performance.now();

    const animate = (time) => {
      const deltaTime = Math.min((time - this.lastTime) / 1000, 0.1);

      this.lastTime = time;

      this.animationId = requestAnimationFrame(animate);

      this.currentScene?.update?.(deltaTime);
      this.currentScene?.render?.();
    };

    this.animationId = requestAnimationFrame(animate);
  }

  // Stop the animation loop
  stop() {
    if (this.animationId !== null) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
  }

  // Get the current scene name
  getCurrentScene() {
    return this.currentSceneName;
  }
}
