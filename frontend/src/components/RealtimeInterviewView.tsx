"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  MessageSquare,
  AlertCircle,
  Loader2,
  Captions,
  Send,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import {
  createRealtimeSession,
  finishRealtimeInterview,
  finishTextInterview,
  getInterview,
  handoffVoiceToText,
  startInterview,
  submitInterviewTurn,
} from "@/lib/api";
import ScorecardGeneratingView from "@/components/ScorecardGeneratingView";
import type { InterviewState, PlanDetail } from "@/lib/types";

interface TranscriptEntry {
  role: "assistant" | "user";
  text: string;
}

interface RealtimeInterviewViewProps {
  plan: PlanDetail;
  existingInterview?: InterviewState | null;
  onComplete: (completedInterview: InterviewState) => void;
  onSwitchToText: (handedOffInterview?: InterviewState) => void;
}

type VoiceStatus = "connecting" | "listening" | "speaking" | "thinking" | "error";
type VoiceEngine = "webrtc" | "browser_speech";

interface SpeechRecEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [alt: number]: { transcript: string };
    };
  };
}

interface SpeechRecInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecEvent) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

const WAVE_MULTIPLIERS = [0.45, 0.78, 1.0, 0.68, 0.95, 0.72, 0.42];

export default function RealtimeInterviewView({
  plan,
  existingInterview,
  onComplete,
  onSwitchToText,
}: RealtimeInterviewViewProps) {
  const [engine, setEngine] = useState<VoiceEngine>("webrtc");
  const [status, setStatus] = useState<VoiceStatus>("connecting");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraAvailable, setCameraAvailable] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [liveAiDelta, setLiveAiDelta] = useState("");
  const [liveUserDraft, setLiveUserDraft] = useState("");
  const [finishing, setFinishing] = useState(false);
  const [switchingToText, setSwitchingToText] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const fallbackInterviewIdRef = useRef<string | null>(null);
  const recognitionRef = useRef<SpeechRecInstance | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const speakingPulseRef = useRef<number | null>(null);
  const micMutedRef = useRef(false);
  const liveUserDraftRef = useRef("");
  const silenceTimerRef = useRef<number | null>(null);
  const submittingTurnRef = useRef(false);
  const statusRef = useRef<VoiceStatus>("connecting");
  const unmountedRef = useRef(false);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
    };
  }, []);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  const stopSpeakingPulse = useCallback(() => {
    if (speakingPulseRef.current !== null) {
      window.clearInterval(speakingPulseRef.current);
      speakingPulseRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const cleanupAll = useCallback(() => {
    stopSpeakingPulse();
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (dcRef.current) {
      try {
        dcRef.current.close();
      } catch {
        // ignore
      }
      dcRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((t) => t.stop());
      camStreamRef.current = null;
    }
  }, [stopSpeakingPulse]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript.length, liveAiDelta, liveUserDraft]);

  const submitAnswerRef = useRef<(overrideText?: string) => Promise<void>>(
    async () => {}
  );

  const startSpeechListening = useCallback(() => {
    if (unmountedRef.current || micMutedRef.current || submittingTurnRef.current)
      return;
    if (typeof window === "undefined") return;
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecInstance })
        .SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => SpeechRecInstance;
        }
      ).webkitSpeechRecognition;

    if (!SpeechRec) {
      setStatus("listening");
      return;
    }

    try {
      if (recognitionRef.current) {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      }
      const rec = new SpeechRec();
      rec.lang = "tr-TR";
      rec.continuous = true;
      rec.interimResults = true;
      recognitionRef.current = rec;

      rec.onresult = (event: SpeechRecEvent) => {
        let combined = "";
        for (let i = 0; i < event.results.length; i++) {
          combined += event.results[i][0].transcript + " ";
        }
        const cleaned = combined.trim();
        liveUserDraftRef.current = cleaned;
        setLiveUserDraft(cleaned);

        // Auto-submit naturally after ~1.7s of silence once user finishes speaking
        if (silenceTimerRef.current !== null) {
          window.clearTimeout(silenceTimerRef.current);
        }
        if (cleaned.length >= 4) {
          silenceTimerRef.current = window.setTimeout(() => {
            const latest = liveUserDraftRef.current.trim();
            if (
              latest.length >= 4 &&
              !submittingTurnRef.current &&
              statusRef.current === "listening"
            ) {
              void submitAnswerRef.current(latest);
            }
          }, 1700);
        }
      };

      rec.onerror = (evt) => {
        if (evt?.error === "no-speech" || evt?.error === "aborted") return;
      };

      rec.onend = () => {
        if (unmountedRef.current || micMutedRef.current || submittingTurnRef.current) {
          return;
        }
        const pending = liveUserDraftRef.current.trim();
        if (pending.length >= 4 && statusRef.current === "listening") {
          void submitAnswerRef.current(pending);
          return;
        }
        // Keep listening continuously like a real interview if Chrome stopped on silence
        if (statusRef.current === "listening") {
          window.setTimeout(() => {
            if (
              !unmountedRef.current &&
              !micMutedRef.current &&
              !submittingTurnRef.current &&
              statusRef.current === "listening"
            ) {
              startSpeechListening();
            }
          }, 220);
        }
      };

      rec.start();
      setStatus("listening");
    } catch {
      setStatus("listening");
    }
  }, []);

  const speakQuestionAloud = useCallback(
    async (text: string) => {
      if (silenceTimerRef.current !== null) {
        window.clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      stopSpeakingPulse();
      setAudioLevel(0);

      const beginPulseOnAudioStart = () => {
        setStatus("speaking");
        stopSpeakingPulse();
        speakingPulseRef.current = window.setInterval(() => {
          setAudioLevel(0.28 + Math.random() * 0.65);
        }, 110);
      };

      // Skip OpenAI TTS if it already failed once in this session so voice starts instantly
      const skipServerTts =
        typeof window !== "undefined" &&
        window.sessionStorage.getItem("pathforge_tts_unavailable") === "1";

      if (!skipServerTts) {
        try {
          const controller = new AbortController();
          const timeoutId = window.setTimeout(() => controller.abort(), 3200);
          const res = await fetch("/api/interview/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text }),
            signal: controller.signal,
          });
          window.clearTimeout(timeoutId);
          if (res.ok) {
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const audio = new Audio(url);
            ttsAudioRef.current = audio;
            await new Promise<void>((resolve) => {
              audio.onplaying = () => beginPulseOnAudioStart();
              audio.onended = () => {
                stopSpeakingPulse();
                URL.revokeObjectURL(url);
                resolve();
              };
              audio.onerror = () => {
                stopSpeakingPulse();
                URL.revokeObjectURL(url);
                resolve();
              };
              audio.play().catch(() => resolve());
            });
            stopSpeakingPulse();
            startSpeechListening();
            return;
          } else if (res.status === 401 || res.status === 403 || res.status === 502) {
            window.sessionStorage.setItem("pathforge_tts_unavailable", "1");
          }
        } catch {
          // fall back immediately to zero-latency browser speechSynthesis
        }
      }

      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        await new Promise<void>((resolve) => {
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = "tr-TR";
          utter.rate = 1.03;
          utter.pitch = 1.06;

          // Explicitly pick a female Turkish voice (avoid male voices like Tolga/Ahmet)
          const voices = window.speechSynthesis.getVoices();
          const trVoices = voices.filter((v) =>
            (v.lang || "").toLowerCase().startsWith("tr")
          );
          const malePattern = /\b(tolga|ahmet|mehmet|cem|emre|can|male|erkek)\b/i;
          const femalePattern =
            /\b(emel|yelda|filiz|seda|selin|ayla|zeynep|female|kadin|kadın|google türkçe|google turkce)\b/i;
          const preferredVoice =
            trVoices.find((v) => femalePattern.test(v.name) && !malePattern.test(v.name)) ||
            trVoices.find((v) => !malePattern.test(v.name)) ||
            voices.find((v) => femalePattern.test(v.name) && !malePattern.test(v.name));
          if (preferredVoice) {
            utter.voice = preferredVoice;
          }

          utter.onstart = () => beginPulseOnAudioStart();
          utter.onend = () => {
            stopSpeakingPulse();
            resolve();
          };
          utter.onerror = () => {
            stopSpeakingPulse();
            resolve();
          };
          window.speechSynthesis.speak(utter);
        });
      }
      stopSpeakingPulse();
      startSpeechListening();
    },
    [startSpeechListening, stopSpeakingPulse]
  );

  const handleSubmitFallbackAnswer = useCallback(
    async (overrideText?: string) => {
      const answerText = (overrideText ?? liveUserDraftRef.current).trim();
      const ivId = fallbackInterviewIdRef.current;
      if (!answerText || !ivId || submittingTurnRef.current) return;

      submittingTurnRef.current = true;
      if (silenceTimerRef.current !== null) {
        window.clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }

      setTranscript((prev) => [...prev, { role: "user", text: answerText }]);
      liveUserDraftRef.current = "";
      setLiveUserDraft("");
      setStatus("thinking");

      try {
        const res = await submitInterviewTurn(ivId, answerText);
        const updated = res.interview;
        if (updated.status === "completed") {
          submittingTurnRef.current = false;
          cleanupAll();
          onComplete(updated);
          return;
        }
        const nextMsg = [...updated.messages]
          .reverse()
          .find((m) => m.role === "assistant");
        submittingTurnRef.current = false;
        if (nextMsg?.content) {
          setTranscript((prev) => [
            ...prev,
            { role: "assistant", text: nextMsg.content },
          ]);
          await speakQuestionAloud(nextMsg.content);
        } else {
          startSpeechListening();
        }
      } catch (err) {
        submittingTurnRef.current = false;
        setStatus("error");
        setErrorMessage(
          err instanceof Error ? err.message : "Yanıt değerlendirilemedi."
        );
      }
    },
    [cleanupAll, onComplete, speakQuestionAloud, startSpeechListening]
  );

  useEffect(() => {
    submitAnswerRef.current = handleSubmitFallbackAnswer;
  }, [handleSubmitFallbackAnswer]);

  useEffect(() => {
    let cancelled = false;

    async function initRealtime() {
      setStatus("connecting");
      setErrorMessage(null);

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== "function"
      ) {
        setStatus("error");
        setErrorMessage(
          "Tarayıcı bu bağlantıda (HTTP) mikrofon erişimine izin vermiyor. Canlı sesli mülakat için localhost veya HTTPS gerekir; dilersen tek tıkla Yazılı Mülakat moduna geçebilirsin."
        );
        return;
      }

      let micStream: MediaStream;
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        if (cancelled) return;
        setStatus("error");
        setErrorMessage(
          "Mikrofon izni reddedildi veya cihazda mikrofon bulunamadı. İzin verip tekrar deneyebilir ya da Yazılı Mülakat moduna geçebilirsin."
        );
        return;
      }

      if (cancelled) {
        micStream.getTracks().forEach((t) => t.stop());
        return;
      }
      micStreamRef.current = micStream;

      navigator.mediaDevices
        .getUserMedia({ video: { width: 320, height: 240 } })
        .then((camStream) => {
          if (cancelled) {
            camStream.getTracks().forEach((t) => t.stop());
            return;
          }
          camStreamRef.current = camStream;
          setCameraAvailable(true);
          setCameraEnabled(true);
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = camStream;
          }
        })
        .catch(() => {
          if (!cancelled) {
            setCameraAvailable(false);
            setCameraEnabled(false);
          }
        });

      // If we are continuing an active text interview, ALWAYS stay on the EXACT same session (no reset, max 5 questions)!
      if (existingInterview && existingInterview.status === "active") {
        setEngine("browser_speech");
        fallbackInterviewIdRef.current = existingInterview.id;
        const priorTranscript: TranscriptEntry[] = existingInterview.messages
          .filter((m) => m.content && m.content.trim())
          .map((m) => ({
            role: m.role === "assistant" ? "assistant" : "user",
            text: m.content.trim(),
          }));
        setTranscript(priorTranscript);

        const lastQuestion = [...existingInterview.messages]
          .reverse()
          .find((m) => m.role === "assistant")?.content;
        if (lastQuestion) {
          await speakQuestionAloud(lastQuestion);
        } else {
          startSpeechListening();
        }
        return;
      }

      const skipRealtimeApi =
        typeof window !== "undefined" &&
        window.sessionStorage.getItem("pathforge_realtime_unavailable") === "1";

      // Start conversational interview immediately in parallel if Realtime API was already unavailable
      const fallbackStartPromise = skipRealtimeApi
        ? startInterview(plan.id)
        : null;

      let ephemeralKey = "";
      let realtimeModel = "gpt-4o-realtime-preview";
      if (!skipRealtimeApi) {
        try {
          const focusSkills = Array.from(
            new Set([...plan.skill_gap.missing, ...plan.skill_gap.partial])
          );
          const session = await createRealtimeSession({
            plan_id: plan.id,
            target_role: plan.target_role,
            missing_skills: focusSkills,
            cv_summary: plan.cv_text.slice(0, 900),
          });
          ephemeralKey = session?.client_secret?.value || "";
          if (session?.model) realtimeModel = session.model;
        } catch {
          if (typeof window !== "undefined") {
            window.sessionStorage.setItem("pathforge_realtime_unavailable", "1");
          }
        }
      }

      if (!ephemeralKey) {
        if (cancelled) return;
        setEngine("browser_speech");
        try {
          const created = await (fallbackStartPromise || startInterview(plan.id));
          if (cancelled) return;
          fallbackInterviewIdRef.current = created.id;
          const firstQuestion = created.messages[0]?.content || "";
          if (firstQuestion) {
            setTranscript([{ role: "assistant", text: firstQuestion }]);
            await speakQuestionAloud(firstQuestion);
          } else {
            startSpeechListening();
          }
        } catch (fbErr) {
          if (cancelled) return;
          cleanupAll();
          setStatus("error");
          setErrorMessage(
            fbErr instanceof Error
              ? fbErr.message
              : "Sesli mülakat başlatılamadı."
          );
        }
        return;
      }

      if (cancelled || !ephemeralKey) return;

      try {
        setEngine("webrtc");
        const pc = new RTCPeerConnection();
        pcRef.current = pc;

        micStream.getTracks().forEach((track) => pc.addTrack(track, micStream));

        pc.ontrack = (event) => {
          const remoteStream = event.streams[0];
          if (!remoteStream) return;

          if (remoteAudioRef.current) {
            remoteAudioRef.current.srcObject = remoteStream;
            remoteAudioRef.current.play().catch(() => {});
          }

          try {
            const AudioCtx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext: typeof AudioContext })
                .webkitAudioContext;
            const audioCtx = new AudioCtx();
            audioCtxRef.current = audioCtx;
            const source = audioCtx.createMediaStreamSource(remoteStream);
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.8;
            source.connect(analyser);

            const dataArray = new Uint8Array(analyser.frequencyBinCount);
            const updateLevel = () => {
              analyser.getByteFrequencyData(dataArray);
              let sum = 0;
              for (let i = 0; i < dataArray.length; i++) {
                sum += dataArray[i];
              }
              const avg = sum / dataArray.length / 255;
              setAudioLevel(Math.min(1, avg * 2.4));
              rafRef.current = requestAnimationFrame(updateLevel);
            };
            rafRef.current = requestAnimationFrame(updateLevel);
          } catch {
            // AudioContext optional
          }
        };

        const dc = pc.createDataChannel("oai-events");
        dcRef.current = dc;

        dc.onopen = () => {
          if (cancelled) return;
          setStatus("listening");
          try {
            dc.send(JSON.stringify({ type: "response.create" }));
          } catch {
            // ignore
          }
        };

        dc.onmessage = (e) => {
          try {
            const evt = JSON.parse(e.data);
            const type = evt?.type;

            if (type === "response.audio.delta") {
              setStatus("speaking");
            } else if (type === "response.audio_transcript.delta") {
              setStatus("speaking");
              if (typeof evt.delta === "string") {
                setLiveAiDelta((prev) => prev + evt.delta);
              }
            } else if (type === "response.audio_transcript.done") {
              const finalText = String(evt.transcript || "").trim();
              setLiveAiDelta("");
              if (finalText) {
                setTranscript((prev) => [
                  ...prev,
                  { role: "assistant", text: finalText },
                ]);
              }
              setStatus("listening");
            } else if (type === "response.done") {
              setStatus("listening");
            } else if (type === "input_audio_buffer.speech_started") {
              setStatus("listening");
            } else if (
              type === "conversation.item.input_audio_transcription.completed"
            ) {
              const userText = String(evt.transcript || "").trim();
              if (userText) {
                setTranscript((prev) => [
                  ...prev,
                  { role: "user", text: userText },
                ]);
              }
            }
          } catch {
            // ignore
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        const sdpRes = await fetch(
          `https://api.openai.com/v1/realtime?model=${encodeURIComponent(
            realtimeModel
          )}`,
          {
            method: "POST",
            body: offer.sdp,
            headers: {
              Authorization: `Bearer ${ephemeralKey}`,
              "Content-Type": "application/sdp",
            },
          }
        );

        if (!sdpRes.ok) {
          throw new Error(
            `WebRTC ses bağlantısı kurulamadı (${sdpRes.status}).`
          );
        }

        const answerSdp = await sdpRes.text();
        await pc.setRemoteDescription({
          type: "answer",
          sdp: answerSdp,
        });
      } catch (err) {
        if (cancelled) return;
        cleanupAll();
        setStatus("error");
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "WebRTC bağlantısı sırasında beklenmeyen bir hata oluştu."
        );
      }
    }

    initRealtime();
    return () => {
      cancelled = true;
      cleanupAll();
    };
  }, [
    plan.id,
    plan.target_role,
    plan.cv_text,
    plan.skill_gap,
    cleanupAll,
    speakQuestionAloud,
    startSpeechListening,
  ]);

  useEffect(() => {
    if (cameraEnabled && camStreamRef.current && localVideoRef.current) {
      localVideoRef.current.srcObject = camStreamRef.current;
    }
  }, [cameraEnabled]);

  function toggleMic() {
    const nextMuted = !micMuted;
    setMicMuted(nextMuted);
    if (micStreamRef.current) {
      micStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
    }
    if (engine === "browser_speech") {
      if (nextMuted && recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      } else if (!nextMuted) {
        micMutedRef.current = false;
        startSpeechListening();
      }
    }
  }

  async function toggleCamera() {
    if (cameraEnabled) {
      if (camStreamRef.current) {
        camStreamRef.current.getTracks().forEach((t) => t.stop());
        camStreamRef.current = null;
      }
      setCameraEnabled(false);
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 320, height: 240 },
        });
        camStreamRef.current = stream;
        setCameraAvailable(true);
        setCameraEnabled(true);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      } catch {
        setCameraAvailable(false);
        setCameraEnabled(false);
      }
    }
  }

  // Seamless Voice -> Text Chat handoff preserving the live conversation!
  async function handleSwitchToTextChat() {
    setSwitchingToText(true);
    cleanupAll();

    try {
      if (fallbackInterviewIdRef.current) {
        const existing = await getInterview(fallbackInterviewIdRef.current);
        onSwitchToText(existing);
        return;
      }

      const currentTranscript = [...transcript];
      if (liveAiDelta.trim()) {
        currentTranscript.push({ role: "assistant", text: liveAiDelta.trim() });
      }
      const handedOff = await handoffVoiceToText({
        plan_id: plan.id,
        transcript: currentTranscript,
      });
      onSwitchToText(handedOff);
    } catch {
      onSwitchToText();
    } finally {
      setSwitchingToText(false);
    }
  }

  // Close the voice room immediately and show dedicated "Mülakat Karnen Oluşturuluyor" screen!
  async function handleFinishAndScore() {
    cleanupAll();
    setFinishing(true);

    try {
      // If we have an active unified interview session ID (from Text->Voice or Browser Voice), finish THAT exact session!
      if (fallbackInterviewIdRef.current) {
        const completed = await finishTextInterview(
          fallbackInterviewIdRef.current
        );
        onComplete(completed);
        return;
      }

      const voiceEntries = [...transcript];
      if (liveAiDelta.trim()) {
        voiceEntries.push({ role: "assistant", text: liveAiDelta.trim() });
      }
      if (liveUserDraft.trim()) {
        voiceEntries.push({ role: "user", text: liveUserDraft.trim() });
      }

      const completed = await finishRealtimeInterview({
        plan_id: plan.id,
        transcript: voiceEntries,
      });
      onComplete(completed);
    } catch (err) {
      setFinishing(false);
      setStatus("error");
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Mülakat karnesi oluşturulurken bir hata oluştu."
      );
    }
  }

  const statusLabel =
    status === "connecting"
      ? "Bağlanıyor..."
      : status === "speaking"
      ? "Konuşuyor..."
      : status === "thinking"
      ? "Değerlendiriliyor..."
      : status === "listening"
      ? "Dinliyor..."
      : "Bağlantı Kurulamadı";

  // Dedicated clean Scorecard Loading Screen matching the Roadmap Agent Loading UI
  if (finishing) {
    return (
      <div className="my-auto w-full py-6">
        <ScorecardGeneratingView targetRole={plan.target_role} />
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="rounded-3xl bg-[#18191D] text-white border border-white/10 p-7 sm:p-10 max-w-2xl mx-auto space-y-5 shadow-xl">
        <div className="flex items-start gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#B26A00]/20 text-[#F5B041]">
            <AlertCircle className="h-5 w-5" />
          </span>
          <div className="space-y-1.5">
            <h2 className="text-[20px] font-semibold tracking-tight">
              Canlı Sesli Mülakat Başlatılamadı
            </h2>
            <p className="text-[14px] text-white/75 leading-relaxed">
              {errorMessage}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={handleSwitchToTextChat}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#0A4DA2] hover:bg-[#083C7F] px-5 py-3 text-[14px] font-medium text-white transition-all"
          >
            <MessageSquare className="h-4 w-4" />
            Yazılı Mülakat Moduna Geç
          </button>
        </div>
      </div>
    );
  }

  const orbScale = 1 + audioLevel * 0.24;
  const isSpeaking = status === "speaking";
  const isListening = status === "listening";

  return (
    <div className="relative rounded-3xl bg-[#0B0D14] text-white border border-white/10 shadow-2xl overflow-hidden flex flex-col min-h-[610px]">
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Subtle Gemini-inspired ambient studio glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 h-80 w-[520px] rounded-full bg-[#4C8DFF]/[0.12] blur-3xl" />
        <div className="absolute bottom-12 left-1/4 h-56 w-72 rounded-full bg-[#7C5CFF]/[0.09] blur-3xl" />
      </div>

      {/* Top Studio Header */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-5 sm:px-7 py-4 border-b border-white/[0.08] bg-[#121521]/75 backdrop-blur-md">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6EA8FF]">
            Canlı Sesli Mülakat
          </p>
          <h2 className="text-[16px] font-semibold tracking-tight text-white truncate">
            {plan.target_role}
          </h2>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium border shrink-0 ${
            isSpeaking
              ? "bg-[#4C8DFF]/15 text-[#98C1FF] border-[#4C8DFF]/35"
              : isListening
              ? "bg-[#2E7D5B]/20 text-[#7AD9AC] border-[#2E7D5B]/35"
              : "bg-white/10 text-white/75 border-white/15"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              isSpeaking
                ? "bg-[#4C8DFF] animate-pulse"
                : isListening
                ? "bg-[#2E7D5B] animate-pulse"
                : "bg-white/50 animate-pulse"
            }`}
          />
          {statusLabel}
        </span>
      </div>

      {/* Center Stage: Gemini Live / Apple Intelligence Fluid Luminous Orb */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-8">
        <div className="relative flex items-center justify-center h-60 w-60">
          {/* Layer 1: Wide diffused prismatic halo — moves ONLY when voice is actively playing */}
          <motion.div
            animate={{
              scale: isSpeaking && audioLevel > 0.04 ? orbScale * 1.24 : 1,
              rotate: isSpeaking && audioLevel > 0.04 ? 360 : 0,
              opacity: isSpeaking && audioLevel > 0.04 ? 0.72 : 0.34,
            }}
            transition={{
              rotate:
                isSpeaking && audioLevel > 0.04
                  ? { duration: 14, repeat: Infinity, ease: "linear" }
                  : { duration: 0.4 },
              scale: { type: "spring", stiffness: 200, damping: 20 },
            }}
            className="absolute inset-2 rounded-full blur-2xl"
            style={{
              background:
                "conic-gradient(from 0deg, #0A4DA2, #4C8DFF, #8B6CFF, #38BDF8, #2E7D5B, #0A4DA2)",
            }}
          />

          {/* Layer 2: Organic morphing liquid ring — still until audio plays */}
          <motion.div
            animate={{
              scale: isSpeaking && audioLevel > 0.04 ? orbScale * 1.08 : 1,
              rotate: isSpeaking && audioLevel > 0.04 ? -360 : 0,
              borderRadius:
                isSpeaking && audioLevel > 0.04
                  ? [
                      "46% 54% 52% 48% / 50% 45% 55% 50%",
                      "54% 46% 45% 55% / 46% 54% 48% 52%",
                      "48% 52% 55% 45% / 53% 47% 52% 48%",
                      "46% 54% 52% 48% / 50% 45% 55% 50%",
                    ]
                  : "50%",
            }}
            transition={{
              rotate:
                isSpeaking && audioLevel > 0.04
                  ? { duration: 10, repeat: Infinity, ease: "linear" }
                  : { duration: 0.35 },
              borderRadius:
                isSpeaking && audioLevel > 0.04
                  ? { duration: 4.5, repeat: Infinity, ease: "easeInOut" }
                  : { duration: 0.35 },
              scale: { type: "spring", stiffness: 240, damping: 18 },
            }}
            className="absolute h-44 w-44 p-[2px]"
            style={{
              background:
                "linear-gradient(135deg, rgba(139,108,255,0.75), rgba(76,141,255,0.85), rgba(56,189,248,0.65), rgba(46,125,91,0.55))",
            }}
          >
            <div className="h-full w-full rounded-[inherit] bg-[#0B0D14]/70 backdrop-blur-xl" />
          </motion.div>

          {/* Layer 3: Luminous fluid glass sphere core */}
          <motion.div
            animate={{
              scale: isSpeaking && audioLevel > 0.04 ? orbScale : 1,
              borderRadius:
                isSpeaking && audioLevel > 0.04
                  ? [
                      "50% 50% 48% 52% / 52% 48% 50% 50%",
                      "47% 53% 52% 48% / 48% 52% 47% 53%",
                      "50% 50% 48% 52% / 52% 48% 50% 50%",
                    ]
                  : "50%",
            }}
            transition={{
              scale: { type: "spring", stiffness: 260, damping: 18 },
              borderRadius:
                isSpeaking && audioLevel > 0.04
                  ? { duration: 4, repeat: Infinity, ease: "easeInOut" }
                  : { duration: 0.35 },
            }}
            className="relative h-32 w-32 flex items-center justify-center overflow-hidden shadow-[0_0_50px_rgba(76,141,255,0.45)] border border-white/25"
            style={{
              background:
                "radial-gradient(circle at 30% 28%, rgba(255,255,255,0.65) 0%, rgba(125,185,255,0.75) 24%, rgba(76,141,255,0.85) 52%, rgba(110,86,230,0.85) 78%, rgba(10,77,162,0.95) 100%)",
            }}
          >
            {/* Inner swirling light sheen */}
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 9, repeat: Infinity, ease: "linear" }}
              className="absolute -inset-4 opacity-50 blur-md"
              style={{
                background:
                  "conic-gradient(from 90deg, transparent 0%, rgba(255,255,255,0.55) 20%, transparent 45%, rgba(56,189,248,0.5) 70%, transparent 100%)",
              }}
            />

            {/* Reactive Gemini-style equalizer bars inside orb */}
            <div className="relative z-10 flex items-center justify-center gap-1.5 h-10">
              {WAVE_MULTIPLIERS.map((mult, idx) => {
                const barHeight = isSpeaking
                  ? Math.max(8, Math.round((0.25 + audioLevel * 0.95) * mult * 36))
                  : isListening
                  ? 8 + (idx % 3) * 3
                  : 6;
                return (
                  <motion.span
                    key={idx}
                    animate={{ height: barHeight }}
                    transition={{ type: "spring", stiffness: 320, damping: 20 }}
                    className="w-1 rounded-full bg-white/95 shadow-[0_0_8px_rgba(255,255,255,0.8)]"
                  />
                );
              })}
            </div>
          </motion.div>
        </div>

        <p className="mt-3 text-[16px] font-semibold text-white/95 tracking-tight">
          {statusLabel}
        </p>
        <p className="mt-1 text-[12.5px] text-white/50 text-center max-w-md">
          {micMuted
            ? "Mikrofonun kapalı — konuşmak için mikrofonu aç."
            : engine === "browser_speech"
            ? "Türkçe konuşarak yanıtla; konuşman bittiğinde yanıtın otomatik iletilir."
            : "Doğal hızda Türkçe konuşabilirsin; mülakatçı seni dinliyor."}
        </p>

        {/* Bottom-Right PiP Local Video Preview */}
        {cameraAvailable && cameraEnabled && (
          <div className="absolute bottom-4 right-4 h-28 w-40 sm:h-32 sm:w-44 rounded-2xl overflow-hidden border border-white/15 bg-[#121521] shadow-lg">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="h-full w-full object-cover scale-x-[-1]"
            />
          </div>
        )}
      </div>

      {/* Live Subtitles / Transcript Panel */}
      <div className="relative z-10 mx-4 sm:mx-6 mb-4 rounded-2xl bg-[#121521]/90 border border-white/[0.08] p-4 max-h-44 overflow-y-auto space-y-2 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/45">
            <Captions className="h-3.5 w-3.5" />
            <span>Canlı Altyazı</span>
          </div>
          {engine === "browser_speech" &&
            liveUserDraft.trim().length > 0 &&
            status === "listening" && (
              <button
                type="button"
                onClick={() => void handleSubmitFallbackAnswer()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E7D5B] hover:bg-[#256649] px-3 py-1 text-[12px] font-medium text-white transition-all"
              >
                <Send className="h-3 w-3" />
                Yanıtı Gönder
              </button>
            )}
        </div>

        {transcript.length === 0 && !liveAiDelta && !liveUserDraft ? (
          <p className="text-[13px] text-white/45 italic">
            Mülakatçı bağlandığında konuşma altyazısı burada anlık görünecek...
          </p>
        ) : (
          <div className="space-y-1.5 text-[13.5px] leading-relaxed">
            {transcript.slice(-6).map((item, idx) => (
              <p key={idx} className="text-white/90">
                <span
                  className={`font-semibold mr-1.5 ${
                    item.role === "assistant"
                      ? "text-[#6EA8FF]"
                      : "text-[#7AD9AC]"
                  }`}
                >
                  {item.role === "assistant" ? "Mülakatçı:" : "Sen:"}
                </span>
                {item.text}
              </p>
            ))}
            {liveAiDelta && (
              <p className="text-white/80">
                <span className="font-semibold text-[#6EA8FF] mr-1.5">
                  Mülakatçı:
                </span>
                {liveAiDelta}
              </p>
            )}
            {status === "listening" &&
              liveUserDraft.trim().length > 0 &&
              transcript[transcript.length - 1]?.text !== liveUserDraft.trim() && (
                <p className="text-white/85">
                  <span className="font-semibold text-[#7AD9AC] mr-1.5">
                    Sen:
                  </span>
                  {liveUserDraft}
                </p>
              )}
            {status === "thinking" && (
              <p className="text-white/60 italic flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6EA8FF]" />
                <span>Cevabın değerlendiriliyor, yeni soru hazırlanıyor...</span>
              </p>
            )}
            <div ref={transcriptEndRef} />
          </div>
        )}
      </div>

      {/* Bottom Minimal Control Bar */}
      <div className="relative z-10 px-4 sm:px-6 py-4 bg-[#121521] border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleMic}
            disabled={switchingToText}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-[13.5px] font-medium transition-all ${
              micMuted
                ? "bg-[#B26A00]/25 text-[#F5B041] border border-[#B26A00]/40"
                : "bg-white/10 hover:bg-white/15 text-white border border-white/10"
            }`}
          >
            {micMuted ? (
              <>
                <MicOff className="h-4 w-4" />
                <span>Mikrofon Kapalı</span>
              </>
            ) : (
              <>
                <Mic className="h-4 w-4" />
                <span>Mikrofon Açık</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={toggleCamera}
            disabled={switchingToText}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-[13.5px] font-medium transition-all ${
              cameraEnabled
                ? "bg-white/10 hover:bg-white/15 text-white border border-white/10"
                : "bg-white/5 hover:bg-white/10 text-white/65 border border-white/10"
            }`}
          >
            {cameraEnabled ? (
              <>
                <Video className="h-4 w-4" />
                <span className="hidden sm:inline">Kamera Açık</span>
              </>
            ) : (
              <>
                <VideoOff className="h-4 w-4" />
                <span className="hidden sm:inline">Kamera Kapalı</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleSwitchToTextChat}
            disabled={switchingToText}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-white/10 hover:bg-white/15 text-white border border-white/10 px-3.5 py-2.5 text-[13px] font-medium transition-all"
          >
            {switchingToText ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <MessageSquare className="h-4 w-4" />
            )}
            <span>Yazılı Moda Geç</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleFinishAndScore}
          disabled={switchingToText}
          className="inline-flex items-center gap-2 rounded-2xl bg-[#0A4DA2] hover:bg-[#083C7F] disabled:opacity-50 px-5 py-2.5 text-[13.5px] font-medium text-white transition-all shadow-sm"
        >
          <PhoneOff className="h-4 w-4" />
          <span>Mülakatı Bitir ve Karneyi Gör</span>
        </button>
      </div>
    </div>
  );
}
