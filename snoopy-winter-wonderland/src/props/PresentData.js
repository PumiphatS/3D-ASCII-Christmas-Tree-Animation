export const PRESENT_DATA = [
  // ==========================================
  // FREELY DISCOVERABLE PRESENTS
  // ==========================================

  {
    id: "present_01",
    memoryId: "memory_01",

    position: [-2.5, 0, 5],
    rotation: Math.PI / 6,
    scale: 1,

    unlockType: "free",
    location: "Doghouse",
  },

  {
    id: "present_02",
    memoryId: "memory_02",

    position: [7.5, 0, 10],
    rotation: Math.PI / 4,
    scale: 1,

    unlockType: "free",
    location: "Backyard Tree",
  },

  {
    id: "present_03",
    memoryId: "memory_03",

    position: [2.5, 0, -23],
    rotation: Math.PI / 3,
    scale: 1,

    unlockType: "free",
    location: "Snowy Pathway",
  },

  {
    id: "present_04",
    memoryId: "memory_04",

    position: [-32, 0, -29],
    rotation: Math.PI / 5,
    scale: 1,

    unlockType: "free",
    location: "Frozen Pond",
  },

  {
    id: "present_05",
    memoryId: "memory_05",

    position: [7, 0, -64],
    rotation: Math.PI / 2,
    scale: 1,

    unlockType: "free",
    location: "Woodstock Garden",
  },

  // ==========================================
  // ACTIVITY REWARD PRESENTS
  // ==========================================

  {
    id: "present_06",
    memoryId: "memory_06",

    position: [-25, 0, -25],
    rotation: 0,
    scale: 1,

    unlockType: "quest",
    questId: "ice_skating",
    location: "Frozen Pond",
  },

  {
    id: "present_07",
    memoryId: "memory_07",

    position: [25, 0, -28],
    rotation: 0,
    scale: 1,

    unlockType: "quest",
    questId: "snowball_challenge",
    location: "Snowball Arena",
  },

  {
    id: "present_08",
    memoryId: "memory_08",

    position: [0, 0, -60],
    rotation: 0,
    scale: 1,

    unlockType: "quest",
    questId: "woodstock_quest",
    location: "Woodstock Garden",
  },

  {
    id: "present_09",
    memoryId: "memory_09",

    position: [-8, 0, 11],
    rotation: Math.PI / 4,
    scale: 1,

    unlockType: "quest",
    questId: "secret_discovery",
    location: "Secret Location",
  },

  // ==========================================
  // FINAL CHRISTMAS SURPRISE
  // ==========================================

  {
    id: "present_10",
    memoryId: "final_memory",

    position: [0, 0, -29],
    rotation: 0,
    scale: 1.5,

    unlockType: "final",
    location: "Grand Christmas Tree",
  },
];

export function getPresentById(id) {
  return PRESENT_DATA.find((present) => present.id === id);
}

export function getPresentByMemoryId(memoryId) {
  return PRESENT_DATA.find((present) => present.memoryId === memoryId);
}
