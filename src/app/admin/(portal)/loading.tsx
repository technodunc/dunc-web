// Shown the moment a sidebar link is clicked, while the page's data loads.
// The sidebar stays in place; only this area changes.
export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-7 w-48" />
      <div className="skeleton mt-2.5 h-4 w-80 max-w-full" />
      <div className="card mt-8 divide-y divide-line">
        {[72, 56, 64, 48, 60, 52].map((w, i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-4 sm:px-5">
            <div className="skeleton h-4" style={{ width: `${w}%` }} />
            <span className="flex-1" />
            <div className="skeleton h-4 w-16" />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading</span>
    </div>
  );
}
