"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatMoney, type Currency, type Money } from "@/lib/pricing/config";
import { cn } from "@/lib/utils";

/** One selectable rung of a plan, e.g. "12 sessions a month". */
export type PlanOption = {
  id: string;
  /** Short text on the selector pill, e.g. "12". */
  pill: string;
  /** Both currencies; the section's toggle decides which is shown. */
  price: Money;
  /** Substituted into any `{sessions}` token in the plan's features. */
  sessions: number;
};

export type Plan = {
  name: string;
  /** Static price. Ignored when `options` is set — the selection drives it. */
  price?: Money;
  cadence?: string;
  description?: string;
  features: string[];
  featured?: boolean;
  cta: { label: string; href: string };
  /** When present, the card renders a selector and the price follows it. */
  options?: PlanOption[];
  /** Label above the selector, e.g. "Sessions per month". */
  optionsLabel?: string;
  /** Small print rendered at the bottom of this card only. */
  footnote?: string;
};

export function PlanCard({ plan, currency }: { plan: Plan; currency: Currency }) {
  const [selectedId, setSelectedId] = useState(plan.options?.[0]?.id);
  const selected = plan.options?.find((o) => o.id === selectedId) ?? plan.options?.[0];

  const money = selected?.price ?? plan.price;
  const price = money ? formatMoney(money, currency) : undefined;
  // Features may reference the chosen tier, e.g. "{sessions} sessions a month".
  const features = plan.features.map((f) =>
    selected ? f.replace(/\{sessions\}/g, String(selected.sessions)) : f,
  );

  return (
    <div
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-[1.75rem] bg-brand-cream p-6 transition-transform duration-300 ease-brand hover:-translate-y-1 sm:p-6",
        plan.featured
          ? "ring-2 ring-brand-gold shadow-[0_20px_50px_-20px_rgba(31,61,46,0.45)]"
          : "border border-brand-ink/10",
      )}
    >
      {/* Reserved strip: keeps the names and prices of cards in a row on the
          same line. Only reserved once cards sit side by side — in a single
          column it would just be dead space above every unbadged card. */}
      <div className={cn(plan.featured ? "mb-3.5 h-5" : "h-0 sm:mb-3.5 sm:h-5")}>
        {plan.featured ? (
          <span className="inline-flex rounded-full bg-brand-gold px-3 py-1 text-[0.625rem] font-medium uppercase tracking-[0.08em] text-brand-ink">
            Most popular
          </span>
        ) : null}
      </div>

      <h3 className="text-h4 font-black leading-tight text-brand-ink">{plan.name}</h3>

      <div className="mt-2.5 flex flex-wrap items-baseline gap-x-1.5">
        <span className="text-[2.75rem] font-black leading-none tracking-tighter text-brand-green">
          {price}
        </span>
        {plan.cadence ? (
          <span className="text-small text-brand-stone">{plan.cadence}</span>
        ) : null}
      </div>

      {plan.description ? (
        <p className="mt-2 text-small text-brand-stone">{plan.description}</p>
      ) : null}

      {plan.options && plan.options.length > 1 ? (
        <fieldset className="mt-5">
          <legend className="mb-2 text-eyebrow uppercase tracking-[0.08em] text-brand-stone">
            {plan.optionsLabel ?? "Sessions per month"}
          </legend>
          <div className="flex flex-wrap gap-2" role="radiogroup">
            {plan.options.map((option) => {
              const active = option.id === selected?.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={`${option.sessions} sessions a month, ${formatMoney(
                    option.price,
                    currency,
                  )}`}
                  onClick={() => setSelectedId(option.id)}
                  className={cn(
                    // min-w/min-h keep every pill a 44px touch target.
                    "min-h-11 min-w-11 flex-1 rounded-full border px-3 py-3 text-small font-medium transition-colors duration-300 ease-brand",
                    active
                      ? "border-brand-green bg-brand-green text-brand-cream"
                      : "border-brand-ink/15 text-brand-ink hover:border-brand-green/50",
                  )}
                >
                  {option.pill}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <div className="my-5 h-px w-full bg-brand-ink/10" />

      <ul className="flex flex-col gap-2.5">
        {features.map((f) => (
          <li
            key={f}
            className="flex items-start gap-2.5 text-body text-brand-ink sm:text-small"
          >
            <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand-gold/15">
              <Check className="h-2.5 w-2.5 text-brand-green" strokeWidth={3} aria-hidden />
            </span>
            {f}
          </li>
        ))}
      </ul>

      {plan.footnote ? (
        <p className="mt-4 text-small italic text-brand-stone">{plan.footnote}</p>
      ) : null}

      <div className="mt-5">
        <Button
          href={plan.cta.href}
          size="sm"
          variant={plan.featured ? "primary" : "secondary"}
          // py-3 holds the 44px touch target the compact size would lose.
          className="w-full rounded-full py-3.5 font-bold"
        >
          {plan.cta.label}
        </Button>
      </div>
    </div>
  );
}
