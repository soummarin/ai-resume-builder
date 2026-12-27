/** CareerForge mark: an open "C" with an ascending path leaving through its opening. Source SVGs live in public/brand. */
export function LogoMark({
  className = "h-9 w-9",
  mono = false,
}: {
  className?: string;
  mono?: boolean;
}) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true" focusable="false">
      <path
        d="M29.47 8.97 A16 16 0 1 0 39.04 18.53"
        fill="none"
        stroke={mono ? "currentColor" : "var(--primary)"}
        strokeWidth="6"
      />
      <path
        d="M19 29 L37 11"
        fill="none"
        stroke={mono ? "currentColor" : "var(--accent)"}
        strokeWidth="6"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function Logo({
  markClassName,
  className = "",
}: {
  markClassName?: string;
  className?: string;
}) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-2.5 ${className}`}>
      <LogoMark className={markClassName} />
      <span className="text-lg font-semibold tracking-[-0.01em] text-foreground">CareerForge</span>
    </span>
  );
}
