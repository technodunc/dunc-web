"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { getProduct, packPrice } from "@/lib/products";

export type CartItem = {
  slug: string;
  pack: number;
  subscribe: boolean;
  qty: number;
};

type CartCtx = {
  items: CartItem[];
  count: number;
  total: number;
  open: boolean;
  setOpen: (v: boolean) => void;
  add: (item: Omit<CartItem, "qty">, qty?: number) => void;
  setQty: (key: string, qty: number) => void;
  clear: () => void;
};

const Ctx = createContext<CartCtx | null>(null);
export const keyOf = (i: Omit<CartItem, "qty">) =>
  `${i.slug}:${i.pack}:${i.subscribe ? "sub" : "once"}`;

const STORE = "dunc-cart";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) {
        const parsed = JSON.parse(raw) as CartItem[];
        setItems(parsed.filter((i) => getProduct(i.slug)));
      }
    } catch {}
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORE, JSON.stringify(items));
    } catch {}
  }, [items, loaded]);

  const add = useCallback<CartCtx["add"]>((item, qty = 1) => {
    setItems((prev) => {
      const k = keyOf(item);
      const hit = prev.find((p) => keyOf(p) === k);
      return hit
        ? prev.map((p) => (keyOf(p) === k ? { ...p, qty: p.qty + qty } : p))
        : [...prev, { ...item, qty }];
    });
    setOpen(true);
  }, []);

  const setQty = useCallback<CartCtx["setQty"]>((key, qty) => {
    setItems((prev) =>
      prev
        .map((p) => (keyOf(p) === key ? { ...p, qty } : p))
        .filter((p) => p.qty > 0),
    );
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const value = useMemo<CartCtx>(() => {
    const count = items.reduce((n, i) => n + i.qty, 0);
    const total = items.reduce(
      (n, i) => n + i.qty * packPrice(i.pack, i.subscribe),
      0,
    );
    return { items, count, total, open, setOpen, add, setQty, clear };
  }, [items, open, add, setQty, clear]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart must be used inside CartProvider");
  return c;
}
