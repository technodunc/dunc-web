"use client";

import { useFormGuard } from "./form-guard";

import { LoaderCircle } from "lucide-react";
import { useActionState, useId } from "react";
import { changeRole, type FormState } from "@/app/admin/actions";

function Status({
  state,
  saved = "Saved.",
}: {
  state: FormState;
  saved?: string;
}) {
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

/** Superadmin only: set the role of one person, inside their row. The database refuses a superadmin. */
export function RoleForm({
  email,
  role,
}: {
  email: string;
  role?: "customer" | "admin";
}) {
  const [state, action, saving] = useActionState<FormState, FormData>(
    changeRole,
    null,
  );
  const { bind, locked } = useFormGuard(action);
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
    <button
      type="submit"
      disabled={saving || locked}
      className="btn btn-primary"
    >
      {saving && <LoaderCircle size={15} className="spin" aria-hidden />}
      Change role
    </button>
  );

  return (
    <form action={action} noValidate {...bind}>
      <input type="hidden" name="email" value={email} />
      <label htmlFor={`${id}-role`} className="field-label">
        Role
      </label>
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
