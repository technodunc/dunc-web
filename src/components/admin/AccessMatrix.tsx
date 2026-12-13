"use client";

import { LoaderCircle } from "lucide-react";
import { useActionState, useState } from "react";
import { toast } from "sonner";
import { saveAccess } from "@/app/admin/access-actions";
import type { FormState } from "@/app/admin/actions";
import {
  type Access,
  MODULES,
  type ModuleKey,
  dependentsOf,
  fullAccess,
  moduleLabel,
  noAccess,
  withNeeds,
} from "@/lib/admin/access";

const list = (keys: ModuleKey[]) => keys.map(moduleLabel).join(", ");

/**
 * View and edit switches for one admin, one row per module.
 *
 * Turning a module on also turns on view for the modules it reads from, and
 * says so. Turning a module off also turns off the modules that cannot work
 * without it. The server applies the same rules again when it saves.
 */
export function AccessMatrix({
  userId,
  name,
  initial,
}: {
  userId: string;
  name: string;
  initial: Access;
}) {
  const [access, setAccess] = useState<Access>(initial);
  const [dirty, setDirty] = useState(false);
  const [, save, saving] = useActionState<FormState, FormData>(
    async (prev, data) => {
      const result = await saveAccess(userId, prev, data);
      if (result?.ok) {
        setDirty(false);
        toast.success(
          `Access saved for ${name}. It applies on their next click.`,
        );
      } else if (result?.error) {
        toast.error(result.error);
      }
      return result;
    },
    null,
  );

  const apply = (next: Access) => {
    setAccess(next);
    setDirty(true);
  };

  const turnOn = (key: ModuleKey, level: "view" | "edit") => {
    const next = structuredClone(access);
    next[key].view = true;
    if (level === "edit") next[key].edit = true;
    const { access: fixed, added } = withNeeds(next);
    if (added.length) {
      toast.info(
        `${moduleLabel(key)} needs ${list(added)}. View access is now on for ${added.length === 1 ? "it" : "them"} too.`,
      );
    }
    apply(fixed);
  };

  const turnOff = (key: ModuleKey, level: "view" | "edit") => {
    const next = structuredClone(access);
    next[key].edit = false;
    if (level === "view") {
      next[key].view = false;
      const broken = dependentsOf(key).filter((d) => next[d].view);
      for (const d of broken) next[d] = { view: false, edit: false };
      if (broken.length) {
        toast.info(
          `${list(broken)} cannot work without ${moduleLabel(key)}. ${broken.length === 1 ? "It is" : "They are"} now off too.`,
        );
      }
    }
    apply(next);
  };

  return (
    <form action={save}>
      <div className="overflow-x-auto rounded-md border border-line bg-surface">
        <table className="w-full min-w-[420px] text-left text-sm">
          <thead className="border-b border-line bg-raised text-xs text-muted">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                Module
              </th>
              <th
                scope="col"
                className="w-20 px-3 py-2 text-center font-medium"
              >
                View
              </th>
              <th
                scope="col"
                className="w-20 px-3 py-2 text-center font-medium"
              >
                Edit
              </th>
            </tr>
          </thead>
          <tbody>
            {MODULES.map((m) => {
              const a = access[m.key];
              return (
                <tr key={m.key} className="border-b border-line last:border-0">
                  <th scope="row" className="px-3 py-2 font-normal">
                    {m.label}
                    {m.needs.length > 0 && (
                      <span className="block text-xs text-muted">
                        Needs {list([...m.needs] as ModuleKey[])}
                      </span>
                    )}
                  </th>
                  {(["view", "edit"] as const).map((level) => (
                    <td key={level} className="px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        name={`${level}_${m.key}`}
                        checked={a[level]}
                        onChange={(e) =>
                          e.target.checked
                            ? turnOn(m.key, level)
                            : turnOff(m.key, level)
                        }
                        aria-label={`${m.label}: ${level}`}
                        className="h-4 w-4 accent-[var(--a-fg)]"
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={saving || !dirty}
          className="btn btn-primary"
        >
          {saving && <LoaderCircle size={15} className="spin" aria-hidden />}
          Save access
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => apply(fullAccess())}
        >
          Tick all
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => apply(noAccess())}
        >
          Clear all
        </button>
        {dirty && <span className="text-xs text-muted">Not saved yet.</span>}
      </div>
    </form>
  );
}
