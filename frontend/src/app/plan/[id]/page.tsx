"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  Copy,
  Check,
  MessageSquareCode,
  Sparkles,
  Target,
  CalendarCheck2,
  ArrowRight,
  Cpu,
  ChevronDown,
  AlertCircle,
  Loader2,
  FileCheck2,
  Briefcase,
  CheckCircle2,
  XCircle,
  Github,
  Linkedin,
  ExternalLink,
  Star,
  CalendarPlus,
  Download,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import SkillGapCard from "@/components/SkillGapCard";
import RoadmapDayStack from "@/components/RoadmapDayStack";
import CertificateCard from "@/components/CertificateCard";
import RoadmapVisualOverview from "@/components/RoadmapVisualOverview";
import { useAuth } from "@/components/AuthProvider";
import { syncPlanMetaToCloud } from "@/lib/cloudSync";
import {
  generatePlanRoadmap,
  getPlan,
  savePlanToHistory,
} from "@/lib/api";
import {
  downloadRoadmapIcs,
  getTodayIsoLocal,
  GOOGLE_CALENDAR_IMPORT_URL,
} from "@/lib/calendar";
import type { CompleteDayResult, PlanDetail } from "@/lib/types";

export default function PlanDetailPage() {
  const params = useParams<{ id: string }>();
  const planId = params?.id || "";

  const [plan, setPlan] = useState<PlanDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();

  useEffect(() => {
    if (!user || !plan) return;
    void syncPlanMetaToCloud(
      user.id,
      {
        id: plan.id,
        target_role: plan.target_role,
        current_match_score: plan.current_match_score,
        completed_days: plan.completed_days,
        total_days: plan.total_days,
        updated_at: new Date().toISOString(),
      },
      plan
    );
  }, [user, plan]);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [traceOpen, setTraceOpen] = useState(false);
  const [generatingRoadmap, setGeneratingRoadmap] = useState(false);
  const [roadmapError, setRoadmapError] = useState<string | null>(null);
  const [showCalendarPanel, setShowCalendarPanel] = useState(false);
  const [calendarStartDate, setCalendarStartDate] = useState<string>(() =>
    getTodayIsoLocal()
  );
  const [calendarStartTime, setCalendarStartTime] = useState<string>("19:00");
  const [icsDownloaded, setIcsDownloaded] = useState(false);

  async function triggerPhase2Roadmap(targetPlanId: string) {
    setGeneratingRoadmap(true);
    setRoadmapError(null);
    try {
      const updated = await generatePlanRoadmap(targetPlanId);
      setPlan(updated);
      savePlanToHistory({
        id: updated.id,
        target_role: updated.target_role,
        current_match_score: updated.current_match_score,
        completed_days: updated.completed_days,
        total_days: updated.total_days,
        updated_at: new Date().toISOString(),
      });
    } catch (err) {
      setRoadmapError(
        err instanceof Error
          ? err.message
          : "Yol haritası çizilirken bir hata oluştu."
      );
    } finally {
      setGeneratingRoadmap(false);
    }
  }

  useEffect(() => {
    if (!planId) return;
    setLoading(true);
    getPlan(planId)
      .then((data) => {
        setPlan(data);
        savePlanToHistory({
          id: data.id,
          target_role: data.target_role,
          current_match_score: data.current_match_score,
          completed_days: data.completed_days,
          total_days: data.total_days,
          updated_at: new Date().toISOString(),
        });
        if (data.roadmap_status === "pending" && data.days.length === 0) {
          triggerPhase2Roadmap(data.id);
        }
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : "Plan detayları yüklenemedi."
        );
      })
      .finally(() => setLoading(false));
  }, [planId]);

  function handleCopyLink() {
    if (typeof window === "undefined") return;
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    });
  }

  function handleDayUpdated(result: CompleteDayResult, userAnswer: string) {
    setPlan((prev) => {
      if (!prev) return prev;
      const updatedDays = prev.days.map((d) =>
        d.day_number === result.day_number
          ? {
              ...d,
              is_completed: result.is_completed,
              user_check_answer: userAnswer,
              check_feedback: result.check_feedback,
              check_results: result.check_results || d.check_results,
            }
          : d
      );
      const updatedPlan: PlanDetail = {
        ...prev,
        current_match_score: result.current_match_score,
        completed_days: result.completed_days,
        total_days: result.total_days,
        days: updatedDays,
      };
      savePlanToHistory({
        id: updatedPlan.id,
        target_role: updatedPlan.target_role,
        current_match_score: updatedPlan.current_match_score,
        completed_days: updatedPlan.completed_days,
        total_days: updatedPlan.total_days,
        updated_at: new Date().toISOString(),
      });
      return updatedPlan;
    });
  }

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar planId={planId} activeSection="plan" />
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="flex flex-col items-center gap-3 text-[#6E6E73]">
            <Loader2 className="h-7 w-7 animate-spin text-[#0A4DA2]" />
            <p className="text-[14px] font-medium">Yol haritan yükleniyor...</p>
          </div>
        </main>
      </div>
    );
  }

  if (error || !plan) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar activeSection="plan" />
        <main className="flex-1 mx-auto max-w-xl w-full px-4 py-16">
          <div className="apple-card p-8 text-center space-y-4">
            <AlertCircle className="h-10 w-10 text-[#B26A00] mx-auto" />
            <h1 className="text-[22px] font-semibold text-[#1D1D1F]">
              Plan Bulunamadı
            </h1>
            <p className="text-[14px] text-[#6E6E73]">
              {error || "Bu linke ait bir kariyer planı mevcut değil."}
            </p>
            <Link href="/" className="apple-btn-primary inline-flex">
              Yeni Yol Haritası Oluştur
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const nextDay = plan.days.find((d) => !d.is_completed) || null;
  const completionPct =
    plan.total_days > 0
      ? Math.round((plan.completed_days / plan.total_days) * 100)
      : 0;
  const scoreDelta = plan.current_match_score - plan.initial_match_score;

  // Smoothly interpolates readiness color from warm amber (#B26A00) to calm sage green (#2E7D5B) as score increases
  function getReadinessColor(score: number): string {
    const t = Math.max(0, Math.min(1, score / 100));
    // Warm amber (178, 106, 0) -> Olive-teal mid -> Sage green (46, 125, 91)
    const r = Math.round(178 + (46 - 178) * t);
    const g = Math.round(106 + (125 - 106) * t);
    const b = Math.round(0 + (91 - 0) * t);
    return `rgb(${r}, ${g}, ${b})`;
  }
  const readinessColor = plan.job_readiness
    ? getReadinessColor(plan.job_readiness.readiness_score)
    : "#2E7D5B";

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        planId={plan.id}
        activeSection="plan"
        rightSlot={
          <div className="flex items-center gap-2">
            {plan.days.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCalendarPanel((prev) => !prev)}
                className="apple-btn-secondary text-[13px] py-2 px-3"
                title="Tüm yol haritasını Google Takvim'e aktar"
              >
                <CalendarPlus className="h-3.5 w-3.5 text-[#0A4DA2]" />
                <span className="hidden sm:inline">Google Takvim&apos;e Ekle</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyLink}
              className="apple-btn-secondary text-[13px] py-2 px-3"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#2E7D5B]" />
                  <span>Kopyalandı</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Linki Kopyala</span>
                </>
              )}
            </button>
          </div>
        }
      />

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
        {/* Top Expandable Full-Roadmap Google Calendar Sync Panel */}
        {showCalendarPanel && plan.days.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="apple-card p-5 border-[#0A4DA2]/25 bg-[#EDF4FC]/55 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-[15px] font-semibold text-[#1D1D1F] flex items-center gap-2">
                  <CalendarPlus className="h-4 w-4 text-[#0A4DA2]" />
                  Tüm Yol Haritasını Google Takvim&apos;e Ekle ({plan.days.length} Gün)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCalendarPanel(false)}
                className="text-[12px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] self-start sm:self-center"
              >
                Kapat
              </button>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] mb-1">
                  Başlangıç Tarihi
                </label>
                <input
                  type="date"
                  value={calendarStartDate}
                  onChange={(e) => setCalendarStartDate(e.target.value)}
                  className="rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-[13px] text-[#1D1D1F] outline-none focus:border-[#0A4DA2]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] mb-1">
                  Çalışma Saati
                </label>
                <input
                  type="time"
                  value={calendarStartTime}
                  onChange={(e) => setCalendarStartTime(e.target.value)}
                  className="rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-[13px] text-[#1D1D1F] outline-none focus:border-[#0A4DA2]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  downloadRoadmapIcs({
                    planId: plan.id,
                    targetRole: plan.target_role,
                    days: plan.days,
                    startDateIso: calendarStartDate,
                    startTimeHHMM: calendarStartTime,
                  });
                  setIcsDownloaded(true);
                  setTimeout(() => setIcsDownloaded(false), 4500);
                  window.open(
                    GOOGLE_CALENDAR_IMPORT_URL,
                    "_blank",
                    "noopener,noreferrer"
                  );
                }}
                className="apple-btn-primary text-[13px] py-2 px-4"
              >
                {icsDownloaded ? (
                  <>
                    <Check className="h-4 w-4" />
                    İndirildi — Google Takvim Açıldı
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    Tüm Planı Google Takvim&apos;e Aktar
                  </>
                )}
              </button>
              <a
                href={GOOGLE_CALENDAR_IMPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="apple-btn-secondary text-[13px] py-2 px-3.5"
              >
                <ExternalLink className="h-4 w-4 text-[#0A4DA2]" />
                İçe Aktar Sayfasını Aç
              </a>
            </div>
            <p className="text-[12px] text-[#6E6E73]">
              İpucu: Butona bastığında tüm {plan.days.length} günü içeren <code className="font-mono text-[#1D1D1F]">.ics</code> dosyası iner ve Google Takvim&apos;in İçe Aktar ekranı açılır; inen dosyayı seçip <strong>İçe Aktar</strong>&apos;a basman yeterli.
            </p>
          </motion.div>
        )}
        {/* Page Header + Primary Interview CTA */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-5"
        >
          <div>
            <h1 className="text-[28px] sm:text-[36px] font-semibold tracking-tight text-[#1D1D1F] leading-tight">
              {plan.target_role}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleCopyLink}
              className="apple-btn-secondary sm:hidden text-[14px]"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[#2E7D5B]" />
                  Kopyalandı
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Linki Kopyala
                </>
              )}
            </button>

            <Link
              href={`/plan/${plan.id}/interview`}
              className="apple-btn-primary px-6 py-3.5 text-[15px] w-full sm:w-auto"
            >
              <MessageSquareCode className="h-4 w-4" />
              <span>
                {plan.latest_interview?.status === "completed"
                  ? "Mülakat Karnesini Gör / Tekrarla"
                  : plan.latest_interview?.status === "active"
                  ? "Mülakata Devam Et"
                  : "Mülakata Başla"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </motion.div>

        {/* Top Summary Card: 3 Crisp Metrics */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.04 }}
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          {/* Metric 1: Dynamic CV Match Score */}
          <div className="apple-card p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#6E6E73]">
                Mevcut CV Uyum Skoru
              </span>
              <Target className="h-4 w-4 text-[#0A4DA2]" />
            </div>
            <div className="mt-3 flex items-baseline gap-2.5">
              <span className="text-[36px] font-semibold tracking-tight text-[#1D1D1F] leading-none">
                %{plan.current_match_score}
              </span>
              {scoreDelta > 0 && (
                <span className="rounded-full bg-[#2E7D5B]/12 px-2 py-0.5 text-[12px] font-semibold text-[#2E7D5B]">
                  +{scoreDelta} puan
                </span>
              )}
            </div>
            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#F5F5F7]">
              <motion.div
                className="h-full rounded-full bg-[#0A4DA2]"
                initial={{ width: "0%" }}
                animate={{ width: `${plan.current_match_score}%` }}
                transition={{ duration: 0.85, ease: "easeOut" }}
              />
            </div>
          </div>

          {/* Metric 2: Completed Days */}
          <div className="apple-card p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#6E6E73]">
                Tamamlanan Gün
              </span>
              <CalendarCheck2 className="h-4 w-4 text-[#2E7D5B]" />
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              {plan.days.length === 0 ? (
                <span className="text-[20px] font-semibold text-[#6E6E73]">
                  Hazırlanıyor...
                </span>
              ) : (
                <>
                  <span className="text-[36px] font-semibold tracking-tight text-[#1D1D1F] leading-none">
                    {plan.completed_days}
                  </span>
                  <span className="text-[18px] font-medium text-[#86868B]">
                    / {plan.total_days}
                  </span>
                </>
              )}
            </div>
            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#F5F5F7]">
              <motion.div
                className="h-full rounded-full bg-[#2E7D5B]"
                initial={{ width: "0%" }}
                animate={{ width: `${completionPct}%` }}
                transition={{ duration: 0.85, delay: 0.1, ease: "easeOut" }}
              />
            </div>
          </div>

          {/* Metric 3: Next Step */}
          <div className="apple-card p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#6E6E73]">
                Sıradaki Adım
              </span>
              <Sparkles className="h-4 w-4 text-[#0A4DA2]" />
            </div>
            {plan.days.length === 0 ? (
              <div className="mt-3">
                <p className="text-[12px] font-semibold uppercase tracking-wide text-[#0A4DA2]">
                  Yol Haritası Çiziliyor
                </p>
                <p className="mt-1 text-[15px] font-medium text-[#6E6E73]">
                  Günlük görevler birkaç saniye içinde aşağıda belirecek.
                </p>
              </div>
            ) : nextDay ? (
              <div className="mt-3">
                <p className="text-[12px] font-semibold uppercase tracking-wide text-[#0A4DA2]">
                  Gün {nextDay.day_number} • ~{nextDay.estimated_minutes} dk
                </p>
                <p className="mt-1 text-[16px] font-semibold text-[#1D1D1F] leading-snug line-clamp-2">
                  {nextDay.topic}
                </p>
              </div>
            ) : (
              <div className="mt-3">
                <p className="text-[12px] font-semibold uppercase tracking-wide text-[#2E7D5B]">
                  Yol Haritası Tamamlandı
                </p>
                <p className="mt-1 text-[15px] font-semibold text-[#1D1D1F]">
                  Şimdi adaptif teknik mülakata hazırsın.
                </p>
              </div>
            )}
          </div>
        </motion.section>

        {/* Job Description Readiness Card */}
        {plan.job_readiness && plan.job_readiness.has_job_description && (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.05 }}
            className="apple-card p-6 sm:p-7"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 pb-5 border-b border-[#E5E5EA]/70">
              <div className="space-y-1.5 max-w-2xl">
                <h2 className="text-[20px] font-semibold tracking-tight text-[#1D1D1F]">
                  Bu ilana ne kadar hazırsın?
                </h2>
                <p className="text-[14px] text-[#6E6E73] leading-relaxed">
                  {plan.job_readiness.summary}
                </p>
              </div>

              <div className="shrink-0 rounded-2xl bg-[#F5F5F7] border border-[#E5E5EA] px-6 py-4 text-center min-w-[160px]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                  Hazırlık Yüzdesi
                </p>
                <p
                  className="text-[38px] font-semibold tracking-tight leading-tight mt-0.5 transition-colors duration-500"
                  style={{ color: readinessColor }}
                >
                  %{plan.job_readiness.readiness_score}
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E5EA]">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ backgroundColor: readinessColor }}
                    initial={{ width: 0 }}
                    animate={{ width: `${plan.job_readiness.readiness_score}%` }}
                    transition={{ type: "spring", stiffness: 120, damping: 20 }}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-5">
              <div className="rounded-2xl bg-[#2E7D5B]/[0.05] border border-[#2E7D5B]/15 p-4">
                <div className="flex items-center gap-2 mb-2.5">
                  <CheckCircle2 className="h-4 w-4 text-[#2E7D5B]" />
                  <h3 className="text-[13.5px] font-semibold text-[#1D1D1F]">
                    İlanda Karşıladığın Gereksinimler (
                    {plan.job_readiness.matched_requirements.length})
                  </h3>
                </div>
                {plan.job_readiness.matched_requirements.length > 0 ? (
                  <ul className="space-y-1.5">
                    {plan.job_readiness.matched_requirements.map((req, idx) => (
                      <li
                        key={idx}
                        className="text-[13px] text-[#1D1D1F]/85 flex items-start gap-2"
                      >
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#2E7D5B] shrink-0" />
                        <span>{req}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[13px] text-[#6E6E73]">
                    Henüz doğrudan eşleşen ilan maddesi tespit edilmedi.
                  </p>
                )}
              </div>

              <div className="rounded-2xl bg-[#0A4DA2]/[0.04] border border-[#0A4DA2]/30 p-4">
                <div className="flex items-center gap-2 mb-2.5">
                  <XCircle className="h-4 w-4 text-[#0A4DA2]" />
                  <h3 className="text-[13.5px] font-semibold text-[#1D1D1F]">
                    Başvuru Öncesi Kapatman Gerekenler (
                    {plan.job_readiness.missing_requirements.length})
                  </h3>
                </div>
                {plan.job_readiness.missing_requirements.length > 0 ? (
                  <ul className="space-y-1.5">
                    {plan.job_readiness.missing_requirements.map((req, idx) => (
                      <li
                        key={idx}
                        className="text-[13px] text-[#1D1D1F]/85 flex items-start gap-2"
                      >
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#0A4DA2] shrink-0" />
                        <span>{req}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[13px] text-[#6E6E73]">
                    İlandaki tüm ana gereksinimler karşılanıyor.
                  </p>
                )}
              </div>
            </div>
          </motion.section>
        )}

        {/* External Profile Enrichment Card (GitHub Only) */}
        {plan.profile_enrichment?.github && (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.055 }}
            className="apple-card p-6 sm:p-7 space-y-4"
          >
            <div>
              <h2 className="text-[19px] font-semibold tracking-tight text-[#1D1D1F]">
                Bağlı GitHub Profili
              </h2>
              <p className="text-[13.5px] text-[#6E6E73] mt-0.5">
                GitHub profilinden çekilen teknolojiler ve projeler beceri
                analizine dahil edildi.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4">
              {plan.profile_enrichment.github && (
                <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7]/65 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Github className="h-4 w-4 text-[#1D1D1F] shrink-0" />
                      <a
                        href={plan.profile_enrichment.github.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[14px] font-semibold text-[#1D1D1F] hover:text-[#0A4DA2] truncate inline-flex items-center gap-1"
                      >
                        @{plan.profile_enrichment.github.username || "GitHub"}
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {typeof plan.profile_enrichment.github
                        .compatibility_score === "number" && (
                        <span className="rounded-full bg-[#0A4DA2]/12 px-2.5 py-0.5 text-[12px] font-semibold text-[#0A4DA2]">
                          Uyum %{plan.profile_enrichment.github.compatibility_score}
                        </span>
                      )}
                      <span className="rounded-full bg-white border border-[#E5E5EA] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E6E73]">
                        {plan.profile_enrichment.github.status === "fetched"
                          ? `${plan.profile_enrichment.github.public_repos} Repo`
                          : "Sınırlı Erişim"}
                      </span>
                    </div>
                  </div>

                  {typeof plan.profile_enrichment.github.compatibility_score ===
                    "number" && (
                    <div className="space-y-1.5">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E5EA]">
                        <div
                          className="h-full rounded-full bg-[#0A4DA2]"
                          style={{
                            width: `${plan.profile_enrichment.github.compatibility_score}%`,
                          }}
                        />
                      </div>
                      {plan.profile_enrichment.github.compatibility_note && (
                        <p className="text-[12.5px] font-medium text-[#1D1D1F]/85">
                          {plan.profile_enrichment.github.compatibility_note}
                        </p>
                      )}
                    </div>
                  )}

                  <p className="text-[12.5px] text-[#6E6E73]">
                    {plan.profile_enrichment.github.note}
                  </p>

                  {plan.profile_enrichment.github.languages.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {plan.profile_enrichment.github.languages.map((lang) => (
                        <span
                          key={lang}
                          className="rounded-lg bg-white border border-[#E5E5EA] px-2.5 py-0.5 text-[12px] font-medium text-[#1D1D1F]"
                        >
                          {lang}
                        </span>
                      ))}
                    </div>
                  )}

                  {plan.profile_enrichment.github.top_repos.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {plan.profile_enrichment.github.top_repos
                        .slice(0, 3)
                        .map((repo) => (
                          <a
                            key={repo.name}
                            href={repo.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#E5E5EA]/80 px-3 py-2 text-[12.5px] hover:border-[#0A4DA2]/40 transition-colors"
                          >
                            <span className="font-medium text-[#1D1D1F] truncate">
                              {repo.name}
                              {repo.language ? (
                                <span className="ml-1.5 text-[#6E6E73] font-normal">
                                  · {repo.language}
                                </span>
                              ) : null}
                            </span>
                            {repo.stars > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] text-[#6E6E73] shrink-0">
                                <Star className="h-3 w-3 text-[#0A4DA2]" />
                                {repo.stars}
                              </span>
                            )}
                          </a>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.section>
        )}

        {/* Target CV Preview Box */}
        {plan.target_cv_summary &&
          (plan.target_cv_summary.headline ||
            plan.target_cv_summary.added_skills.length > 0) && (
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.06 }}
              className="apple-card p-6 sm:p-7"
            >
              <div className="flex items-start gap-3 mb-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0A4DA2]/10 text-[#0A4DA2]">
                  <FileCheck2 className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-[19px] font-semibold tracking-tight text-[#1D1D1F]">
                    Hedef CV Önizlemesi
                  </h2>
                  <p className="text-[14px] text-[#6E6E73]">
                    Bu yol haritasını tamamladığınızda CV&apos;nize eklenecek
                    yetkinlikler, başarı maddeleri ve sertifikalar.
                  </p>
                </div>
              </div>

              {plan.target_cv_summary.headline && (
                <div className="rounded-2xl bg-[#F5F5F7] border border-[#E5E5EA] px-4 py-3 mb-4">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                    Önerilen CV Başlığı
                  </span>
                  <p className="text-[15px] font-semibold text-[#1D1D1F] mt-0.5">
                    {plan.target_cv_summary.headline}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="rounded-2xl bg-[#F5F5F7]/75 border border-[#E5E5EA] p-4 space-y-2.5">
                  <p className="text-[12px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                    CV&apos;ye Eklenecek Yetkinlikler
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {plan.target_cv_summary.added_skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-xl bg-[#EDF4FC] border border-[#0A4DA2]/20 px-3 py-1 text-[13px] font-medium text-[#0A4DA2]"
                      >
                        + {skill}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#F5F5F7]/75 border border-[#E5E5EA] p-4 space-y-2.5">
                  <p className="text-[12px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                    Eklenecek Sertifikalar
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(plan.target_cv_summary.added_certificates.length > 0
                      ? plan.target_cv_summary.added_certificates
                      : plan.certificates.slice(0, 3).map((c) => c.name)
                    ).map((cert) => (
                      <span
                        key={cert}
                        className="rounded-xl bg-[#EBF5F0] border border-[#2E7D5B]/25 px-3 py-1 text-[13px] font-medium text-[#2E7D5B]"
                      >
                        {cert}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </motion.section>
          )}

        {/* Skill Gap Map */}
        <SkillGapCard skillGap={plan.skill_gap} />

        {/* Day-by-Day Roadmap */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.11 }}
          className="space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 px-1">
            <div>
              <h2 className="text-[22px] font-semibold tracking-tight text-[#1D1D1F]">
                Gün Gün Yol Haritası
              </h2>
              <p className="text-[14px] text-[#6E6E73] mt-0.5">
                Her günü tamamladığında kısa bir doğrulama sorusuyla öğrendiğini
                pekiştir ve uyum skorunu yükselt.
              </p>
            </div>
            <span className="text-[13px] font-medium text-[#6E6E73]">
              {plan.completed_days} / {plan.total_days} tamamlandı
            </span>
          </div>

          {plan.days.length > 0 && <RoadmapVisualOverview plan={plan} />}

          {plan.days.length === 0 ? (
            <div className="apple-card p-6 sm:p-8">
              {roadmapError ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="h-5 w-5 text-[#B26A00] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-[15px] font-semibold text-[#1D1D1F]">
                        Yol haritası çizilemedi
                      </p>
                      <p className="text-[13px] text-[#6E6E73] mt-0.5">
                        {roadmapError}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => triggerPhase2Roadmap(plan.id)}
                    className="apple-btn-primary text-[13.5px] py-2.5 px-4 shrink-0"
                  >
                    Tekrar Dene
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0A4DA2]/10 text-[#0A4DA2]">
                    <Loader2 className="h-5 w-5 animate-spin" />
                  </div>
                  <div>
                    <p className="text-[16px] font-semibold text-[#1D1D1F]">
                      Analizin hazır — Gün gün yol haritan çiziliyor...
                    </p>
                    <p className="text-[13.5px] text-[#6E6E73] mt-0.5">
                      Yukarıdaki beceri boşluğu, ilana hazırlık ve profil uyum
                      sonuçlarını incelerken günlük görevler ve hedef CV
                      önizlemen hazırlanıyor.
                    </p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <RoadmapDayStack
              planId={plan.id}
              targetRole={plan.target_role}
              days={plan.days}
              calendarStartDate={calendarStartDate}
              calendarStartTime={calendarStartTime}
              onDayUpdated={handleDayUpdated}
            />
          )}
        </motion.section>

        {/* Verified Certificates */}
        <CertificateCard certificates={plan.certificates} />

        {/* Collapsible Agent Execution Trace */}
        {plan.agent_trace && plan.agent_trace.length > 0 && (
          <section className="apple-card-sm overflow-hidden">
            <button
              type="button"
              onClick={() => setTraceOpen((prev) => !prev)}
              className="flex w-full items-center justify-between px-6 py-4 text-left hover:bg-[#F5F5F7]/60 transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <Cpu className="h-4 w-4 text-[#0A4DA2]" />
                <span className="text-[14px] font-semibold text-[#1D1D1F]">
                  Agent Çok Adımlı İşlem İzleği ({plan.agent_trace.length} Araç
                  Çalıştırıldı)
                </span>
              </div>
              <ChevronDown
                className={`h-4 w-4 text-[#6E6E73] transition-transform ${
                  traceOpen ? "rotate-180" : ""
                }`}
              />
            </button>
            {traceOpen && (
              <div className="px-6 pb-5 pt-1 border-t border-[#E5E5EA]/70 space-y-2.5">
                {plan.agent_trace.map((step, i) => (
                  <div
                    key={step.tool + i}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 rounded-xl bg-[#F5F5F7] px-4 py-3 text-[13px]"
                  >
                    <div>
                      <span className="font-mono text-[12px] font-semibold text-[#0A4DA2] mr-2">
                        {i + 1}. {step.tool}
                      </span>
                      <span className="text-[#1D1D1F]">{step.summary}</span>
                    </div>
                    <span className="text-[12px] text-[#86868B] shrink-0">
                      {(step.duration_ms / 1000).toFixed(2)}s
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
