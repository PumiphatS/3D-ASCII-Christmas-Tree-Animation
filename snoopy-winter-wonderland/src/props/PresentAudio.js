export class PresentAudio {
  constructor(options = {}) {
    this.volume = options.volume ?? 0.65;
    this.enabled = options.enabled ?? true;

    const basePath = `${import.meta.env.BASE_URL}assets/audio/`;

    // Individual sound effect volume

    this.soundVolumes = {
      opening: 1.0,
      discovery: 0.85,
      dissolve: 0.75,
    };

    // Load audio files

    this.sounds = {
      opening: this.createAudio(`${basePath}magical_opening.wav`),

      discovery: this.createAudio(`${basePath}memory_discovered.wav`),

      dissolve: this.createAudio(`${basePath}magical_disappearance.wav`),
    };

    this.unlocked = false;
    this.unlockPromise = null;

    this.updateVolumes();
  }

  // ==========================================
  // CREATE AUDIO
  // ==========================================

  createAudio(path) {
    const audio = new Audio(path);

    audio.preload = "auto";
    audio.loop = false;

    audio.addEventListener("error", () => {
      console.warn("Failed to load present sound:", path);
    });

    return audio;
  }

  // ==========================================
  // UNLOCK BROWSER AUDIO
  // ==========================================

  unlock() {
    if (!this.enabled || this.unlocked) {
      return Promise.resolve();
    }

    if (this.unlockPromise) {
      return this.unlockPromise;
    }

    const tasks = Object.values(this.sounds).map(async (audio) => {
      audio.muted = true;

      try {
        await audio.play();

        audio.pause();
        audio.currentTime = 0;

        return true;
      } catch (error) {
        console.warn("Audio unlock failed:", error);

        return false;
      } finally {
        audio.muted = false;
      }
    });

    this.unlockPromise = Promise.all(tasks).then((results) => {
      this.unlocked = results.every(Boolean);
      this.unlockPromise = null;
    });

    return this.unlockPromise;
  }

  // ==========================================
  // PLAY SOUND
  // ==========================================

  async play(name) {
    if (!this.enabled) return;

    if (this.unlockPromise) {
      await this.unlockPromise;
    }

    if (!this.enabled) return;

    const audio = this.sounds[name];

    if (!audio) return;

    try {
      audio.pause();

      audio.currentTime = 0;

      audio.volume = Math.max(
        0,
        Math.min(1, this.volume * this.soundVolumes[name]),
      );

      await audio.play();
    } catch (error) {
      console.warn("Could not play present sound:", name, error);
    }
  }

  // ==========================================
  // MAGICAL OPENING SOUND
  // ==========================================

  playOpening() {
    return this.play("opening");
  }

  // ==========================================
  // MEMORY DISCOVERED SOUND
  // ==========================================

  playDiscovery() {
    return this.play("discovery");
  }

  // ==========================================
  // MAGICAL DISAPPEARANCE SOUND
  // ==========================================

  playDissolve() {
    return this.play("dissolve");
  }

  // ==========================================
  // UPDATE AUDIO VOLUMES
  // ==========================================

  updateVolumes() {
    for (const [name, audio] of Object.entries(this.sounds)) {
      audio.volume = Math.max(
        0,
        Math.min(1, this.volume * this.soundVolumes[name]),
      );
    }
  }

  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1, volume));

    this.updateVolumes();
  }

  setEnabled(enabled) {
    this.enabled = enabled;

    if (!enabled) {
      this.stopAll();
    }
  }

  // ==========================================
  // STOP ALL SOUND EFFECTS
  // ==========================================

  stopAll() {
    for (const audio of Object.values(this.sounds)) {
      audio.pause();
      audio.currentTime = 0;
    }
  }

  // ==========================================
  // CLEANUP
  // ==========================================

  destroy() {
    this.enabled = false;

    this.stopAll();

    for (const audio of Object.values(this.sounds)) {
      audio.removeAttribute("src");
      audio.load();
    }

    this.sounds = {};
  }
}
