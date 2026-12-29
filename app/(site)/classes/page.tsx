import type { Metadata } from "next";
import { JourneyStage } from "@/components/journey/JourneyStage";
import { StageRun } from "@/components/journey/StageRun";
import { Pill } from "@/components/journey/Pill";
import { ServiceCards } from "@/components/sections/ServiceCards";
import { CTASection } from "@/components/layout/CTASection";
import { priceLabel, serviceByKey, services } from "@/content/services";
import { getPricingConfig } from "@/lib/pricing/store";

export const metadata: Metadata = {
  title: "Classes",
  description:
    "Practice with Shilpa online from anywhere, or one-to-one in person across Gurgaon and Delhi NCR. Anatomy-based Vinyasa for every level.",
  alternates: { canonical: "/classes" },
};

export default async function ClassesPage() {
  const config = await getPricingConfig();
  const online = serviceByKey.online;
  const personal = serviceByKey.personal;

  return (
    <JourneyStage opening="classes">
      <StageRun
        flow="classes"
        screens={4}
        first
        label="Two ways to practice"
        chapters={[
          {
            big: true,
            tone: "cream",
            eyebrow: "Classes",
            title: "two ways *to practice*",
            text: "The same intelligent, anatomy-led approach, whether you join live online or work with me one-to-one in person.",
            children: (
              <div className="flex flex-wrap gap-3">
                <Pill href={online.href}>Online classes</Pill>
                <Pill href={personal.href} look="line">Personal sessions</Pill>
              </div>
            ),
          },
          {
            tone: "ink",
            eyebrow: online.category,
            title: "live *online*",
            text: (
              <>
                Live, small-group Vinyasa you can join from any timezone. Sequenced around the body, with options for every level and real-time adjustments. Beginners are genuinely welcome.
                <b className="mt-3 block text-brand-green">{priceLabel("online", config)}</b>
              </>
            ),
            children: <Pill href={online.href} look="green">Explore online classes</Pill>,
          },
          {
            tone: "cream",
            eyebrow: personal.category,
            title: "just *you and me*",
            text: (
              <>
                One-to-one practice shaped entirely around you, your goals, your history, any injuries to work around. At home or a quiet studio across Gurgaon and Delhi NCR.
                <b className="mt-3 block text-brand-gold">{priceLabel("personal", config)}</b>
              </>
            ),
            children: <Pill href={personal.href}>Explore personal sessions</Pill>,
          },
        ]}
      />

      <ServiceCards
        services={services}
        priceLabels={{ online: priceLabel("online", config), personal: priceLabel("personal", config) }}
        tone="light"
        torn={0}
        end={false}
        eyebrow="Side by side"
        title="Pick *what fits your week*"
      />

      <CTASection
        torn={1}
        pose="tree"
        eyebrow="Not sure which fits?"
        title="Start with a single, *unhurried class*"
        subtitle="Try a class with no commitment. Tell me a little about your body and goals, and I'll point you to the right place to begin."
        actions={[
          { label: "Book a trial class", href: "/contact" },
          { label: "Ask a question", href: "/contact", variant: "secondary" },
        ]}
      />
    </JourneyStage>
  );
}
