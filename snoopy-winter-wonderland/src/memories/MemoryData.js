const basePath = `${import.meta.env.BASE_URL}assets/memories/`;

export const MEMORY_DATA = [
  {
    id: "memory_01",
    number: 1,
    title: "Where It All Began",
    message: "Meeting you was the beginning of something beautiful.",
    image: `${basePath}memory_01.jpg`,
    boxColor: 0xc782ae,
    ribbonColor: 0xb72d3d,
  },

  {
    id: "memory_02",
    number: 2,
    title: "Our First Adventure",
    message: "Every adventure feels a little more special with you.",
    image: `${basePath}memory_02.jpg`,
    boxColor: 0x8eb5d8,
    ribbonColor: 0xf5e5b8,
  },

  {
    id: "memory_03",
    number: 3,
    title: "My Favorite Smile",
    message: "Your smile makes even the ordinary days extraordinary.",
    image: `${basePath}memory_03.jpg`,
    boxColor: 0xe8b4a2,
    ribbonColor: 0xffffff,
  },

  {
    id: "memory_04",
    number: 4,
    title: "Little Moments",
    message: "Sometimes the smallest moments become the biggest memories.",
    image: `${basePath}memory_04.jpg`,
    boxColor: 0x9dbda5,
    ribbonColor: 0xe6bb55,
  },

  {
    id: "memory_05",
    number: 5,
    title: "Together",
    message: "No matter where we go, my favorite place is beside you.",
    image: `${basePath}memory_05.jpg`,
    boxColor: 0xb6a1d1,
    ribbonColor: 0xf5e5b8,
  },

  {
    id: "memory_06",
    number: 6,
    title: "Our Laughter",
    message: "Thank you for filling my life with so much happiness.",
    image: `${basePath}memory_06.jpg`,
    boxColor: 0xe6c477,
    ribbonColor: 0xb72d3d,
  },

  {
    id: "memory_07",
    number: 7,
    title: "A Little Reminder",
    message: "You are loved more than words could ever explain.",
    image: `${basePath}memory_07.jpg`,
    boxColor: 0xd68c9c,
    ribbonColor: 0xffffff,
  },

  {
    id: "memory_08",
    number: 8,
    title: "Our Future",
    message: "There are still so many beautiful memories waiting for us.",
    image: `${basePath}memory_08.jpg`,
    boxColor: 0x86bdbb,
    ribbonColor: 0xe6bb55,
  },

  {
    id: "memory_09",
    number: 9,
    title: "My Christmas Wish",
    message: "My favorite Christmas gift is having you in my life.",
    image: `${basePath}memory_09.jpg`,
    boxColor: 0xb72d3d,
    ribbonColor: 0xe6bb55,
  },
];

export const FINAL_MEMORY = {
  id: "final_memory",
  number: 10,
  title: "Merry Christmas, My Love",
  message: "If I could choose again, I would still choose you.",
  image: `${basePath}final_memory.jpg`,
  boxColor: 0xffe6b0,
  ribbonColor: 0xb72d3d,
};

export const TOTAL_MEMORIES = MEMORY_DATA.length;

export function getMemoryById(id) {
  if (id === FINAL_MEMORY.id) {
    return FINAL_MEMORY;
  }

  return MEMORY_DATA.find((memory) => memory.id === id) ?? null;
}
