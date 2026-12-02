import { z } from "zod";
import { FREE_SHIPPING_AT, PACKS, packPrice } from "./products";

/** Flat delivery fee below the free-delivery threshold. PLACEHOLDER: set the real fee. */
export const DELIVERY_FEE = 80;

/** A city DUNC delivers to (table `delivery_cities`, edited in the admin portal). */
export type DeliveryCity = { name: string; state: string; pinPrefix: string };

const cityList = (cities: DeliveryCity[]) => cities.map((c) => c.name).join(" or ");

// The slug is checked against the database on the server, where prices are
// worked out; here it only has to look like a slug.
export const cartItemSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Unknown flavour.").max(80),
  pack: z.number().refine((n) => (PACKS as readonly number[]).includes(n), "Unknown pack size."),
  subscribe: z.boolean(),
  qty: z.number().int().min(1).max(20),
});
export const cartSchema = z.array(cartItemSchema).min(1, "Your cart is empty.").max(20);
export type CartLine = z.infer<typeof cartItemSchema>;

/** Contact and delivery details. Messages are shown under each field as written. */
export const shippingSchema = (cities: DeliveryCity[]) => z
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
    city: z
      .string()
      .refine((c) => cities.some((x) => x.name === c), `Choose ${cityList(cities)}.`),
    pincode: z.string().trim().regex(/^\d{6}$/, "Enter a 6-digit PIN code."),
    notes: z.string().trim().max(200, "Keep the note under 200 characters.").optional(),
  })
  .superRefine((v, ctx) => {
    const city = cities.find((c) => c.name === v.city);
    if (city && /^\d{6}$/.test(v.pincode) && !v.pincode.startsWith(city.pinPrefix)) {
      ctx.addIssue({
        code: "custom",
        path: ["pincode"],
        message: `That PIN code is not in ${v.city}. We deliver in ${cityList(cities).replace(" or ", " and ")} only.`,
      });
    }
  });
export type Shipping = z.infer<ReturnType<typeof shippingSchema>>;

/** Price per can for a slug; 0 when the product is unknown. */
export type PriceOf = (slug: string) => number;

/** Money is worked out from the product data, on the server as well as here. */
export function totals(items: CartLine[], priceOf: PriceOf) {
  const subtotal = items.reduce(
    (n, i) => n + i.qty * packPrice(priceOf(i.slug), i.pack, i.subscribe),
    0,
  );
  const delivery = subtotal === 0 || subtotal >= FREE_SHIPPING_AT ? 0 : DELIVERY_FEE;
  return { subtotal, delivery, total: subtotal + delivery };
}

export const describeItems = (items: CartLine[], nameOf: (slug: string) => string) =>
  items
    .map(
      (i) =>
        `${i.qty} x ${nameOf(i.slug)} (${i.pack} cans${i.subscribe ? ", every 4 weeks" : ""})`,
    )
    .join("; ");
