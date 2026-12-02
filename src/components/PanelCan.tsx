"use client";

import { Can3D } from "./Can3D";
import type { Product } from "@/lib/products";
import { useTravel } from "@/lib/useTravel";

/**
 * The can's place in a flavour panel. On wide screens it is only a slot that
 * the travelling can (TravelCan) flies into; on phones and with reduced
 * motion it holds its own can.
 */
export function PanelCan({ p, start }: { p: Product; start: number }) {
  const travel = useTravel();
  return (
    <div
      data-can-slot="panel"
      data-slug={p.slug}
      className="h-[34svh] w-full md:h-[82vh]"
    >
      {travel === false && <Can3D p={p} start={start} />}
    </div>
  );
}
