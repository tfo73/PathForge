"use client";

import { motion } from "framer-motion";
import { ShieldCheck, Sparkles, Compass } from "lucide-react";

const PRINCIPLES = [
  {
    title: "Kişiye Özel Yaklaşım",
    description: "Herkes için aynı kalıp yerine mevcut birikimine ve hedefine göre şekillenen öneriler.",
    icon: Compass,
  },
  {
    title: "Veriye Dayalı Rehberlik",
    description: "Güncel sektör beklentileriyle eşleşen yetkinlik analizi ve net önceliklendirme.",
    icon: Sparkles,
  },
  {
    title: "Şeffaf ve Ölçülebilir",
    description: "Her adımda ilerlemeni somut skorlarla görerek motivasyonunu korumanı sağlar.",
    icon: ShieldCheck,
  },
] as const;

export function AboutSection() {
  return (
    <section
      id="hakkinda"
      aria-labelledby="hakkinda-baslik"
      className="scroll-mt-[5.5rem] border-t border-border bg-canvas py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12"
        >
          <div className="lg:col-span-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-accent">
              Hakkında
            </span>
            <h2
              id="hakkinda-baslik"
              className="mt-4 text-[clamp(1.75rem,1.25rem+1.8vw,2.5rem)] font-bold tracking-[-0.03em] text-ink"
            >
              Potansiyeli somut bir kariyer planına dönüştürmek için tasarlandı.
            </h2>
            <p className="mt-4 text-[1rem] leading-relaxed text-ink-secondary">
              PathForge; neyi bildiğini, hangi alanlarda gelişmeye ihtiyacın olduğunu ve
              hedeflediğin role nasıl ulaşacağını tek bir sade deneyimde bir araya getiren
              yapay zekâ destekli kariyer gelişim platformudur.
            </p>
          </div>

          <ul className="grid gap-4 sm:grid-cols-3 lg:col-span-7">
            {PRINCIPLES.map((item) => {
              const Icon = item.icon;
              return (
                <li
                  key={item.title}
                  className="rounded-2xl border border-border bg-surface p-5 shadow-[0_2px_10px_rgba(29,29,31,0.03)]"
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-info-bg text-accent"
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  <h3 className="mt-4 text-[0.9375rem] font-bold tracking-[-0.01em] text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-[0.875rem] leading-relaxed text-ink-secondary">
                    {item.description}
                  </p>
                </li>
              );
            })}
          </ul>
        </motion.div>
      </div>
    </section>
  );
}
