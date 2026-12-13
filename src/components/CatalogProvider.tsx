"use client";

import { createContext, useCallback, useContext, useMemo } from "react";
import type { DeliveryCity } from "@/lib/checkout";
import type { Product } from "@/lib/products";

type Catalog = { products: Product[]; cities: DeliveryCity[] };

const Ctx = createContext<Catalog | null>(null);

/**
 * Hands the database's products and delivery cities to client components.
 * The storefront layout reads them on the server and passes them in.
 */
export function CatalogProvider({
  products,
  cities,
  children,
}: Catalog & { children: React.ReactNode }) {
  const value = useMemo(() => ({ products, cities }), [products, cities]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function useCatalog() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCatalog must be used inside CatalogProvider");
  return c;
}

/** Published products, in shop order. */
export const useProducts = () => useCatalog().products;

/** Cities DUNC delivers to. */
export const useCities = () => useCatalog().cities;

/** Look a product up by slug. */
export function useGetProduct() {
  const products = useProducts();
  return useCallback(
    (slug: string) => products.find((p) => p.slug === slug),
    [products],
  );
}
