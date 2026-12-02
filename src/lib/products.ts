export type Product = {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  tags: string[];
  serve: string;
  syrup: string;
  image: string;
  /** bg = can colour, deep = dark shade for text and panels */
  colors: { bg: string; deep: string; soft: string };
  /** Where the can's label sits in the photo (px, in the 800x1418 image). Used by the 3D can. */
  can: { x: number; y: number; w: number; h: number };
  /** Broad taste groups, used by the shop filters. */
  profile: string[];
};

export const products: Product[] = [
  {
    slug: "mint-mojito",
    name: "Mint Mojito",
    tagline: "Fresh. Bright. Cooling.",
    description:
      "Crisp organic tea with peppermint and basil, a soft citrus edge and a whisper of warm spice.",
    tags: ["Peppermint", "Basil", "Lemongrass", "Fresh citrus lift"],
    serve:
      "Best at 4–6°C. Drink it from the can, or pour over crushed ice with a mint sprig and a lime wheel.",
    syrup: "Mint Mojito Syrup",
    image: "/products/mint-mojito.webp",
    profile: ["Herbal", "Citrus"],
    can: { x: 120, y: 250, w: 331, h: 800 },
    colors: { bg: "#b9d532", deep: "#17401a", soft: "#e9f2c0" },
  },
  {
    slug: "passion-fruit",
    name: "Passion Fruit",
    tagline: "Tropical. Vibrant. Alive.",
    description:
      "Passion fruit tang over floral herbs and warm baking spices. It finishes dry, lively and lightly sparkling.",
    tags: ["Passion fruit", "Chamomile", "Cardamom", "Warm baking spices"],
    serve:
      "Best at 4–6°C. Chill it and pour into a highball over ice. A basil leaf or a vanilla pod works well.",
    syrup: "Passion Fruit Syrup",
    image: "/products/passion-fruit.webp",
    profile: ["Fruity", "Floral"],
    can: { x: 110, y: 250, w: 346, h: 830 },
    colors: { bg: "#f28a1e", deep: "#6e1717", soft: "#fde0bd" },
  },
  {
    slug: "spiced-jamun",
    name: "Spiced Jamun",
    tagline: "Deep. Fruity. Distinctly Indian.",
    description:
      "Ripe jamun with clove, cinnamon and cardamom over a slow-brewed tea base. Bold, dry and Indian in character.",
    tags: ["Jamun", "Clove", "Cinnamon", "Black cardamom"],
    serve:
      "Best at 4–8°C. Pour into a stemmed glass. Good with rich, fried and festive food.",
    syrup: "Spiced Jamun Syrup",
    image: "/products/spiced-jamun.webp",
    profile: ["Fruity", "Spiced"],
    can: { x: 95, y: 258, w: 325, h: 812 },
    colors: { bg: "#b07ad6", deep: "#3a1157", soft: "#ead9f5" },
  },
];

export const getProduct = (slug: string) =>
  products.find((p) => p.slug === slug);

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
// PLACEHOLDER COMMERCE VALUES. The live site lists no prices yet.
// Replace these before launch.
// ---------------------------------------------------------------------------
export const PRICE_PER_CAN = 150; // INR, placeholder
export const PACKS = [6, 12, 24] as const;
export type Pack = (typeof PACKS)[number];
export const SUBSCRIBE_DISCOUNT = 0.15; // placeholder
export const FREE_SHIPPING_AT = 1500; // INR, placeholder

export const packPrice = (pack: number, subscribe = false) =>
  Math.round(pack * PRICE_PER_CAN * (subscribe ? 1 - SUBSCRIBE_DISCOUNT : 1));

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
