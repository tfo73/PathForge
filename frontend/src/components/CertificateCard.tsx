"use client";

import { motion } from "framer-motion";
import { Award, Clock, ExternalLink } from "lucide-react";
import type { CertificateItem } from "@/lib/types";

interface CertificateCardProps {
  certificates: CertificateItem[];
}

function getCostBadgeStyle(costType: string): string {
  const lower = costType.toLowerCase();
  if (lower.includes("ücretsiz")) {
    return "bg-[#2E7D5B]/12 text-[#2E7D5B] border-[#2E7D5B]/20";
  }
  if (lower.includes("öğrenci") || lower.includes("indirim")) {
    return "bg-[#0A4DA2]/10 text-[#0A4DA2] border-[#0A4DA2]/20";
  }
  return "bg-[#B26A00]/12 text-[#B26A00] border-[#B26A00]/20";
}

function toSafeExternalUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // ignore malformed URL
  }
  return "#";
}

export default function CertificateCard({ certificates }: CertificateCardProps) {
  if (!certificates || certificates.length === 0) return null;

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.14 }}
      className="apple-card p-6 sm:p-7"
    >
      <div className="flex items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="text-[20px] font-semibold tracking-tight text-[#1D1D1F]">
            Önerilen Sertifikalar
          </h2>
          <p className="text-[14px] text-[#6E6E73] mt-0.5">
            Hedef pozisyonda CV&apos;ni somut olarak güçlendiren doğrulanmış
            sertifika programları.
          </p>
        </div>
        <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3 py-1 text-[12px] font-medium text-[#6E6E73]">
          <Award className="h-3.5 w-3.5 text-[#0A4DA2]" />
          {certificates.length} Sertifika
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {certificates.map((cert) => (
          <a
            key={cert.name}
            href={toSafeExternalUrl(cert.url)}
            target="_blank"
            rel="noopener noreferrer"
            className="group rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/50 p-5 transition-all duration-200 hover:bg-white hover:shadow-apple-hover flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-start justify-between gap-3 mb-2">
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getCostBadgeStyle(
                    cert.cost_type
                  )}`}
                >
                  {cert.cost_type}
                </span>
                <ExternalLink className="h-4 w-4 shrink-0 text-[#86868B] transition-colors group-hover:text-[#0A4DA2]" />
              </div>

              <h3 className="text-[15px] font-semibold text-[#1D1D1F] group-hover:text-[#0A4DA2] transition-colors leading-snug">
                {cert.name}
              </h3>
              <p className="text-[13px] font-medium text-[#6E6E73] mt-0.5">
                {cert.provider}
              </p>

              {cert.reason && (
                <p className="text-[13px] text-[#6E6E73] mt-2.5 leading-relaxed">
                  {cert.reason}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#6E6E73] pt-2 border-t border-black/[0.05]">
              <Clock className="h-3.5 w-3.5 text-[#86868B]" />
              <span>Tahmini süre: {cert.duration}</span>
            </div>
          </a>
        ))}
      </div>
    </motion.section>
  );
}
