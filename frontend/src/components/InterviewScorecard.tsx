"use client";

import { motion } from "framer-motion";
import {
  Download,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  RotateCcw,
  ArrowRight,
} from "lucide-react";
import type { InterviewState } from "@/lib/types";
import { renderBoldText } from "@/lib/formatText";

interface InterviewScorecardProps {
  interview: InterviewState;
  onRestart: () => void;
  restarting: boolean;
}

function buildMarkdownReport(interview: InterviewState): string {
  const report = interview.final_report;
  if (!report) return "";

  const lines: string[] = [
    `# PathForge — Adaptif Mülakat Karnesi`,
    ``,
    `- **Hedef Pozisyon:** ${interview.target_role}`,
    `- **Genel Mülakat Skoru:** ${report.overall_score} / 100`,
    `- **Odak Yetkinlikler:** ${interview.focus_skills.join(", ")}`,
    ``,
    `## Genel Değerlendirme`,
    report.summary,
    ``,
    `## Güçlü Yönler`,
    ...report.strengths.map((s) => `- ${s}`),
    ``,
    `## Geliştirilmesi Gereken Konular`,
    ...report.improvements.map((i) => `- ${i}`),
    ``,
    `## Nasıl Daha Güçlü Cevap Verilebilirdi?`,
    ...report.sample_answers.flatMap((item, idx) => [
      `### ${idx + 1}. ${item.skill} (${item.user_score}/10)`,
      `**Soru:** ${item.question}`,
      ``,
      `**Örnek Güçlü Yanıt:** ${item.strong_answer}`,
      ``,
    ]),
    `## Önerilen Sonraki Adımlar`,
    ...report.recommended_next_steps.map((step) => `- ${step}`),
    ``,
  ];
  return lines.join("\n");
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
      ? "text-[#B26A00]"
      : "text-[#B26A00]";

  const barColor =
    report.overall_score >= 75
      ? "bg-[#2E7D5B]"
      : report.overall_score >= 50
      ? "bg-[#B26A00]"
      : "bg-[#B26A00]";

  function handleDownloadMarkdown() {
    const md = buildMarkdownReport(interview);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pathforge-mulakat-karnesi-${interview.id.slice(0, 8)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="space-y-6"
    >
      {/* Top Score Header Card */}
      <div className="apple-card p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-[26px] sm:text-[32px] font-semibold tracking-tight text-[#1D1D1F]">
              Mülakat Karnesi
            </h1>
            <p className="text-[15px] text-[#6E6E73] leading-relaxed">
              {renderBoldText(report.summary)}
            </p>
          </div>

          <div className="shrink-0 rounded-3xl bg-[#F5F5F7] border border-black/[0.05] px-7 py-5 text-center min-w-[165px]">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[#6E6E73]">
              Genel Skor
            </p>
            <div className="mt-1 flex items-baseline justify-center gap-1">
              <span
                className={`text-[44px] font-semibold tracking-tight leading-none ${scoreColor}`}
              >
                {report.overall_score}
              </span>
              <span className="text-[16px] font-medium text-[#86868B]">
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

        {/* Action Buttons */}
        <div className="no-print mt-6 pt-5 border-t border-black/[0.06] flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="apple-btn-primary text-[14px] py-2.5 px-4"
          >
            <Download className="h-4 w-4" />
            Markdown İndir (.md)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="apple-btn-secondary text-[14px]"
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
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="apple-card p-6">
          <div className="flex items-center gap-2 mb-4">
            <CheckCircle2 className="h-5 w-5 text-[#2E7D5B]" />
            <h2 className="text-[18px] font-semibold tracking-tight text-[#1D1D1F]">
              Güçlü Yönlerin
            </h2>
          </div>
          <ul className="space-y-2.5">
            {report.strengths.map((item, i) => (
              <li
                key={i}
                className="flex items-start gap-2.5 text-[14px] text-[#1D1D1F] leading-relaxed"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2E7D5B]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="apple-card p-6">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="h-5 w-5 text-[#B26A00]" />
            <h2 className="text-[18px] font-semibold tracking-tight text-[#1D1D1F]">
              Geliştirilmesi Gereken Konular
            </h2>
          </div>
          <ul className="space-y-2.5">
            {report.improvements.map((item, i) => (
              <li
                key={i}
                className="flex items-start gap-2.5 text-[14px] text-[#1D1D1F] leading-relaxed"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B26A00]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Sample Strong Answers */}
      {report.sample_answers.length > 0 && (
        <div className="apple-card p-6 sm:p-7">
          <div className="mb-5">
            <h2 className="text-[20px] font-semibold tracking-tight text-[#1D1D1F]">
              Nasıl Daha Güçlü Cevap Verilebilirdi?
            </h2>
            <p className="text-[14px] text-[#6E6E73] mt-0.5">
              Mülakatta sorulan her teknik soru için mülakatta öne çıkacak
              yapılandırılmış örnek yanıtlar.
            </p>
          </div>

          <div className="space-y-4">
            {report.sample_answers.map((item, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/55 p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-lg bg-[#0A4DA2]/10 px-2.5 py-1 text-[12px] font-semibold text-[#0A4DA2]">
                    {item.skill}
                  </span>
                  <span className="text-[12px] font-semibold text-[#6E6E73]">
                    Senin Puanın: {item.user_score}/10
                  </span>
                </div>
                <p className="text-[14px] font-medium text-[#1D1D1F]">
                  Soru: {item.question}
                </p>
                <div className="rounded-xl bg-white border border-black/[0.05] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2E7D5B] mb-1">
                    Güçlü Örnek Yanıt
                  </p>
                  <p className="text-[14px] text-[#1D1D1F]/90 leading-relaxed">
                    {renderBoldText(item.strong_answer)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
