"use client";

import { useEffect, useState } from "react";
import LoadingSteps, { type LiveStepState } from "@/components/LoadingSteps";

interface ScorecardGeneratingViewProps {
  targetRole: string;
}

const SCORECARD_STEPS: LiveStepState[] = [
  {
    step: 1,
    tool: "transcript",
    label: "Mülakatta verdiğin yanıtlar detaylı olarak inceleniyor...",
    status: "running",
  },
  {
    step: 2,
    tool: "strengths",
    label: "Güçlü yönlerin ve geliştirilebilecek konular çıkarılıyor...",
    status: "pending",
  },
  {
    step: 3,
    tool: "samples",
    label: "Sorular için örnek güçlü yanıtlar hazırlanıyor...",
    status: "pending",
  },
  {
    step: 4,
    tool: "scorecard",
    label: "Genel puanın hesaplanıyor ve Mülakat Karnen oluşturuluyor...",
    status: "pending",
  },
];

export default function ScorecardGeneratingView({
  targetRole,
}: ScorecardGeneratingViewProps) {
  const [steps, setSteps] = useState<LiveStepState[]>(SCORECARD_STEPS);

  useEffect(() => {
    let idx = 0;
    let timer: number | null = null;
    let cancelled = false;

    const advance = () => {
      if (cancelled || idx >= SCORECARD_STEPS.length - 1) return;
      const delay = 450 + Math.floor(Math.random() * 450);
      timer = window.setTimeout(() => {
        if (cancelled) return;
        idx += 1;
        setSteps((prev) =>
          prev.map((item, i) => {
            if (i < idx) return { ...item, status: "done" };
            if (i === idx) return { ...item, status: "running" };
            return item;
          })
        );
        advance();
      }, delay);
    };

    advance();
    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);

  return <LoadingSteps steps={steps} targetRole={targetRole} />;
}
