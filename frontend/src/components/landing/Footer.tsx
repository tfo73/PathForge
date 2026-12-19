import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="border-t border-border bg-canvas">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-5 py-6 sm:flex-row sm:px-8 lg:px-10">
        <div className="flex items-center gap-3">
          <Logo size="sm" />
          <span className="hidden text-xs text-ink-secondary/60 sm:inline" aria-hidden="true">
            •
          </span>
          <span className="hidden text-xs font-medium text-ink-secondary sm:inline">
            Potansiyelinden geleceğine.
          </span>
        </div>

        <p className="text-xs text-ink-secondary">
          © 2026 PathForge. Tüm hakları saklıdır.
        </p>
      </div>
    </footer>
  );
}
