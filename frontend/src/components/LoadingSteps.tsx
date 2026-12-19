"use client";

import { motion } from "framer-motion";
import { Check, Loader2, Circle, Cpu } from "lucide-react";

export interface LiveStepState {
  step: number;
  tool: string;
  label: string;
  status: "pending" | "running" | "done";
  summary?: string;
  duration_ms?: number;
}

interface LoadingStepsProps {
  steps: LiveStepState[];
  targetRole: string;
}

export default function LoadingSteps({ steps, targetRole }: LoadingStepsProps) {
  const completedCount = steps.filter((s) => s.status === "done").length;
  const allDone = steps.length > 0 && completedCount === steps.length;
  const progressPct = allDone
    ? 100
    : Math.max(
        10,
        Math.round(((completedCount + 0.35) / Math.max(steps.length, 1)) * 100)
      );

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="apple-card p-6 sm:p-10 max-w-2xl mx-auto"
    >
      <div className="flex items-center gap-3 mb-6">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0A4DA2]/10 text-[#0A4DA2]">
          <Cpu className="h-5 w-5 animate-pulse" />
        </div>
        <div>
          <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-tight text-[#1D1D1F]">
            PathForge Agent Çalışıyor
          </h2>
          <p className="text-[14px] text-[#6E6E73]">
            <span className="font-medium text-[#1D1D1F]">{targetRole}</span>{" "}
            hedefin için çok adımlı analiz yürütülüyor.
          </p>
        </div>
      </div>

      {/* Smooth Apple-style Progress Bar */}
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F5F5F7] mb-7">
        <motion.div
          className="h-full rounded-full bg-[#0A4DA2]"
          initial={{ width: "8%" }}
          animate={{ width: `${Math.min(progressPct, 100)}%` }}
          transition={{ type: "spring", stiffness: 110, damping: 20 }}
        />
      </div>

      <div className="space-y-3">
        {steps.map((item) => {
          const isRunning = item.status === "running";
          const isDone = item.status === "done";
          return (
            <motion.div
              key={item.step}
              layout
              className={`rounded-2xl border p-4 transition-colors duration-200 ${
                isRunning
                  ? "bg-[#0A4DA2]/[0.04] border-[#0A4DA2]/25"
                  : isDone
                  ? "bg-[#2E7D5B]/[0.04] border-[#2E7D5B]/20"
                  : "bg-[#F5F5F7]/60 border-black/[0.04]"
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div className="mt-0.5 shrink-0">
                  {isDone ? (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#2E7D5B] text-white">
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </span>
                  ) : isRunning ? (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0A4DA2] text-white">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    </span>
                  ) : (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black/[0.06] text-[#86868B]">
                      <Circle className="h-2.5 w-2.5 fill-current" />
                    </span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p
                    className={`text-[15px] font-medium ${
                      isRunning || isDone
                        ? "text-[#1D1D1F]"
                        : "text-[#86868B]"
                    }`}
                  >
                    {item.label}
                  </p>
                  {item.summary && (
                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="mt-1 text-[13px] text-[#6E6E73] leading-relaxed"
                    >
                      {item.summary}
                      {item.duration_ms ? (
                        <span className="ml-2 text-[11px] text-[#86868B]">
                          ({(item.duration_ms / 1000).toFixed(1)}s)
                        </span>
                      ) : null}
                    </motion.p>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}
