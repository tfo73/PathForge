"use client";

import { motion } from "framer-motion";
import { Award, Clock, Layers, Target } from "lucide-react";
import type { PlanDetail } from "@/lib/types";

interface RoadmapVisualOverviewProps {
  plan: PlanDetail;
}

const LEVEL_INFO: Record<
  string,
  { label: string; bars: number; note: string }
> = {
  student: {
    label: "Başlangıç",
    bars: 1,
    note: "Temelden uygulamaya yumuşak geçişli, bağlantılı adımlarla ilerler.",
  },
  career_switch: {
    label: "Kariyer Geçişi",
    bars: 1,
    note: "Mevcut geçmişini koruyup hedef alandaki pratik eksikleri kapatır.",
  },
  junior: {
    label: "Junior",
    bars: 2,
    note: "Bilinen temelleri tekrar etmeden doğrudan uygulamalı pratiklere odaklanır.",
  },
  mid: {
    label: "Orta Seviye",
    bars: 3,
    note: "Derinleştirme, kalite, yöntem ve kapsamlı uygulamalarla ilerler.",
  },
  senior: {
    label: "İleri Seviye",
    bars: 4,
    note: "İleri düzey vaka analizleri, tasarım ve uzmanlık pratiğine odaklanır.",
  },
};

export default function RoadmapVisualOverview({
  plan,
}: RoadmapVisualOverviewProps) {
  if (!plan.days || plan.days.length === 0) return null;

  const matchedCount = plan.skill_gap.matched.length;
  const partialCount = plan.skill_gap.partial.length;
  const missingCount = plan.skill_gap.missing.length;
  const totalSkills = Math.max(1, matchedCount + partialCount + missingCount);

  const matchedPct = (matchedCount / totalSkills) * 100;
  const partialPct = (partialCount / totalSkills) * 100;
  const missingPct = (missingCount / totalSkills) * 100;

  // SVG Donut ring geometry
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const matchedLen = (matchedPct / 100) * circumference;
  const partialLen = (partialPct / 100) * circumference;
  const missingLen = (missingPct / 100) * circumference;

  const totalMinutes = plan.days.reduce(
    (sum, d) => sum + (d.estimated_minutes || 60),
    0
  );
  const totalHours = (totalMinutes / 60).toFixed(1);

  const levelMeta =
    LEVEL_INFO[plan.experience_level || "junior"] || LEVEL_INFO.junior;

  const matchedPreview = plan.skill_gap.matched.slice(0, 2).join(", ");
  const missingPreview = plan.skill_gap.missing.slice(0, 3).join(", ");
  const personalizedSummary =
    matchedPreview && missingPreview
      ? `Mevcut ${matchedPreview} birikiminin üzerine ${missingPreview} alanlarını ekleyerek ${plan.target_role} hedefine adım adım hazırlanıyorsun.`
      : missingPreview
      ? `${plan.target_role} hedefi için öncelikle ${missingPreview} yetkinliklerini sıfırdan pratiğe taşıyacak şekilde planlandı.`
      : matchedPreview
      ? `${matchedPreview} alanlarındaki güçlü temelini ${plan.target_role} seviyesinde ileri pratiklerle pekiştiriyorsun.`
      : levelMeta.note;

  // Map focus skills (missing + partial) to matching roadmap days
  const focusSkills = [
    ...plan.skill_gap.missing.map((s) => ({ name: s, type: "missing" as const })),
    ...plan.skill_gap.partial.map((s) => ({ name: s, type: "partial" as const })),
  ].slice(0, 6);

  const skillTracks = focusSkills.map((skill, idx) => {
    const tokens = skill.name
      .toLowerCase()
      .split(/[\s/&(),.-]+/)
      .filter((t) => t.length >= 2);
    const matchingDays = plan.days.filter((d) => {
      const hay = `${d.topic} ${d.tasks.join(" ")}`.toLowerCase();
      return tokens.some((tok) => hay.includes(tok));
    });
    const assignedDays =
      matchingDays.length > 0
        ? matchingDays
        : [plan.days[idx % plan.days.length]];
    const doneInTrack = assignedDays.filter((d) => d.is_completed).length;
    const pct = Math.round((doneInTrack / assignedDays.length) * 100);
    return {
      ...skill,
      doneCount: doneInTrack,
      totalCount: assignedDays.length,
      pct,
    };
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="apple-card p-6 space-y-6"
    >
      {/* Two Equal-Size Side-by-Side Visual Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {/* Card 1: Animated Skill Distribution SVG Donut */}
        <div className="rounded-2xl bg-[#F5F5F7]/80 border border-[#E5E5EA] p-5 flex items-center gap-5 min-h-[184px]">
          <div className="relative h-28 w-28 shrink-0">
            <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
              <circle
                cx="55"
                cy="55"
                r={radius}
                fill="none"
                stroke="#E5E5EA"
                strokeWidth="10"
              />
              <motion.circle
                cx="55"
                cy="55"
                r={radius}
                fill="none"
                stroke="#2E7D5B"
                strokeWidth="10"
                strokeLinecap="round"
                initial={{ strokeDasharray: `0 ${circumference}` }}
                animate={{ strokeDasharray: `${matchedLen} ${circumference}` }}
                transition={{ duration: 0.75, ease: "easeOut" }}
                strokeDashoffset={0}
              />
              <motion.circle
                cx="55"
                cy="55"
                r={radius}
                fill="none"
                stroke="#0A4DA2"
                strokeWidth="10"
                initial={{ strokeDasharray: `0 ${circumference}` }}
                animate={{ strokeDasharray: `${partialLen} ${circumference}` }}
                transition={{ duration: 0.75, delay: 0.12, ease: "easeOut" }}
                strokeDashoffset={-matchedLen}
              />
              <motion.circle
                cx="55"
                cy="55"
                r={radius}
                fill="none"
                stroke="#B26A00"
                strokeWidth="10"
                initial={{ strokeDasharray: `0 ${circumference}` }}
                animate={{ strokeDasharray: `${missingLen} ${circumference}` }}
                transition={{ duration: 0.75, delay: 0.24, ease: "easeOut" }}
                strokeDashoffset={-(matchedLen + partialLen)}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[20px] font-semibold tracking-tight text-[#1D1D1F]">
                %{plan.current_match_score}
              </span>
              <span className="text-[10px] font-medium text-[#6E6E73]">
                Uyum
              </span>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#1D1D1F]">
              <Target className="h-4 w-4 text-[#0A4DA2]" />
              <span>Yetkinlik Dağılımı</span>
            </div>
            <div className="space-y-1.5 text-[12.5px]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[#1D1D1F]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#2E7D5B]" />
                  Eşleşen
                </span>
                <span className="font-semibold text-[#1D1D1F]">
                  {matchedCount} ({Math.round(matchedPct)}%)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[#1D1D1F]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#0A4DA2]" />
                  Kısmi
                </span>
                <span className="font-semibold text-[#1D1D1F]">
                  {partialCount} ({Math.round(partialPct)}%)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[#1D1D1F]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#B26A00]" />
                  Odak / Eksik
                </span>
                <span className="font-semibold text-[#1D1D1F]">
                  {missingCount} ({Math.round(missingPct)}%)
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Calculated Candidate Level & Study Summary (Equal Size) */}
        <div className="rounded-2xl bg-[#EDF4FC]/60 border border-[#E5E5EA] p-5 flex flex-col justify-between min-h-[184px]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#1D1D1F]">
              <Award className="h-4 w-4 text-[#0A4DA2]" />
              <span>Plan Özetin</span>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#E5E5EA] px-2.5 py-0.5 text-[11.5px] font-medium text-[#6E6E73]">
              <Clock className="h-3 w-3 text-[#0A4DA2]" />
              ~{totalHours} saat
            </span>
          </div>

          <div className="space-y-2.5 my-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[18px] font-semibold tracking-tight text-[#1D1D1F]">
                {levelMeta.label}
              </span>
              <div className="flex items-center gap-1.5" aria-label="Seviye göstergesi">
                {[1, 2, 3, 4].map((step) => (
                  <motion.span
                    key={step}
                    initial={{ scaleY: 0.2, opacity: 0 }}
                    animate={{ scaleY: 1, opacity: 1 }}
                    transition={{ duration: 0.35, delay: step * 0.08 }}
                    className={`w-6 h-2 rounded-full ${
                      step <= levelMeta.bars ? "bg-[#0A4DA2]" : "bg-[#E5E5EA]"
                    }`}
                  />
                ))}
              </div>
            </div>
            <p className="text-[13px] text-[#6E6E73] leading-relaxed">
              {personalizedSummary}
            </p>
          </div>
        </div>
      </div>

      {/* Skill Coverage Tracks (Animated bars, exact 0% when 0 completed) */}
      {skillTracks.length > 0 && (
        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#1D1D1F]">
            <Layers className="h-3.5 w-3.5 text-[#0A4DA2]" />
            <span>Hedef Yetkinliklere Göre Yol Haritası Kapsamı</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {skillTracks.map((track, idx) => (
              <div
                key={track.name}
                className="rounded-xl bg-[#F5F5F7]/75 border border-[#E5E5EA] px-3.5 py-3 space-y-2"
              >
                <p className="text-[13px] font-semibold text-[#1D1D1F] truncate">
                  {track.name}
                </p>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E5EA]">
                  <motion.div
                    className="h-full rounded-full bg-[#2E7D5B]"
                    initial={{ width: "0%" }}
                    animate={{ width: `${track.pct}%` }}
                    transition={{
                      duration: 0.65,
                      delay: 0.08 + idx * 0.05,
                      ease: "easeOut",
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11.5px] text-[#6E6E73]">
                  <span>
                    {track.doneCount}/{track.totalCount} gün tamamlandı
                  </span>
                  <span className="font-semibold text-[#1D1D1F]">
                    %{track.pct}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
