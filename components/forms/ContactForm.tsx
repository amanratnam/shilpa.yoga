"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2 } from "lucide-react";
import {
  contactSchema,
  interestOptions,
  type ContactInput,
  type PlanOptions,
} from "@/lib/validation";
import { countries } from "@/lib/countries";
import { FormField, Input, Textarea, Select } from "@/components/ui/FormField";
import { Button } from "@/components/ui/Button";

export function ContactForm({
  defaultInterest = "online",
  planOptions,
}: {
  defaultInterest?: ContactInput["interest"];
  /** Resolved from live pricing by the server page that renders this form. */
  planOptions: PlanOptions;
}) {
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ContactInput>({
    resolver: zodResolver(contactSchema),
    defaultValues: { interest: defaultInterest, plan: "", country: "India" },
  });

  // eslint-disable-next-line react-hooks/incompatible-library
  const interest = watch("interest");
  const plans = planOptions[interest] ?? [];

  const onSubmit = async (data: ContactInput) => {
    setServerError(null);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setServerError(body?.error ?? "Something went wrong. Please try again.");
        return;
      }
      setSubmitted(true);
    } catch {
      setServerError("Network error. Please check your connection and try again.");
    }
  };

  if (submitted) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-brand border border-brand-green/20 bg-brand-white p-8">
        <CheckCircle2 className="h-8 w-8 text-brand-green" strokeWidth={1.75} />
        <h3 className="text-h3">Thank you, your message is on its way.</h3>
        <p className="text-body text-brand-stone">
          I read every enquiry personally and usually reply within 12–24 hours.
          If it&apos;s urgent, reach me on WhatsApp.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
      {/* Honeypot */}
      <div className="hidden" aria-hidden>
        <label htmlFor="company">Company</label>
        <input id="company" tabIndex={-1} autoComplete="off" {...register("company")} />
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <FormField label="Name" htmlFor="name" required error={errors.name?.message}>
          <Input id="name" autoComplete="name" invalid={!!errors.name} {...register("name")} />
        </FormField>
        <FormField label="Email" htmlFor="email" required error={errors.email?.message}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            invalid={!!errors.email}
            {...register("email")}
          />
        </FormField>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <FormField
          label="Phone / WhatsApp"
          htmlFor="phone"
          error={errors.phone?.message}
        >
          <Input
            id="phone"
            type="tel"
            autoComplete="tel"
            invalid={!!errors.phone}
            {...register("phone")}
          />
        </FormField>
        <FormField label="Country" htmlFor="country" required error={errors.country?.message}>
          <Select id="country" invalid={!!errors.country} {...register("country")}>
            {countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </FormField>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <FormField
          label="Course you're interested in"
          htmlFor="interest"
          required
          error={errors.interest?.message}
        >
          <Select
            id="interest"
            invalid={!!errors.interest}
            {...register("interest", {
              onChange: () => setValue("plan", ""),
            })}
          >
            {interestOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </FormField>

        {plans.length > 0 ? (
          <FormField label="Category" htmlFor="plan">
            <Select id="plan" {...register("plan")}>
              <option value="">No preference yet</option>
              {plans.map((p) => (
                <option key={p.value} value={p.label}>
                  {p.label}
                </option>
              ))}
            </Select>
          </FormField>
        ) : (
          <div className="hidden sm:block" aria-hidden />
        )}
      </div>

      <FormField
        label="Notes / remarks"
        htmlFor="message"
        error={errors.message?.message}
      >
        <Textarea
          id="message"
          rows={6}
          // The prompt is long; a smaller placeholder lets all of it show on
          // a phone without scrolling inside the box.
          className="placeholder:text-small placeholder:leading-relaxed"
          placeholder="Please mention if you have any injuries I need to know. What is your experience with yoga, or any fitness regime like gym, running, pilates, dance, etc. What is your goal by doing yoga? All this helps me give the best teaching experience to you."
          invalid={!!errors.message}
          {...register("message")}
        />
      </FormField>

      {serverError ? (
        <p className="text-small font-medium text-brand-ink">{serverError}</p>
      ) : null}

      <div>
        <Button type="submit" disabled={isSubmitting} className="min-h-14 rounded-full text-[0.9375rem] font-bold normal-case tracking-normal">
          {isSubmitting ? "Sending…" : "Send message"}
        </Button>
      </div>
    </form>
  );
}
