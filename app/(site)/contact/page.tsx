import type { Metadata } from "next";
import { Mail, MapPin } from "lucide-react";
import { BoardForm } from "@/components/contact/BoardForm";
import { WhatsAppIcon, InstagramIcon, YouTubeIcon } from "@/components/ui/icons";
import { JourneyStage } from "@/components/journey/JourneyStage";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { siteConfig } from "@/lib/site";
import { getPricingConfig } from "@/lib/pricing/store";
import { buildPlanOptions } from "@/lib/validation";
import {
  formatINR,
  sortedMonthly,
  type PricingConfig,
} from "@/lib/pricing/config";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Book a trial of online yoga, or enquire about one-to-one and pre/post-natal yoga in Gurgaon. Get in touch with Shilpa Yoga Space.",
  alternates: { canonical: "/contact" },
};

const details = [
  {
    icon: Mail,
    label: "Email",
    value: siteConfig.contact.email,
    href: `mailto:${siteConfig.contact.email}`,
  },
  {
    icon: WhatsAppIcon,
    label: "WhatsApp",
    value: siteConfig.contact.phone,
    href: siteConfig.contact.whatsapp,
  },
  {
    icon: MapPin,
    label: "Based in",
    value: siteConfig.teacher.location,
  },
  {
    icon: InstagramIcon,
    label: "Instagram",
    value: siteConfig.social.instagramHandle,
    href: siteConfig.social.instagram,
  },
  {
    icon: YouTubeIcon,
    label: "YouTube",
    value: siteConfig.social.youtubeHandle,
    href: siteConfig.social.youtube,
  },
];

/** Quoted prices follow the pricing configurator, never a hardcoded copy. */
function offeringsFor(config: PricingConfig): string[] {
  const online = config.modes.online;
  const cheapestOnline = sortedMonthly(online)[0];
  return [
    `Online yoga, ${formatINR(online.trial.amount)} trial${
      cheapestOnline ? ` then from ${formatINR(cheapestOnline.amount)}/mo` : ""
    }`,
    `Personal sessions in Gurgaon, ${formatINR(config.modes.personal.trial.amount)} trial`,
    "Pre & post-natal yoga",
    `Corporate sessions, from ${formatINR(
      Math.min(online.corporate.amount, config.modes.personal.corporate.amount),
    )}/session`,
  ];
}

export default async function ContactPage() {
  // Live prices for the plan dropdown.
  const config = await getPricingConfig();
  const planOptions = buildPlanOptions(config);
  const offerings = offeringsFor(config);

  return (
    <JourneyStage opening="contact">
      <BoardForm planOptions={planOptions} />

      <Section tone="light" torn={0}>
        <div className="grid gap-12 lg:grid-cols-[1.2fr_1fr] lg:gap-20">
          <div>
            <SectionHeading as="h2" eyebrow="Or skip the form" title="Reach me *directly*" onLight />
            <ul className="mt-8 grid gap-3 sm:grid-cols-2">
              {details.map(({ icon: Icon, label, value, href }) => {
                const inner = (
                  <>
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-green text-brand-gold"><Icon className="h-5 w-5" /></span>
                    <span className="min-w-0"><span className="block text-small text-brand-stone">{label}</span><span className="block font-bold leading-snug [overflow-wrap:anywhere]">{value}</span></span>
                  </>
                );
                const cls = "flex items-center gap-4 rounded-3xl bg-brand-white p-4";
                return (
                  <li key={label}>
                    {href ? <a href={href} className={`${cls} transition-transform duration-300 ease-brand hover:-translate-y-1`} {...(/^https?:/.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{inner}</a> : <div className={cls}>{inner}</div>}
                  </li>
                );
              })}
            </ul>
          </div>
          <div>
            <h3 className="text-h3 font-black tracking-tight">What I teach</h3>
            <ul className="mt-5 flex flex-col divide-y divide-brand-ink/10 text-body">
              {offerings.map((o) => <li key={o} className="py-3.5">{o}</li>)}
            </ul>
          </div>
        </div>
      </Section>
    </JourneyStage>
  );
}
