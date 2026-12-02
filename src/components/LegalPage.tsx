type Doc = {
  title: string;
  updated: string;
  intro: string;
  sections: readonly { heading: string; body: readonly string[] }[];
};

// Layout for the privacy and terms pages. The words live in src/lib/legal.ts.
export function LegalPage({ doc }: { doc: Doc }) {
  return (
    <div className="intro px-6 pb-24 pt-32 md:pt-40">
      <article className="mx-auto max-w-3xl">
        <p className="fade text-xs font-bold uppercase tracking-[0.3em] text-stone">
          Legal · {doc.updated}
        </p>
        <h1 className="display mt-3 text-6xl md:text-8xl">
          <span className="line">
            <span>{doc.title}</span>
          </span>
        </h1>
        <p className="fade mt-6 text-lg leading-relaxed" style={{ "--i": 2 } as React.CSSProperties}>
          {doc.intro}
        </p>
        <ol className="fade mt-10" style={{ "--i": 3 } as React.CSSProperties}>
          {doc.sections.map((s, i) => (
            <li key={s.heading} className="border-t border-ink/15 py-7">
              <h2 className="flex gap-4 text-xl font-bold">
                <span className="display text-2xl text-gold tabular-nums">
                  {String(i + 1).padStart(2, "0")}
                </span>
                {s.heading}
              </h2>
              {s.body.length > 1 ? (
                <ul className="mt-3 list-disc space-y-2 pl-14 leading-relaxed text-ink/80">
                  {s.body.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 pl-10 leading-relaxed text-ink/80">{s.body[0]}</p>
              )}
            </li>
          ))}
        </ol>
      </article>
    </div>
  );
}
