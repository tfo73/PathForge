"use client";

import { motion } from "framer-motion";
import {
  Printer,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
} from "lucide-react";
import type { InterviewState } from "@/lib/types";
import { renderBoldText } from "@/lib/formatText";

interface InterviewScorecardProps {
  interview: InterviewState;
  onRestart: () => void;
  restarting: boolean;
}

export default function InterviewScorecard({
  interview,
  onRestart,
  restarting,
}: InterviewScorecardProps) {
  const report = interview.final_report;
  if (!report) return null;

  const scoreColor =
    report.overall_score >= 75
      ? "text-[#2E7D5B]"
      : report.overall_score >= 50
      ? "text-[#0A4DA2]"
      : "text-[#B26A00]";

  const barColor =
    report.overall_score >= 75
      ? "bg-[#2E7D5B]"
      : report.overall_score >= 50
      ? "bg-[#0A4DA2]"
      : "bg-[#B26A00]";

  const formattedDate = new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(
    interview.created_at ? new Date(interview.created_at) : new Date()
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25 }}
      className="space-y-6 print:space-y-4"
    >
      {/* Print-Only Official PathForge Branded PDF Letterhead */}
      <div className="hidden print:flex items-center justify-between gap-4 pb-4 border-b-2 border-[#0A4DA2]">
        <div className="flex items-center gap-3">
          <img
            src="/appIcon.jpeg"
            alt="PathForge"
            className="h-11 w-11 rounded-xl object-cover grayscale contrast-125 border border-[#E5E5EA]"
          />
          <div>
            <p className="text-[19px] font-bold tracking-tight text-[#1D1D1F] leading-tight">
              PathForge
            </p>
            <p className="text-[11px] font-medium text-[#6E6E73]">
              Potansiyelinden Geleceğine • Adaptif Mülakat Değerlendirme Raporu
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[12px] font-semibold text-[#0A4DA2]">
            {interview.target_role}
          </p>
          <p className="text-[10.5px] text-[#6E6E73] mt-0.5">
            Rapor Tarihi: {formattedDate}
          </p>
        </div>
      </div>

      {/* Top Score Header Card */}
      <div className="apple-card p-6 sm:p-8 print:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 print:flex-row print:items-center">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-[26px] sm:text-[32px] print:text-[20px] font-semibold tracking-tight text-[#1D1D1F]">
              Mülakat Karnesi
            </h1>
            <p className="hidden print:block text-[12px] font-semibold text-[#0A4DA2]">
              Hedef Pozisyon: {interview.target_role}
            </p>
            <p className="text-[15px] print:text-[12.5px] text-[#6E6E73] leading-relaxed">
              {renderBoldText(report.summary)}
            </p>
          </div>

          <div className="shrink-0 rounded-3xl bg-[#F5F5F7] border border-black/[0.05] px-7 py-5 print:px-5 print:py-3.5 text-center min-w-[165px] print:min-w-[140px]">
            <p className="text-[12px] print:text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73]">
              Genel Skor
            </p>
            <div className="mt-1 flex items-baseline justify-center gap-1">
              <span
                className={`text-[44px] print:text-[34px] font-semibold tracking-tight leading-none ${scoreColor}`}
              >
                {report.overall_score}
              </span>
              <span className="text-[16px] print:text-[13px] font-medium text-[#86868B]">
                /100
              </span>
            </div>
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.08]">
              <motion.div
                className={`h-full rounded-full ${barColor}`}
                initial={{ width: 0 }}
                animate={{ width: `${report.overall_score}%` }}
                transition={{ duration: 0.7, ease: "easeOut" }}
              />
            </div>
          </div>
        </div>

        {/* Action Buttons (Only Print / Save as PDF + Restart) */}
        <div className="no-print mt-6 pt-5 border-t border-black/[0.06] flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="apple-btn-primary text-[14px] py-2.5 px-5"
          >
            <Printer className="h-4 w-4" />
            Yazdır / PDF Kaydet
          </button>
          <button
            type="button"
            onClick={onRestart}
            disabled={restarting}
            className="apple-btn-secondary text-[14px] sm:ml-auto"
          >
            <RotateCcw className="h-4 w-4" />
            {restarting ? "Yeni Oturum Açılıyor..." : "Yeni Mülakat Başlat"}
          </button>
        </div>
      </div>

      {/* Strengths & Improvements */}
      <div className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 gap-5 print:gap-4">
        <div className="apple-card p-6 print:p-4">
          <div className="flex items-center gap-2 mb-4 print:mb-2.5">
            <CheckCircle2 className="h-5 w-5 text-[#2E7D5B]" />
            <h2 className="text-[18px] print:text-[14px] font-semibold tracking-tight text-[#1D1D1F]">
              Güçlü Yönlerin
            </h2>
          </div>
          <ul className="space-y-2.5 print:space-y-1.5">
            {report.strengths.map((item, i) => (
              <li
                key={i}
                className="flex items-start gap-2.5 text-[14px] print:text-[12px] text-[#1D1D1F] leading-relaxed"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2E7D5B]" />
                <span>{renderBoldText(item)}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="apple-card p-6 print:p-4">
          <div className="flex items-center gap-2 mb-4 print:mb-2.5">
            <AlertTriangle className="h-5 w-5 text-[#B26A00]" />
            <h2 className="text-[18px] print:text-[14px] font-semibold tracking-tight text-[#1D1D1F]">
              Geliştirilmesi Gereken Konular
            </h2>
          </div>
          <ul className="space-y-2.5 print:space-y-1.5">
            {report.improvements.map((item, i) => (
              <li
                key={i}
                className="flex items-start gap-2.5 text-[14px] print:text-[12px] text-[#1D1D1F] leading-relaxed"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B26A00]" />
                <span>{renderBoldText(item)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Sample Strong Answers */}
      {report.sample_answers.length > 0 && (
        <div className="apple-card p-6 sm:p-7 print:p-5">
          <div className="mb-5 print:mb-3">
            <h2 className="text-[20px] print:text-[15px] font-semibold tracking-tight text-[#1D1D1F]">
              Nasıl Daha Güçlü Cevap Verilebilirdi?
            </h2>
            <p className="text-[14px] print:text-[11.5px] text-[#6E6E73] mt-0.5">
              Mülakatta sorulan her soru için öne çıkacak yapılandırılmış örnek
              yanıtlar.
            </p>
          </div>

          <div className="space-y-4 print:space-y-3">
            {report.sample_answers.map((item, idx) => (
              <div
                key={idx}
                className="print-avoid-break rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/55 p-5 print:p-3.5 space-y-3 print:space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-lg bg-[#0A4DA2]/10 px-2.5 py-1 text-[12px] print:text-[11px] font-semibold text-[#0A4DA2]">
                    Soru {idx + 1} • {item.skill}
                  </span>
                  <span className="text-[12px] print:text-[11px] font-semibold text-[#6E6E73]">
                    Puan: {item.user_score}/10
                  </span>
                </div>
                <p className="text-[14px] print:text-[12px] font-medium text-[#1D1D1F]">
                  Soru: {item.question}
                </p>
                <div className="rounded-xl bg-white border border-black/[0.05] p-4 print:p-3">
                  <p className="text-[11px] print:text-[10px] font-semibold uppercase tracking-wider text-[#2E7D5B] mb-1">
                    Güçlü Örnek Yanıt
                  </p>
                  <p className="text-[14px] print:text-[11.5px] text-[#1D1D1F]/90 leading-relaxed">
                    {renderBoldText(item.strong_answer)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Print-Only Branded Footer */}
      <div className="hidden print:flex items-center justify-between pt-3 mt-4 border-t border-[#E5E5EA] text-[10px] text-[#6E6E73]">
        <span>
          <strong className="text-[#1D1D1F]">PathForge</strong> — Potansiyelinden
          Geleceğine
        </span>
        <span>Otonom Kariyer Yol Haritası &amp; Adaptif Mülakat Raporu</span>
      </div>
    </motion.div>
  );
}
