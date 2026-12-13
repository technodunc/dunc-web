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
  /** Packs on sale, smallest first. Set in the admin portal under D2C listing. */
  packs: PackOption[];
  /** Lowest price per can across the packs, INR, GST included. */
  price: number;
  /** Cans that can be sold today: received, not returned stock, far enough from expiry. */
  stock: number;
};

/** One pack of a single flavour. The price is for the whole pack, GST included. */
export type PackOption = { id: string; cans: number; label: string; price: number };

/** No pack on sale, or not enough cans left for even the smallest one. */
export const soldOut = (p: Pick<Product, "stock" | "packs">) => p.packs.length === 0 || p.stock < p.packs[0].cans;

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
// Pack sizes and prices are per product and come from the database (d2c_packs);
// PACKS is only the usual set, used in general copy.
// ---------------------------------------------------------------------------
export const PACKS = [6, 12] as const;
export type Pack = (typeof PACKS)[number];
export const FREE_SHIPPING_AT = 1500; // INR, placeholder

/** Price of one pack of `cans` cans; 0 when the product has no such pack. */
export const packPrice = (p: Pick<Product, "packs"> | undefined, cans: number) =>
  p?.packs.find((x) => x.cans === cans)?.price ?? 0;

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
