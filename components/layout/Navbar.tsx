"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu, X } from "lucide-react";
import { mainNav } from "@/lib/site";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/layout/Logo";
import { Pill } from "@/components/journey/Pill";

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  // Desktop dropdown opened by tap/click, for touch tablets that can't hover.
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Any route change closes the menu — including the logo, back/forward and
  // in-page links, which don't pass through the menu's own onClick handlers.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setMobileOpen(false);
    setOpenMenu(null);
  }

  useEffect(() => {
    if (!openMenu) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as Element).closest("[data-nav-menu]")) setOpenMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [openMenu]);

  useEffect(() => {
    // Lock on <html> only: it propagates to the viewport, whereas setting it
    // on <body> as well turns the body into its own scroll container and the
    // sticky header scrolls away with the page behind the menu.
    document.documentElement.style.overflow = mobileOpen ? "hidden" : "";
    // Keep screen readers and taps inside the open menu.
    const main = document.getElementById("main");
    if (main) main.inert = mobileOpen;
    return () => {
      document.documentElement.style.overflow = "";
      if (main) main.inert = false;
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <>
    {/* Three loose pieces rather than a bar, so the practice space shows
        between them. Clicks pass through the gaps. */}
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50">
      <nav aria-label="Main" className="mx-auto flex w-full max-w-[88rem] items-center justify-between gap-4 px-4 pt-3 md:px-8 md:pt-4 [&>*]:pointer-events-auto">
        <Logo className={cn("rounded-full bg-brand-cream/95 px-4 py-1.5 shadow-[0_10px_30px_-16px_rgba(18,36,26,0.7)] transition-shadow [&_img]:h-9 md:[&_img]:h-10", scrolled && "shadow-[0_14px_34px_-14px_rgba(18,36,26,0.8)]")} />

        {/* Desktop nav */}
        <ul className="hidden items-center gap-1 rounded-full bg-brand-cream/95 p-1.5 shadow-[0_10px_30px_-16px_rgba(18,36,26,0.7)] lg:flex">
          {mainNav.map((item) => (
            <li
              key={item.href}
              className="group relative flex items-center"
              data-nav-menu={item.children ? "" : undefined}
            >
              <Link
                href={item.href}
                aria-current={pathname === item.href ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-10 items-center rounded-full px-5 text-small font-semibold transition-colors",
                  item.children && "pr-9",
                  isActive(item.href) ? "bg-brand-green text-brand-cream" : "text-brand-ink hover:bg-brand-green/10",
                )}
              >
                {item.label}
              </Link>
              {item.children ? (
                // Hover opens the menu on desktops; this button opens it on
                // touch tablets, where hover and tap-focus never fire.
                <button
                  type="button"
                  aria-label={`${item.label} menu`}
                  aria-expanded={openMenu === item.href}
                  onClick={() => setOpenMenu((m) => (m === item.href ? null : item.href))}
                  className={cn("absolute right-0 grid h-10 w-9 place-items-center rounded-full", isActive(item.href) ? "text-brand-cream" : "text-brand-ink")}
                >
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 transition-transform group-hover:rotate-180",
                      openMenu === item.href && "rotate-180",
                    )}
                    aria-hidden
                  />
                </button>
              ) : null}

              {item.children ? (
                <div
                  className={cn(
                    "absolute left-0 top-full w-64 pt-3 transition-all duration-200 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100",
                    openMenu === item.href
                      ? "visible translate-y-0 opacity-100"
                      : "invisible translate-y-1 opacity-0",
                  )}
                >
                  <div className="overflow-hidden rounded-3xl bg-brand-cream p-2 shadow-[0_24px_60px_-24px_rgba(18,36,26,0.6)]">
                    {item.children.map((child) => (
                      <Link
                        key={child.href}
                        href={child.href}
                        aria-current={pathname === child.href ? "page" : undefined}
                        className="block rounded-2xl px-4 py-3.5 transition-colors hover:bg-brand-green/10"
                      >
                        <span className="block text-h4 font-bold leading-tight text-brand-ink">
                          {child.label}
                        </span>
                        {child.description ? (
                          <span className="mt-0.5 block text-small text-brand-stone">
                            {child.description}
                          </span>
                        ) : null}
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>

        <div className="hidden lg:block">
          <Pill href="/contact" className="min-h-12 shadow-[0_10px_30px_-16px_rgba(18,36,26,0.7)] [&>span:first-child]:h-9 [&>span:first-child]:w-9">Book a trial</Pill>
        </div>

        {/* Mobile toggle */}
        <button
          type="button"
          className="grid h-12 w-12 place-items-center rounded-full bg-brand-gold text-brand-ink shadow-[0_10px_30px_-16px_rgba(18,36,26,0.7)] lg:hidden"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav"
          onClick={() => setMobileOpen((v) => !v)}
        >
          {mobileOpen ? (
            <X className="h-6 w-6" aria-hidden />
          ) : (
            <Menu className="h-6 w-6" aria-hidden />
          )}
        </button>
      </nav>
    </header>

      {/* Mobile panel */}
      {mobileOpen ? (
        <div
          id="mobile-nav"
          // z-[45] clears other fixed page furniture (the About scroll ring).
          className="fixed inset-0 z-[45] animate-fade-rise overflow-y-auto overscroll-contain bg-brand-green text-brand-cream [animation-duration:0.3s] lg:hidden"
        >
          <div className="container-content flex min-h-full flex-col gap-1 pb-10 pt-24">
            {mainNav.map((item) => (
              <div key={item.href} className="border-b border-brand-cream/15 py-1.5">
                <Link
                  href={item.href}
                  aria-current={pathname === item.href ? "page" : undefined}
                  onClick={() => setMobileOpen(false)}
                  className="block py-2 text-[2.5rem] font-black lowercase leading-none tracking-tight text-brand-cream"
                >
                  {item.label}
                </Link>
                {item.children ? (
                  <div className="flex flex-col gap-1 pb-2 pl-4">
                    {item.children.map((child) => (
                      <Link
                        key={child.href}
                        href={child.href}
                        aria-current={pathname === child.href ? "page" : undefined}
                        onClick={() => setMobileOpen(false)}
                        className="block py-2 text-h4 font-extralight text-brand-gold"
                      >
                        {child.label}
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
            <Pill href="/contact" className="mt-8 w-full" onClick={() => setMobileOpen(false)}>Book a trial class</Pill>
          </div>
        </div>
      ) : null}
    </>
  );
}
