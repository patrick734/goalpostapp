import { SITE } from "@/config/site";

/** The Goalpost mark: goalposts (lime) with a ball going over the bar (orange). Drawn on a 64 grid. */
export const POSTS = "M12 8h7v50h-7zM45 8h7v50h-7zM12 30h40v7H12z";
export const BALL = "M32 9a8 6 0 1 1 0 12a8 6 0 1 1 0-12z";
export const LIME = "#A3E635";
export const ORANGE = "#FB923C";

export function LogoMark({ size = 32, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" style={glow ? { filter: "drop-shadow(0 0 10px rgba(163,230,53,0.4))" } : undefined}>
      <path d={POSTS} fill={LIME} />
      <path d={BALL} fill={ORANGE} />
    </svg>
  );
}

/** The brand name as a logo, in lime. */
export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-semibold tracking-tight text-gold ${className}`}>{SITE.brand.name}</span>;
}
