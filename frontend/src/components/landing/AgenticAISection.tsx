"use client";

import { useState, useEffect } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Cpu,
  UserSearch,
  Layers,
  BookOpenCheck,
  CalendarCheck2,
  RefreshCw,
  ArrowRight,
} from "lucide-react";

const AGENT_TOOLS = [
  {
    id: "01",
    toolName: "Profil Analiz Aracı",
    title: "Profil ve hedef analizi",
    description:
      "CV, GitHub ve LinkedIn verilerini hedeflediğin rol veya iş ilanının gereksinimleriyle yapılandırır.",
    icon: UserSearch,
  },
  {
    id: "02",
    toolName: "Açık Hesaplama Motoru",
    title: "Yetkinlik açığı hesaplama",
    description:
      "Mevcut becerilerini eşleşen (matched), kısmi (partial) ve eksik (missing) olarak sınıflandırır.",
    icon: Layers,
  },
  {
    id: "03",
    toolName: "Kaynak Eşleştirici",
    title: "Doğrulanmış kaynak eşleştirme",
    description:
      "Eksik yetkinliklerin için güncel, güvenilir ve rol odaklı öğrenme materyallerini seçer.",
    icon: BookOpenCheck,
  },
  {
    id: "04",
    toolName: "Rota Oluşturucu",
    title: "Günlük yol haritası üretimi",
    description:
      "Yoğunluğuna uygun günlük görevler ve uygulanabilir çalışma adımları üretir.",
    icon: CalendarCheck2,
  },
  {
    id: "05",
    toolName: "Adaptif Değerlendirici",
    title: "Performans değerlendirme ve adaptasyon",
    description:
      "Kontrol soruları ve mülakat sonuçlarına göre zorluk seviyesini ve planı dinamik olarak günceller.",
    icon: RefreshCw,
  },
] as const;

export function AgenticAISection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (shouldReduceMotion) return;
    const interval = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % AGENT_TOOLS.length);
    }, 2600);
    return () => window.clearInterval(interval);
  }, [shouldReduceMotion]);

  return (
    <section
      id="agentic-ai"
      aria-labelledby="agentic-ai-baslik"
      className="scroll-mt-[5.5rem] border-t border-border bg-canvas py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-accent">
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Agentic AI Mimarisi</span>
            </span>
            <h2
              id="agentic-ai-baslik"
              className="mt-4 text-[clamp(1.75rem,1.25rem+1.8vw,2.5rem)] font-bold tracking-[-0.03em] text-ink"
            >
              Sadece cevap vermez. Senin için harekete geçer.
            </h2>
            <p className="mt-3 text-[1rem] leading-relaxed text-ink-secondary">
              PathForge yapay zekâ ajanı tek bir sohbet yanıtı üretmek yerine, beş uzman
              aracı sırayla çalıştırarak sana özel gelişim sistemini kurar.
            </p>
          </div>

          <div className="inline-flex items-center gap-2 self-start rounded-full border border-border bg-surface px-3.5 py-2 text-xs font-medium text-ink-secondary lg:self-auto">
            <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
            <span>
              Aktif Araç:{" "}
              <strong className="font-semibold text-ink">
                {AGENT_TOOLS[activeIndex].toolName}
              </strong>
            </span>
          </div>
        </div>

        {/* 5-stage animated tool pipeline */}
        <div className="mt-10 grid gap-4 md:grid-cols-5">
          {AGENT_TOOLS.map((tool, index) => {
            const Icon = tool.icon;
            const isActive = index === activeIndex;

            return (
              <div key={tool.id} className="relative flex items-stretch">
                <button
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  aria-pressed={isActive}
                  className={`relative flex w-full cursor-pointer flex-col justify-between rounded-2xl border p-5 text-left transition-all duration-300 ${
                    isActive
                      ? "border-accent bg-surface shadow-[0_12px_30px_rgba(10,77,162,0.1)] ring-1 ring-accent/20"
                      : "border-border bg-surface/80 hover:border-ink/20 hover:bg-surface"
                  }`}
                >
                  <div>
                    <div className="flex items-center">
                      <span
                        aria-hidden="true"
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors duration-300 ${
                          isActive
                            ? "bg-accent text-surface"
                            : "bg-info-bg text-accent"
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                    </div>

                    <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-accent">
                      {tool.toolName}
                    </p>
                    <h3 className="mt-1 text-[0.9375rem] font-bold tracking-[-0.015em] text-ink">
                      {tool.title}
                    </h3>
                    <p className="mt-2 text-[0.8125rem] leading-relaxed text-ink-secondary">
                      {tool.description}
                    </p>
                  </div>

                  {/* Animated active progress bar at bottom of active card */}
                  <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-canvas">
                    {isActive && (
                      <motion.div
                        key={`progress-${activeIndex}`}
                        initial={{ width: "0%" }}
                        animate={{ width: "100%" }}
                        transition={{
                          duration: shouldReduceMotion ? 0 : 2.5,
                          ease: "linear",
                        }}
                        className="h-full rounded-full bg-accent"
                      />
                    )}
                  </div>
                </button>

                {/* Subtle connector arrow centered strictly in the middle of the gap */}
                {index < AGENT_TOOLS.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-2 top-1/2 z-10 hidden translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface p-1 text-ink-secondary shadow-sm md:inline-flex"
                  >
                    <ArrowRight className="h-3 w-3" />
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
