"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Send,
  Loader2,
  Sparkles,
  ArrowLeft,
  AlertCircle,
  Gauge,
  Target,
  Layers,
  CheckCircle2,
  Play,
  Mic,
  MessageSquare,
  Flag,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import InterviewScorecard from "@/components/InterviewScorecard";
import RealtimeInterviewView from "@/components/RealtimeInterviewView";
import ScorecardGeneratingView from "@/components/ScorecardGeneratingView";
import { useAuth } from "@/components/AuthProvider";
import { syncInterviewToCloud } from "@/lib/cloudSync";
import {
  finishTextInterview,
  getInterview,
  getInterviewIdForPlan,
  getPlan,
  saveInterviewIdForPlan,
  startInterview,
  submitInterviewTurn,
} from "@/lib/api";
import type { InterviewState, PlanDetail } from "@/lib/types";
import { renderBoldText } from "@/lib/formatText";

const DIFFICULTY_META = {
  basic: {
    label: "Temel",
    badgeClass: "bg-[#2E7D5B]/12 text-[#2E7D5B] border-[#2E7D5B]/25",
  },
  medium: {
    label: "Orta",
    badgeClass: "bg-[#0A4DA2]/20 text-[#0A4DA2] border-[#0A4DA2]/40",
  },
  advanced: {
    label: "İleri",
    badgeClass: "bg-[#0A4DA2]/15 text-[#0A4DA2] border-[#0A4DA2]/30",
  },
} as const;

const ACTION_LABELS: Record<string, string> = {
  increase_difficulty: "Zorluk Artırıldı",
  give_hint_and_retry: "İpucu & Kontrol Sorusu",
  next_skill: "Yeni Yetkinlik",
  finish_interview: "Mülakat Tamamlandı",
};

export default function InterviewRoomPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const planId = params?.id || "";

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const [plan, setPlan] = useState<PlanDetail | null>(null);
  const [interview, setInterview] = useState<InterviewState | null>(null);
  const { user, loading: authLoading, signingOut, isConfigured, openAuthModal } = useAuth();

  useEffect(() => {
    if (!authLoading && !signingOut && isConfigured && !user) {
      openAuthModal("login", {
        reason:
          "Adaptif mülakat odasına girmek ve mülakat karnelerini hesabına kaydetmek için giriş yap.",
        redirectTo: `/plan/${planId}/interview`,
      });
      router.replace("/app");
    }
  }, [authLoading, signingOut, isConfigured, user, openAuthModal, router, planId]);

  useEffect(() => {
    if (!user || !interview || interview.status !== "completed") return;
    void syncInterviewToCloud(user.id, interview);
  }, [user, interview]);
  const [interviewMode, setInterviewMode] = useState<"choose" | "voice" | "text">("choose");
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [sending, setSending] = useState(false);
  const [finishingText, setFinishingText] = useState(false);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!planId) return;
    let cancelled = false;

    // Instant render from cached plan + interview snapshot (NEVER flash chooser if an interview already exists!)
    let hadCachedPlan = false;
    let hadCachedIv = false;
    let planHasExistingInterview = false;
    try {
      const rawCached = window.sessionStorage.getItem(
        `pathforge_plan_cache_${planId}`
      );
      if (rawCached) {
        const parsed = JSON.parse(rawCached) as PlanDetail;
        if (parsed && parsed.id === planId) {
          setPlan(parsed);
          hadCachedPlan = true;
          planHasExistingInterview = Boolean(parsed.latest_interview?.id);
        }
      }
      const rawIv = window.sessionStorage.getItem(
        `pathforge_iv_cache_${planId}`
      );
      if (rawIv) {
        const parsedIv = JSON.parse(rawIv) as InterviewState;
        if (parsedIv && parsedIv.plan_id === planId) {
          setInterview(parsedIv);
          setInterviewMode("text");
          hadCachedIv = true;
        }
      }
      const hasKnownIvId =
        planHasExistingInterview || Boolean(getInterviewIdForPlan(planId));
      // Only unlock UI immediately if we already have the interview cached OR there is no existing interview
      if (hadCachedPlan && (hadCachedIv || !hasKnownIvId)) {
        setLoading(false);
      }
    } catch {
      // ignore cache parse errors
    }

    async function bootstrap() {
      const storedId = getInterviewIdForPlan(planId);
      const needsBlockingFetch =
        !hadCachedPlan || (!hadCachedIv && (planHasExistingInterview || Boolean(storedId)));
      if (needsBlockingFetch) setLoading(true);
      setError(null);
      try {
        // Fetch plan and any known interview in parallel instead of sequentially
        const [planData, preFetchedIv] = await Promise.all([
          getPlan(planId),
          storedId ? getInterview(storedId).catch(() => null) : Promise.resolve(null),
        ]);
        if (cancelled) return;
        setPlan(planData);

        if (preFetchedIv) {
          setInterview(preFetchedIv);
          setInterviewMode("text");
          saveInterviewIdForPlan(planId, preFetchedIv.id);
          return;
        }

        const latestId = planData.latest_interview?.id;
        if (latestId && latestId !== storedId) {
          try {
            const ivData = await getInterview(latestId);
            if (!cancelled) {
              setInterview(ivData);
              setInterviewMode("text");
              saveInterviewIdForPlan(planId, ivData.id);
              return;
            }
          } catch {
            // ignore stale id
          }
        }
      } catch (err) {
        if (!cancelled && !hadCachedPlan) {
          setError(
            err instanceof Error
              ? err.message
              : "Mülakat verileri yüklenemedi."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    bootstrap();
    return () => {
      cancelled = true;
    };
  }, [planId]);

  useEffect(() => {
    if (interview && interview.status === "active") {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [interview?.messages.length, sending, interview]);

  async function handleStartNewInterview() {
    if (!planId) return;
    setStarting(true);
    setError(null);
    try {
      const created = await startInterview(planId);
      setInterview(created);
      setInterviewMode("text");
      saveInterviewIdForPlan(planId, created.id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Mülakat oturumu başlatılamadı."
      );
    } finally {
      setStarting(false);
    }
  }

  function handleVoiceComplete(completedInterview: InterviewState) {
    setInterview(completedInterview);
    setInterviewMode("text");
    saveInterviewIdForPlan(planId, completedInterview.id);
  }

  useEffect(() => {
    if (!planId || !interview) return;
    try {
      window.sessionStorage.setItem(
        `pathforge_iv_cache_${planId}`,
        JSON.stringify(interview)
      );
    } catch {
      // ignore
    }
  }, [planId, interview]);

  function handleResetToModeChoice() {
    setInterview(null);
    setInterviewMode("choose");
    setError(null);
    try {
      window.sessionStorage.removeItem(`pathforge_iv_cache_${planId}`);
    } catch {
      // ignore
    }
  }

  async function handleFinishTextInterview() {
    if (!interview || finishingText || sending) return;
    setFinishingText(true);
    setError(null);
    try {
      const completed = await finishTextInterview(interview.id);
      setInterview(completed);
      saveInterviewIdForPlan(planId, completed.id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Mülakat karnesi oluşturulurken bir hata oluştu."
      );
    } finally {
      setFinishingText(false);
    }
  }

  async function handleSendAnswer(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!interview || sending || finishingText) return;
    const trimmed = answer.trim();
    if (trimmed.length < 2) {
      setError("Lütfen soruya kısa da olsa bir yanıt yazın.");
      return;
    }

    const previousInterview = interview;
    // Optimistically show the user's answer bubble immediately between the question and "Değerlendiriliyor..."
    setInterview({
      ...interview,
      messages: [
        ...interview.messages,
        {
          role: "user",
          content: trimmed,
          turn: interview.current_turn,
        },
      ],
    });
    setAnswer("");
    setSending(true);
    setError(null);
    try {
      const res = await submitInterviewTurn(interview.id, trimmed);
      setInterview(res.interview);
    } catch (err) {
      setInterview(previousInterview);
      setAnswer(trimmed);
      setError(
        err instanceof Error ? err.message : "Yanıt değerlendirilemedi."
      );
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendAnswer();
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar planId={planId} activeSection="interview" />
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="flex flex-col items-center gap-3 text-[#6E6E73]">
            <Loader2 className="h-7 w-7 animate-spin text-[#0A4DA2]" />
            <p className="text-[14px] font-medium">
              Mülakat odası hazırlanıyor...
            </p>
          </div>
        </main>
      </div>
    );
  }

  const focusSkills = plan
    ? Array.from(
        new Set([...plan.skill_gap.missing, ...plan.skill_gap.partial])
      )
    : [];

  const activeSkill =
    interview?.messages
      .slice()
      .reverse()
      .find((m) => m.role === "assistant")?.skill ||
    focusSkills[0] ||
    plan?.target_role ||
    "Teknik Değerlendirme";

  const diffMeta =
    DIFFICULTY_META[interview?.current_difficulty || "medium"] ||
    DIFFICULTY_META.medium;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        planId={planId}
        activeSection="interview"
        rightSlot={
          <Link
            href={`/plan/${planId}`}
            className="apple-btn-secondary text-[13px] py-2 px-3"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Yol Haritasına Dön</span>
          </Link>
        }
      />

      {interview && interview.status === "active" && interviewMode === "text" && (
        <div className="sticky top-16 z-30 border-b border-[#E5E5EA] bg-[#F5F5F7]/90 backdrop-blur-md">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#E5E5EA] px-2.5 py-1 font-semibold text-[#1D1D1F]">
                <Layers className="h-3.5 w-3.5 text-[#0A4DA2]" />
                Soru {interview.current_turn} / {interview.max_turns}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[12px] font-semibold ${diffMeta.badgeClass}`}
              >
                <Gauge className="h-3.5 w-3.5" />
                Zorluk: {diffMeta.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => setInterviewMode("voice")}
                disabled={finishingText}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0A4DA2]/10 hover:bg-[#0A4DA2]/15 px-3 py-1 text-[12px] font-semibold text-[#0A4DA2] transition-colors disabled:opacity-50"
              >
                <Mic className="h-3.5 w-3.5" />
                Sesli Moda Geç
              </button>
              <button
                type="button"
                onClick={handleFinishTextInterview}
                disabled={finishingText || sending}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#B26A00]/12 hover:bg-[#B26A00]/20 px-3 py-1 text-[12px] font-semibold text-[#B26A00] transition-colors disabled:opacity-50"
              >
                <Flag className="h-3.5 w-3.5" />
                Mülakatı Bitir
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-6 sm:py-8 flex flex-col">
        {finishingText ? (
          <div className="my-auto w-full py-6">
            <ScorecardGeneratingView
              targetRole={plan?.target_role || "Hedef Pozisyon"}
            />
          </div>
        ) : interviewMode === "voice" && plan ? (
          <RealtimeInterviewView
            plan={plan}
            existingInterview={interview}
            onComplete={handleVoiceComplete}
            onSwitchToText={(handedOff) => {
              if (handedOff) {
                setInterview(handedOff);
                setInterviewMode("text");
                saveInterviewIdForPlan(planId, handedOff.id);
              } else if (interview && interview.status === "active") {
                setInterviewMode("text");
              } else {
                setInterviewMode("text");
                handleStartNewInterview();
              }
            }}
          />
        ) : interview && interview.status === "completed" && interview.final_report ? (
          <InterviewScorecard
            interview={interview}
            onRestart={handleResetToModeChoice}
            restarting={starting}
          />
        ) : !interview ? (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="apple-card p-6 sm:p-10 max-w-2xl mx-auto my-auto space-y-6"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0A4DA2]/10 text-[#0A4DA2]">
                <Sparkles className="h-6 w-6" />
              </span>
              <div>
                <h1 className="text-[24px] sm:text-[28px] font-semibold tracking-tight text-[#1D1D1F]">
                  Adaptif Mülakat Odası
                </h1>
                <p className="text-[14px] text-[#6E6E73]">
                  {plan?.target_role || "Hedef Pozisyon"}
                </p>
              </div>
            </div>

            <p className="text-[15px] text-[#1D1D1F]/85 leading-relaxed">
              CV&apos;nde <strong>eksik veya kısmi</strong> tespit edilen
              yetkinliklere odaklanan adaptif mülakatını ister{" "}
              <strong>Canlı Sesli Mülakat</strong> ile gerçek zamanlı konuşarak,
              istersen <strong>Yazılı Mülakat</strong> ile adım adım
              gerçekleştirebilirsin.
            </p>

            {focusSkills.length > 0 && (
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-wider text-[#6E6E73] mb-2">
                  Mülakat Odak Yetkinlikleri
                </p>
                <div className="flex flex-wrap gap-2">
                  {focusSkills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-xl bg-[#F5F5F7] border border-[#E5E5EA] px-3 py-1 text-[13px] font-medium text-[#1D1D1F]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-2xl border border-[#B26A00]/25 bg-[#B26A00]/[0.06] p-4 flex items-start gap-2.5 text-[13px] text-[#B26A00]">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setInterviewMode("voice")}
                disabled={starting || !plan}
                className="apple-btn-primary px-5 py-4 text-[15px] w-full flex-col sm:flex-row"
              >
                <Mic className="h-4 w-4 shrink-0" />
                <span>Canlı Sesli Mülakata Gir</span>
              </button>

              <button
                type="button"
                onClick={handleStartNewInterview}
                disabled={starting}
                className="apple-btn-secondary px-5 py-4 text-[15px] w-full"
              >
                {starting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Sorular Oluşturuluyor...</span>
                  </>
                ) : (
                  <>
                    <MessageSquare className="h-4 w-4 text-[#0A4DA2] shrink-0" />
                    <span>Yazılı Mülakata Başla</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        ) : (
          <div className="flex-1 flex flex-col">
            <div className="flex-1 space-y-5 pb-6">
              {interview.messages.map((msg, idx) => {
                const isAssistant = msg.role === "assistant";
                return (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, y: 14, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: "spring", stiffness: 320, damping: 26 }}
                    className={`flex flex-col ${
                      isAssistant ? "items-start" : "items-end"
                    }`}
                  >
                    {isAssistant ? (
                      <div className="w-full sm:max-w-[85%] rounded-3xl rounded-tl-lg bg-white border border-[#E5E5EA] shadow-apple p-5 space-y-2">
                        <span className="text-[12px] font-semibold text-[#1D1D1F]">
                          PathForge Mülakatçı
                        </span>
                        <p className="text-[15px] text-[#1D1D1F] leading-relaxed whitespace-pre-wrap">
                          {renderBoldText(msg.content)}
                        </p>
                      </div>
                    ) : (
                      <div className="w-full sm:max-w-[85%] space-y-2">
                        <div className="rounded-3xl rounded-tr-lg bg-[#0A4DA2] text-white px-5 py-4 shadow-sm">
                          <p className="text-[15px] leading-relaxed whitespace-pre-wrap">
                            {msg.content}
                          </p>
                        </div>

                        {msg.feedback && (
                          <motion.div
                            initial={{ opacity: 0, y: 8, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ type: "spring", stiffness: 320, damping: 26 }}
                            className="rounded-2xl bg-white border border-[#E5E5EA] p-4 shadow-sm"
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#1D1D1F]">
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#0A4DA2]" />
                                Anlık Değerlendirme
                              </span>
                            </div>
                            <p className="text-[13.5px] text-[#6E6E73] leading-relaxed">
                              {renderBoldText(msg.feedback)}
                            </p>
                          </motion.div>
                        )}
                      </div>
                    )}
                  </motion.div>
                );
              })}

              {sending && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 320, damping: 26 }}
                  className="flex items-start"
                >
                  <div className="rounded-3xl rounded-tl-lg bg-white border border-[#E5E5EA] px-5 py-4 shadow-apple flex items-center gap-2.5 text-[14px] text-[#6E6E73]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#0A4DA2]" />
                    <span>
                      {interview.current_turn >= interview.max_turns
                        ? "Yanıtın değerlendiriliyor ve Mülakat Karnen hazırlanıyor..."
                        : "Yanıtın değerlendiriliyor ve sonraki adaptif soru seçiliyor..."}
                    </span>
                  </div>
                </motion.div>
              )}

              <div ref={bottomRef} />
            </div>

            <form
              onSubmit={handleSendAnswer}
              className="sticky bottom-3 z-20 apple-card p-3 sm:p-4 space-y-2.5"
            >
              {error && (
                <div className="rounded-xl bg-[#B26A00]/[0.07] px-3 py-2 text-[12.5px] text-[#B26A00] flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
                <textarea
                  rows={3}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Yanıtını buraya yaz..."
                  className="apple-input flex-1 resize-none text-[14.5px] leading-relaxed"
                  disabled={sending}
                />
                <button
                  type="submit"
                  disabled={sending || answer.trim().length < 2}
                  className="apple-btn-primary py-3.5 px-5 sm:self-end shrink-0"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <span>Gönder</span>
                      <Send className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
