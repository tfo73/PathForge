"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  BookOpen,
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
  CalendarPlus,
} from "lucide-react";
import type {
  CompleteDayResult,
  DayCheckQuestion,
  RoadmapDay,
} from "@/lib/types";
import { completeDay } from "@/lib/api";
import { buildGoogleCalendarDayUrl } from "@/lib/calendar";

interface DayCardProps {
  planId: string;
  day: RoadmapDay;
  targetRole?: string;
  calendarStartDate?: string;
  calendarStartTime?: string;
  defaultExpanded?: boolean;
  onDayUpdated: (result: CompleteDayResult, userAnswer: string) => void;
}

function formatTaskAsCompletedVoice(text: string): string {
  // Use Unicode-safe Turkish boundaries instead of ASCII \b (which breaks on ı, ğ, ü, ş, ö, ç)
  const replacements: [RegExp, string][] = [
    [/(^|[\s,;:-])yapınız(?=$|[\s.,;!?])/gi, "$1yaptım"],
    [/(^|[\s,;:-])yapın(?=$|[\s.,;!?])/gi, "$1yaptım"],
    [/(^|[\s,;:-])oluşturunuz(?=$|[\s.,;!?])/gi, "$1oluşturdum"],
    [/(^|[\s,;:-])oluşturun(?=$|[\s.,;!?])/gi, "$1oluşturdum"],
    [/(^|[\s,;:-])yazınız(?=$|[\s.,;!?])/gi, "$1yazdım"],
    [/(^|[\s,;:-])yazın(?=$|[\s.,;!?])/gi, "$1yazdım"],
    [/(^|[\s,;:-])kurunuz(?=$|[\s.,;!?])/gi, "$1kurdum"],
    [/(^|[\s,;:-])kurun(?=$|[\s.,;!?])/gi, "$1kurdum"],
    [/(^|[\s,;:-])ekleyiniz(?=$|[\s.,;!?])/gi, "$1ekledim"],
    [/(^|[\s,;:-])ekleyin(?=$|[\s.,;!?])/gi, "$1ekledim"],
    [/(^|[\s,;:-])ediniz(?=$|[\s.,;!?])/gi, "$1ettim"],
    [/(^|[\s,;:-])edin(?=$|[\s.,;!?])/gi, "$1ettim"],
    [/(^|[\s,;:-])çalışınız(?=$|[\s.,;!?])/gi, "$1çalıştım"],
    [/(^|[\s,;:-])çalışın(?=$|[\s.,;!?])/gi, "$1çalıştım"],
    [/(^|[\s,;:-])inceleyiniz(?=$|[\s.,;!?])/gi, "$1inceledim"],
    [/(^|[\s,;:-])inceleyin(?=$|[\s.,;!?])/gi, "$1inceledim"],
    [/(^|[\s,;:-])geliştiriniz(?=$|[\s.,;!?])/gi, "$1geliştirdim"],
    [/(^|[\s,;:-])geliştirin(?=$|[\s.,;!?])/gi, "$1geliştirdim"],
    [/(^|[\s,;:-])hazırlayınız(?=$|[\s.,;!?])/gi, "$1hazırladım"],
    [/(^|[\s,;:-])hazırlayın(?=$|[\s.,;!?])/gi, "$1hazırladım"],
    [/(^|[\s,;:-])tamamlayınız(?=$|[\s.,;!?])/gi, "$1tamamladım"],
    [/(^|[\s,;:-])tamamlayın(?=$|[\s.,;!?])/gi, "$1tamamladım"],
    [/(^|[\s,;:-])öğreniniz(?=$|[\s.,;!?])/gi, "$1öğrendim"],
    [/(^|[\s,;:-])öğrenin(?=$|[\s.,;!?])/gi, "$1öğrendim"],
    [/(^|[\s,;:-])uygulayınız(?=$|[\s.,;!?])/gi, "$1uyguladım"],
    [/(^|[\s,;:-])uygulayın(?=$|[\s.,;!?])/gi, "$1uyguladım"],
    [/(^|[\s,;:-])deneyiniz(?=$|[\s.,;!?])/gi, "$1denedim"],
    [/(^|[\s,;:-])deneyin(?=$|[\s.,;!?])/gi, "$1denedim"],
    [/(^|[\s,;:-])çözünüz(?=$|[\s.,;!?])/gi, "$1çözdüm"],
    [/(^|[\s,;:-])çözün(?=$|[\s.,;!?])/gi, "$1çözdüm"],
    [/(^|[\s,;:-])kullanın(?=$|[\s.,;!?])/gi, "$1kullandım"],
    [/(^|[\s,;:-])okuyun(?=$|[\s.,;!?])/gi, "$1okudum"],
    [/(^|[\s,;:-])izleyin(?=$|[\s.,;!?])/gi, "$1izledim"],
    [/(^|[\s,;:-])tasarlayın(?=$|[\s.,;!?])/gi, "$1tasarladım"],
    [/(^|[\s,;:-])yayınlayın(?=$|[\s.,;!?])/gi, "$1yayınladım"],
    [/(^|[\s,;:-])yap(?=$|[.!?]?$)/gi, "$1yaptım"],
  ];
  let result = text.trim();
  for (const [pattern, rep] of replacements) {
    result = result.replace(pattern, rep);
  }
  return result;
}

export default function DayCard({
  planId,
  day,
  targetRole = "Kariyer Hedefi",
  calendarStartDate,
  calendarStartTime,
  defaultExpanded = false,
  onDayUpdated,
}: DayCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [showCheckForm, setShowCheckForm] = useState(false);

  // Interactive task checkboxes persisted in localStorage
  const taskStorageKey = `pathforge_tasks_${planId}_day_${day.day_number}`;
  const [checkedTasks, setCheckedTasks] = useState<boolean[]>(() =>
    day.tasks.map(() => false)
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem(taskStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setCheckedTasks(day.tasks.map((_, i) => Boolean(parsed[i])));
        }
      }
    } catch {
      // ignore
    }
  }, [taskStorageKey, day.tasks.length]);

  function toggleTask(index: number) {
    setCheckedTasks((prev) => {
      const next = day.tasks.map((_, i) =>
        i === index ? !prev[i] : Boolean(prev[i])
      );
      try {
        window.localStorage.setItem(taskStorageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  // Only 2 questions side-by-side (easy + medium, no hard, no difficulty labels)
  const rawQuestions =
    day.check_questions && day.check_questions.length > 0
      ? day.check_questions.filter((q) => q.level !== "hard").slice(0, 2)
      : [];

  const questions: DayCheckQuestion[] =
    rawQuestions.length >= 2
      ? rawQuestions
      : [
          {
            level: "easy",
            question: `${day.topic} kavramının temel amacını kendi cümlelerinle kısaca açıkla.`,
          },
          { level: "medium", question: day.check_question },
        ];

  const [answersByLevel, setAnswersByLevel] = useState<
    Record<"easy" | "medium", string>
  >({
    easy: day.check_results?.easy?.answer || "",
    medium: day.check_results?.medium?.answer || day.user_check_answer || "",
  });

  const [submittingLevel, setSubmittingLevel] = useState<
    "easy" | "medium" | null
  >(null);
  const [errorByLevel, setErrorByLevel] = useState<Record<string, string>>({});

  async function handleCheckLevel(level: "easy" | "medium") {
    const ans = (answersByLevel[level] || "").trim();
    if (ans.length < 5) {
      setErrorByLevel((prev) => ({
        ...prev,
        [level]: "Lütfen kontrol için kısa da olsa açıklayıcı bir yanıt yaz.",
      }));
      return;
    }

    setSubmittingLevel(level);
    setErrorByLevel((prev) => ({ ...prev, [level]: "" }));
    try {
      const result = await completeDay(planId, day.day_number, ans, level);
      onDayUpdated(result, ans);
    } catch (err) {
      setErrorByLevel((prev) => ({
        ...prev,
        [level]:
          err instanceof Error ? err.message : "Soru değerlendirilemedi.",
      }));
    } finally {
      setSubmittingLevel(null);
    }
  }

  const completedTasksCount = checkedTasks.filter(Boolean).length;
  const passedCount = (["easy", "medium"] as const).filter(
    (lvl) => day.check_results?.[lvl]?.passed
  ).length;

  return (
    <div
      className={`rounded-2xl border bg-white transition-colors duration-200 ${
        day.is_completed
          ? "border-[#2E7D5B]/30 shadow-apple"
          : "border-[#E5E5EA] shadow-apple"
      }`}
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-4 p-5 text-left focus:outline-none"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[14px] font-semibold transition-colors ${
              day.is_completed
                ? "bg-[#2E7D5B] text-white"
                : "bg-[#F5F5F7] text-[#1D1D1F]"
            }`}
          >
            {day.is_completed ? (
              <Check className="h-5 w-5" strokeWidth={2.5} />
            ) : (
              day.day_number
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-[#6E6E73]">
                Gün {day.day_number}
              </span>
              <span className="inline-flex items-center gap-1 text-[12px] text-[#86868B]">
                <Clock className="h-3 w-3" />
                {day.estimated_minutes} dk
              </span>
              {day.is_completed && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF5F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#2E7D5B]">
                  Tamamlandı
                  {passedCount > 0 ? ` (${passedCount}/2)` : ""}
                </span>
              )}
            </div>
            <h3 className="text-[16px] font-semibold tracking-tight text-[#1D1D1F] mt-0.5 truncate sm:whitespace-normal">
              {day.topic}
            </h3>
          </div>
        </div>

        <ChevronDown
          className={`h-5 w-5 shrink-0 text-[#86868B] transition-transform duration-200 ${
            expanded ? "rotate-180" : ""
          }`}
        />
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div className="px-5 pb-5 pt-1 border-t border-[#E5E5EA]/70 space-y-5">
              {/* Interactive Tasks with Checkboxes (1st-person "yaptım" phrasing) */}
              <div>
                <div className="flex items-center justify-between mb-2.5 mt-3">
                  <h4 className="text-[12px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                    Günün Görevleri
                  </h4>
                  <span className="text-[12px] font-medium text-[#6E6E73]">
                    {completedTasksCount}/{day.tasks.length} tamamlandı
                  </span>
                </div>
                <ul className="space-y-2">
                  {day.tasks.map((task, idx) => {
                    const checked = Boolean(checkedTasks[idx]);
                    const displayTask = formatTaskAsCompletedVoice(task);
                    return (
                      <li key={idx}>
                        <button
                          type="button"
                          onClick={() => toggleTask(idx)}
                          className={`w-full flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                            checked
                              ? "bg-[#EBF5F0]/60 border-[#2E7D5B]/25"
                              : "bg-[#F5F5F7]/55 border-[#E5E5EA]/80 hover:bg-white"
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                              checked
                                ? "bg-[#2E7D5B] border-[#2E7D5B] text-white"
                                : "bg-white border-[#C7C7CC]"
                            }`}
                          >
                            {checked && (
                              <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                            )}
                          </span>
                          <span
                            className={`text-[14px] leading-relaxed ${
                              checked
                                ? "line-through text-[#6E6E73]"
                                : "text-[#1D1D1F]"
                            }`}
                          >
                            {displayTask}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Verified Resources */}
              {day.resources.length > 0 && (
                <div>
                  <h4 className="text-[12px] font-semibold uppercase tracking-wider text-[#6E6E73] mb-2.5">
                    Doğrulanmış Kaynaklar
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {day.resources.map((res) => {
                      const safeUrl =
                        res.url.startsWith("https://") ||
                        res.url.startsWith("http://")
                          ? res.url
                          : "#";
                      return (
                      <a
                        key={res.url}
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex items-start justify-between gap-3 rounded-xl border border-[#E5E5EA] bg-[#EDF4FC]/55 p-3.5 transition-all hover:bg-[#EDF4FC] hover:border-[#0A4DA2]/35"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 mb-1">
                            <BookOpen className="h-3.5 w-3.5 text-[#0A4DA2] shrink-0" />
                            <span className="text-[11px] font-semibold text-[#6E6E73]">
                              {res.type}
                            </span>
                            {res.is_free && (
                              <span className="rounded-md bg-[#EBF5F0] px-1.5 py-0.5 text-[10px] font-semibold text-[#2E7D5B]">
                                Ücretsiz
                              </span>
                            )}
                          </div>
                          <p className="text-[13px] font-medium text-[#1D1D1F] group-hover:text-[#0A4DA2] transition-colors leading-snug">
                            {res.title}
                          </p>
                          {res.provider && (
                            <p className="text-[11px] text-[#86868B] mt-0.5">
                              {res.provider}
                            </p>
                          )}
                        </div>
                        <ExternalLink className="h-4 w-4 shrink-0 text-[#86868B] group-hover:text-[#0A4DA2] mt-0.5" />
                      </a>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2 Side-by-Side Verification Questions (Smooth open/close, no layout jitter) */}
              <div className="pt-1">
                <AnimatePresence initial={false} mode="wait">
                  {!showCheckForm ? (
                    <motion.div
                      key="cta"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.16 }}
                      className="flex flex-wrap items-center justify-between gap-3"
                    >
                      <p className="text-[12.5px] text-[#6E6E73]">
                        {day.is_completed
                          ? "Doğrulama sorularını tekrar gözden geçirebilir veya yanıtlarını güncelleyebilirsin."
                          : "Günü tamamlamak için aşağıdaki 2 kontrol sorusunu yanıtla."}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={buildGoogleCalendarDayUrl({
                            targetRole,
                            day,
                            startDateIso: calendarStartDate,
                            startTimeHHMM: calendarStartTime,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="apple-btn-secondary text-[13px] py-2 px-3.5"
                          title="Bu günü Google Takvim'e ekle"
                        >
                          <CalendarPlus className="h-4 w-4 text-[#0A4DA2]" />
                          Takvime Ekle
                        </a>
                        <button
                          type="button"
                          onClick={() => setShowCheckForm(true)}
                          className={
                            day.is_completed
                              ? "apple-btn-secondary text-[13px] py-2"
                              : "apple-btn-primary text-[13px] py-2.5 px-4"
                          }
                        >
                          {day.is_completed ? "Soruları Gör / Güncelle" : "Günü Tamamla"}
                        </button>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="questions"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 6 }}
                      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                      className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7]/70 p-4 space-y-4"
                    >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold uppercase tracking-wider text-[#0A4DA2]">
                        Gün Sonu Doğrulama Soruları
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowCheckForm(false)}
                        className="apple-btn-secondary text-[12px] py-1.5 px-3"
                      >
                        Kapat
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                      {questions.map((q, idx) => {
                        const lvl = q.level === "easy" ? "easy" : "medium";
                        const res = day.check_results?.[lvl];
                        const isBusy = submittingLevel === lvl;
                        const errMsg = errorByLevel[lvl];
                        const currentAnswer = answersByLevel[lvl] || "";
                        const hasTyped = currentAnswer.trim().length > 0;

                        return (
                          <div
                            key={lvl}
                            className="rounded-2xl bg-white border border-[#E5E5EA] p-4 flex flex-col gap-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[12px] font-semibold text-[#6E6E73]">
                                Soru {idx + 1}
                              </span>
                              {res && (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${
                                    res.passed
                                      ? "bg-[#EBF5F0] text-[#2E7D5B]"
                                      : "bg-[#FDF4E7] text-[#B26A00]"
                                  }`}
                                >
                                  {res.passed ? (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  ) : (
                                    <AlertCircle className="h-3.5 w-3.5" />
                                  )}
                                  {res.score}/10
                                </span>
                              )}
                            </div>

                            <p className="text-[14px] font-medium text-[#1D1D1F] leading-relaxed min-h-[44px]">
                              {q.question}
                            </p>

                            <textarea
                              rows={3}
                              value={currentAnswer}
                              onChange={(e) =>
                                setAnswersByLevel((prev) => ({
                                  ...prev,
                                  [lvl]: e.target.value,
                                }))
                              }
                              placeholder="Yanıtını buraya yaz..."
                              className="apple-input resize-none overflow-y-auto bg-[#F5F5F7]/60 text-[13.5px]"
                              disabled={isBusy}
                            />

                            {errMsg && (
                              <p className="text-[12.5px] font-medium text-[#B26A00]">
                                {errMsg}
                              </p>
                            )}

                            {/* Animated Check Button appears once user types */}
                            <AnimatePresence>
                              {hasTyped && (
                                <motion.div
                                  initial={{ opacity: 0, y: -4, height: 0 }}
                                  animate={{ opacity: 1, y: 0, height: "auto" }}
                                  exit={{ opacity: 0, y: -4, height: 0 }}
                                  transition={{ duration: 0.2 }}
                                  className="overflow-hidden flex justify-end"
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleCheckLevel(lvl)}
                                    disabled={submittingLevel !== null}
                                    className="apple-btn-primary text-[12.5px] py-2 px-4"
                                  >
                                    {isBusy ? (
                                      <>
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        Kontrol Ediliyor...
                                      </>
                                    ) : (
                                      <>
                                        <Send className="h-3.5 w-3.5" />
                                        Kontrol Et
                                      </>
                                    )}
                                  </button>
                                </motion.div>
                              )}
                            </AnimatePresence>

                            {/* Animated Feedback Card */}
                            <AnimatePresence>
                              {res && (
                                <motion.div
                                  initial={{ opacity: 0, y: -6, height: 0 }}
                                  animate={{ opacity: 1, y: 0, height: "auto" }}
                                  exit={{ opacity: 0, y: -6, height: 0 }}
                                  transition={{ duration: 0.26, ease: "easeOut" }}
                                  className="overflow-hidden"
                                >
                                  <div
                                    className={`rounded-xl border p-3 text-[13px] leading-relaxed ${
                                      res.passed
                                        ? "bg-[#EBF5F0]/75 border-[#2E7D5B]/25 text-[#1D1D1F]"
                                        : "bg-[#FDF4E7]/85 border-[#B26A00]/25 text-[#1D1D1F]"
                                    }`}
                                  >
                                    <span className="font-semibold mr-1">
                                      Geri Bildirim:
                                    </span>
                                    {res.feedback}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
