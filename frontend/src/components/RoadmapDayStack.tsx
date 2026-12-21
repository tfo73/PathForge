"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
} from "lucide-react";
import DayCard from "@/components/DayCard";
import type { CompleteDayResult, RoadmapDay } from "@/lib/types";

interface RoadmapDayStackProps {
  planId: string;
  targetRole: string;
  days: RoadmapDay[];
  calendarStartDate?: string;
  calendarStartTime?: string;
  onDayUpdated: (result: CompleteDayResult, userAnswer: string) => void;
}

export default function RoadmapDayStack({
  planId,
  targetRole,
  days,
  calendarStartDate,
  calendarStartTime,
  onDayUpdated,
}: RoadmapDayStackProps) {
  const initialIndex = Math.max(
    0,
    days.findIndex((d) => !d.is_completed)
  );
  const [activeIndex, setActiveIndex] = useState<number>(
    initialIndex === -1 ? 0 : initialIndex
  );
  const [direction, setDirection] = useState<number>(1);

  const stripRef = useRef<HTMLDivElement | null>(null);
  const pillRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const dragState = useRef<{
    isDown: boolean;
    startX: number;
    scrollLeft: number;
    dragged: boolean;
  }>({ isDown: false, startX: 0, scrollLeft: 0, dragged: false });
  const [isDragging, setIsDragging] = useState(false);

  const safeIndex = Math.min(Math.max(activeIndex, 0), Math.max(0, days.length - 1));
  const hasInteractedRef = useRef(false);

  useEffect(() => {
    // Only scroll the pill strip horizontally after user interacts — never yank the page down on initial load!
    if (!hasInteractedRef.current) return;
    const activePill = pillRefs.current[safeIndex];
    const strip = stripRef.current;
    if (activePill && strip) {
      const targetLeft =
        activePill.offsetLeft - strip.clientWidth / 2 + activePill.clientWidth / 2;
      strip.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
    }
  }, [safeIndex]);

  if (!days || days.length === 0) return null;

  const prevDay = safeIndex > 0 ? days[safeIndex - 1] : null;
  const activeDay = days[safeIndex];
  const nextDay = safeIndex < days.length - 1 ? days[safeIndex + 1] : null;

  function goToIndex(nextIdx: number) {
    const clamped = Math.min(Math.max(nextIdx, 0), days.length - 1);
    if (clamped === safeIndex) return;
    hasInteractedRef.current = true;
    setDirection(clamped > safeIndex ? 1 : -1);
    setActiveIndex(clamped);
  }

  function scrollStripBy(deltaX: number) {
    if (!stripRef.current) return;
    stripRef.current.scrollBy({ left: deltaX, behavior: "smooth" });
  }

  function handleMouseDown(e: React.MouseEvent<HTMLDivElement>) {
    if (!stripRef.current) return;
    dragState.current = {
      isDown: true,
      startX: e.pageX - stripRef.current.offsetLeft,
      scrollLeft: stripRef.current.scrollLeft,
      dragged: false,
    };
    setIsDragging(true);
  }

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!dragState.current.isDown || !stripRef.current) return;
    const x = e.pageX - stripRef.current.offsetLeft;
    const walk = x - dragState.current.startX;
    if (Math.abs(walk) > 5) {
      dragState.current.dragged = true;
    }
    stripRef.current.scrollLeft = dragState.current.scrollLeft - walk;
  }

  function handleMouseUpOrLeave() {
    dragState.current.isDown = false;
    setIsDragging(false);
    // Reset dragged flag slightly after click fires
    window.setTimeout(() => {
      dragState.current.dragged = false;
    }, 30);
  }

  return (
    <div className="space-y-3">
      {/* Centered Draggable Vertical-Oval Day Selector Strip with Adjacent Left/Right Arrows */}
      <div className="flex justify-center w-full">
        <div className="inline-flex items-center justify-center gap-2 max-w-full">
          <button
            type="button"
            onClick={() => {
              scrollStripBy(-220);
              if (safeIndex > 0) goToIndex(safeIndex - 1);
            }}
            disabled={safeIndex === 0}
            aria-label="Sola kaydır / Önceki gün"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E5E5EA] bg-white text-[#6E6E73] hover:text-[#1D1D1F] hover:border-[#C7C7CC] disabled:opacity-35 transition-colors shadow-xs"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div
            ref={stripRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUpOrLeave}
            onMouseLeave={handleMouseUpOrLeave}
            className={`max-w-[calc(100vw-112px)] sm:max-w-[640px] overflow-x-auto select-none py-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
              isDragging ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            <div className="flex items-center gap-2 w-max">
              {days.map((d, idx) => {
                const isCurrent = idx === safeIndex;
                return (
                  <button
                    key={d.day_number}
                    ref={(el) => {
                      pillRefs.current[idx] = el;
                    }}
                    type="button"
                    onClick={() => {
                      if (dragState.current.dragged) return;
                      goToIndex(idx);
                    }}
                    title={`${d.day_number}. Gün — ${d.topic}`}
                    className={`shrink-0 flex flex-col items-center justify-center w-10 h-12 rounded-full text-[14.5px] font-bold leading-none transition-all ${
                      isCurrent
                        ? "bg-[#0A4DA2] text-white shadow-sm scale-[1.04]"
                        : d.is_completed
                        ? "bg-[#EBF5F0] text-[#2E7D5B] border border-[#2E7D5B]/30 hover:bg-[#2E7D5B]/15"
                        : "bg-white text-[#6E6E73] border border-[#E5E5EA] hover:text-[#1D1D1F] hover:border-[#C7C7CC]"
                    }`}
                  >
                    {d.is_completed && !isCurrent && (
                      <Check className="h-2.5 w-2.5 mb-0.5" strokeWidth={2.5} />
                    )}
                    <span>{d.day_number}.</span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              scrollStripBy(220);
              if (safeIndex < days.length - 1) goToIndex(safeIndex + 1);
            }}
            disabled={safeIndex === days.length - 1}
            aria-label="Sağa kaydır / Sonraki gün"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E5E5EA] bg-white text-[#6E6E73] hover:text-[#1D1D1F] hover:border-[#C7C7CC] disabled:opacity-35 transition-colors shadow-xs"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Stacked Card Deck */}
      <div className="flex flex-col items-center">
        {/* Top Up Arrow Only */}
        <button
          type="button"
          onClick={() => goToIndex(safeIndex - 1)}
          disabled={!prevDay}
          aria-label="Önceki gün"
          className="mb-1.5 flex h-8 w-10 items-center justify-center rounded-full text-[#6E6E73] hover:bg-white hover:text-[#1D1D1F] disabled:opacity-25 disabled:pointer-events-none transition-colors"
        >
          <ChevronUp className="h-5 w-5" />
        </button>

        {/* Top Peeking Card (Previous Day) */}
        {prevDay && (
          <button
            type="button"
            onClick={() => goToIndex(safeIndex - 1)}
            className="w-[93%] sm:w-[95%] rounded-t-2xl border border-b-0 border-[#E5E5EA] bg-[#F5F5F7]/90 hover:bg-white/95 px-5 py-2.5 flex items-center justify-between gap-3 text-left transition-all shadow-sm"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-semibold ${
                  prevDay.is_completed
                    ? "bg-[#2E7D5B] text-white"
                    : "bg-white border border-[#E5E5EA] text-[#6E6E73]"
                }`}
              >
                {prevDay.is_completed ? (
                  <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                ) : (
                  prevDay.day_number
                )}
              </span>
              <span className="text-[13px] font-medium text-[#6E6E73] truncate">
                {prevDay.day_number}. Gün — {prevDay.topic}
              </span>
            </div>
            <span className="text-[11px] font-medium text-[#86868B] shrink-0">
              Önceki
            </span>
          </button>
        )}

        {/* Active Foreground Day Card */}
        <div className="w-full relative z-10">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeDay.day_number}
              initial={{ opacity: 0, y: direction > 0 ? 16 : -16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: direction > 0 ? -16 : 16 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <DayCard
                planId={planId}
                day={activeDay}
                targetRole={targetRole}
                calendarStartDate={calendarStartDate}
                calendarStartTime={calendarStartTime}
                defaultExpanded={true}
                onDayUpdated={onDayUpdated}
              />
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Bottom Peeking Card (Next Day) */}
        {nextDay && (
          <button
            type="button"
            onClick={() => goToIndex(safeIndex + 1)}
            className="w-[93%] sm:w-[95%] rounded-b-2xl border border-t-0 border-[#E5E5EA] bg-[#F5F5F7]/90 hover:bg-white/95 px-5 py-2.5 flex items-center justify-between gap-3 text-left transition-all shadow-sm"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-semibold ${
                  nextDay.is_completed
                    ? "bg-[#2E7D5B] text-white"
                    : "bg-white border border-[#E5E5EA] text-[#6E6E73]"
                }`}
              >
                {nextDay.is_completed ? (
                  <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                ) : (
                  nextDay.day_number
                )}
              </span>
              <span className="text-[13px] font-medium text-[#6E6E73] truncate">
                {nextDay.day_number}. Gün — {nextDay.topic}
              </span>
            </div>
            <span className="text-[11px] font-medium text-[#86868B] shrink-0">
              Sonraki
            </span>
          </button>
        )}

        {/* Bottom Down Arrow Only */}
        <button
          type="button"
          onClick={() => goToIndex(safeIndex + 1)}
          disabled={!nextDay}
          aria-label="Sonraki gün"
          className="mt-1.5 flex h-8 w-10 items-center justify-center rounded-full text-[#6E6E73] hover:bg-white hover:text-[#1D1D1F] disabled:opacity-25 disabled:pointer-events-none transition-colors"
        >
          <ChevronDown className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
