import { Product } from "./types";

// Mirrors the products shown across the design slides (WhiskerFeast Salmon & Tuna
// Pâté, PawPantry Indoor Chicken Crunch, Pouncely Feather Wand, VetGarden Hairball
// Care Chews, etc.). When the Go backend is running, swap these for live API calls.
export const PRODUCTS: Product[] = [
  {
    id: "p1",
    brand: "WhiskerFeast",
    name: "Salmon & Tuna Pâté",
    description:
      "Wet food for adult cats — wild-caught salmon, no grains. Made with real protein as the first ingredient — vet-formulated for daily complete nutrition.",
    price: 78000,
    stock: 14,
    weightGrams: 1500,
    category: "food",
    petCategory: "cat",
    rating: 4.8,
    reviewCount: 421,
    soldCount: 2100,
    gradient: "from-accent-gold to-accent-coral",
    badge: "Great for Mochi",
  },
  {
    id: "p2",
    brand: "PawPantry",
    name: "Indoor Chicken Crunch 2kg",
    description:
      "Crunchy dry kibble for indoor cats. High protein, added taurine, supports a healthy coat.",
    price: 165000,
    stock: 32,
    weightGrams: 2000,
    category: "food",
    petCategory: "cat",
    rating: 4.7,
    reviewCount: 318,
    soldCount: 1450,
    gradient: "from-amber-300 to-amber-600",
  },
  {
    id: "p3",
    brand: "Pouncely",
    name: "Feather Wand on Spring",
    description:
      "Interactive feather wand mounted on a bouncy spring base. Keeps indoor cats active and engaged.",
    price: 45000,
    stock: 60,
    weightGrams: 150,
    category: "toys",
    petCategory: "cat",
    rating: 4.6,
    reviewCount: 211,
    soldCount: 980,
    gradient: "from-violet-300 to-violet-500",
  },
  {
    id: "p4",
    brand: "VetGarden",
    name: "Hairball Care Chews",
    description:
      "Daily soft chews that help reduce hairballs and support digestion. Vet-recommended.",
    price: 92000,
    stock: 8,
    weightGrams: 300,
    category: "health",
    petCategory: "cat",
    rating: 4.5,
    reviewCount: 134,
    soldCount: 540,
    gradient: "from-emerald-200 to-emerald-500",
    badge: "Only 8 left",
  },
  {
    id: "p5",
    brand: "BarkBox",
    name: "Beef & Sweet Potato Dinner",
    description:
      "Grain-free wet dinner for adult dogs. Real beef, sweet potato, and pumpkin.",
    price: 89000,
    stock: 25,
    weightGrams: 1500,
    category: "food",
    petCategory: "dog",
    rating: 4.7,
    reviewCount: 290,
    soldCount: 1120,
    gradient: "from-orange-300 to-rose-500",
  },
  {
    id: "p6",
    brand: "ChewWell",
    name: "Dental Bones (Pack of 7)",
    description:
      "One a day to support clean teeth and fresh breath. For dogs 5kg and up.",
    price: 58000,
    stock: 40,
    weightGrams: 400,
    category: "treats",
    petCategory: "dog",
    rating: 4.4,
    reviewCount: 88,
    soldCount: 410,
    gradient: "from-teal-200 to-teal-500",
  },
];

export const getProduct = (id: string) => PRODUCTS.find((p) => p.id === id);
