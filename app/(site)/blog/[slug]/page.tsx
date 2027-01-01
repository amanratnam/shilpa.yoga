import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { compileMDX } from "next-mdx-remote/rsc";
import remarkGfm from "remark-gfm";
import { Section } from "@/components/ui/Section";
import { CTASection } from "@/components/layout/CTASection";
import { SmartImage } from "@/components/ui/SmartImage";
import { ReadingBar } from "@/components/blog/ReadingBar";
import { PoseCut } from "@/components/journey/PoseCut";
import { ShareBar } from "@/components/blog/ShareBar";
import { BlogCard } from "@/components/blog/BlogCard";
import { Reveal } from "@/components/ui/Reveal";
import { getAllPosts, getPostBySlug, getRelatedPosts, formatDate } from "@/lib/blog";
import { blogCover } from "@/content/images";
import { siteConfig } from "@/lib/site";

export function generateStaticParams() {
  return getAllPosts().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) return {};
  return {
    title: post.meta.title,
    description: post.meta.description,
    alternates: { canonical: `/blog/${slug}` },
    openGraph: {
      type: "article",
      title: post.meta.title,
      description: post.meta.description,
      publishedTime: post.meta.date,
      authors: [post.meta.author],
    },
  };
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) notFound();

  const { content } = await compileMDX({
    source: post.content,
    options: { mdxOptions: { remarkPlugins: [remarkGfm] } },
    components: {
      a: (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => {
        const href = props.href ?? "";
        const external = /^https?:\/\//.test(href);
        return external ? (
          <a {...props} target="_blank" rel="noopener noreferrer" />
        ) : (
          <a {...props} />
        );
      },
    },
  });

  const canonicalUrl = `${siteConfig.url}/blog/${slug}`;
  const related = getRelatedPosts(slug);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.meta.title,
    description: post.meta.description,
    datePublished: post.meta.date,
    author: { "@type": "Person", name: post.meta.author },
    publisher: { "@type": "Organization", name: siteConfig.name },
    mainEntityOfPage: canonicalUrl,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <ReadingBar />
      <div className="bg-brand-cream text-brand-ink">
        <div className="container-content grid gap-x-14 pb-section-sm pt-20 md:pb-section md:pt-24 lg:grid-cols-[minmax(0,1fr)_17rem]">
          <article className="min-w-0 lg:max-w-[46rem]">
            <header>
              <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-small text-brand-stone">
                <Link href="/blog" className="-my-2.5 inline-flex min-h-10 items-center gap-1.5 font-bold text-brand-green hover:text-brand-gold-deep"><ArrowLeft className="h-4 w-4" aria-hidden /> All notes</Link>
                <span aria-hidden>·</span>
                <time dateTime={post.meta.date}>{formatDate(post.meta.date)}</time>
                <span aria-hidden>·</span>
                <span>{post.meta.readingTime}</span>
              </p>
              <h1 className="mt-2.5 text-balance text-[clamp(1.6rem,3.1vw,2.5rem)] font-black leading-[1.06] tracking-[-0.025em]">{post.meta.title}</h1>
            </header>
            <div className="prose prose-brand mt-5 max-w-none md:mt-6 [&>p:first-of-type]:text-brand-ink">{content}</div>
            <div className="mt-12 rounded-[2rem] bg-brand-white p-6 sm:p-8">
              <p className="text-h3 font-black tracking-tight">Found this useful?</p>
              <p className="mt-1 text-body text-brand-stone">Pass it on to someone who&apos;d enjoy it, copy the link or share it straight to your favourite app.</p>
              <ShareBar title={post.meta.title} canonicalUrl={canonicalUrl} label={null} className="mt-5" />
            </div>
          </article>

          {/* The picture and extras sit beside the words, not above them. */}
          <aside className="mt-10 hidden lg:mt-9 lg:block">
            <div className="sticky top-28 flex flex-col gap-6">
              <figure className="rotate-1 bg-brand-white p-2.5 shadow-[0_24px_60px_-30px_rgba(18,36,26,0.55)]"><div className="relative aspect-[4/3] overflow-hidden"><SmartImage image={blogCover(post.meta.cover)} fill priority sizes="17rem" /></div></figure>
              <div className="relative overflow-hidden rounded-[1.75rem] bg-brand-green p-6 pb-56 text-brand-cream">
                <p className="text-h4 font-black leading-tight">Try it with me</p>
                <p className="mt-1.5 text-small text-brand-cream/80">One unhurried trial class, live online or at home in Gurgaon.</p>
                <Link href="/contact" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-brand-gold px-5 text-small font-bold text-brand-ink transition-colors hover:bg-brand-cream">Book a trial</Link>
                <PoseCut pose="seat" sizes="11rem" className="absolute -bottom-3 left-1/2 w-40 -translate-x-1/2" />
              </div>
            </div>
          </aside>
        </div>
      </div>

      {related.length > 0 ? (
        <Section tone="white" torn={2}>
          <div className="mb-8 flex items-end justify-between gap-4">
            <h2 className="text-h2 font-black tracking-tight">Keep reading</h2>
            <Link
              href="/blog"
              className="inline-flex min-h-11 items-center gap-1 text-small font-medium text-brand-green transition-colors hover:text-brand-gold-deep"
            >
              All notes
            </Link>
          </div>
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((p, i) => (
              <li key={p.slug} className={i === 2 ? "sm:hidden lg:block" : undefined}>
                <Reveal delay={i * 0.07} className="h-full">
                  <BlogCard post={p} />
                </Reveal>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <CTASection
        torn={1}
        pose="seat"
        eyebrow="Practice with me"
        title="Bring this *onto the mat*"
        subtitle="Try a trial class, live online or one-to-one at home in Gurgaon."
        actions={[
          { label: "Book a Trial Class", href: "/contact" },
          { label: "See Classes", href: "/classes", variant: "secondary" },
        ]}
      />
    </>
  );
}
