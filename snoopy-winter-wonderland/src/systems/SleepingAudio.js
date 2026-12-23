import * as THREE from "three";

export class SleepingAudio {
  constructor(camera, player) {
    this.camera = camera;
    this.player = player;

    this.loaded = false;
    this.shouldPlay = false;

    // Audio listener follows the camera
    this.listener = new THREE.AudioListener();

    this.camera.add(this.listener);

    // Sound originates from Snoopy
    this.sound = new THREE.PositionalAudio(this.listener);

    this.player.add(this.sound);

    // Audio settings
    this.sound.setLoop(true);
    this.sound.setVolume(2);
    this.sound.setRefDistance(8);
    this.sound.setMaxDistance(25);
    this.sound.setRolloffFactor(0.8);
    this.sound.setDistanceModel("inverse");

    this.loader = new THREE.AudioLoader();

    this.load();

    // Unlock browser audio after user interaction
    this.unlockAudio = async () => {
      if (this.listener.context.state === "suspended") {
        await this.listener.context.resume();
      }
    };

    window.addEventListener("pointerdown", this.unlockAudio);

    window.addEventListener("keydown", this.unlockAudio);
  }

  load() {
    this.loader.load(
      `${import.meta.env.BASE_URL}assets/audio/SnoopySnoring.mp3`,

      (buffer) => {
        this.sound.setBuffer(buffer);

        this.loaded = true;

        console.log("Sleeping audio loaded!");
      },

      undefined,

      (error) => {
        console.error("Failed to load sleeping audio:", error);
      },
    );
  }

  update(isSleeping) {
    this.shouldPlay = isSleeping;

    if (!this.loaded) return;

    if (this.shouldPlay) {
      if (!this.sound.isPlaying && this.listener.context.state === "running") {
        this.sound.play();
      }
    } else {
      if (this.sound.isPlaying) {
        this.sound.stop();
      }
    }
  }

  destroy() {
    if (this.sound.isPlaying) {
      this.sound.stop();
    }

    window.removeEventListener("pointerdown", this.unlockAudio);

    window.removeEventListener("keydown", this.unlockAudio);

    this.player.remove(this.sound);
    this.camera.remove(this.listener);

    this.sound.disconnect();
  }
}
