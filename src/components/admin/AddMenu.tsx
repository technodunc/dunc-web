"use client";

import { ChevronDown, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

/** One "Add" button that opens a short list of the things that can be added. */
export function AddMenu({
  label = "Add",
  items,
}: {
  label?: string;
  items: { href: string; label: string; hint?: string }[];
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      box.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        className="btn btn-primary"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
      >
        <Plus size={16} aria-hidden />
        {label}
        <ChevronDown
          size={14}
          aria-hidden
          className={`transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        />
      </button>
      <ul id={id} hidden={!open} className="add-menu">
        {items.map((i) => (
          <li key={i.href}>
            <Link
              href={i.href}
              className="add-menu-item"
              onClick={() => setOpen(false)}
            >
              <span className="font-medium">{i.label}</span>
              {i.hint && (
                <span className="text-[13px] text-muted">{i.hint}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
