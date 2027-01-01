"use client";

import { useEffect, useRef, useState } from "react";
import { useForm, type FieldPath } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, ChevronDown, House, Loader2, MonitorPlay, Send, Sparkles } from "lucide-react";
import { contactSchema, type ContactInput, type PlanOptions } from "@/lib/validation";
import { countries } from "@/lib/countries";
import { siteConfig } from "@/lib/site";
import { WhatsAppIcon } from "@/components/ui/icons";
import { TwoVoice } from "@/components/journey/Title";
import { chime, primeAudio } from "@/components/home/chime";
import { cn } from "@/lib/utils";

/** The board's size in CSS pixels; the stage scales it to the linen. */
const W = 640, H = 732;
type Step = 0 | 1 | 2 | 3 | 4;
const FIELDS: FieldPath<ContactInput>[][] = [["name"], ["email", "phone", "country"], ["interest", "plan"], ["message"]];
/** Which beat of the flow she holds for each class. */
const SHOWS = { online: 2, personal: 3, other: 4 } as const;
const CHOICES = [
  { value: "online", title: "Online classes", body: "Live small groups, from anywhere", Icon: MonitorPlay },
  { value: "personal", title: "Personal sessions", body: "One-to-one, at home in Gurgaon", Icon: House },
  { value: "other", title: "Something else", body: "Pre/post-natal, corporate, a question", Icon: Sparkles },
] as const;

const field = "w-full rounded-2xl border-2 border-brand-green/20 bg-brand-white px-5 py-3.5 text-[1.125rem] font-medium text-brand-ink outline-none transition-colors placeholder:font-normal placeholder:text-brand-stone/70 focus:border-brand-green lg:text-[1.375rem]";
const labelCls = "mb-1.5 block text-small font-bold text-brand-green lg:text-[1.125rem]";

/** Marks a question that needs an answer; the rest can be left blank. */
const Req = () => <span aria-hidden className="text-[#a3341f]"> *</span>;

/** The fields drop the native arrow, so draw one: it has to look like a menu. */
function Select({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <span className="relative block">
      <select className={cn(field, "appearance-none truncate pr-12", className)} {...props} />
      <ChevronDown aria-hidden className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brand-green" strokeWidth={2.25} />
    </span>
  );
}

/**
 * The enquiry, held as a conversation. Each answer moves the class on: she
 * greets you, sits, demonstrates whichever practice you choose, and bows when
 * it is sent, while the morning comes up behind. The form itself is written on
 * a linen board standing on the deck, tracked in 3D; on phones, and wherever
 * the 3D is not running, it is an ordinary card.
 */
export function BoardForm({ planOptions }: { planOptions: PlanOptions }) {
  const section = useRef<HTMLElement>(null), board = useRef<HTMLDivElement>(null), run = useRef<{ beat?: number } | null>(null), heading = useRef<HTMLParagraphElement>(null);
  const [step, setStep] = useState<Step>(0);
  const [flat, setFlat] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, trigger, watch, setValue, getValues, formState: { errors, isSubmitting } } = useForm<ContactInput>({
    resolver: zodResolver(contactSchema), defaultValues: { name: "", email: "", interest: "online", plan: "", country: "India" },
  });
  // eslint-disable-next-line react-hooks/incompatible-library
  const interest = watch("interest"), first = (watch("name") ?? "").trim().split(/\s+/)[0] ?? "";

  useEffect(() => {
    const el = section.current, b = board.current;
    if (!el || !b || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let off = () => {}, gone = false;
    void import("@/components/journey/engine/director").then(({ director }) => {
      if (gone) return;
      const r = { el, flow: "contact" as const, beat: 0, onCue: () => {}, board: { el: b, w: W, h: H, onFlat: setFlat } };
      run.current = r; off = director.add(r);
    });
    return () => { gone = true; off(); };
  }, []);
  useEffect(() => { if (run.current) run.current.beat = step === 2 ? SHOWS[interest] : step === 3 ? 5 : step === 4 ? 6 : step; }, [step, interest]);

  const mark = (pitch: number) => { primeAudio(); chime({ pitch, volume: 0.03 }); void import("@/components/journey/engine/director").then((m) => m.director.chime()); };
  const go = (s: Step) => { setStep(s); setError(null); requestAnimationFrame(() => (board.current?.querySelector<HTMLElement>("[data-first]") ?? heading.current)?.focus({ preventScroll: true })); };
  const next = async () => { if (await trigger(FIELDS[step])) { mark(174 + step * 22); go((step + 1) as Step); } };
  const send = handleSubmit(async (data) => {
    setError(null);
    try {
      const res = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      if (!res.ok) { const b = (await res.json().catch(() => null)) as { error?: string } | null; setError(b?.error ?? "Something went wrong. Please try again."); return; }
      mark(262); go(4);
    } catch { setError("Network error. Please check your connection and try again."); }
  }, (bad) => { const s = FIELDS.findIndex((f) => f.some((k) => bad[k as keyof typeof bad])); if (s >= 0) go(s as Step); });

  const err = (k: keyof ContactInput) => errors[k]?.message ? <p id={`${k}-err`} role="alert" className="mt-1.5 text-small font-semibold text-[#a3341f] lg:text-[1.0625rem]">{errors[k]?.message}</p> : null;
  const aria = (k: keyof ContactInput) => ({ "aria-invalid": !!errors[k] || undefined, "aria-describedby": errors[k] ? `${k}-err` : undefined });
  const title = [
    <TwoVoice key="0" onLight text="book a class *or ask a question*" />,
    <TwoVoice key="1" onLight text={`namaste${first ? ` ${first}` : ""}, *how do I reach you?*`} />,
    <TwoVoice key="2" onLight text="what shall we *practise?*" />,
    <TwoVoice key="3" onLight text="tell me about *your body*" />,
    <TwoVoice key="4" onLight text={`thank you${first ? ` ${first}` : ""}, *see you on the mat*`} />,
  ][step];
  const plans = planOptions[interest] ?? [];

  return (
    <section ref={section} id="form" aria-label="Write to Shilpa" className="relative h-svh min-h-[44rem] overflow-hidden motion-reduce:h-auto lg:min-h-[36rem]">
      <div ref={board} style={flat ? undefined : { width: W, height: H }}
        className={cn(flat ? "absolute inset-x-3 bottom-9 mx-auto max-w-xl rounded-[2rem] bg-brand-cream/95 p-5 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)] backdrop-blur sm:p-7 motion-reduce:relative motion-reduce:inset-auto motion-reduce:my-28" : "absolute left-0 top-0 origin-top-left p-11 [backface-visibility:hidden]", "text-brand-ink")}>
        <form onSubmit={(e) => { e.preventDefault(); if (step < 3) void next(); else if (step === 3) void send(); }} noValidate className="flex h-full flex-col">
          <div className="hidden" aria-hidden><label htmlFor="company">Company</label><input id="company" tabIndex={-1} autoComplete="off" {...register("company")} /></div>

          {/* A lamp is lit for every answer. */}
          <div className="mb-3 flex items-center gap-2 lg:mb-5" role="img" aria-label={step < 4 ? `Question ${step + 1} of 4` : "Sent"}>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={cn("grid h-7 w-7 place-items-center rounded-full transition-all duration-700 lg:h-9 lg:w-9", i < step ? "bg-brand-gold shadow-[0_0_18px_rgba(233,170,70,0.85)]" : i === step ? "bg-brand-gold/40 ring-2 ring-brand-gold" : "bg-brand-green/10")}>
                <span className={cn("h-3 w-2 rounded-[50%_50%_50%_50%/65%_65%_35%_35%] transition-colors duration-700", i < step ? "bg-[#fff3d0]" : i === step ? "bg-brand-gold" : "bg-brand-green/20")} />
              </span>
            ))}
            <span className="ml-auto text-small font-semibold text-brand-stone lg:text-[1.0625rem]">{step < 4 ? "Replies in 12–24 hours" : "Sent"}</span>
          </div>

          <div key={step} className="j-turn flex flex-1 flex-col">
            {step === 0 ? <h1 className="text-[clamp(1.9rem,8.5vw,2.6rem)] font-black lowercase leading-[0.92] tracking-[-0.035em] lg:text-[4.1rem]">{title}</h1>
              : <p ref={heading} tabIndex={-1} className="text-[clamp(1.7rem,7.5vw,2.4rem)] font-black lowercase leading-[0.95] tracking-[-0.035em] outline-none lg:text-[3.4rem]">{title}</p>}

            <div className="mt-4 flex-1 lg:mt-7">
              {step === 0 ? (
                <>
                  <label htmlFor="name" className={labelCls}>First, what should I call you?<Req /></label>
                  <input id="name" data-first autoComplete="name" placeholder="Your name" aria-required className={field} {...aria("name")} {...register("name")} />{err("name")}
                  <p className="mt-4 hidden text-[1.1875rem] leading-snug text-brand-stone lg:block">Four short questions, and I&apos;ll point you to the right class. I read every message myself.</p>
                </>
              ) : null}

              {step === 1 ? (
                <div className="grid gap-3.5 lg:gap-5">
                  <div><label htmlFor="email" className={labelCls}>Email<Req /></label><input id="email" data-first type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" aria-required className={field} {...aria("email")} {...register("email")} />{err("email")}</div>
                  <div className="grid grid-cols-2 gap-3 lg:gap-4">
                    <div><label htmlFor="phone" className={labelCls}>WhatsApp</label><input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91" className={field} {...aria("phone")} {...register("phone")} />{err("phone")}</div>
                    <div><label htmlFor="country" className={labelCls}>Country<Req /></label><Select id="country" autoComplete="country-name" aria-required {...aria("country")} {...register("country")}>{countries.map((c) => <option key={c}>{c}</option>)}</Select>{err("country")}</div>
                  </div>
                </div>
              ) : null}

              {step === 2 ? (
                <fieldset>
                  <legend className="sr-only">Choose a practice</legend>
                  <div className={cn("grid", flat ? "gap-2" : "gap-3")}>
                    {CHOICES.map(({ value, title: t, body, Icon }, i) => {
                      const on = interest === value;
                      return (
                        <label key={value} className={cn("flex cursor-pointer items-center gap-4 rounded-2xl border-2 transition-all duration-300 focus-within:ring-4 focus-within:ring-brand-gold/60", flat ? "p-2" : "p-4", on ? "border-brand-green bg-brand-green text-brand-cream" : "border-brand-green/15 bg-brand-white hover:border-brand-green/50")}>
                          <input type="radio" value={value} data-first={i === 0 ? "" : undefined} className="sr-only" {...register("interest", { onChange: () => setValue("plan", "") })} />
                          <span className={cn("grid shrink-0 place-items-center rounded-full", flat ? "h-9 w-9" : "h-14 w-14", on ? "bg-brand-gold text-brand-ink" : "bg-brand-green/10 text-brand-green")}><Icon className="h-5 w-5 lg:h-7 lg:w-7" strokeWidth={2} aria-hidden /></span>
                          <span><span className="block text-[1.0625rem] font-black leading-tight lg:text-[1.5rem]">{t}</span><span className={cn("text-small lg:text-[1.0625rem]", flat && "hidden", on ? "text-brand-cream/80" : "text-brand-stone")}>{body}</span></span>
                        </label>
                      );
                    })}
                  </div>
                  {plans.length ? (
                    <div className="mt-2.5 lg:mt-4"><label htmlFor="plan" className={cn(labelCls, flat && "sr-only")}>Any package in mind?</label><Select id="plan" className={cn(flat && "py-2.5")} {...register("plan")}><option value="">{flat ? "Any package in mind?" : "No preference yet"}</option>{plans.map((p) => <option key={p.value} value={p.label}>{p.label}</option>)}</Select></div>
                  ) : null}
                </fieldset>
              ) : null}

              {step === 3 ? (
                <>
                  <label htmlFor="message" className={labelCls}>Injuries, experience, what you&apos;d love from yoga</label>
                  <textarea id="message" data-first rows={5} placeholder="A stiff lower back, a little gym, and I'd like to sleep better…" className={cn(field, "h-24 resize-none leading-snug lg:h-64")} {...aria("message")} {...register("message")} />{err("message")}
                  {error ? <p role="alert" className="mt-2 text-small font-semibold text-[#a3341f] lg:text-[1.0625rem]">{error}</p> : null}
                </>
              ) : null}

              {step === 4 ? (
                <div className="text-body leading-snug text-brand-stone lg:text-[1.375rem]" role="status">
                  <p>Your message is with me. I&apos;ll reply to <b className="text-brand-ink">{getValues("email")}</b> within 12–24 hours.</p>
                  <a href={siteConfig.contact.whatsapp} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex min-h-12 items-center gap-3 rounded-full bg-brand-green px-6 font-bold text-brand-cream"><WhatsAppIcon className="h-5 w-5" /> In a hurry? WhatsApp me</a>
                </div>
              ) : null}
            </div>

            {step < 4 ? (
              <div className="mt-4 flex items-center gap-3 lg:mt-6">
                {step > 0 ? <button type="button" onClick={() => go((step - 1) as Step)} aria-label="Back" className="grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 border-brand-green/25 text-brand-green transition-colors hover:border-brand-green lg:h-16 lg:w-16"><ArrowLeft className="h-5 w-5 lg:h-7 lg:w-7" strokeWidth={2.25} /></button> : null}
                <button type="submit" disabled={isSubmitting} className="j-pill group flex min-h-12 flex-1 items-center justify-center gap-3 rounded-full bg-brand-green px-6 text-base font-bold text-brand-cream transition-colors hover:bg-[#2b5a43] disabled:opacity-70 lg:min-h-16 lg:text-[1.375rem]">
                  {step === 3 ? (isSubmitting ? "Sending…" : "Send it to Shilpa") : step === 2 ? "Yes, that one" : "Continue"}
                  {isSubmitting ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : step === 3 ? <Send className="h-5 w-5 lg:h-6 lg:w-6" aria-hidden /> : <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1 lg:h-6 lg:w-6" strokeWidth={2.5} aria-hidden />}
                </button>
              </div>
            ) : null}
          </div>
        </form>
      </div>
    </section>
  );
}
