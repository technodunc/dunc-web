// Products live in the database (table `products`) and are edited in the
// admin portal. Server code reads them with src/lib/catalog.ts; client
// components get them from <CatalogProvider> via useProducts().
export type Product = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  tags: string[];
  serve: string;
  syrup: string;
  /** Full URL of the can photo (Supabase Storage). */
  image: string;
  /** bg = can colour, deep = dark shade for text and panels */
  colors: { bg: string; deep: string; soft: string };
  /** Where the can's label sits in the photo (px, in the 800x1418 image). Used by the 3D can. */
  can: { x: number; y: number; w: number; h: number };
  /** Broad taste groups, used by the shop filters. */
  profile: string[];
  /** Soft colour backdrop for the home hero. */
  heroImage: string;
  /** INR per can. Set in the admin portal. */
  price: number;
  /** Cans in stock. Set in the admin portal. */
  stock: number;
};

/** Not enough cans left for even the smallest pack. */
export const soldOut = (p: Pick<Product, "stock">) => p.stock < PACKS[0];

export const ingredients = (p: Product) =>
  [
    "Live Kombucha Culture (Yeast & Bacteria Cultures)",
    "Organic Green Tea",
    "Organic Black Tea",
    "Thyme",
    "Rosemary",
    "Peppermint",
    "Basil",
    p.syrup,
    "Lemongrass",
    "Chamomile",
    "Oregano",
    "Clove",
    "Nutmeg",
    "Cinnamon",
    "Fennel",
    "Cardamom",
    "Black Cardamom",
    "Stevia",
    "Cane Sugar",
    "Filtered Water",
    "100% Pure Love",
  ].join(", ");

export type IngredientGroup = {
  kind: "culture" | "tea" | "herbs" | "spices" | "flavour" | "sweet" | "water" | "love";
  title: string;
  items: string[];
};

/** The same ingredients as `ingredients()`, grouped for the product page list. */
export const ingredientGroups = (p: Product): IngredientGroup[] => [
  { kind: "culture", title: "Live kombucha culture", items: ["Yeast & bacteria cultures"] },
  { kind: "tea", title: "Tea", items: ["Organic green tea", "Organic black tea"] },
  {
    kind: "herbs",
    title: "Herbs & botanicals",
    items: ["Thyme", "Rosemary", "Peppermint", "Basil", "Lemongrass", "Chamomile", "Oregano"],
  },
  {
    kind: "spices",
    title: "Spices",
    items: ["Clove", "Nutmeg", "Cinnamon", "Fennel", "Cardamom", "Black cardamom"],
  },
  { kind: "flavour", title: "Flavour", items: [p.syrup] },
  { kind: "sweet", title: "A little sweetness", items: ["Stevia", "Cane sugar"] },
  { kind: "water", title: "Water", items: ["Filtered water"] },
  { kind: "love", title: "And", items: ["100% pure love"] },
];

// ---------------------------------------------------------------------------
// SAMPLE NUTRITION VALUES, per 250 ml can. These are stand-ins so the layout
// can be reviewed. Replace with lab-tested figures, then set
// NUTRITION_IS_SAMPLE to false to remove the on-page note.
// ---------------------------------------------------------------------------
export const NUTRITION_IS_SAMPLE = true;
export const NUTRITION = {
  serving: "1 can (250 ml)",
  calories: 28,
  rows: [
    { label: "Total Fat", value: "0 g" },
    { label: "Sodium", value: "10 mg" },
    { label: "Total Carbohydrate", value: "6.5 g" },
    { label: "Total Sugars", value: "3.8 g", sub: true },
    { label: "Includes Added Sugars", value: "3.8 g", sub: true },
    { label: "Protein", value: "0 g" },
  ] as { label: string; value: string; sub?: boolean }[],
  extra: [
    { label: "Caffeine", value: "12 mg" },
    { label: "Potassium", value: "20 mg" },
    { label: "Vitamin C", value: "2 mg" },
    { label: "Calcium", value: "5 mg" },
  ],
};

// ---------------------------------------------------------------------------
// PLACEHOLDER COMMERCE VALUES. Replace these before launch.
// The price per can is per product and comes from the database.
// ---------------------------------------------------------------------------
export const PACKS = [6, 12, 24] as const;
export type Pack = (typeof PACKS)[number];
export const SUBSCRIBE_DISCOUNT = 0.15; // placeholder
export const FREE_SHIPPING_AT = 1500; // INR, placeholder

/** Price of one pack, from the product's price per can. */
export const packPrice = (pricePerCan: number, pack: number, subscribe = false) =>
  Math.round(pack * pricePerCan * (subscribe ? 1 - SUBSCRIBE_DISCOUNT : 1));

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
