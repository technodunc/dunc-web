"use client";

import { LoaderCircle } from "lucide-react";
import { useActionState, useEffect, useId, useRef } from "react";
import { changeRole, type FormState } from "@/app/admin/actions";

/** Clears an "add" form once its row has been saved. */
function useResetOnSave(state: FormState, enabled: boolean) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (enabled && state?.ok) ref.current?.reset();
  }, [state, enabled]);
  return ref;
}

function Status({ state, saved = "Saved." }: { state: FormState; saved?: string }) {
  if (state?.error) {
    return (
      <p role="alert" className="text-[13px] font-medium text-danger">
        {state.error}
      </p>
    );
  }
  if (state?.ok) {
    return (
      <p role="status" className="text-[13px] text-success">
        {saved}
      </p>
    );
  }
  return null;
}

const ROLES = [
  { value: "customer", label: "Customer" },
  { value: "admin", label: "Admin" },
] as const;

/**
 * Superadmin only: set the role of a Google account.
 * With `email` it is the compact form inside a user's row; without, it asks
 * for the email, which also works for someone who has not signed in yet.
 */
export function RoleForm({ email, role }: { email?: string; role?: "customer" | "admin" }) {
  const [state, action, saving] = useActionState<FormState, FormData>(changeRole, null);
  const form = useResetOnSave(state, !email);
  const id = useId();
  const select = (
    <select
      id={`${id}-role`}
      name="role"
      className="input"
      defaultValue={role ?? "admin"}
      key={role}
    >
      {ROLES.map((r) => (
        <option key={r.value} value={r.value}>
          {r.label}
        </option>
      ))}
    </select>
  );
  const button = (
    <button type="submit" disabled={saving} className={email ? "btn" : "btn btn-primary"}>
      {saving && <LoaderCircle size={15} className="spin" aria-hidden />}
      Change role
    </button>
  );

  if (email) {
    return (
      <form action={action} noValidate>
        <input type="hidden" name="email" value={email} />
        <label htmlFor={`${id}-role`} className="field-label">Role</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="sm:w-40">{select}</div>
          {button}
        </div>
        <div className="mt-2">
          <Status state={state} saved="Role changed." />
        </div>
      </form>
    );
  }
  return (
    <form ref={form} action={action} noValidate>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="sm:w-80">
          <label htmlFor={id} className="field-label">Google account email</label>
          <input id={id} name="email" type="email" className="input" placeholder="name@gmail.com" autoComplete="off" aria-invalid={!!state?.fields?.email} />
        </div>
        <div className="sm:w-40">
          <label htmlFor={`${id}-role`} className="field-label">Role</label>
          {select}
        </div>
        {button}
      </div>
      <div className="mt-2">
        <Status state={state} saved="Role changed. It applies the next time they open the portal." />
      </div>
    </form>
  );
}
