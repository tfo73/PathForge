"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  Bot,
  User,
  Lightbulb,
  RotateCcw,
  CheckCircle2,
  Gauge,
  Info,
} from "lucide-react";

export function AdaptiveInterviewSection() {
  const [showHint, setShowHint] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);

  const handleRetry = () => {
    setIsRetrying(true);
    setShowHint(false);
  };

  const handleShowEvaluation = () => {
    setIsRetrying(false);
  };

  return (
    <section
      id="adaptif-mulakat"
      aria-labelledby="adaptif-mulakat-baslik"
      className="scroll-mt-[5.5rem] border-t border-border bg-surface/65 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Explanation Column */}
          <div className="lg:col-span-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-accent">
              Adaptif Mülakat
            </span>
            <h2
              id="adaptif-mulakat-baslik"
              className="mt-4 text-[clamp(1.75rem,1.25rem+1.8vw,2.5rem)] font-bold tracking-[-0.03em] text-ink"
            >
              Gerçek potansiyelini test et.
            </h2>
            <p className="mt-4 text-[1rem] leading-relaxed text-ink-secondary">
              Standart soru bankaları yerine yanıtlarının kalitesine göre şekillenen
              adaptif değerlendirme deneyimi. Performansın 100 üzerinden puanlanır ve bir
              sonraki sorunun zorluk seviyesi yanıtlarına göre uyarlanır.
            </p>

            <ul className="mt-6 space-y-3 border-t border-border pt-6 text-[0.9375rem] text-ink">
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-success" aria-hidden="true" />
                <span>100 üzerinden yapılandırılmış puanlama ve geri bildirim</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Gauge className="h-4.5 w-4.5 shrink-0 text-accent" aria-hidden="true" />
                <span>Yanıta göre dinamik zorluk seviyesi (Temel → Orta → İleri)</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Lightbulb className="h-4.5 w-4.5 shrink-0 text-focus" aria-hidden="true" />
                <span>Takıldığın noktada ipucu alma ve yanıtını tekrar deneme imkânı</span>
              </li>
            </ul>
          </div>

          {/* Right Representative Interview UI */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7"
          >
            <div className="overflow-hidden rounded-3xl border border-border bg-surface shadow-[0_16px_44px_rgba(29,29,31,0.06)]">
              {/* Top Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-canvas/70 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-accent text-surface">
                    <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-bold text-ink">
                    Adaptif Mülakat Oturumu
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-info-bg px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                    Mevcut Zorluk: Orta
                  </span>
                </div>
              </div>

              <div className="space-y-4 p-5 sm:p-6">
                {/* 1. AI Question */}
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-info-bg text-accent"
                  >
                    <Bot className="h-4 w-4" />
                  </span>
                  <div className="flex-1 rounded-2xl rounded-tl-sm border border-border bg-canvas/65 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                      Soru 2 • Sistem Tasarımı & Performans
                    </p>
                    <p className="mt-1 text-[0.9375rem] font-medium leading-relaxed text-ink">
                      Yüksek trafikli bir API uç noktasında gecikme (latency) aniden arttığında
                      darboğazı tespit etmek için ilk hangi metrikleri ve adımları izlersin?
                    </p>
                  </div>
                </div>

                {/* Optional Hint Box */}
                {showHint && (
                  <div
                    role="note"
                    className="ml-11 rounded-xl border border-focus/20 bg-focus-bg px-4 py-3 text-xs leading-relaxed text-ink"
                  >
                    <span className="font-semibold text-focus">İpucu: </span>
                    Yanıtında p95/p99 gecikme dağılımı, veritabanı sorgu süreleri, önbellek
                    (cache) isabet oranı ve dış servis zaman aşımlarını sırayla ele alabilirsin.
                  </div>
                )}

                {/* 2. User Answer */}
                <div className="flex items-start justify-end gap-3">
                  <div className="max-w-[88%] rounded-2xl rounded-tr-sm border border-accent/15 bg-info-bg/75 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                      {isRetrying ? "Yeni Yanıt Taslağı (Tekrar Deneme)" : "Aday Yanıtı"}
                    </p>
                    <p className="mt-1 text-[0.875rem] leading-relaxed text-ink">
                      {isRetrying
                        ? "Önce p95 ve p99 gecikme kırılımına bakarım. Ardından veritabanı sorgu planlarını, cache hit oranını ve bağlantı havuzu doluluğunu kontrol ederek sorunun ağ mı yoksa sorgu kaynaklı mı olduğunu izole ederim."
                        : "Öncelikle APM üzerinden p95 ve p99 gecikme değerlerini kontrol ederim. Ardından veritabanı yavaş sorgu kayıtlarına, önbellek isabet oranına ve bağlantı havuzu kullanımına bakarak darboğazın kaynağını izole ederim."}
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-surface"
                  >
                    <User className="h-4 w-4" />
                  </span>
                </div>

                {/* 3. AI Evaluation & Next Difficulty */}
                {!isRetrying ? (
                  <div className="rounded-2xl border border-border bg-canvas/50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                      <div className="flex items-center gap-2.5">
                        <span className="rounded-full bg-success-bg px-3 py-1 font-mono text-xs font-bold text-success">
                          Puan: 85 / 100
                        </span>
                        <span className="text-xs font-semibold text-ink">
                          Güçlü ve yapılandırılmış yaklaşım
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-info-bg px-3 py-1 text-xs font-semibold text-accent">
                        <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
                        Sonraki Zorluk: İleri Seviye
                      </span>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-ink-secondary">
                      <strong className="font-semibold text-ink">Değerlendirme:</strong>{" "}
                      p95/p99 dağılımı ve veritabanı izolasyonu doğru vurgulandı. Bir sonraki
                      soruda dağıtık önbellek tutarsızlığı ve devre kesici (circuit breaker)
                      senaryosuna geçiliyor.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/20 bg-info-bg/50 px-4 py-3">
                    <p className="text-xs font-medium text-ink">
                      Güncellenen yanıtın yeniden değerlendirilmeye hazır.
                    </p>
                    <button
                      type="button"
                      onClick={handleShowEvaluation}
                      className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-full bg-accent px-4 text-xs font-semibold text-surface transition-colors hover:bg-accent-hover"
                    >
                      Yanıtı Değerlendir
                    </button>
                  </div>
                )}

                {/* 4. Action Controls: Hint & Retry */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowHint((prev) => !prev)}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:bg-canvas"
                    >
                      <Lightbulb className="h-3.5 w-3.5 text-focus" aria-hidden="true" />
                      <span>{showHint ? "İpucunu Gizle" : "İpucu Ver"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleRetry}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:bg-canvas"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                      <span>Tekrar Dene</span>
                    </button>
                  </div>

                  <span className="text-[11px] text-ink-secondary">
                    Zorluk seviyesi yanıta göre otomatik ayarlanır
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
