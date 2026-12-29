import Image from "next/image";
import { cn } from "@/lib/utils";

/** Stills of the guide on a clear ground; see tools/character/README.md. */
const CUTS = {
  warrior: [569,565], triangle: [476,579], tree: [241,701], dancer: [408,672], seat: [450,617], namaste: [454,615], boat: [536,405], child: [552,198], squat: [325,664], down: [598,363], rest: [701,181], reach: [131,681], stand: [180,688],
} as const;
export type Cut = keyof typeof CUTS;

export function PoseCut({ pose, className, sizes = "(min-width: 768px) 24rem, 60vw", alt = "" }: { pose: Cut; className?: string; sizes?: string; alt?: string }) {
  const [w, h] = CUTS[pose];
  return <Image src={`/images/guide/pose-${pose}.webp`} width={w} height={h} sizes={sizes} alt={alt} draggable={false} className={cn("pose-cut h-auto select-none", className)} />;
}
