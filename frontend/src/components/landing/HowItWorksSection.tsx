"use client";

import { motion } from "framer-motion";
import { UserCheck, Target, BarChart3, Route, ClipboardCheck } from "lucide-react";

const STEPS = [
  {
    step: "01",
    title: "Profilini Tanıt",
    description: "CV, GitHub ve LinkedIn bilgileri.",
    icon: UserCheck,
  },
  {
    step: "02",
    title: "Hedefini Belirle",
    description: "Hedef rol veya gerçek iş ilanı.",
    icon: Target,
  },
  {
    step: "03",
    title: "Yetkinliklerini Analiz Et",
    description: "Matched, partial ve missing beceriler.",
    icon: BarChart3,
  },
  {
    step: "04",
    title: "Yol Haritanı Oluştur",
    description: "Kişiselleştirilmiş günlük görevler ve kaynaklar.",
    icon: Route,
  },
  {
    step: "05",
    title: "Kendini Test Et",
    description: "Günlük kontrol soruları ve adaptif mülakat.",
    icon: ClipboardCheck,
  },
] as const;

export function HowItWorksSection() {
  return (
    <section
      id="nasil-calisir"
      aria-labelledby="nasil-calisir-baslik"
      className="scroll-mt-[5.5rem] border-t border-border bg-surface/65 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-accent">
            Nasıl Çalışır?
          </span>
          <h2
            id="nasil-calisir-baslik"
            className="mt-4 text-[clamp(1.75rem,1.25rem+1.8vw,2.5rem)] font-bold tracking-[-0.03em] text-ink"
          >
            Beş aşamada hedefine yaklaş.
          </h2>
          <p className="mt-3 text-[1rem] leading-relaxed text-ink-secondary">
            Mevcut birikiminden başlayarak hedeflediğin role uzanan, ölçülebilir ve
            kişiselleştirilmiş bir gelişim süreci.
          </p>
        </div>

        <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.li
                key={item.step}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 shadow-[0_2px_12px_rgba(29,29,31,0.03)]"
              >
                <div>
                  <div className="flex items-center">
                    <span
                      aria-hidden="true"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-info-bg text-accent"
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                  </div>
                  <h3 className="mt-5 text-[1rem] font-bold tracking-[-0.015em] text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-[0.875rem] leading-relaxed text-ink-secondary">
                    {item.description}
                  </p>
                </div>
              </motion.li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
