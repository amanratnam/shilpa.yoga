import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarCheck, Check, MessageCircle, Sparkles } from "lucide-react";
import { OFFER_PLANS, campaigns, campaignEnded, getCampaign } from "@/content/campaigns";
import { images } from "@/content/images";
import { buildOnlineVinyasaContent } from "@/content/classes";
import { getPricingConfig } from "@/lib/pricing/store";
import { formatINR } from "@/lib/pricing/config";
import { Logo } from "@/components/layout/Logo";
import { FestiveCanvas } from "@/components/offer/FestiveCanvas";
import { HeroMotif } from "@/components/offer/Motifs";
import { OfferForm } from "@/components/offer/OfferForm";
import { LiquidGlass } from "@/components/offer/LiquidGlass";
import { Countdown } from "@/components/offer/Countdown";
import { StickyClaim } from "@/components/offer/StickyClaim";
import { FeatureSplit } from "@/components/sections/FeatureSplit";
import { FeatureGrid } from "@/components/sections/FeatureGrid";
import { FAQ } from "@/components/sections/FAQ";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { JourneyStage } from "@/components/journey/JourneyStage";
import { StageZone } from "@/components/journey/StageZone";
import { TornEdge } from "@/components/journey/TornEdge";
import { cn } from "@/lib/utils";

export const dynamicParams = false;

export function generateStaticParams() {
  return campaigns.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const c = getCampaign((await params).slug);
  if (!c) return {};
  const festival = c.festival.charAt(0).toUpperCase() + c.festival.slice(1);
  const pageTitle = `${festival} offer: free extra online yoga classes`;
  // The share card: a campaign's own title and artwork when it has them.
  const shareTitle = c.share?.title ?? pageTitle;
  const shareImage = c.share?.image ?? {
    src: images.ogDefault.src,
    width: images.ogDefault.width,
    height: images.ogDefault.height,
    alt: images.ogDefault.alt,
  };
  return {
    title: c.share ? { absolute: c.share.title } : pageTitle,
    description: c.metaDescription,
    alternates: { canonical: `/offer/${c.slug}` },
    openGraph: {
      type: "website",
      url: `/offer/${c.slug}`,
      siteName: "Shilpa Yoga Space",
      title: shareTitle,
      description: c.metaDescription,
      images: [{ url: shareImage.src, width: shareImage.width, height: shareImage.height, alt: shareImage.alt, type: "image/jpeg" }],
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description: c.metaDescription,
      images: [shareImage.src],
    },
  };
}

function endDateLabel(endsOn: string) {
  return new Date(`${endsOn}T12:00:00+05:30`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

/** Splits the headline so the campaign's highlight words are set in gold. */
function Headline({ text, highlight }: { text: string; highlight: string }) {
  const i = text.indexOf(highlight);
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <span className="font-extralight text-brand-gold">{highlight}</span>
      {text.slice(i + highlight.length)}
    </>
  );
}

const STEPS = [
  { Icon: Sparkles, title: "Claim your offer", body: "Leave your name and WhatsApp number. It takes under a minute." },
  { Icon: MessageCircle, title: "Pick your batch", body: "We message you within a day to match you to a time that suits you." },
  { Icon: CalendarCheck, title: "Start practising", body: "Join your first live class and settle into a steady weekly rhythm." },
];

export default async function OfferPage({ params }: { params: Promise<{ slug: string }> }) {
  const c = getCampaign((await params).slug);
  if (!c) notFound();

  // The online classes page's own copy, so the offer always describes the
  // classes exactly as the main site does.
  const online = buildOnlineVinyasaContent(await getPricingConfig());
  const ended = campaignEnded(c);
  const endLabel = endDateLabel(c.endsOn);

  const plans = OFFER_PLANS.map((p, i) => {
    const total = p.classes + p.free;
    return {
      ...p,
      total,
      perClass: Math.round(p.price / total),
      perPaidClass: Math.round(p.price / p.classes),
      featured: i === 1,
    };
  });
  const lowestPerClass = Math.min(...plans.map((p) => p.perClass));

  return (
    <main className="relative flex-1 overflow-x-clip bg-brand-green text-brand-ink">
      <JourneyStage opening="offer">
      {/* ---- Header: the logo is the only way back to the main site ---- */}
      <header className="absolute inset-x-0 top-0 z-30">
        <div className="container-content flex h-16 items-center md:h-20">
          <Logo tone="dark" />
        </div>
      </header>

      {/* ---- Hero: brand green, with the festival in the atmosphere ---- */}
      <StageZone
        flow="offer"
        id="offer-hero"
        className="relative isolate overflow-hidden text-brand-cream on-dark"
      >
        <div aria-hidden className="absolute inset-0 -z-20 bg-[linear-gradient(180deg,rgba(18,36,26,0.78),rgba(18,36,26,0.3)_46%,rgba(18,36,26,0.55))] lg:bg-[linear-gradient(90deg,rgba(18,36,26,0.86),rgba(18,36,26,0.35)_42%,rgba(18,36,26,0.4))]" />
        <FestiveCanvas
          effect={c.effect}
          colors={c.particles}
          className="pointer-events-none absolute inset-0 -z-10 h-full w-full"
        />
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <HeroMotif campaign={c} />
        </div>

        <div
          className={cn(
            "container-content grid gap-6 pb-24 lg:min-h-svh lg:grid-cols-[1.1fr_10rem_27rem] xl:grid-cols-[1.15fr_15rem_29rem] lg:items-center lg:gap-6 lg:pb-28",
            // String lights hang below the header on these pages; give them room.
            c.effect === "snow" || c.effect === "festive" ? "pt-36 md:pt-40" : "pt-24 md:pt-32",
          )}
        >
          <div>
            <p className="eyebrow animate-fade-rise">
              {c.greeting} · Live online group yoga
            </p>
            <h1 className="mt-4 animate-[j-slam_0.46s_cubic-bezier(0.17,1.7,0.4,1)_both] text-[clamp(2.75rem,5.6vw,5rem)] font-black lowercase leading-[0.92] tracking-[-0.035em]">
              <Headline text={c.headline} highlight={c.highlight} />
            </h1>
            <p className="mt-5 max-w-xl animate-fade-rise text-body text-brand-cream/80 [animation-delay:0.16s]">
              {c.intro}
            </p>

            <div className="mt-8 flex animate-fade-rise flex-col gap-3 [animation-delay:0.24s]">
              <p className="text-small text-brand-cream/75">
                {ended ? (
                  "This offer has ended. Leave your details to hear about the next one."
                ) : (
                  <>
                    Free extra classes on every monthly plan, from{" "}
                    <span className="font-semibold text-brand-gold">{formatINR(lowestPerClass)} a class</span>.
                    Offer ends in
                  </>
                )}
              </p>
              {ended ? null : <Countdown endsOn={c.endsOn} label={`Ends ${endLabel}`} />}
            </div>
          </div>

          {/* On phones the words and the form part to let her be seen. */}
          <div aria-hidden className="h-[42svh] motion-reduce:hidden lg:hidden" />

          {/* ---- The form, on liquid glass over the festive scene ---- */}
          <div id="claim" className="scroll-mt-6 lg:col-start-3 animate-fade-rise [animation-delay:0.2s]">
            <LiquidGlass className="p-5 sm:p-7">
              <h2 className="text-h4 font-semibold">
                {ended ? "Get the next offer first" : `Claim your ${c.festival} offer`}
              </h2>
              <p className="mt-1 text-small text-brand-cream/70">
                {ended
                  ? "We'll tell you when the next festive batch opens."
                  : `Live online group classes with free extra classes. Valid until ${endLabel}.`}
              </p>
              <div className="mt-5">
                <OfferForm
                  campaign={c.slug}
                  campaignName={c.festival}
                  ended={ended}
                  plans={[
                    ...plans.map((p) => ({ value: String(p.classes), label: `${p.classes} + ${p.free} free` })),
                    { value: "unsure", label: "Not sure yet" },
                  ]}
                />
              </div>
            </LiquidGlass>
          </div>
        </div>
      </StageZone>

      {/* ---- The offer ---- */}
      <Section tone="light" torn={0}>
        <SectionHeading
          eyebrow="The festive offer"
          title="Extra classes, *on us*"
          onLight
          intro="Live online group classes only. Every monthly plan comes with free classes added, so each class costs you less."
        />
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {plans.map((p, i) => (
            <Reveal key={p.classes} delay={i * 0.08} className="h-full">
              <div
                className={cn(
                  "flex h-full flex-col rounded-[1.75rem] bg-brand-white p-7 transition-transform duration-300 ease-brand hover:-translate-y-1",
                  p.featured
                    ? "ring-2 ring-brand-gold shadow-[0_20px_50px_-20px_rgba(31,61,46,0.45)]"
                    : "border border-brand-ink/10",
                )}
              >
                <h3 className="text-h4 font-black">
                  {p.classes} classes <span className="text-brand-green">+ {p.free} free</span>
                </h3>
                <p className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-[2.75rem] font-black leading-none tracking-tighter text-brand-green">
                    {formatINR(p.price)}
                  </span>
                  <span className="text-small text-brand-stone">/ month</span>
                </p>
                <p className="mt-2 text-small text-brand-stone">
                  <span className="font-medium text-brand-ink">{formatINR(p.perClass)} a class</span>{" "}
                  instead of {formatINR(p.perPaidClass)}
                </p>
                <div className="my-5 h-px w-full bg-brand-ink/10" />
                <ul className="flex flex-col gap-2.5 text-small text-brand-ink">
                  {[
                    `${p.total} live classes through the month`,
                    "Small group, with real, personal attention",
                    "Join another batch if you miss a class",
                  ].map((f) => (
                    <li key={f} className="flex items-start gap-2.5">
                      <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand-gold/15">
                        <Check className="h-2.5 w-2.5 text-brand-green" strokeWidth={3} aria-hidden />
                      </span>
                      {f}
                    </li>
                  ))}
                </ul>
                <a
                  href="#claim"
                  className={cn(
                    "mt-6 inline-flex min-h-12 items-center justify-center rounded-full px-5 text-small font-bold transition-colors duration-300",
                    p.featured
                      ? "bg-brand-green text-brand-cream hover:bg-brand-ink"
                      : "border border-brand-green text-brand-green hover:bg-brand-green hover:text-brand-cream",
                  )}
                >
                  {ended ? "Tell me when it's back" : "Claim this plan"}
                </a>
              </div>
            </Reveal>
          ))}
        </div>

        {/* How claiming works */}
        {ended ? null : <ol className="mt-12 grid gap-6 border-t border-brand-ink/10 pt-10 md:grid-cols-3">
          {STEPS.map(({ Icon, title, body }, i) => (
            <Reveal key={title} as="li" delay={i * 0.08} className="flex gap-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-gold text-brand-ink">
                <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden />
              </span>
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="mt-0.5 block text-small text-brand-stone">{body}</span>
                </span>
            </Reveal>
          ))}
        </ol>}
      </Section>

      {/* ---- The classes, as the main site describes them ---- */}
      <FeatureSplit
        eyebrow={online.intro.eyebrow}
        title={online.intro.title}
        image={online.intro.image}
        imageSide="right"
        tone="white"
        torn={2}
        caption={online.intro.caption}
      >
        <div className="flex flex-col gap-5 text-body text-brand-stone">
          {online.intro.paragraphs.map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        </div>
      </FeatureSplit>

      <FeatureGrid
        tone="dark"
        torn={1}
        poses={["warrior", "child", "dancer"]}
        eyebrow={online.whoFor.eyebrow}
        title={online.whoFor.title}
        items={online.whoFor.items}
        columns={3}
      />

      <FeatureGrid
        tone="light"
        torn={0}
        numbered
        poses={["seat", "down", "namaste"]}
        eyebrow={online.expect.eyebrow}
        title={online.expect.title}
        items={online.expect.items}
        columns={3}
      />

      <FAQ
        tone="white"
        torn={2}
        items={[
          ...online.faqs,
          {
            question: "Does this offer include in-person classes?",
            answer: "No. The festive offer is for live online group classes only.",
          },
          {
            question: "When do I pay?",
            answer: ended
              ? "Nothing now. This offer has ended, but leave your details and we'll message you when the next one opens."
              : `Nothing now. After you claim the offer we'll message you on WhatsApp to pick a batch. Offers claimed by ${endLabel} get the festive plan.`,
          },
        ]}
      />

      {/* ---- Last call ---- */}
      <section className="relative bg-brand-green text-brand-cream on-dark">
        <TornEdge seed={3} className="text-brand-green" lip="#C9A961" />
        <div className="container-content flex flex-col items-center gap-6 py-section-sm text-center md:py-section">
          <p className="eyebrow">{c.greeting}</p>
          <h2 className="max-w-3xl text-[clamp(2.4rem,5vw,4.25rem)] font-black leading-[0.95] tracking-[-0.03em]">
            {ended ? "The next offer is coming" : `Your ${c.festival} offer ends ${endLabel}`}
          </h2>
          <a
            href="#claim"
            className="inline-flex min-h-14 items-center rounded-full bg-brand-gold px-8 text-[0.9375rem] font-bold text-brand-ink transition-colors duration-300 hover:bg-brand-cream"
          >
            {ended ? "Leave my details" : "Claim my offer"}
          </a>
          <p className="mt-6 text-[0.75rem] text-brand-cream/70">
            © {new Date().getFullYear()} Shilpa Yoga Space · Live online group classes
          </p>
        </div>
      </section>

      </JourneyStage>

      <StickyClaim
        label={ended ? "Get the next offer" : "Claim my offer"}
        note={ended ? "Notify me" : `Until ${endLabel.replace(/ \d{4}$/, "")}`}
      />
    </main>
  );
}
