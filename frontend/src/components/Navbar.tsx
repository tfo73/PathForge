"use client";

import Link from "next/link";
import { ArrowLeft, LogIn, LogOut, Cloud } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

interface NavbarProps {
  planId?: string;
  activeSection?: "home" | "plan" | "interview";
  rightSlot?: React.ReactNode;
}

export default function Navbar({
  activeSection = "home",
  rightSlot,
}: NavbarProps) {
  const { user, loading, isConfigured, openAuthModal, signOut } = useAuth();
  const displayName =
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split("@")[0] ||
    "Hesabım";

  return (
    <header className="no-print sticky top-0 z-40 w-full backdrop-blur-md bg-white/80 border-b border-[#E5E5EA]">
      <div className="mx-auto flex h-20 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3.5 min-w-0">
          <Link
            href="/"
            className="group flex items-center gap-3 focus:outline-none"
          >
            <img
              src="/appIcon.jpeg"
              alt="PathForge"
              className="h-11 w-11 rounded-2xl object-cover grayscale contrast-125 shadow-sm border border-[#E5E5EA] transition-transform duration-200 group-hover:scale-[1.03]"
            />
            <div className="flex flex-col leading-tight">
              <span className="text-[19px] font-semibold tracking-tight text-[#1D1D1F]">
                PathForge
              </span>
              <span className="hidden sm:block text-[12.5px] font-medium text-[#6E6E73]">
                Potansiyelinden Geleceğine
              </span>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-2.5">
          {rightSlot}
          {activeSection !== "home" && (
            <Link
              href="/app"
              className="inline-flex h-11 items-center gap-2 rounded-xl px-3.5 text-[14.5px] font-medium text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Yeni Plan</span>
            </Link>
          )}

          {isConfigured && !loading && (
            user ? (
              <div className="inline-flex h-11 items-center gap-2.5 rounded-xl border border-[#E5E5EA] bg-[#F5F5F7]/80 pl-3.5 pr-1.5">
                <span className="hidden md:inline max-w-[140px] truncate text-[14px] font-medium text-[#1D1D1F]">
                  {displayName}
                </span>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  title="Çıkış Yap"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white hover:bg-[#FDF4E7] hover:text-[#B26A00] border border-[#E5E5EA] px-3 text-[13px] font-medium text-[#6E6E73] transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Çıkış</span>
                </button>
              </div>
            ) : activeSection === "home" ? (
              <button
                type="button"
                onClick={() => openAuthModal("login", { redirectTo: "/app" })}
                className="inline-flex h-11 shrink-0 whitespace-nowrap items-center gap-2 rounded-xl bg-[#0A4DA2] hover:bg-[#083C7F] px-5 text-[14.5px] font-medium text-white shadow-sm transition-colors"
              >
                <LogIn className="h-4 w-4" />
                <span>Giriş Yap</span>
              </button>
            ) : null
          )}
        </div>
      </div>
    </header>
  );
}
