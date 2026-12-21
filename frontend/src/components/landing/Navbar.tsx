"use client";

import { useEffect, useRef, useState } from "react";
import { Menu, X, LogIn, LogOut, Cloud } from "lucide-react";
import { Logo } from "./Logo";
import { useAuth } from "@/components/AuthProvider";

const NAV_LINKS = [
  { label: "Ana Sayfa", href: "#ana-sayfa", id: "ana-sayfa" },
  { label: "Özellikler", href: "#ozellikler", id: "ozellikler" },
  { label: "Nasıl Çalışır?", href: "#nasil-calisir", id: "nasil-calisir" },
  { label: "Hakkında", href: "#hakkinda", id: "hakkinda" },
] as const;

export function Navbar() {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<string>("ana-sayfa");
  const { user, loading, isConfigured, openAuthModal, signOut } = useAuth();
  const displayName =
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split("@")[0] ||
    "Hesabım";

  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY;
      if (scrollY < 160) {
        setActiveId("ana-sayfa");
        return;
      }

      const viewportAnchor = scrollY + 220;
      let current = "ana-sayfa";
      for (const item of NAV_LINKS) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        const top = el.getBoundingClientRect().top + window.scrollY;
        if (top <= viewportAnchor) {
          current = item.id;
        }
      }

      // If near the very bottom of the page, highlight the last section
      if (
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 80
      ) {
        current = NAV_LINKS[NAV_LINKS.length - 1].id;
      }

      setActiveId(current);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
    };
  }, []);

  const closePopover = () => {
    const el = popoverRef.current as
      | (HTMLDivElement & { hidePopover?: () => void })
      | null;
    if (el && typeof el.hidePopover === "function" && el.matches(":popover-open")) {
      el.hidePopover();
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-canvas/85 backdrop-blur-md">
      <a href="#ana-icerik" className="skip-link">
        İçeriğe atla
      </a>

      <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between gap-6 px-5 sm:px-8 lg:px-10">
        <Logo />

        {/* Desktop navigation with live scroll-spy highlight */}
        <nav aria-label="Ana menü" className="hidden items-center lg:flex">
          <ul className="flex items-center gap-1.5">
            {NAV_LINKS.map((item) => {
              const isCurrent = activeId === item.id;
              return (
                <li key={item.label}>
                  <a
                    href={item.href}
                    onClick={() => setActiveId(item.id)}
                    aria-current={isCurrent ? "page" : undefined}
                    className={`inline-flex items-center rounded-full px-4 py-2 text-[0.9375rem] font-medium transition-all duration-200 ${
                      isCurrent
                        ? "border border-border bg-surface font-semibold text-ink shadow-[0_1px_2px_rgba(29,29,31,0.04)]"
                        : "border border-transparent text-ink-secondary hover:bg-surface/70 hover:text-ink"
                    }`}
                  >
                    {item.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Desktop Auth Action */}
        {isConfigured && !loading && (
          <div className="hidden lg:flex items-center gap-2">
            {user ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface pl-3 pr-1.5 py-1">
                <Cloud className="h-3.5 w-3.5 text-success shrink-0" />
                <span className="max-w-[130px] truncate text-xs font-semibold text-ink">
                  {displayName}
                </span>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex items-center gap-1 rounded-full bg-canvas hover:bg-focus-bg hover:text-focus px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors"
                >
                  <LogOut className="h-3 w-3" />
                  <span>Çıkış</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal("login", { redirectTo: "/app" })}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface hover:bg-canvas px-4 py-2 text-[0.875rem] font-semibold text-ink transition-colors"
              >
                <LogIn className="h-4 w-4 text-accent" />
                <span>Giriş Yap</span>
              </button>
            )}
          </div>
        )}

        {/* Mobile menu button */}
        <button
          type="button"
          popoverTarget="mobile-nav-menu"
          popoverTargetAction="toggle"
          aria-controls="mobile-nav-menu"
          aria-label="Menüyü aç"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-border bg-surface text-ink shadow-sm transition-colors hover:bg-canvas lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Mobile navigation popover */}
      <div
        id="mobile-nav-menu"
        ref={popoverRef}
        popover="auto"
        className="mobile-nav-popover rounded-2xl border border-border bg-surface p-5 shadow-[0_20px_50px_rgba(29,29,31,0.14)] lg:hidden"
      >
        <div className="mb-3 flex items-center justify-between border-b border-border pb-3">
          <span className="text-sm font-semibold text-ink-secondary">Menü</span>
          <button
            type="button"
            popoverTarget="mobile-nav-menu"
            popoverTargetAction="hide"
            aria-label="Menüyü kapat"
            className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-canvas hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Mobil menü">
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => {
              const isCurrent = activeId === item.id;
              return (
                <li key={item.label}>
                  <a
                    href={item.href}
                    aria-current={isCurrent ? "page" : undefined}
                    onClick={() => {
                      setActiveId(item.id);
                      closePopover();
                    }}
                    className={`flex min-h-11 items-center rounded-xl px-3.5 text-[0.9375rem] font-medium transition-colors ${
                      isCurrent
                        ? "bg-canvas font-semibold text-ink"
                        : "text-ink-secondary hover:bg-canvas/70 hover:text-ink"
                    }`}
                  >
                    {item.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}
