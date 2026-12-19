"use client";

import { motion } from "framer-motion";
import {
  Sparkles,
  Compass,
  FileCheck2,
  TrendingUp,
  Video,
  Briefcase,
  Link2,
  FileText,
  type LucideIcon,
} from "lucide-react";

interface FeatureItem {
  title: string;
  description: string;
  icon: LucideIcon;
}

const FEATURES: readonly FeatureItem[] = [
  {
    title: "Yapay Zekâ Destekli Analiz",
    description: "Mevcut yetkinliklerini hedef rol gereksinimleriyle akıllıca eşleştirir.",
    icon: Sparkles,
  },
  {
    title: "Kişiselleştirilmiş Öğrenme",
    description: "Sana özel adım adım gelişim rotası ve önceliklendirilmiş kaynaklar.",
    icon: Compass,
  },
  {
    title: "CV ve Mülakat Desteği",
    description: "Özgeçmişini güçlendir, yapay zekâ destekli mülakat provalarıyla hazırlan.",
    icon: FileCheck2,
  },
  {
    title: "Somut Gelişim Takibi",
    description: "İlerlemeni ölçülebilir skorlar ve haftalık kilometre taşlarıyla izle.",
    icon: TrendingUp,
  },
  {
    title: "Sesli ve Görüntülü Mülakat",
    description:
      "Gerçek zamanlı sesli ve görüntülü mülakat deneyimiyle teknik ve iletişim becerilerini değerlendir.",
    icon: Video,
  },
  {
    title: "Otomatik İş İlanı Eşleştirme",
    description:
      "Yetkinlik profilini ve kariyer hedeflerini güncel iş ilanlarıyla ilişkilendirerek uygun pozisyonlarla eşleştir.",
    icon: Briefcase,
  },
  {
    title: "İlan Linki ile Otomatik Analiz",
    description:
      "Başvurmak istediğin iş ilanının bağlantısını yapıştır; aranan nitelikleri otomatik çekip hazırlık yüzdesini anında hesapla.",
    icon: Link2,
  },
  {
    title: "ATS Uyumlu PDF CV Oluşturucu",
    description:
      "Hedef pozisyonuna ve yetkinliklerine göre düzenlenmiş, ATS uyumlu PDF CV çıktısı oluştur.",
    icon: FileText,
  },
];

export function FeatureStrip() {
  return (
    <section
      id="ozellikler"
      aria-label="Platform Özellikleri"
      className="mx-auto w-full max-w-7xl scroll-mt-[5.5rem] px-5 pb-12 sm:px-8 sm:pb-16 lg:px-10"
    >
      <motion.ul
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
        className="grid grid-cols-1 gap-4 rounded-3xl border border-border bg-surface/60 p-4 shadow-[0_4px_24px_rgba(29,29,31,0.03)] sm:grid-cols-2 sm:p-5 lg:grid-cols-4 lg:gap-5"
      >
        {FEATURES.map((feature) => {
          const Icon = feature.icon;
          return (
            <li
              key={feature.title}
              className="group flex h-full flex-col justify-between rounded-2xl border border-border bg-surface p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/30 hover:shadow-[0_10px_24px_rgba(29,29,31,0.06)]"
            >
              <div>
                <span
                  aria-hidden="true"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-info-bg text-accent transition-colors group-hover:bg-accent group-hover:text-surface"
                >
                  <Icon className="h-5 w-5" />
                </span>
                <h2 className="mt-4 text-[1rem] font-bold tracking-[-0.015em] text-ink">
                  {feature.title}
                </h2>
                <p className="mt-1.5 text-[0.875rem] leading-relaxed text-ink-secondary">
                  {feature.description}
                </p>
              </div>
            </li>
          );
        })}
      </motion.ul>
    </section>
  );
}
