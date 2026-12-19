"use client";

import { motion } from "framer-motion";
import { CheckCircle2, AlertCircle, XCircle } from "lucide-react";
import type { SkillGap } from "@/lib/types";

interface SkillGapCardProps {
  skillGap: SkillGap;
}

export default function SkillGapCard({ skillGap }: SkillGapCardProps) {
  const columns = [
    {
      key: "matched",
      title: "Eşleşen Yetkinlikler",
      subtitle: "Mevcut profilinde güçlü",
      items: skillGap.matched,
      icon: CheckCircle2,
      iconColor: "text-[#2E7D5B]",
      pillClass: "bg-[#2E7D5B]/10 text-[#2E7D5B] border-[#2E7D5B]/20",
      countBg: "bg-[#2E7D5B]/12 text-[#2E7D5B]",
      emptyText: "Bu hedef için henüz tam eşleşen yetkinlik bulunmadı.",
    },
    {
      key: "partial",
      title: "Kısmi Yetkinlikler",
      subtitle: "Temel var, derinleştirilmeli",
      items: skillGap.partial,
      icon: AlertCircle,
      iconColor: "text-[#B26A00]",
      pillClass: "bg-[#B26A00]/10 text-[#B26A00] border-[#B26A00]/20",
      countBg: "bg-[#B26A00]/12 text-[#B26A00]",
      emptyText: "Kısmi düzeyde yetkinlik tespit edilmedi.",
    },
    {
      key: "missing",
      title: "Eksik Yetkinlikler",
      subtitle: "Yol haritası ve mülakat odağı",
      items: skillGap.missing,
      icon: XCircle,
      iconColor: "text-[#B26A00]",
      pillClass: "bg-[#B26A00]/10 text-[#B26A00] border-[#B26A00]/20",
      countBg: "bg-[#B26A00]/12 text-[#B26A00]",
      emptyText: "Kritik eksik yetkinlik bulunmadı.",
    },
  ];

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.08 }}
      className="apple-card p-6 sm:p-7"
    >
      <div className="mb-5">
        <h2 className="text-[20px] font-semibold tracking-tight text-[#1D1D1F]">
          Beceri Boşluğu Haritası
        </h2>
        <p className="text-[14px] text-[#6E6E73] mt-0.5">
          CV&apos;ndeki mevcut yetkinliklerin hedef pozisyon gereksinimleriyle
          semantik karşılaştırması.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {columns.map((col) => {
          const Icon = col.icon;
          return (
            <div
              key={col.key}
              className="rounded-2xl bg-[#F5F5F7]/65 border border-black/[0.04] p-4 flex flex-col"
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2">
                  <Icon className={`h-4 w-4 ${col.iconColor}`} />
                  <h3 className="text-[14px] font-semibold text-[#1D1D1F]">
                    {col.title}
                  </h3>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${col.countBg}`}
                >
                  {col.items.length}
                </span>
              </div>
              <p className="text-[12px] text-[#6E6E73] mb-3.5">
                {col.subtitle}
              </p>

              {col.items.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {col.items.map((skill) => (
                    <span
                      key={skill}
                      className={`inline-flex items-center rounded-xl border px-2.5 py-1 text-[13px] font-medium ${col.pillClass}`}
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-[#86868B] italic">
                  {col.emptyText}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </motion.section>
  );
}
