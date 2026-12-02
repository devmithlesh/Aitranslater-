/** Loading placeholder with the same shape as VariantResults. Rendered inside the output card. */
export function ResultsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Translating" className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="skeleton h-8 w-20 rounded-full" />
        ))}
      </div>
      <div className="min-h-[9rem] space-y-3">
        <div className="skeleton h-5 w-11/12 rounded-md" />
        <div className="skeleton h-5 w-3/4 rounded-md" />
        <div className="skeleton h-5 w-1/2 rounded-md" />
      </div>
      <div className="skeleton h-20 rounded-xl" />
    </div>
  );
}
