// Who may open and change which part of the portal.
//
// Each admin has two switches per module: view and edit. The superadmin has
// everything. The server checks these on every request (src/lib/admin/auth.ts),
// so a change by the superadmin applies on the user's next click.
//
// Some modules read data that belongs to another module. `needs` lists those:
// giving a module also gives view access to everything it needs.

export const MODULES = [
  { key: "dashboard", label: "Dashboard", path: "/", needs: ["sales", "purchases", "inventory", "expenses", "batches"] },
  { key: "items", label: "Items", path: "/items", needs: [] },
  { key: "purchases", label: "Purchases", path: "/purchases", needs: ["items", "inventory", "batches", "distribution"] },
  { key: "batches", label: "Batches", path: "/batches", needs: ["items"] },
  { key: "inventory", label: "Inventory", path: "/inventory", needs: ["items", "batches", "distribution"] },
  { key: "sales", label: "Sales", path: "/sales", needs: ["items", "inventory"] },
  { key: "distribution", label: "Distribution", path: "/distribution", needs: [] },
  { key: "store", label: "Online Store", path: "/store", needs: ["items", "inventory"] },
  { key: "expenses", label: "Expenses", path: "/expenses", needs: [] },
  { key: "docs", label: "Docs", path: "/docs", needs: [] },
  { key: "settings", label: "Settings", path: "/settings", needs: [] },
] as const;

export type ModuleKey = (typeof MODULES)[number]["key"];
export type Level = "view" | "edit";
export type Access = Record<ModuleKey, { view: boolean; edit: boolean }>;

export const MODULE_KEYS = MODULES.map((m) => m.key) as ModuleKey[];
export const moduleLabel = (key: ModuleKey) => MODULES.find((m) => m.key === key)!.label;

export const noAccess = (): Access =>
  Object.fromEntries(MODULE_KEYS.map((k) => [k, { view: false, edit: false }])) as Access;
export const fullAccess = (): Access =>
  Object.fromEntries(MODULE_KEYS.map((k) => [k, { view: true, edit: true }])) as Access;

/** Every module `key` needs, directly or through another module. */
export function needsOf(key: ModuleKey): ModuleKey[] {
  const seen = new Set<ModuleKey>();
  const walk = (k: ModuleKey) => {
    for (const n of MODULES.find((m) => m.key === k)!.needs as readonly ModuleKey[]) {
      if (!seen.has(n)) {
        seen.add(n);
        walk(n);
      }
    }
  };
  walk(key);
  return [...seen];
}

/** Modules that stop working when `key` is taken away. */
export const dependentsOf = (key: ModuleKey): ModuleKey[] => MODULE_KEYS.filter((k) => needsOf(k).includes(key));

/**
 * Makes a set of switches consistent: edit implies view, and a viewed module
 * turns on view for everything it needs. Returns the modules it turned on.
 */
export function withNeeds(access: Access): { access: Access; added: ModuleKey[] } {
  const next = structuredClone(access);
  const added: ModuleKey[] = [];
  for (const k of MODULE_KEYS) {
    if (next[k].edit) next[k].view = true;
  }
  for (const k of MODULE_KEYS) {
    if (!next[k].view) continue;
    for (const n of needsOf(k)) {
      if (!next[n].view) {
        next[n].view = true;
        added.push(n);
      }
    }
  }
  return { access: next, added };
}

/**
 * The module a portal path belongs to.
 *   null      = open to every admin (their own profile, the "no access" notice)
 *   undefined = not a known screen: closed to everyone but the superadmin, so
 *               a page added without a module is never open by accident
 */
export function moduleForPath(path: string): ModuleKey | null | undefined {
  const p = path.replace(/\/+$/, "") || "/";
  if (p === "/" || p.startsWith("/notifications")) return "dashboard";
  if (p.startsWith("/settings/profile") || p.startsWith("/no-access")) return null;
  const first = p.split("/")[1];
  return MODULES.find((m) => m.path === `/${first}`)?.key;
}
