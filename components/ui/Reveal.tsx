"use client";

import { motion } from "framer-motion";
import { useReducedMotion } from "@/lib/useMediaQuery";
import { cn } from "@/lib/utils";

/**
 * Content rises into place as it scrolls into view.
 * Plays once, respects prefers-reduced-motion.
 */
export function Reveal({
  children,
  delay = 0,
  className,
  as = "div",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  /** Rendered element; use "li" directly inside a list. */
  as?: "div" | "li";
}) {
  const reduce = useReducedMotion();

  if (reduce) {
    const Tag = as;
    return <Tag className={className}>{children}</Tag>;
  }

  const Moving = as === "li" ? motion.li : motion.div;
  return (
    <Moving
      className={cn(className)}
      initial={{ opacity: 0, y: 56 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1], delay }}
    >
      {children}
    </Moving>
  );
}
