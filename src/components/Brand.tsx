export const APP_NAME = "Nupitals";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 28" className={className} aria-hidden="true" fill="none" strokeWidth="2.5">
      <circle cx="14" cy="14" r="11" className="stroke-primary" />
      <circle cx="26" cy="14" r="11" className="stroke-blush" />
    </svg>
  );
}

export function Brand() {
  return (
    <span className="inline-flex items-center gap-2">
      <BrandMark className="h-6 w-auto" />
      <span className="font-display text-2xl font-semibold tracking-tight">{APP_NAME}</span>
    </span>
  );
}
