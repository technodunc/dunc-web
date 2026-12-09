import { z } from "zod";
import { FREE_SHIPPING_AT, packPrice, type Product } from "./products";

/** Flat delivery fee below the free-delivery threshold. PLACEHOLDER: set the real fee. */
export const DELIVERY_FEE = 80;

/** A city DUNC delivers to, with the PIN prefixes its warehouses cover. */
export type DeliveryCity = { name: string; state: string; areas: { prefix: string; warehouseId: string }[] };

const cityList = (cities: DeliveryCity[]) => cities.map((c) => c.name).join(" or ");

/** The delivery area for a PIN code in a city: the longest matching prefix wins. */
export const areaFor = (cities: DeliveryCity[], city: string, pincode: string) =>
  (cities.find((c) => c.name === city)?.areas ?? [])
    .filter((a) => pincode.startsWith(a.prefix))
    .sort((a, b) => b.prefix.length - a.prefix.length)[0];

export const couponCodeSchema = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, "That code is not valid.");

// The slug and the pack size are checked against the database on the server,
// where prices are worked out; here they only have to look right.
export const cartItemSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Unknown flavour.").max(80),
  pack: z.number().int().min(1, "Unknown pack size.").max(240, "Unknown pack size."),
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
    const known = cities.some((c) => c.name === v.city);
    if (known && /^\d{6}$/.test(v.pincode) && !areaFor(cities, v.city, v.pincode)) {
      ctx.addIssue({
        code: "custom",
        path: ["pincode"],
        message: `That PIN code is not in ${v.city}. We deliver in ${cityList(cities).replace(" or ", " and ")} only.`,
      });
    }
  });
export type Shipping = z.infer<ReturnType<typeof shippingSchema>>;

/** Looks a product up by its slug; undefined when it is not on sale. */
export type ProductOf = (slug: string) => Pick<Product, "packs"> | undefined;

/**
 * Money is worked out from the product data, on the server as well as here.
 * All figures are whole rupees with GST included. A coupon takes a percentage
 * off the cans; delivery is never discounted.
 */
export function totals(items: CartLine[], productOf: ProductOf, couponPercent = 0) {
  const subtotal = items.reduce((n, i) => n + i.qty * packPrice(productOf(i.slug), i.pack), 0);
  const discount = Math.round((subtotal * couponPercent) / 100);
  const goods = subtotal - discount;
  const delivery = goods === 0 || goods >= FREE_SHIPPING_AT ? 0 : DELIVERY_FEE;
  return { subtotal, discount, delivery, total: goods + delivery };
}

export const describeItems = (items: CartLine[], nameOf: (slug: string) => string) =>
  items
    .map(
      (i) =>
        `${i.qty} x ${nameOf(i.slug)} (${i.pack} cans)`,
    )
    .join("; ");
