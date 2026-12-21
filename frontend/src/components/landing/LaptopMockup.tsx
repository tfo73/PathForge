"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import {
  Check,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Target,
  CalendarCheck2,
  CalendarPlus,
  Sparkles,
  BookOpen,
  ExternalLink,
  MessageSquareCode,
} from "lucide-react";
import { LAPTOP_MOCKUP_CONFIG } from "@/config/site";

const MOCK_DAYS = [
  { num: 1, done: true, active: false },
  { num: 2, done: true, active: false },
  { num: 3, done: true, active: false },
  { num: 4, done: false, active: true },
  { num: 5, done: false, active: false },
  { num: 6, done: false, active: false },
  { num: 7, done: false, active: false },
] as const;

const MOCK_TASKS = [
  { text: "FastAPI ile temel CRUD endpointlerini oluşturdum.", done: true },
  { text: "PostgreSQL bağlantısını ve SQLAlchemy modellerini kurdum.", done: true },
  { text: "Pydantic şemaları ile istek doğrulamasını tamamladım.", done: false },
] as const;

export function LaptopMockup() {
  return (
    <motion.figure
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.75, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
      className="relative mx-auto w-full max-w-[740px]"
    >
      <figcaption className="sr-only">
        PathForge yol haritası ekranı önizlemesi: CV uyum skoru, iş ilanına hazırlık
        yüzdesi, dikey oval gün seçici ve gün gün görevler.
      </figcaption>

      <div aria-hidden="true" className="relative select-none">
        {/* ================= MOBILE VIEW: Authentic Tall iPhone Frame with Mobile Roadmap UI ================= */}
        <div className="block md:hidden mx-auto w-full max-w-[295px]">
          <div className="relative rounded-[48px] p-[3px] bg-[linear-gradient(160deg,#D6D8DF_0%,#8E929B_45%,#4A4D55_100%)] shadow-[0_28px_60px_-14px_rgba(29,29,31,0.38)]">
            {/* Dark Glass Front Bezel */}
            <div className="relative rounded-[45px] bg-[#0B0C0F] p-[10px]">
              {/* Dynamic Island */}
              <div className="absolute left-1/2 top-[18px] z-20 flex h-[20px] w-[86px] -translate-x-1/2 items-center justify-end px-2.5 rounded-full bg-[#0B0C0F]">
                <span className="h-[6px] w-[6px] rounded-full bg-[#1F2937] ring-1 ring-white/10" />
              </div>

              {/* Inner Tall Mobile Retina Screen (Realistic 9:19.5 Proportions) */}
              <div className="relative overflow-hidden rounded-[36px] bg-[#F5F5F7] text-[#1D1D1F] min-h-[585px] flex flex-col justify-between pt-10 pb-3 px-3.5">
                <div className="space-y-3">
                  {/* Mobile Role Title & Progress */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <p className="text-[13px] font-semibold tracking-tight text-[#1D1D1F] truncate">
                      Junior Backend Developer
                    </p>
                    <span className="text-[9.5px] font-medium text-[#6E6E73] shrink-0">
                      3/7 Gün
                    </span>
                  </div>

                  {/* Mobile 2-Column Compact Metrics */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-2xl border border-[#E5E5EA] bg-white p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[8.5px] font-medium text-[#6E6E73]">
                          CV Uyum Skoru
                        </span>
                        <Target className="h-3 w-3 text-[#0A4DA2]" />
                      </div>
                      <div className="mt-1.5 flex items-baseline gap-1">
                        <span className="text-[19px] font-semibold text-[#1D1D1F] leading-none">
                          %74
                        </span>
                        <span className="rounded-full bg-[#EBF5F0] px-1.5 py-0.5 text-[7.5px] font-semibold text-[#2E7D5B]">
                          +18
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F5F5F7]">
                        <div className="h-full w-[74%] rounded-full bg-[#0A4DA2]" />
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[#E5E5EA] bg-white p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[8.5px] font-medium text-[#6E6E73]">
                          İlana Hazırlık
                        </span>
                        <CalendarCheck2 className="h-3 w-3 text-[#2E7D5B]" />
                      </div>
                      <div className="mt-1.5 flex items-baseline gap-1">
                        <span className="text-[19px] font-semibold text-[#2E7D5B] leading-none">
                          %78
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E5EA]">
                        <div className="h-full w-[78%] rounded-full bg-[#2E7D5B]" />
                      </div>
                    </div>
                  </div>

                  {/* Mobile Vertical-Oval Day Selector */}
                  <div className="flex items-center justify-center gap-1.5 py-0.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#E5E5EA] bg-white text-[#6E6E73]">
                      <ChevronLeft className="h-3 w-3" />
                    </span>
                    {MOCK_DAYS.slice(0, 5).map((d) => (
                      <span
                        key={d.num}
                        className={`flex flex-col items-center justify-center w-7 h-9 rounded-full text-[10px] font-bold leading-none ${
                          d.active
                            ? "bg-[#0A4DA2] text-white shadow-sm"
                            : d.done
                            ? "bg-[#EBF5F0] text-[#2E7D5B] border border-[#2E7D5B]/30"
                            : "bg-white text-[#6E6E73] border border-[#E5E5EA]"
                        }`}
                      >
                        {d.done && <Check className="h-2 w-2 mb-0.5" strokeWidth={3} />}
                        <span>{d.num}.</span>
                      </span>
                    ))}
                    <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#E5E5EA] bg-white text-[#6E6E73]">
                      <ChevronRight className="h-3 w-3" />
                    </span>
                  </div>

                  {/* Mobile Stacked Active Day Card */}
                  <div className="flex flex-col items-center">
                    <div className="w-[92%] rounded-t-xl border border-b-0 border-[#E5E5EA] bg-[#EFEFF2] px-3 py-1.5 flex items-center justify-between text-[8.5px] text-[#6E6E73]">
                      <span className="truncate font-medium">3. Gün — SQL &amp; İndeksleme</span>
                      <span>Önceki</span>
                    </div>

                    <div className="w-full rounded-2xl border border-[#E5E5EA] bg-white p-3 shadow-sm space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[8px] text-[#6E6E73]">
                            <span className="font-semibold uppercase">GÜN 4</span>
                            <span className="inline-flex items-center gap-0.5">
                              <Clock className="h-2.5 w-2.5" />
                              120 dk
                            </span>
                          </div>
                          <p className="text-[11.5px] font-semibold text-[#1D1D1F] truncate">
                            FastAPI &amp; PostgreSQL
                          </p>
                        </div>
                        <span className="text-[8.5px] font-medium text-[#6E6E73] shrink-0">
                          2/3
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {MOCK_TASKS.map((t, idx) => (
                          <div
                            key={idx}
                            className={`flex items-start gap-2 rounded-xl border px-2.5 py-2 text-[9px] leading-snug ${
                              t.done
                                ? "bg-[#EBF5F0]/60 border-[#2E7D5B]/25 text-[#6E6E73] line-through"
                                : "bg-[#F5F5F7]/65 border-[#E5E5EA] text-[#1D1D1F]"
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                                t.done
                                  ? "bg-[#2E7D5B] border-[#2E7D5B] text-white"
                                  : "bg-white border-[#C7C7CC]"
                              }`}
                            >
                              {t.done && <Check className="h-2 w-2" strokeWidth={3} />}
                            </span>
                            <span>{t.text}</span>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="inline-flex items-center gap-1 rounded-xl border border-[#E5E5EA] bg-[#EDF4FC]/70 px-2.5 py-1.5 text-[8.5px] font-medium text-[#0A4DA2] truncate">
                          <BookOpen className="h-2.5 w-2.5 shrink-0" />
                          FastAPI Docs
                        </span>
                        <span className="inline-flex items-center rounded-xl bg-[#0A4DA2] px-3 py-1.5 text-[9px] font-semibold text-white shrink-0">
                          Günü Tamamla
                        </span>
                      </div>
                    </div>

                    <div className="w-[92%] rounded-b-xl border border-t-0 border-[#E5E5EA] bg-[#EFEFF2] px-3 py-1.5 flex items-center justify-between text-[8.5px] text-[#6E6E73]">
                      <span className="truncate font-medium">5. Gün — Docker &amp; Test</span>
                      <span>Sonraki</span>
                    </div>
                  </div>

                  {/* Mobile Bottom Interview CTA Pill */}
                  <div className="rounded-2xl bg-[#0A4DA2] px-3.5 py-2.5 flex items-center justify-center gap-1.5 text-[10px] font-semibold text-white shadow-sm">
                    <MessageSquareCode className="h-3.5 w-3.5" />
                    <span>Adaptif Mülakata Başla</span>
                  </div>
                </div>

                {/* iOS Home Indicator */}
                <div className="pt-3 flex justify-center">
                  <span className="h-[4px] w-24 rounded-full bg-[#1D1D1F]/25" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ================= DESKTOP / TABLET VIEW: Authentic MacBook Pro Frame ================= */}
        <div className="hidden md:block">
        {/* Authentic MacBook Pro Aluminum Lid */}
        <div className="relative rounded-t-[24px] sm:rounded-t-[28px] p-[2.5px] bg-[linear-gradient(180deg,#E2E4E9_0%,#B7BAC2_50%,#8E929B_100%)] shadow-[0_34px_80px_-18px_rgba(29,29,31,0.34),0_12px_30px_-10px_rgba(10,77,162,0.16)]">
          {/* Jet-Black Glass Bezel */}
          <div className="relative rounded-t-[22px] sm:rounded-t-[25.5px] bg-[#0B0C0F] pt-[12px] px-[12px] pb-[15px] sm:pt-[14px] sm:px-[14px] sm:pb-[18px]">
            {/* MacBook Pro Camera Notch */}
            <div className="absolute left-1/2 top-[11px] sm:top-[13px] z-20 flex h-[14px] w-[84px] -translate-x-1/2 items-center justify-center gap-1.5 rounded-b-[9px] bg-[#0B0C0F]">
              <span className="h-[4.5px] w-[4.5px] rounded-full bg-[#1F2937] ring-1 ring-[#374151]" />
              <span className="h-[3px] w-[3px] rounded-full bg-[#2E7D5B]/80" />
            </div>

            {/* Inner Retina Screen Display */}
            <div className="relative overflow-hidden rounded-[10px] sm:rounded-[12px] border border-white/10 bg-[#F5F5F7] text-[#1D1D1F]">
              {/* Subtle Retina glass reflection */}
              <div className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(122deg,rgba(255,255,255,0.20)_0%,transparent_34%,transparent_100%)]" />

              {LAPTOP_MOCKUP_CONFIG.screenshotSrc ? (
                <Image
                  src={LAPTOP_MOCKUP_CONFIG.screenshotSrc}
                  alt={LAPTOP_MOCKUP_CONFIG.screenshotAlt}
                  width={1440}
                  height={900}
                  priority
                  className="h-auto w-full object-cover"
                />
              ) : (
                <>
                  {/* Roadmap Screen Body */}
                  <div className="p-3 sm:p-4 pt-5 sm:pt-6 space-y-2.5">
                    {/* Role Header */}
                    <div className="flex items-center justify-between">
                      <p className="text-[13.5px] sm:text-[15px] font-semibold tracking-tight text-[#1D1D1F]">
                        Junior Backend Developer (Python)
                      </p>
                      <span className="text-[8.5px] font-medium text-[#6E6E73]">
                        3 / 7 tamamlandı
                      </span>
                    </div>

                    {/* 3 Metric Cards: CV Uyum Skoru + Yol Haritası + Sıradaki Adım */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-xl border border-[#E5E5EA] bg-white p-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[8px] font-medium text-[#6E6E73]">
                            Mevcut CV Uyum Skoru
                          </span>
                          <Target className="h-3 w-3 text-[#0A4DA2]" />
                        </div>
                        <div className="mt-1 flex items-baseline gap-1.5">
                          <span className="text-[17px] font-semibold text-[#1D1D1F] leading-none">
                            %74
                          </span>
                          <span className="rounded-full bg-[#EBF5F0] px-1.5 py-0.5 text-[7.5px] font-semibold text-[#2E7D5B]">
                            +18 puan
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F5F5F7]">
                          <div className="h-full w-[74%] rounded-full bg-[#0A4DA2]" />
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#E5E5EA] bg-white p-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[8px] font-medium text-[#6E6E73]">
                            Yol Haritası İlerlemesi
                          </span>
                          <CalendarCheck2 className="h-3 w-3 text-[#2E7D5B]" />
                        </div>
                        <div className="mt-1 flex items-baseline gap-1">
                          <span className="text-[17px] font-semibold text-[#1D1D1F] leading-none">
                            3/7
                          </span>
                          <span className="text-[8px] text-[#6E6E73]">Gün</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F5F5F7]">
                          <div className="h-full w-[43%] rounded-full bg-[#2E7D5B]" />
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#E5E5EA] bg-white p-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[8px] font-medium text-[#6E6E73]">
                            Sıradaki Adım
                          </span>
                          <Sparkles className="h-3 w-3 text-[#0A4DA2]" />
                        </div>
                        <p className="mt-1 text-[8px] font-semibold uppercase text-[#0A4DA2]">
                          GÜN 4 • 120 dk
                        </p>
                        <p className="text-[9px] font-semibold text-[#1D1D1F] truncate">
                          FastAPI &amp; PostgreSQL
                        </p>
                      </div>
                    </div>

                    {/* "Bu ilana ne kadar hazırsın?" Readiness Card */}
                    <div className="rounded-xl border border-[#E5E5EA] bg-white p-2.5 sm:p-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-[11px] font-semibold text-[#1D1D1F]">
                            Bu ilana ne kadar hazırsın?
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#EBF5F0] px-1.5 py-0.5 text-[7.5px] font-medium text-[#2E7D5B]">
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              Python &amp; REST API
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#EBF5F0] px-1.5 py-0.5 text-[7.5px] font-medium text-[#2E7D5B]">
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              Git &amp; SQL
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#EDF4FC] px-1.5 py-0.5 text-[7.5px] font-medium text-[#0A4DA2]">
                              <XCircle className="h-2.5 w-2.5" />
                              Docker Compose
                            </span>
                          </div>
                        </div>

                        <div className="shrink-0 rounded-xl bg-[#F5F5F7] border border-[#E5E5EA] px-3 py-1.5 text-center min-w-[82px]">
                          <p className="text-[7px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                            Hazırlık Yüzdesi
                          </p>
                          <p className="text-[16px] font-semibold text-[#2E7D5B] leading-tight">
                            %78
                          </p>
                          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#E5E5EA]">
                            <div className="h-full w-[78%] rounded-full bg-[#2E7D5B]" />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Centered Vertical-Oval Day Selector Strip */}
                    <div className="flex items-center justify-center gap-1.5">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full border border-[#E5E5EA] bg-white text-[#6E6E73]">
                        <ChevronLeft className="h-3 w-3" />
                      </span>
                      {MOCK_DAYS.map((d) => (
                        <span
                          key={d.num}
                          className={`flex flex-col items-center justify-center w-6 h-8 rounded-full text-[9px] font-bold leading-none ${
                            d.active
                              ? "bg-[#0A4DA2] text-white shadow-sm"
                              : d.done
                              ? "bg-[#EBF5F0] text-[#2E7D5B] border border-[#2E7D5B]/30"
                              : "bg-white text-[#6E6E73] border border-[#E5E5EA]"
                          }`}
                        >
                          {d.done && <Check className="h-2 w-2 mb-0.5" strokeWidth={3} />}
                          <span>{d.num}.</span>
                        </span>
                      ))}
                      <span className="flex h-5 w-5 items-center justify-center rounded-full border border-[#E5E5EA] bg-white text-[#6E6E73]">
                        <ChevronRight className="h-3 w-3" />
                      </span>
                    </div>

                    {/* Active Foreground Day Card */}
                    <div className="rounded-2xl border border-[#E5E5EA] bg-white p-2.5 sm:p-3 shadow-sm space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F5F5F7] text-[10px] font-semibold text-[#1D1D1F]">
                            4
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-[7.5px] text-[#6E6E73]">
                              <span className="font-semibold uppercase">GÜN 4</span>
                              <span className="inline-flex items-center gap-0.5">
                                <Clock className="h-2 w-2" />
                                120 dk
                              </span>
                            </div>
                            <p className="text-[10.5px] font-semibold text-[#1D1D1F] truncate">
                              FastAPI &amp; PostgreSQL Entegrasyonu
                            </p>
                          </div>
                        </div>
                        <span className="text-[8px] font-medium text-[#6E6E73] shrink-0">
                          2/3 tamamlandı
                        </span>
                      </div>

                      <div className="space-y-1">
                        {MOCK_TASKS.map((t, idx) => (
                          <div
                            key={idx}
                            className={`flex items-center gap-2 rounded-lg border px-2 py-1 text-[8.5px] ${
                              t.done
                                ? "bg-[#EBF5F0]/60 border-[#2E7D5B]/25 text-[#6E6E73] line-through"
                                : "bg-[#F5F5F7]/60 border-[#E5E5EA] text-[#1D1D1F]"
                            }`}
                          >
                            <span
                              className={`flex h-3 w-3 shrink-0 items-center justify-center rounded border ${
                                t.done
                                  ? "bg-[#2E7D5B] border-[#2E7D5B] text-white"
                                  : "bg-white border-[#C7C7CC]"
                              }`}
                            >
                              {t.done && <Check className="h-2 w-2" strokeWidth={3} />}
                            </span>
                            <span className="truncate">{t.text}</span>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <div className="inline-flex items-center gap-1 rounded-lg border border-[#E5E5EA] bg-[#EDF4FC]/70 px-2 py-1 text-[8px] text-[#0A4DA2] truncate">
                          <BookOpen className="h-2.5 w-2.5 shrink-0" />
                          <span className="truncate font-medium">
                            FastAPI Official Docs
                          </span>
                          <ExternalLink className="h-2 w-2 shrink-0" />
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="inline-flex items-center gap-1 rounded-lg border border-[#E5E5EA] bg-white px-2 py-1 text-[8px] font-medium text-[#1D1D1F]">
                            <CalendarPlus className="h-2.5 w-2.5 text-[#0A4DA2]" />
                            Takvime Ekle
                          </span>
                          <span className="inline-flex items-center rounded-lg bg-[#0A4DA2] px-2.5 py-1 text-[8px] font-medium text-white">
                            Günü Tamamla
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Authentic MacBook Pro Unibody Aluminum Base */}
        <div className="relative mx-auto h-[14px] sm:h-[16px] w-[108%] -translate-x-[3.7%] rounded-b-[16px] rounded-t-[2px] border-x border-b border-[#AEB2BA] bg-[linear-gradient(180deg,#EAECEF_0%,#D2D5DC_48%,#A8ACB5_100%)] shadow-[0_18px_36px_-10px_rgba(29,29,31,0.34)]">
          {/* Center Thumb Opening Indentation */}
          <div className="mx-auto h-[5px] w-[16%] rounded-b-[6px] bg-[linear-gradient(180deg,#8F939C_0%,#B7BAC2_100%)] shadow-inner" />
        </div>
        {/* Subtle MacBook rubber feet */}
        <div className="mx-auto flex w-[92%] justify-between px-6">
          <span className="h-[3px] w-7 rounded-b-full bg-[#3A3A3C]/70" />
          <span className="h-[3px] w-7 rounded-b-full bg-[#3A3A3C]/70" />
        </div>
        </div>
      </div>
    </motion.figure>
  );
}
