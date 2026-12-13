"use client";

import { startTransition, useCallback, useRef, useState } from "react";

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** The labels of the mandatory fields of a form that are still empty. */
function missingIn(form: HTMLFormElement): string[] {
  const out: string[] = [];
  for (const el of form.querySelectorAll<Control>(
    "[required], [data-required]",
  )) {
    const empty =
      el instanceof HTMLInputElement && el.type === "file"
        ? !el.files?.length
        : !el.value.trim();
    if (!empty) continue;
    const label =
      el.dataset.label ??
      (el.id
        ? form.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent
        : null) ??
      el.name;
    out.push(label.replace(/\s*\*\s*$/, "").trim());
  }
  return out;
}

/**
 * Two rules for every form in the portal:
 * 1. Save stays locked until each mandatory field (marked *) has a value.
 * 2. A save that fails keeps everything the person typed. A plain React form
 *    action clears the fields when it ends; sending the form from onSubmit
 *    does not.
 */
export function useFormGuard(
  run: (data: FormData, form: HTMLFormElement) => void,
) {
  const form = useRef<HTMLFormElement | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const check = useCallback(() => {
    if (form.current) setMissing(missingIn(form.current));
  }, []);
  const attach = useCallback((el: HTMLFormElement | null) => {
    form.current = el;
    if (el) setMissing(missingIn(el));
  }, []);
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    // A button with its own action (delete) is not a save: let it through.
    if (submitter?.hasAttribute("formaction")) return;
    e.preventDefault();
    const still = missingIn(e.currentTarget);
    setMissing(still);
    if (still.length) return;
    const el = e.currentTarget;
    const data = new FormData(el, submitter);
    startTransition(() => run(data, el));
  };
  // A field that React fills by itself (the URL name, from the name) changes
  // after this event ends, so look again once React has written it.
  const later = useCallback(() => {
    check();
    setTimeout(check, 0);
  }, [check]);
  /** Spread on the <form>. */
  const bind = { ref: attach, onSubmit, onInput: later, onChange: later };
  /** Empty the form after a save, then lock Save again. */
  const reset = useCallback(() => {
    form.current?.reset();
    check();
  }, [check]);
  return { bind, missing, locked: missing.length > 0, check, reset };
}

/** The asterisk after the label of a mandatory field. */
export function Req() {
  return (
    <span className="req" aria-hidden>
      {" "}
      *
    </span>
  );
}

/** Says which mandatory fields are still empty, next to a locked Save button. */
export function Missing({ labels }: { labels: string[] }) {
  if (labels.length === 0) return null;
  return (
    <p className="field-hint mt-0! basis-full" role="status">
      <span className="req" aria-hidden>
        *
      </span>{" "}
      To save, fill: {labels.slice(0, 4).join(", ")}
      {labels.length > 4 ? ` and ${labels.length - 4} more` : ""}.
    </p>
  );
}
