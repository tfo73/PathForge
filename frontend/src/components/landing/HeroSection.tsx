"use client";

import { motion } from "framer-motion";
import { ArrowRight, Check } from "lucide-react";
import { AbstractShapes } from "./AbstractShapes";
import { LaptopMockup } from "./LaptopMockup";
import { AppActionLink } from "./AppActionLink";
import { APP_URL } from "@/config/site";

const VALUE_PROPS = [
  "Kariyer Hedefi Belirle",
  "Eksiklerini Analiz Et",
  "Kişiselleştirilmiş Gelişim Planı Oluştur",
] as const;

export function HeroSection() {
  return (
    <section
      id="ana-sayfa"
      className="relative mx-auto w-full max-w-7xl scroll-mt-[5.5rem] px-5 pt-10 pb-12 sm:px-8 sm:pt-14 sm:pb-16 lg:px-10 lg:pt-16 lg:pb-18"
    >
      <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
        {/* Left Copy Column */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-5"
        >
          {/* Small Label */}
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold tracking-wide text-ink-secondary shadow-[0_1px_2px_rgba(29,29,31,0.03)]">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
            <span>Kariyer Gelişim Platformu</span>
          </div>

          {/* Main Headline */}
          <h1 className="mt-6 text-[clamp(2.5rem,1.4rem+3.4vw,4.25rem)] font-extrabold leading-[1.05] tracking-[-0.035em] text-ink">
            Potansiyelinden{" "}
            <span className="text-accent">geleceğine.</span>
          </h1>

          {/* Description */}
          <p className="mt-5 max-w-[46ch] text-[1.0625rem] leading-[1.65] text-ink-secondary sm:text-[1.125rem]">
            Yetkinliklerini keşfet, eksiklerini tamamla, hedeflediğin kariyere adım adım
            hazırlan. Yapay zekâ destekli kişisel kariyer yolculuğun burada başlıyor.
          </p>

          {/* CTA Buttons */}
          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <AppActionLink
              href={APP_URL}
              pendingMessage="PathForge uygulaması yakında aktif olacak."
              className="group inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-accent px-7 text-[0.9375rem] font-semibold text-surface shadow-[0_6px_20px_rgba(10,77,162,0.22)] transition-all hover:bg-accent-hover hover:shadow-[0_8px_24px_rgba(8,60,127,0.3)]"
            >
              <span>Hemen Başla</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </AppActionLink>

            <a
              href="#nasil-calisir"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-border bg-surface px-7 text-[0.9375rem] font-semibold text-ink transition-colors hover:border-ink/20 hover:bg-canvas"
            >
              Nasıl Çalışır?
            </a>
          </div>

          {/* Three compact value propositions */}
          <ul className="mt-8 flex flex-col gap-2.5 border-t border-border pt-6">
            {VALUE_PROPS.map((prop) => (
              <li
                key={prop}
                className="flex items-center gap-2.5 text-[0.9375rem] font-medium text-ink"
              >
                <span
                  aria-hidden="true"
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-info-bg text-accent"
                >
                  <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                </span>
                <span>{prop}</span>
              </li>
            ))}
          </ul>
        </motion.div>

        {/* Right Visual Column */}
        <div className="relative lg:col-span-7 lg:pl-1">
          <AbstractShapes />
          <LaptopMockup />
        </div>
      </div>
    </section>
  );
}
