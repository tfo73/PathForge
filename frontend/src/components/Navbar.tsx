"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

interface NavbarProps {
  planId?: string;
  activeSection?: "home" | "plan" | "interview";
  rightSlot?: React.ReactNode;
}

export default function Navbar({
  activeSection = "home",
  rightSlot,
}: NavbarProps) {
  return (
    <header className="no-print sticky top-0 z-40 w-full backdrop-blur-md bg-white/80 border-b border-[#E5E5EA]">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            className="group flex items-center gap-2.5 focus:outline-none"
          >
            <img
              src="/appIcon.jpeg"
              alt="PathForge"
              className="h-9 w-9 rounded-xl object-cover grayscale contrast-125 shadow-sm border border-[#E5E5EA] transition-transform duration-200 group-hover:scale-[1.03]"
            />
            <div className="flex flex-col leading-tight">
              <span className="text-[16px] font-semibold tracking-tight text-[#1D1D1F]">
                PathForge
              </span>
              <span className="hidden sm:block text-[11px] font-medium text-[#6E6E73]">
                Potansiyelinden Geleceğine
              </span>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-2.5">
          {rightSlot}
          {activeSection !== "home" && (
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Yeni Plan</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
