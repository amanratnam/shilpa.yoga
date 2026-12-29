import type { Metadata } from "next";
import { CTASection } from "@/components/layout/CTASection";
import { JourneyStage } from "@/components/journey/JourneyStage";
import { StageRun } from "@/components/journey/StageRun";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { VideoEmbed } from "@/components/ui/VideoEmbed";
import { siteConfig } from "@/lib/site";
import { StorySection } from "@/components/about/StorySection";
import { QuoteReveal } from "@/components/about/QuoteReveal";
import { GalleryParallax } from "@/components/about/GalleryParallax";
import { JourneyNotebook } from "@/components/about/JourneyNotebook";
import { CredentialsSection } from "@/components/about/CredentialsSection";

export const metadata: Metadata = {
  title: "About Shilpa",
  description:
    "Shilpa is a certified yoga teacher and trainer in Gurgaon, teaching anatomy-based Vinyasa online worldwide and one-to-one across Delhi NCR.",
  alternates: { canonical: "/about" },
};

/**
 * Opens on the stage, where the three things Shilpa promises are shown rather
 * than listed, then settles into her own story, photographs and training.
 */
export default function AboutPage() {
  return (
    <JourneyStage opening="about">
      <StageRun
        flow="about"
        screens={5}
        first
        label="About Shilpa, and how she teaches"
        chapters={[
          {
            big: true,
            tone: "cream",
            eyebrow: "About · The teacher behind the practice",
            title: "hi, i'm *shilpa*",
            text: "A certified yoga teacher who came to this work through the body, its limits, its patterns, and how precisely it responds when you finally listen.",
            children: (
              <ul className="flex max-w-lg flex-wrap gap-2 text-small font-semibold">
                {[siteConfig.teacher.credential, siteConfig.teacher.location, "Online & in person"].map((t) => (
                  <li key={t} className="rounded-full bg-brand-cream/15 px-4 py-2 backdrop-blur-sm">{t}</li>
                ))}
              </ul>
            ),
          },
          {
            tone: "ink",
            eyebrow: "How I teach · 1",
            title: "the body *leads*",
            text: "I sequence around how joints, fascia and breath actually behave, so each class meets your body rather than forcing it into a shape.",
          },
          {
            tone: "ink",
            eyebrow: "How I teach · 2",
            title: "breath *before depth*",
            text: "Steady breath is the measure of a posture, not how far you fold. Depth arrives on its own once the breath stays even.",
          },
          {
            tone: "ink",
            eyebrow: "How I teach · 3",
            title: "you, *specifically*",
            text: "Whether in a small group or one-to-one, I teach the person in front of me, your history, your goals, the days you feel strong and the days you don't.",
          },
        ]}
      />

      {/* In her own words, on film */}
      <Section tone="dark" torn={1} className="overflow-x-clip">
        <div className="grid items-center gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <SectionHeading eyebrow="Press play" title="Hear it *from me*" intro="Why I started teaching, and why it was never only about fitness." />
          <div className="rotate-1 bg-brand-cream p-3 shadow-[0_40px_90px_-40px_rgba(0,0,0,0.7)] transition-transform duration-500 ease-brand hover:rotate-0">
            <VideoEmbed videoId="GDi7XioXirA" title="Shilpa on why she started teaching yoga" posterAlt="Shilpa, smiling, beside the words Welcome to Shilpa Yoga Space" />
          </div>
        </div>
      </Section>

      <StorySection />
      <GalleryParallax />
      <QuoteReveal />
      <JourneyNotebook />
      <CredentialsSection />

      <CTASection
        torn={2}
        pose="dancer"
        eyebrow="Practice with me"
        title="Come find out what *intelligent yoga feels like*"
        subtitle="Book a trial class, or tell me what you're working towards."
        actions={[
          { label: "Book a trial class", href: "/contact" },
          { label: "See classes", href: "/classes", variant: "secondary" },
        ]}
      />
    </JourneyStage>
  );
}
