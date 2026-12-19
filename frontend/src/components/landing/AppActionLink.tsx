"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

interface AppActionLinkProps {
  href: string;
  className?: string;
  children: React.ReactNode;
  pendingMessage?: string;
  onAction?: () => void;
}

/**
 * Merkezi uygulama URL'sine yönlendiren etkileşimli CTA bileşeni.
 * URL henüz tanımlanmamışsa bozuk/sahte bir sayfaya yönlendirme yapmaz;
 * kullanıcıya kısa ve erişilebilir bir bilgilendirme mesajı gösterir.
 */
export function AppActionLink({
  href,
  className = "",
  children,
  pendingMessage = "Uygulama bağlantısı yakında aktif olacak.",
  onAction,
}: AppActionLinkProps) {
  const [showNotice, setShowNotice] = useState(false);

  useEffect(() => {
    if (!showNotice) return;
    const timer = window.setTimeout(() => setShowNotice(false), 3200);
    return () => window.clearTimeout(timer);
  }, [showNotice]);

  if (href.trim().length > 0) {
    if (href.startsWith("/")) {
      return (
        <Link href={href} className={className} onClick={onAction}>
          {children}
        </Link>
      );
    }
    return (
      <a href={href} className={className} onClick={onAction}>
        {children}
      </a>
    );
  }

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        className={className}
        onClick={() => {
          setShowNotice(true);
          onAction?.();
        }}
      >
        {children}
      </button>

      {showNotice && (
        <span
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-2xl border border-border bg-surface px-4 py-3 text-xs font-medium text-ink shadow-[0_12px_32px_rgba(29,29,31,0.14)]"
        >
          {pendingMessage}
        </span>
      )}
    </span>
  );
}
