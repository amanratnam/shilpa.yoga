import { cn } from "@/lib/utils";

/**
 * The site's two-voice headline: a heavy line answered by a light gold one.
 * Mark the second voice with asterisks: "Start with a single, *unhurried class*".
 */
export function TwoVoice({ text, onLight = false }: { text: React.ReactNode; onLight?: boolean }) {
  if (typeof text !== "string" || !text.includes("*")) return <>{text}</>;
  return (
    <>
      {text.split("*").map((part, i) =>
        i % 2 ? (
          <span key={i} className={cn("font-extralight", onLight ? "text-brand-gold-deep" : "text-brand-gold")}>
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}
/** The same words without the markers, for metadata and labels. */
export const plain = (text: string) => text.replaceAll("*", "");
