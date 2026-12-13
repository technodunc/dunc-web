"use client";

import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useCallback, useId, useRef, useState } from "react";

export type Step = {
  title: string;
  hint?: string;
  /** The names of the inputs in this step. An error on one of them opens the step. */
  names: string[];
  body: React.ReactNode;
};

/**
 * A long form shown one part at a time. Every part stays in the page, so the
 * form sends all of its fields and nothing typed is lost when the user moves
 * between steps. Any step can be opened from the timeline.
 */
export function Stepper({
  steps,
  errors,
  submit,
  extra,
  saveAnywhere = false,
}: {
  steps: Step[];
  errors?: Record<string, string>;
  /** The submit button. It replaces "Next" on the last step. */
  submit: React.ReactNode;
  /** Extra buttons beside the submit button. */
  extra?: React.ReactNode;
  /** Show the submit button on every step. For a form that edits a saved record. */
  saveAnywhere?: boolean;
}) {
  const id = useId();
  const [active, setActive] = useState(0);
  const [reached, setReached] = useState(0);
  const failed = (s: Step) => s.names.some((n) => errors?.[n]);

  // Which steps still have an empty mandatory field. A step gets its tick only when it has none.
  const root = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState<boolean[]>([]);
  const check = useCallback(() => {
    const panels = root.current?.querySelectorAll<HTMLElement>(
      ":scope > .step-panel",
    );
    if (!panels) return;
    const next = [...panels].map((p) =>
      [
        ...p.querySelectorAll<HTMLInputElement>("[required], [data-required]"),
      ].some((el) =>
        el.type === "file" ? !el.files?.length : !el.value.trim(),
      ),
    );
    setOpen((prev) =>
      prev.length === next.length && prev.every((v, i) => v === next[i])
        ? prev
        : next,
    );
  }, []);
  // Fields that React fills by itself change after the event ends: look again then.
  const later = useCallback(() => {
    check();
    setTimeout(check, 0);
  }, [check]);
  const attach = useCallback(
    (el: HTMLDivElement | null) => {
      root.current = el;
      if (el) check();
    },
    [check],
  );

  // When the server sends errors, open the first step that has one.
  const [seen, setSeen] = useState(errors);
  if (errors !== seen) {
    setSeen(errors);
    const first = steps.findIndex(failed);
    if (first >= 0) setActive(first);
  }

  const go = (i: number) => {
    const next = Math.min(Math.max(i, 0), steps.length - 1);
    setActive(next);
    setReached((r) => Math.max(r, next));
  };
  const last = active === steps.length - 1;

  return (
    <div
      ref={attach}
      onInput={later}
      onChange={later}
      onKeyDown={(e) => {
        // Enter in a text field moves on; it must not send a half-filled form.
        const el = e.target as HTMLElement;
        if (
          e.key === "Enter" &&
          !last &&
          !saveAnywhere &&
          el.tagName === "INPUT" &&
          (el as HTMLInputElement).type !== "submit"
        ) {
          e.preventDefault();
          go(active + 1);
        }
      }}
    >
      <ol className="steps" aria-label="Steps of this form">
        {steps.map((s, i) => {
          const state = failed(s)
            ? "error"
            : i === active
              ? "current"
              : i <= reached && !open[i]
                ? "done"
                : "todo";
          return (
            <li key={s.title} className="steps-item" data-state={state}>
              <button
                type="button"
                className="steps-btn"
                onClick={() => go(i)}
                aria-current={i === active ? "step" : undefined}
                aria-controls={`${id}-${i}`}
              >
                <span className="steps-dot" aria-hidden>
                  {state === "done" ? (
                    <Check size={13} strokeWidth={2.5} />
                  ) : (
                    i + 1
                  )}
                </span>
                <span className="steps-title">
                  <span className="sr-only">Step {i + 1}: </span>
                  {s.title}
                  {state === "error" && (
                    <span className="sr-only"> (has an error)</span>
                  )}
                  {open[i] && (
                    <span className="req" title="A mandatory field is empty">
                      {" "}
                      *
                      <span className="sr-only">
                        {" "}
                        a mandatory field is empty
                      </span>
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {steps.map((s, i) => (
        <div
          key={s.title}
          id={`${id}-${i}`}
          role="group"
          aria-label={s.title}
          hidden={i !== active}
          className="step-panel"
        >
          <p className="mb-3 text-[13px] text-muted">
            <span className="font-medium text-fg">
              Step {i + 1} of {steps.length}: {s.title}
            </span>
            {s.hint && <> · {s.hint}</>}
          </p>
          {s.body}
        </div>
      ))}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {active > 0 && (
          <button type="button" className="btn" onClick={() => go(active - 1)}>
            <ArrowLeft size={15} aria-hidden />
            Back
          </button>
        )}
        {!last && (
          <button
            type="button"
            className={saveAnywhere ? "btn" : "btn btn-primary"}
            onClick={() => go(active + 1)}
          >
            Next: {steps[active + 1].title}
            <ArrowRight size={15} aria-hidden />
          </button>
        )}
        {(last || saveAnywhere) && submit}
        {extra}
      </div>
    </div>
  );
}

/** A group of fields under a sub-heading, for forms short enough to show whole. */
export function FormSection({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="form-section">
      <h3 id={id} className="form-section-title">
        {title}
      </h3>
      {hint && <p className="form-section-hint">{hint}</p>}
      <div className="mt-3">{children}</div>
    </div>
  );
}
