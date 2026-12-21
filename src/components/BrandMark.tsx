import { cn } from "../lib/utils";

type BrandMarkProps = {
  className?: string;
  showWordmark?: boolean;
  wordmarkClassName?: string;
};

export function BrandMark({
  className,
  showWordmark = false,
  wordmarkClassName,
}: BrandMarkProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="h-8 w-8 shrink-0"
      >
        <rect width="64" height="64" rx="18" className="fill-[#1c241e]" />
        <path
          d="M32 11C32 11 46 24.5 46 37.5C46 45.5081 39.732 52 32 52C24.268 52 18 45.5081 18 37.5C18 32.1 20.9 27.1 24.8 23.1C24.5 26.8 26.4 29.8 29 31.1C28.4 24.1 32 11 32 11Z"
          fill="#e96d34"
        />
        <path
          d="M32 29C32 29 38.5 34.8 38.5 40.5C38.5 44.366 35.5899 47.5 32 47.5C28.4101 47.5 25.5 44.366 25.5 40.5C25.5 36.2 29.4 31.8 32 29Z"
          fill="#fbe6b8"
        />
      </svg>
      {showWordmark ? (
        <span
          className={cn(
            "font-headline text-xl font-bold tracking-tight text-on-surface",
            wordmarkClassName,
          )}
        >
          Ember
        </span>
      ) : null}
    </span>
  );
}
