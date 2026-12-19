import Image from "next/image";
import Link from "next/link";

interface LogoProps {
  size?: "default" | "sm";
  className?: string;
}

export function Logo({ size = "default", className = "" }: LogoProps) {
  const isSmall = size === "sm";

  return (
    <Link
      href="/"
      className={`group inline-flex items-center rounded-xl py-1 pr-2 transition-opacity hover:opacity-85 ${
        isSmall ? "gap-2" : "gap-2.5 sm:gap-3"
      } ${className}`}
      aria-label="PathForge Ana Sayfa"
    >
      <Image
        src="/pathforge-logo.png"
        alt=""
        width={470}
        height={739}
        priority={!isSmall}
        aria-hidden="true"
        className={`w-auto shrink-0 object-contain transition-transform duration-200 group-hover:scale-[1.03] ${
          isSmall ? "h-5 sm:h-[22px]" : "h-7 sm:h-8"
        }`}
      />
      <span
        className={`font-bold text-ink ${
          isSmall
            ? "text-[0.9375rem] tracking-[-0.02em]"
            : "text-[1.0625rem] tracking-[-0.025em] sm:text-[1.1875rem]"
        }`}
      >
        PathForge
      </span>
    </Link>
  );
}
