import Link from "next/link";
import { JourneyStage } from "@/components/journey/JourneyStage";
import { StageRun } from "@/components/journey/StageRun";
import { Pill } from "@/components/journey/Pill";
import { Greeting, LocalPrice } from "@/components/journey/Bits";
import { FeatureGrid } from "@/components/sections/FeatureGrid";
import { ServiceCards } from "@/components/sections/ServiceCards";
import { SocialProof } from "@/components/sections/SocialProof";
import { PhilosophyBlock } from "@/components/sections/PhilosophyBlock";
import { WhatsAppIcon } from "@/components/ui/icons";
import { priceLabel, services } from "@/content/services";
import { getPricingConfig } from "@/lib/pricing/store";
import { PRICING_MODES, moneyOf } from "@/lib/pricing/config";
import { testimonials, differentiators } from "@/content/home";
import { siteConfig } from "@/lib/site";

/**
 * The home page is one class, start to finish: she is already sitting when you
 * arrive in the dark, the sun salutation brings up the day, the strong work
 * happens in full light, and it all softens back to lamplight and rest.
 */
export default async function HomePage() {
  const config = await getPricingConfig();
  // The cheapest way to try a class, whichever mode it's in.
  const trialFrom = PRICING_MODES.map((mode) => moneyOf(config.modes[mode].trial, config)).reduce(
    (low, m) => (m.inr < low.inr ? m : low),
  );
  const whatsapp = (
    <Pill href={siteConfig.contact.whatsapp} external look="line" icon={<WhatsAppIcon className="h-5 w-5" />}>WhatsApp me</Pill>
  );

  return (
    <JourneyStage opening="arrive">
      <StageRun
        flow="arrive"
        screens={9.5}
        first
        breathe
        label="Welcome, and a sun salutation"
        chapters={[
          {
            big: true,
            tone: "cream",
            eyebrow: <><Greeting /> · Live yoga with Shilpa</>,
            title: "strong body, *quiet mind*",
            text: (
              <>
                <span className="lg:hidden">Book a certified yoga teacher, live online or one-to-one at home in Gurgaon.</span>
                <span className="hidden lg:inline">Book a certified yoga teacher who builds every class around your body. Join live online from anywhere, or practise one-to-one at home in Gurgaon.</span>
              </>
            ),
            children: (
              <div className="flex flex-wrap gap-3">
                <Pill href="/contact">Book a trial <span className="font-normal opacity-80">from <LocalPrice money={trialFrom} /></span></Pill>
                <span className="hidden sm:inline">{whatsapp}</span>
              </div>
            ),
          },
          {
            tone: "cream",
            title: "vinyasa *flows*",
            text: "One breath, one movement. This is a sun salutation, and it really does bring up the sun.",
          },
          {
            tone: "ink",
            title: "hatha *holds*",
            text: "Stay long enough to feel it work. Steady legs, soft face, even breath.",
          },
        ]}
      />

      <FeatureGrid
        tone="light"
        torn={0}
        numbered
        eyebrow="Why Shilpa Yoga Space"
        title="Not another flow *to follow along to*"
        items={differentiators}
        poses={["triangle", "seat", "stand"]}
      />

      <ServiceCards
        services={services}
        priceLabels={{ online: priceLabel("online", config), personal: priceLabel("personal", config) }}
        tone="dark"
        torn={1}
        eyebrow="What I offer"
        title="Two ways *to practice*"
        intro="However you come to the mat, the foundation is the same, intelligent, anatomy-led yoga taught with real attention."
      />

      <StageRun
        flow="deepen"
        screens={5.5}
        label="Alignment, strength and rest"
        chapters={[
          {
            tone: "ink",
            title: "iyengar *aligns*",
            text: "See how a pose is stacked, joint by joint. A block brings the floor up to meet you.",
          },
          {
            tone: "ink",
            title: "ashtanga *builds heat*",
            text: "Strong, steady and repeatable. Your centre does the lifting.",
          },
          {
            tone: "cream",
            title: "then you *soften*",
            text: "Folding in, slowing down. The quiet half of the practice is where it settles.",
          },
        ]}
      />

      <SocialProof testimonials={testimonials} />

      <PhilosophyBlock />

      <StageRun
        flow="rest"
        screens={3}
        hud={false}
        label="Rest, and begin"
        chapters={[
          { align: "center", tone: "cream", title: "and *rest*", text: "Savasana. Nothing left to do." },
          {
            align: "center",
            tone: "cream",
            eyebrow: "Begin where you are",
            title: "start with one *unhurried class*",
            text: "Try a trial class, or message me directly, there's no wrong place to begin.",
            children: (
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Pill href="/contact">Book a trial class</Pill>
                {whatsapp}
                <Link href="/classes" className="inline-flex min-h-11 items-center px-3 text-small font-semibold underline decoration-brand-gold underline-offset-4">Explore classes</Link>
              </div>
            ),
          },
        ]}
      />
    </JourneyStage>
  );
}
