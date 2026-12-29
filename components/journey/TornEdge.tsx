import { cn } from "@/lib/utils";

/** Deterministic, so the server and browser draw the same tear. */
function tear(seed: number, base: number, rough: number) {
  let s = seed, d = `M0 60 L0 ${base}`;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let x = 14; x < 1440; x += 10 + r() * 26) d += ` L${x.toFixed(0)} ${(base + (r() - 0.5) * rough + Math.sin(x / 150 + seed) * 6).toFixed(1)}`;
  return `${d} L1440 ${base} L1440 60 Z`;
}
const LAYERS = [1, 2, 3, 4].map((n) => [tear(n * 971, 26, 17), tear(n * 1543, 37, 13)] as const);

/** A torn-paper lip along the top of a panel as it slides over the stage. */
export function TornEdge({ className, seed = 0, lip = "#F7F4ED" }: { className?: string; seed?: number; lip?: string }) {
  const [under, over] = LAYERS[seed % LAYERS.length];
  return (
    <svg aria-hidden viewBox="0 0 1440 60" preserveAspectRatio="none" className={cn("pointer-events-none absolute inset-x-0 bottom-[calc(100%-1px)] h-8 w-full md:h-12", className)}>
      <path d={under} fill={lip} fillOpacity="0.55" />
      <path d={over} fill="currentColor" />
    </svg>
  );
}
