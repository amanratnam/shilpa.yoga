import type { PageHeroAction } from "@/components/sections/PageHero";
import { JourneyStage } from "@/components/journey/JourneyStage";
import { StageRun, type Chapter } from "@/components/journey/StageRun";
import { Pill } from "@/components/journey/Pill";
import { plain } from "@/components/journey/Title";
import { FeatureSplit } from "@/components/sections/FeatureSplit";
import { FeatureGrid, type Feature } from "@/components/sections/FeatureGrid";
import { PricingTable, type Plan } from "@/components/sections/PricingTable";
import { FAQ } from "@/components/sections/FAQ";
import { EnquirySection } from "@/components/sections/EnquirySection";
import type { AccordionItem } from "@/components/ui/Accordion";
import type { SiteImage } from "@/content/images";
import type { ContactInput, PlanOptions } from "@/lib/validation";

export type ServicePageContent = {
  hero: {
    eyebrow: string;
    title: string;
    subtitle: string;
    image?: SiteImage;
    actions?: PageHeroAction[];
  };
  intro: {
    eyebrow: string;
    title: string;
    paragraphs: string[];
    image: SiteImage;
    imageSide?: "left" | "right";
    caption?: string;
  };
  whoFor: { eyebrow: string; title: string; intro?: string; items: Feature[] };
  expect: { eyebrow: string; title: string; intro?: string; items: Feature[] };
  pricing: {
    eyebrow?: string;
    title?: string;
    intro?: string;
    plans: Plan[];
    note?: string;
  };
  faqs: AccordionItem[];
  enquiry: {
    eyebrow?: string;
    title: string;
    subtitle?: string;
    interest: ContactInput["interest"];
  };
};

export function ServicePage({
  content,
  planOptions,
}: {
  content: ServicePageContent;
  /** Enquiry dropdown options, resolved from live pricing by the page. */
  planOptions: PlanOptions;
}) {
  const online = content.enquiry.interest === "online";
  const [first, ...rest] = content.hero.actions ?? [];
  return (
    <JourneyStage opening={online ? "online" : "personal"}>
      {/* "What to expect" is not described, it is shown: each step of a real
          class plays out on the stage as it scrolls. */}
      <StageRun
        flow={online ? "online" : "personal"}
        screens={5.5}
        first
        label={plain(content.expect.title)}
        chapters={[
          {
            big: false,
            tone: "cream",
            eyebrow: content.hero.eyebrow,
            title: content.hero.title,
            text: content.hero.subtitle,
            children: (
              <div className="flex flex-wrap gap-3">
                {first ? <Pill href={first.href} external={first.external}>{first.label}</Pill> : null}
                {rest.map((a) => <Pill key={a.label} href={a.href} external={a.external} look="line">{a.label}</Pill>)}
              </div>
            ),
          },
          ...content.expect.items.slice(0, 3).map((item, i): Chapter => ({
            // Brightens from lamplight to morning over the run.
            tone: i === 0 ? "cream" : "ink",
            eyebrow: `Step ${i + 1} · ${plain(content.expect.title)}`,
            title: SPLIT[item.title] ?? item.title,
            text: item.body,
          })),
        ]}
      />

      <FeatureSplit
        eyebrow={content.intro.eyebrow}
        title={content.intro.title}
        image={content.intro.image}
        imageSide={content.intro.imageSide ?? "right"}
        tone="light"
        torn={0}
        caption={content.intro.caption}
      >
        <div className="flex flex-col gap-5 text-body text-brand-stone">
          {content.intro.paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      </FeatureSplit>

      <FeatureGrid
        tone="dark"
        torn={1}
        eyebrow={content.whoFor.eyebrow}
        title={content.whoFor.title}
        intro={content.whoFor.intro}
        items={content.whoFor.items}
        poses={online ? ["warrior", "child", "dancer"] : ["seat", "tree", "squat"]}
      />

      <FAQ tone="light" torn={2} items={content.faqs} />

      <PricingTable
        id="pricing"
        tone="dark"
        torn={3}
        eyebrow={content.pricing.eyebrow}
        title={content.pricing.title}
        intro={content.pricing.intro}
        plans={content.pricing.plans}
        note={content.pricing.note}
      />

      <EnquirySection
        tone="light"
        planOptions={planOptions}
        eyebrow={content.enquiry.eyebrow}
        title={content.enquiry.title}
        subtitle={content.enquiry.subtitle}
        interest={content.enquiry.interest}
      />
    </JourneyStage>
  );
}

/** The light second voice for each step's title. */
const SPLIT: Record<string, string> = {
  "Check-in & context": "check in *& context*",
  "Practice together": "practice *together*",
  "Check-in & questions": "check in *& questions*",
  Assessment: "first, *we look*",
  "A practice that's yours": "a practice *that's yours*",
  "Ongoing adjustment": "ongoing *adjustment*",
  "We meet where you are": "we meet *where you are*",
  "A practice built for you": "a practice *built for you*",
  "Ongoing support": "ongoing *support*",
};
