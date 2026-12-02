import { z } from "zod";
import { FREE_SHIPPING_AT, PACKS, getProduct, packPrice } from "./products";

/** Flat delivery fee below the free-delivery threshold. PLACEHOLDER: set the real fee. */
export const DELIVERY_FEE = 80;

/** Where DUNC delivers, with the state and the PIN code pattern for each city. */
export const CITIES = {
  Bengaluru: { state: "Karnataka", pin: /^56\d{4}$/ },
  Jalandhar: { state: "Punjab", pin: /^144\d{3}$/ },
} as const;
export type City = keyof typeof CITIES;
export const CITY_NAMES = Object.keys(CITIES) as [City, ...City[]];

export const cartItemSchema = z.object({
  slug: z.string().refine((s) => !!getProduct(s), "Unknown flavour."),
  pack: z.number().refine((n) => (PACKS as readonly number[]).includes(n), "Unknown pack size."),
  subscribe: z.boolean(),
  qty: z.number().int().min(1).max(20),
});
export const cartSchema = z.array(cartItemSchema).min(1, "Your cart is empty.").max(20);
export type CartLine = z.infer<typeof cartItemSchema>;

/** Contact and delivery details. Messages are shown under each field as written. */
export const shippingSchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address."),
    phone: z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number."),
    name: z
      .string()
      .trim()
      .min(2, "Enter the name for the delivery.")
      .max(60, "Keep the name under 60 characters."),
    address1: z
      .string()
      .trim()
      .min(5, "Enter the house or flat number and street.")
      .max(120, "Keep this line under 120 characters."),
    address2: z.string().trim().max(120, "Keep this line under 120 characters.").optional(),
    city: z.enum(CITY_NAMES, "Choose Bengaluru or Jalandhar."),
    pincode: z.string().trim().regex(/^\d{6}$/, "Enter a 6-digit PIN code."),
    notes: z.string().trim().max(200, "Keep the note under 200 characters.").optional(),
  })
  .superRefine((v, ctx) => {
    const city = CITIES[v.city as City];
    if (city && /^\d{6}$/.test(v.pincode) && !city.pin.test(v.pincode)) {
      ctx.addIssue({
        code: "custom",
        path: ["pincode"],
        message: `That PIN code is not in ${v.city}. We deliver in Bengaluru and Jalandhar only.`,
      });
    }
  });
export type Shipping = z.infer<typeof shippingSchema>;

/** Money is worked out from the product data, on the server as well as here. */
export function totals(items: CartLine[]) {
  const subtotal = items.reduce(
    (n, i) => n + i.qty * packPrice(i.pack, i.subscribe),
    0,
  );
  const delivery = subtotal === 0 || subtotal >= FREE_SHIPPING_AT ? 0 : DELIVERY_FEE;
  return { subtotal, delivery, total: subtotal + delivery };
}

export const describeItems = (items: CartLine[]) =>
  items
    .map((i) => {
      const p = getProduct(i.slug);
      return `${i.qty} x ${p?.name ?? i.slug} (${i.pack} cans${i.subscribe ? ", every 4 weeks" : ""})`;
    })
    .join("; ");
