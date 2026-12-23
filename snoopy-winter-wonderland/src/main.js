import * as THREE from "three";
import "./style.css";

import { WoodstockController } from "./companions/WoodstockController.js";
import { WoodstockModel } from "./companions/WoodstockModel.js";

import { InputManager } from "./core/InputManager.js";

import { ThirdPersonCamera } from "./camera/ThirdPersonCamera.js";
import { PlayerController } from "./player/PlayerController.js";
import { SnoopyModel } from "./player/SnoopyModel.js";

import { CollisionSystem } from "./systems/CollisionSystem.js";
import { InteractionSystem } from "./systems/InteractionSystem.js";
import { SnowballSystem } from "./systems/SnowballSystem.js";

import { SleepingAudio } from "./systems/SleepingAudio.js";
import { SleepingParticles } from "./systems/SleepingParticles.js";

import { Backyard } from "./world/Backyard.js";
import { ChristmasWorld } from "./world/ChristmasWorld.js";

import { PresentCinematicCamera } from "./camera/PresentCinematicCamera.js";
import { MemoryManager } from "./memories/MemoryManager.js";
import { MemoryScrapbook } from "./memories/MemoryScrapbook.js";
import { MemoryUI } from "./memories/MemoryUI.js";
import { PresentManager } from "./props/PresentManager.js";

import { SkatingController } from "./player/SkatingController.js";

import { WorldEntrance } from "./cinematics/WorldEntrance.js";

// ==========================================
// 1. SCENE
// ==========================================

const scene = new THREE.Scene();

scene.background = new THREE.Color(0xb9d9f2);
scene.fog = new THREE.Fog(0xb9d9f2, 40, 120);

// ==========================================
// 2. CAMERA
// ==========================================

const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  200,
);

camera.position.set(8, 6, 12);
camera.lookAt(0, 1, 0);

// ==========================================
// 3. RENDERER
// ==========================================

const renderer = new THREE.WebGLRenderer({
  antialias: true,
});

renderer.setSize(window.innerWidth, window.innerHeight);

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

renderer.outputColorSpace = THREE.SRGBColorSpace;

renderer.toneMapping = THREE.ACESFilmicToneMapping;

renderer.toneMappingExposure = 1.0;

renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

document.getElementById("app").appendChild(renderer.domElement);

// ==========================================
// 4. ENVIRONMENT LIGHTING
// ==========================================

const ambientLight = new THREE.AmbientLight(0xffffff, 0.3);

scene.add(ambientLight);

const hemisphereLight = new THREE.HemisphereLight(0xffffff, 0xc4d9ed, 1.0);

scene.add(hemisphereLight);

// ==========================================
// 5. SUNLIGHT
// ==========================================

const sunlight = new THREE.DirectionalLight(0xfff4e5, 2.0);

sunlight.position.set(10, 20, 10);
sunlight.castShadow = true;

sunlight.shadow.mapSize.set(2048, 2048);

sunlight.shadow.camera.left = -30;
sunlight.shadow.camera.right = 30;
sunlight.shadow.camera.top = 30;
sunlight.shadow.camera.bottom = -30;

sunlight.shadow.bias = -0.0001;
sunlight.shadow.normalBias = 0.02;

scene.add(sunlight);

// ==========================================
// 6. GAME SYSTEMS
// ==========================================

const collisionSystem = new CollisionSystem();

const input = new InputManager();

const snowballSystem = new SnowballSystem(scene);

// ==========================================
// 7. SNOW-COVERED TERRAIN
// ==========================================

const groundGeometry = new THREE.PlaneGeometry(200, 200);

const groundMaterial = new THREE.MeshStandardMaterial({
  color: 0xdce7f2,
  roughness: 0.95,
  metalness: 0,
});

const ground = new THREE.Mesh(groundGeometry, groundMaterial);

ground.rotation.x = -Math.PI / 2;

ground.receiveShadow = true;

scene.add(ground);

collisionSystem.addStaticMesh(ground);

// ==========================================
// 8. SNOOPY PLAYER
// ==========================================

const player = new THREE.Group();

player.name = "Snoopy_Player";

player.position.set(0, 1, 0);

scene.add(player);

const snoopy = new SnoopyModel();

const playerController = new PlayerController(
  player,
  input,
  camera,
  collisionSystem,
);

const thirdPersonCamera = new ThirdPersonCamera(
  camera,
  player,
  renderer.domElement,
);

// ==========================================
// WORLD ENTRANCE CINEMATIC
// ==========================================

const worldEntrance = new WorldEntrance(camera, player, thirdPersonCamera, {
  duration: 5,
  fadeDuration: 1.8,
});

// WorldEntrance now covers the loading screen.
document.getElementById("initial-loading-screen")?.remove();

// ==========================================
// 9. WOODSTOCK COMPANION
// ==========================================

const woodstockGroup = new THREE.Group();

woodstockGroup.name = "Woodstock_Companion";

woodstockGroup.position.set(1.5, 0, 0);

scene.add(woodstockGroup);

const woodstock = new WoodstockModel();

const woodstockController = new WoodstockController(
  woodstockGroup,
  woodstock,
  player,
  collisionSystem,
);

// ==========================================
// 10. BACKYARD AND CHRISTMAS WORLD
// ==========================================

const backyard = new Backyard(scene, collisionSystem, snowballSystem);

const christmasWorld = new ChristmasWorld(scene, backyard);

const skatingController = new SkatingController(christmasWorld.config.pond);

playerController.setSkatingController(skatingController);

// ==========================================
// 11. CHRISTMAS PRESENT
// ==========================================

const memoryManager = new MemoryManager();
const memoryUI = new MemoryUI(memoryManager, {
  onScrapbook: () => scrapbook.toggle(),
});

memoryUI.setHUDVisible(false);

const presentCamera = new PresentCinematicCamera(
  camera,
  player,
  thirdPersonCamera,
);
let worldReady = false;

function canOpenScrapbook() {
  return (
    worldReady &&
    !worldEntrance.active &&
    !presentManager.isCinematicActive() &&
    !presentCamera.active &&
    !memoryUI.isVisible() &&
    playerController.grounded &&
    !playerController.isSleeping &&
    !playerController.isRiding
  );
}

const scrapbook = new MemoryScrapbook(memoryManager, {
  canOpen: canOpenScrapbook,
  onOpen: () => {
    thirdPersonCamera.setLocked(true);
    interactionSystem?.hidePrompt();
    specialAction = null;
    snowballReleased = false;
    snowballSystem.cancelHeldSnowball();
    woodstockController.cancelReaction();
    playerController.isMoving = false;
    playerController.isRunning = false;
    playerController.velocity.set(0, 0, 0);
    playerController.direction.set(0, 0, 0);
    playerController.airMomentum.set(0, 0, 0);
    snoopy.play(snoopy.isSkating ? "SkateIdle" : "Idle");
  },
  onClose: () => {
    thirdPersonCamera.setLocked(false);
    input.keys?.clear();
    for (const key of Object.keys(previousKeys)) previousKeys[key] = false;
    playerController.jumpHeld = false;
  },
});

function gameplayLocked() {
  return (
    !worldReady ||
    worldEntrance.active ||
    presentCamera.active ||
    scrapbook.isVisible() ||
    presentManager.isCinematicActive()
  );
}

const presentManager = new PresentManager(scene, memoryManager, {
  canInteract: () =>
    worldReady &&
    !gameplayLocked() &&
    playerController.grounded &&
    !playerController.isSleeping &&
    !playerController.isRiding,

  onBeforeOpen: () => {
    specialAction = null;

    snowballReleased = false;

    snowballSystem.cancelHeldSnowball();

    woodstockController.cancelReaction();

    playerController.isMoving = false;
    playerController.isRunning = false;

    playerController.velocity.set(0, 0, 0);

    playerController.direction.set(0, 0, 0);

    playerController.airMomentum.set(0, 0, 0);

    snoopy.play(snoopy.isSkating ? "SkateIdle" : "Idle");
  },

  onCinematicEnd: () => {
    input.keys?.clear();

    for (const key of Object.keys(previousKeys)) {
      previousKeys[key] = false;
    }

    playerController.jumpHeld = false;
  },
});

// ==========================================
// 12. SLEEPING EFFECTS
// ==========================================

const sleepingParticles = new SleepingParticles(scene, player, snoopy);

const sleepingAudio = new SleepingAudio(camera, player);

// ==========================================
// 13. INTERACTION SYSTEM
// ==========================================

let interactionSystem = null;

// ==========================================
// 14. TIRE SWING RIDING HUD
// ==========================================

const ridingHUD = document.createElement("div");

ridingHUD.className = "riding-hud";

ridingHUD.innerHTML = `
  <div class="riding-title">
    Tire Swing
  </div>

  <div class="riding-controls">
    <span><kbd>W</kbd> Forward</span>
    <span><kbd>S</kbd> Backward</span>
    <span><kbd>R</kbd> Exit</span>
    <span><kbd>SPACE</kbd> Jump Off</span>
  </div>
`;

document.body.appendChild(ridingHUD);

// ==========================================
// 15. ROOFTOP SLEEPING HUD
// ==========================================

const sleepingHUD = document.createElement("div");

sleepingHUD.className = "riding-hud";

sleepingHUD.innerHTML = `
  <div class="riding-title">
    Rooftop Nap
  </div>

  <div class="riding-controls">
    <span><kbd>R</kbd> Wake Up</span>
    <span><kbd>SPACE</kbd> Jump Off</span>
  </div>
`;

document.body.appendChild(sleepingHUD);

// ==========================================
// 16. CHARACTER ANIMATION STATE
// ==========================================

let specialAction = null;

let snowballReleased = false;

const THROW_RELEASE_PROGRESS = 0.5;

const previousKeys = {
  KeyQ: false,
  KeyE: false,
  KeyF: false,
};

function getVisibleBoundingBox(model) {
  const box = new THREE.Box3();
  const meshBox = new THREE.Box3();

  model.updateMatrixWorld(true);

  model.traverseVisible((object) => {
    if (!object.isMesh) return;

    if (object.isSkinnedMesh) {
      object.computeBoundingBox();
      meshBox.copy(object.boundingBox);
    } else {
      object.geometry.computeBoundingBox();
      meshBox.copy(object.geometry.boundingBox);
    }

    meshBox.applyMatrix4(object.matrixWorld);
    box.union(meshBox);
  });

  return box;
}

// ==========================================
// 17. LOAD SNOOPY
// ==========================================

async function loadSnoopy() {
  const model = await snoopy.load();

  snoopy.unequipSkates();

  model.updateMatrixWorld(true);

  const originalBox = getVisibleBoundingBox(model);

  const originalSize = originalBox.getSize(new THREE.Vector3());

  const targetHeight = 2;
  const scale = targetHeight / originalSize.y;

  model.scale.multiplyScalar(scale);

  model.updateMatrixWorld(true);

  const box = getVisibleBoundingBox(model);

  const center = box.getCenter(new THREE.Vector3());

  model.position.x -= center.x;
  model.position.z -= center.z;

  model.position.y += -1 - box.min.y;

  // Store the normal walking height
  snoopy.normalModelY = model.position.y;
  snoopy.normalModelRoll = model.rotation.z;

  player.add(model);

  setupAnimationEvents();

  console.log("Snoopy added to the game!");

  console.log("Normal model Y:", snoopy.normalModelY);

  console.log("Skates available:", snoopy.hasSkates());
}

// ==========================================
// 18. LOAD WOODSTOCK
// ==========================================

async function loadWoodstock() {
  const model = await woodstock.load();

  woodstockGroup.add(model);

  console.log("Woodstock added to the world!");
}

// ==========================================
// 19. ANIMATION SELECTION
// ==========================================

function updatePlayerAnimation() {
  if (!snoopy.model) return;

  const dancePressed = input.isPressed("KeyQ");
  const wavePressed = input.isPressed("KeyE");
  const throwPressed = input.isPressed("KeyF");

  const danceTriggered = dancePressed && !previousKeys.KeyQ;

  const waveTriggered = wavePressed && !previousKeys.KeyE;

  const throwTriggered = throwPressed && !previousKeys.KeyF;

  previousKeys.KeyQ = dancePressed;
  previousKeys.KeyE = wavePressed;
  previousKeys.KeyF = throwPressed;

  // ======================================
  // ICE SKATING
  // ======================================

  const shouldSkate =
    playerController.isSkating &&
    !playerController.isSleeping &&
    !playerController.isRiding;

  // Handle entering and leaving the ice rink
  if (shouldSkate !== snoopy.isSkating) {
    specialAction = null;
    snowballReleased = false;

    snowballSystem.cancelHeldSnowball();
    woodstockController.cancelReaction();

    if (shouldSkate) {
      // Equip skating boots
      snoopy.equipSkates();

      console.log("Skating mode activated");
    } else {
      // Remove skating boots
      snoopy.unequipSkates();

      // Restore normal walking height and rotation
      snoopy.model.position.y = snoopy.normalModelY;
      snoopy.model.rotation.z = snoopy.normalModelRoll;

      console.log("Normal walking mode activated");
    }
  }

  // Handle skating animations
  if (shouldSkate) {
    specialAction = null;

    const speed = skatingController.getSpeed();
    const isMoving = speed > 0.15;

    const animation = isMoving ? "SkateForward" : "SkateIdle";

    snoopy.play(animation, 0.2);

    snoopy.currentAction?.setEffectiveTimeScale(
      isMoving ? skatingController.getAnimationSpeed() : 1,
    );

    return;
  }
  // ======================================
  // ROOFTOP SLEEPING
  // ======================================

  if (playerController.isSleeping) {
    specialAction = null;

    snoopy.play("RoofSleep");

    return;
  }

  // ======================================
  // TIRE SWING
  // ======================================

  if (playerController.isRiding) {
    specialAction = null;

    woodstockController.cancelReaction();

    snoopy.play("SwingGrip", 0.15);

    return;
  }

  // ======================================
  // JUMPING
  // ======================================

  if (!playerController.grounded) {
    specialAction = null;

    woodstockController.cancelReaction();

    snoopy.play("Jump");

    return;
  }

  // ======================================
  // WALKING AND RUNNING
  // ======================================

  if (playerController.isMoving) {
    specialAction = null;

    woodstockController.cancelReaction();

    snoopy.play(playerController.isRunning ? "Run" : "Walk");

    return;
  }

  // ======================================
  // DANCE
  // ======================================

  if (danceTriggered) {
    specialAction = specialAction === "Dance" ? null : "Dance";
  }

  // ======================================
  // WAVE
  // ======================================

  if (waveTriggered) {
    specialAction = "Wave";

    woodstockController.triggerReaction("Wave");
  }

  // ======================================
  // THROW SNOWBALL
  // ======================================

  if (throwTriggered && specialAction !== "Throw") {
    specialAction = "Throw";

    snowballReleased = false;

    snowballSystem.hold(snoopy.throwingHand);
  }

  // ======================================
  // SPECIAL ANIMATION
  // ======================================

  if (specialAction) {
    snoopy.play(specialAction);

    return;
  }

  // ======================================
  // DEFAULT IDLE
  // ======================================

  snoopy.play("Idle");
}

// ==========================================
// 20. ANIMATION EVENTS
// ==========================================

function setupAnimationEvents() {
  snoopy.mixer.addEventListener("finished", (event) => {
    const name = event.action.getClip().name;

    if (name === specialAction) {
      specialAction = null;
    }
  });
}

// ==========================================
// 21. SNOWBALL THROWING
// ==========================================

function throwSnowball() {
  const direction = new THREE.Vector3(0, 0, 1);

  direction.applyQuaternion(player.quaternion);

  snowballSystem.release(direction);

  woodstockController.triggerReaction("Throw");
}

function updateSnowballRelease() {
  if (specialAction !== "Throw") return;

  if (snowballReleased) return;

  const action = snoopy.currentAction;

  if (!action) return;

  if (action.getClip().name !== "Throw") {
    return;
  }

  const duration = action.getClip().duration;

  const progress = action.time / duration;

  if (progress >= THROW_RELEASE_PROGRESS) {
    throwSnowball();

    snowballReleased = true;

    console.log("Snowball released at:", action.time.toFixed(2), "seconds");
  }
}

// ==========================================
// 22. SYNCHRONIZED DANCING
// ==========================================

function synchronizeDance() {
  if (
    specialAction !== "Dance" ||
    woodstockController.state !== "Dance" ||
    !snoopy.currentAction ||
    !woodstock.currentAction
  ) {
    return;
  }

  const snoopyAction = snoopy.currentAction;

  const woodstockAction = woodstock.currentAction;

  const snoopyDuration = snoopyAction.getClip().duration;

  const woodstockDuration = woodstockAction.getClip().duration;

  const danceProgress = (snoopyAction.time % snoopyDuration) / snoopyDuration;

  woodstockAction.time = danceProgress * woodstockDuration;

  woodstock.mixer.update(0);
}

// ==========================================
// 23. REGISTER WORLD INTERACTIONS
// ==========================================

function registerWorldInteractions() {
  interactionSystem = new InteractionSystem(
    camera,
    player,
    input,
    renderer.domElement,
  );

  // ======================================
  // FRONT GATE INTERACTION
  // ======================================

  if (backyard.gate && backyard.gateCollision) {
    backyard.gate.setCanClose(() => {
      const capsule = playerController.capsule;

      if (!capsule) return false;

      return backyard.gateCollision.isClosingPathClear(capsule);
    });

    interactionSystem.register({
      id: "front_gate",

      object: backyard.gate.getInteractionObject(),

      title: "Front Gate",

      action: "Open / Close Gate",

      distance: 3.5,

      offset: new THREE.Vector3(0, 0.8, 0),

      enabled: () =>
        !gameplayLocked() &&
        !playerController.isSleeping &&
        !playerController.isRiding &&
        playerController.grounded,

      onInteract: () => {
        if (gameplayLocked()) return;
        backyard.gate.toggle();
      },
    });

    console.log("Front gate interaction registered!");
  }

  // ======================================
  // TIRE SWING INTERACTION
  // ======================================

  if (backyard.swingTire && backyard.tireSwing) {
    interactionSystem.register({
      id: "tire_swing",

      object: backyard.swingTire,

      title: "Tire Swing",

      action: "Ride Swing",

      distance: 3.5,

      offset: new THREE.Vector3(0, 0.8, 0),

      enabled: () =>
        !gameplayLocked() &&
        !playerController.isSleeping &&
        (playerController.isRiding || playerController.grounded),

      showPrompt: () => !playerController.isRiding,

      onInteract: () => {
        if (gameplayLocked()) return;
        if (playerController.isRiding) {
          playerController.dismountSwing(false);

          return;
        }

        const mounted = playerController.mountSwing(backyard.tireSwing);

        if (mounted) {
          specialAction = null;

          snowballSystem.cancelHeldSnowball();

          woodstockController.cancelReaction();

          snoopy.play("SwingGrip", 0.15);

          interactionSystem.hidePrompt();
        }
      },
    });

    console.log("Rideable tire swing registered!");
  } else {
    console.error("Cannot register rideable tire swing");
  }

  // ======================================
  // DOGHOUSE ROOFTOP SLEEPING INTERACTION
  // ======================================

  if (
    backyard.doghouse &&
    backyard.doghouseSleep &&
    snoopy.animations.RoofSleep
  ) {
    interactionSystem.register({
      id: "doghouse_sleep",

      object: backyard.doghouse,

      title: "Doghouse",

      action: "Take a Nap",

      distance: 5.5,

      offset: new THREE.Vector3(0, 1.5, 0),

      enabled: () =>
        !gameplayLocked() &&
        !playerController.isRiding &&
        (playerController.isSleeping || playerController.grounded),

      showPrompt: () => !playerController.isSleeping,

      onInteract: () => {
        if (gameplayLocked()) return;
        // ==================================
        // WAKE UP
        // ==================================

        if (playerController.isSleeping) {
          const wokeUp = playerController.stopSleeping(false);

          if (wokeUp) {
            snoopy.mixer.stopAllAction();

            snoopy.currentAction = null;

            snoopy.play("Jump");

            interactionSystem.hidePrompt();
          }

          return;
        }

        // ==================================
        // START SLEEPING
        // ==================================

        if (!playerController.grounded || playerController.isRiding) {
          return;
        }

        specialAction = null;

        snowballReleased = false;

        snowballSystem.cancelHeldSnowball();

        woodstockController.cancelReaction();

        // Stop previous animations

        snoopy.mixer.stopAllAction();

        snoopy.currentAction = null;

        // Apply sleeping pose

        snoopy.play("RoofSleep");

        snoopy.mixer.update(0);

        snoopy.model.updateWorldMatrix(true, true);

        // Move Snoopy onto the roof

        const sleeping = playerController.startSleeping(
          backyard.doghouseSleep,
          snoopy.model,
        );

        if (sleeping) {
          interactionSystem.hidePrompt();

          console.log("Rooftop sleeping activated!");
        } else {
          snoopy.play("Idle");
        }
      },
    });

    console.log("Doghouse sleeping interaction registered!");
  } else {
    console.warn("Cannot register rooftop sleeping", {
      doghouse: !!backyard.doghouse,

      sleepSystem: !!backyard.doghouseSleep,

      animation: !!snoopy.animations.RoofSleep,
    });
  }

  // ======================================
  // CHRISTMAS PRESENT INTERACTION
  // ======================================

  presentManager.connect({
    interactionSystem,
    presentCamera,
    memoryUI,
  });

  presentManager.registerInteractions();
}

// ==========================================
// 24. WINDOW RESIZING
// ==========================================

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;

  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ==========================================
// 25. GAME LOOP
// ==========================================

let previousTime = performance.now();

function updateSkatingHeight() {
  if (!snoopy.model || !snoopy.hasSkates()) return;

  if (!snoopy.isSkating) return;

  if (!playerController.grounded) return;

  if (playerController.isSleeping || playerController.isRiding) return;

  const pond = christmasWorld.pond;

  if (!pond) return;

  snoopy.model.updateWorldMatrix(true, true);

  const leftBox = new THREE.Box3().setFromObject(snoopy.leftSkate, true);

  const rightBox = new THREE.Box3().setFromObject(snoopy.rightSkate, true);

  const bladeBottom = Math.min(leftBox.min.y, rightBox.min.y);

  const iceHeight = pond.position.y;

  const correction = iceHeight - bladeBottom;

  if (!Number.isFinite(correction)) return;

  snoopy.model.position.y += correction;
}

function animate(time) {
  const deltaTime = Math.max(0, Math.min((time - previousTime) / 1000, 0.05));

  previousTime = time;

  // ======================================
  // UPDATE WORLD PHYSICS
  // ======================================

  backyard.update(deltaTime);

  christmasWorld.update(deltaTime);

  // ======================================
  // UPDATE CHRISTMAS PRESENT
  // ======================================

  const wasCinematic = presentManager.isCinematicActive();

  presentManager.update(deltaTime);

  // ======================================
  // UPDATE PLAYER PHYSICS
  // ======================================

  const wasSleeping = playerController.isSleeping;

  if (!gameplayLocked()) {
    playerController.update(deltaTime);
  } else {
    skatingController.stop();
  }

  // Clear sleeping pose when jumping off

  if (wasSleeping && !playerController.isSleeping) {
    snoopy.mixer.stopAllAction();

    snoopy.currentAction = null;

    snoopy.play("Jump");
  }

  // ======================================
  // UPDATE SNOOPY ANIMATION
  // ======================================

  if (!gameplayLocked()) {
    updatePlayerAnimation();
  } else {
    for (const key of Object.keys(previousKeys))
      previousKeys[key] = input.isPressed(key);
    playerController.jumpHeld = input.isPressed("Space");
  }

  snoopy.update(deltaTime);

  // Visual lean only: keep the collision capsule upright.
  if (snoopy.model && snoopy.isSkating) {
    const lean =
      playerController.grounded && !gameplayLocked()
        ? skatingController.lean
        : 0;
    snoopy.model.rotation.z = snoopy.normalModelRoll + lean;
  }

  updateSkatingHeight();

  // ======================================
  // UPDATE WOODSTOCK
  // ======================================

  woodstockController.setDanceRequested(specialAction === "Dance");

  woodstockController.update(deltaTime);

  woodstock.update(deltaTime);

  synchronizeDance();

  // ======================================
  // UPDATE SNOWBALL PHYSICS
  // ======================================

  if (specialAction !== "Throw") {
    snowballSystem.cancelHeldSnowball();
  }

  snowballSystem.updateHeldSnowball();

  updateSnowballRelease();

  snowballSystem.update(deltaTime);

  // ======================================
  // UPDATE CAMERA AND WORLD ENTRANCE
  // ======================================

  if (worldEntrance.active) {
    worldEntrance.update(deltaTime);

    // The entrance cinematic has finished.
    if (!worldEntrance.active) {
      input.keys?.clear();

      for (const key of Object.keys(previousKeys)) {
        previousKeys[key] = false;
      }

      playerController.jumpHeld = false;

      memoryUI.setHUDVisible(true);

      console.log("Welcome to Snoopy's Winter Wonderland!");
    }
  } else if (!wasCinematic && !gameplayLocked()) {
    thirdPersonCamera.update(deltaTime);
  }

  // ======================================
  // UPDATE PROXIMITY INTERACTIONS
  // ======================================

  if (interactionSystem && !gameplayLocked()) {
    interactionSystem.update();
  }

  // ======================================
  // UPDATE TIRE SWING HUD
  // ======================================

  ridingHUD.classList.toggle("visible", playerController.isRiding);

  // ======================================
  // UPDATE ROOFTOP SLEEPING HUD
  // ======================================

  sleepingHUD.classList.toggle("visible", playerController.isSleeping);

  // ======================================
  // UPDATE SLEEPING EFFECTS
  // ======================================

  sleepingParticles.update(deltaTime, playerController.isSleeping);

  sleepingAudio.update(playerController.isSleeping);

  // ======================================
  // RENDER SCENE
  // ======================================

  memoryUI.setScrapbookEnabled(canOpenScrapbook() || scrapbook.isVisible());
  renderer.render(scene, camera);
}

// ==========================================
// 26. INITIALIZE THE WORLD
// ==========================================

async function initializeWorld() {
  console.log("Initializing winter wonderland...");

  // ======================================
  // LOAD REQUIRED MODELS
  // ======================================

  worldEntrance.setStatus("Preparing your winter adventure...");

  await Promise.all([loadSnoopy(), loadWoodstock(), backyard.initialize()]);

  // ======================================
  // INITIALIZE CHRISTMAS WORLD
  // ======================================

  worldEntrance.setStatus("Creating a little Christmas magic...");

  christmasWorld.initialize();

  // ======================================
  // INITIALIZE CHRISTMAS PRESENTS
  // ======================================

  worldEntrance.setStatus("Wrapping your Christmas surprises...");

  await presentManager.initialize();

  // ======================================
  // BUILD COLLISION OCTREE
  // ======================================

  worldEntrance.setStatus("Adding the finishing touches...");

  collisionSystem.buildOctree();

  if (!collisionSystem.octreeReady) {
    throw new Error("Collision Octree failed to initialize");
  }

  // ======================================
  // VERIFY GROUND COLLISION
  // ======================================

  const groundHit = collisionSystem.raycast(
    new THREE.Vector3(0, 10, 0),
    new THREE.Vector3(0, -1, 0),
  );

  console.log("Octree ground test:", groundHit);

  // ======================================
  // REGISTER ALL WORLD INTERACTIONS
  // ======================================

  registerWorldInteractions();

  console.log("Winter Wonderland initialized successfully!");

  // ======================================
  // START WORLD ENTRANCE
  // ======================================

  worldReady = true;

  worldEntrance.setStatus("Welcome to Wonderland");

  // Prepare the cinematic camera.
  worldEntrance.begin();

  // Render the fully initialized world
  // while the white overlay is still visible.
  renderer.render(scene, camera);

  // ======================================
  // START GAME LOOP
  // ======================================

  previousTime = performance.now();

  renderer.setAnimationLoop(animate);
}

// ==========================================
// 27. START THE GAME
// ==========================================

initializeWorld().catch((error) => {
  console.error("World initialization failed:", error);

  worldEntrance.showError(error);
});
