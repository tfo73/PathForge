import type {
  CompleteDayResult,
  DemoData,
  HealthStatus,
  InterviewState,
  InterviewTurnResult,
  PlanDetail,
  SavedPlanMeta,
  StreamProgressEvent,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "";

async function handleJsonResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Sunucu hatası (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) {
        message =
          typeof errBody.detail === "string"
            ? errBody.detail
            : JSON.stringify(errBody.detail);
      }
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export async function getHealth(): Promise<HealthStatus> {
  const res = await fetch(`${API_BASE}/api/health`, { cache: "no-store" });
  return handleJsonResponse<HealthStatus>(res);
}

export async function getDemoData(): Promise<DemoData> {
  const res = await fetch(`${API_BASE}/api/demo-data`, { cache: "no-store" });
  return handleJsonResponse<DemoData>(res);
}

export async function getDemoProfiles(): Promise<DemoData[]> {
  const res = await fetch(`${API_BASE}/api/demo-profiles`, {
    cache: "no-store",
  });
  const data = await handleJsonResponse<{ profiles: DemoData[] }>(res);
  return data.profiles || [];
}

export interface LiveJobItem {
  id: string;
  title: string;
  company: string;
  location: string;
  source?: string;
  is_remote?: boolean;
  is_tr_emea?: boolean;
  url: string;
  description: string;
}

export interface LiveJobSource {
  name: string;
  url: string;
  scope: string;
}

export async function searchLiveJobs(
  query: string,
  region: "all" | "tr_emea" | "remote" = "all"
): Promise<{ jobs: LiveJobItem[]; sources: LiveJobSource[] }> {
  const res = await fetch(
    `${API_BASE}/api/jobs/search?q=${encodeURIComponent(query)}&region=${encodeURIComponent(region)}`,
    { cache: "no-store" }
  );
  const data = await handleJsonResponse<{
    jobs: LiveJobItem[];
    sources?: LiveJobSource[];
  }>(res);
  return { jobs: data.jobs || [], sources: data.sources || [] };
}

export async function fetchJobFromUrl(
  url: string
): Promise<{ url: string; title: string; jd_text: string }> {
  const res = await fetch(`${API_BASE}/api/jobs/from-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  return handleJsonResponse<{ url: string; title: string; jd_text: string }>(
    res
  );
}

async function consumePlanSse(
  endpoint: string,
  formData: FormData,
  onEvent: (event: StreamProgressEvent) => void
): Promise<{
  plan_id: string;
  target_role: string;
  initial_match_score: number;
  total_days: number;
}> {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    let message = `İşlem sırasında hata oluştu (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) message = errBody.detail;
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  if (!res.body) {
    throw new Error("Sunucu akış yanıtı alınamadı.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let completedPayload: {
    plan_id: string;
    target_role: string;
    initial_match_score: number;
    total_days: number;
  } | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() || "";

    for (const chunk of chunks) {
      const line = chunk
        .split("\n")
        .find((l) => l.trim().startsWith("data:"));
      if (!line) continue;
      const jsonStr = line.replace(/^data:\s*/, "").trim();
      if (!jsonStr) continue;

      const parsed = JSON.parse(jsonStr) as StreamProgressEvent;
      onEvent(parsed);

      if (parsed.type === "error") {
        throw new Error(parsed.detail || "Agent çalışırken bir hata oluştu.");
      }
      if (parsed.type === "complete" && parsed.plan_id) {
        completedPayload = {
          plan_id: parsed.plan_id,
          target_role: parsed.target_role || "",
          initial_match_score: parsed.initial_match_score || 0,
          total_days: parsed.total_days || 7,
        };
      }
    }
  }

  if (!completedPayload) {
    throw new Error("Analiz yanıtı eksik sonlandı. Lütfen tekrar deneyin.");
  }
  return completedPayload;
}

export async function analyzePlanWithProgress(
  formData: FormData,
  onEvent: (event: StreamProgressEvent) => void
) {
  return consumePlanSse("/api/plans/analyze-stream", formData, onEvent);
}

export async function generatePlanWithProgress(
  formData: FormData,
  onEvent: (event: StreamProgressEvent) => void
) {
  return consumePlanSse("/api/plans/generate-stream", formData, onEvent);
}

export async function generatePlanRoadmap(planId: string): Promise<PlanDetail> {
  const res = await fetch(
    `${API_BASE}/api/plans/${encodeURIComponent(planId)}/roadmap/generate`,
    { method: "POST" }
  );
  return handleJsonResponse<PlanDetail>(res);
}

export async function getPlan(planId: string): Promise<PlanDetail> {
  const res = await fetch(`${API_BASE}/api/plans/${encodeURIComponent(planId)}`, {
    cache: "no-store",
  });
  return handleJsonResponse<PlanDetail>(res);
}

export async function completeDay(
  planId: string,
  dayNumber: number,
  answer: string,
  level: "easy" | "medium" | "hard" = "medium"
): Promise<CompleteDayResult> {
  const res = await fetch(
    `${API_BASE}/api/plans/${encodeURIComponent(planId)}/days/${dayNumber}/complete`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answer, level }),
    }
  );
  return handleJsonResponse<CompleteDayResult>(res);
}

export async function startInterview(planId: string): Promise<InterviewState> {
  const res = await fetch(
    `${API_BASE}/api/plans/${encodeURIComponent(planId)}/interview/start`,
    {
      method: "POST",
    }
  );
  return handleJsonResponse<InterviewState>(res);
}

export async function getInterview(
  interviewId: string
): Promise<InterviewState> {
  const res = await fetch(
    `${API_BASE}/api/interviews/${encodeURIComponent(interviewId)}`,
    { cache: "no-store" }
  );
  return handleJsonResponse<InterviewState>(res);
}

export async function submitInterviewTurn(
  interviewId: string,
  answer: string
): Promise<InterviewTurnResult> {
  const res = await fetch(
    `${API_BASE}/api/interviews/${encodeURIComponent(interviewId)}/turn`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answer }),
    }
  );
  return handleJsonResponse<InterviewTurnResult>(res);
}

export async function finishTextInterview(
  interviewId: string
): Promise<InterviewState> {
  const res = await fetch(
    `${API_BASE}/api/interviews/${encodeURIComponent(interviewId)}/finish`,
    { method: "POST" }
  );
  return handleJsonResponse<InterviewState>(res);
}

export async function createRealtimeSession(payload: {
  plan_id: string;
  target_role: string;
  missing_skills: string[];
  cv_summary: string;
}): Promise<{
  client_secret?: { value: string; expires_at?: number };
  model?: string;
}> {
  const res = await fetch(`${API_BASE}/api/interview/realtime-session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJsonResponse(res);
}

export async function finishRealtimeInterview(payload: {
  plan_id: string;
  transcript: Array<{ role: "assistant" | "user"; text: string }>;
}): Promise<InterviewState> {
  const res = await fetch(`${API_BASE}/api/interview/finish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJsonResponse<InterviewState>(res);
}

export async function handoffVoiceToText(payload: {
  plan_id: string;
  transcript: Array<{ role: "assistant" | "user"; text: string }>;
}): Promise<InterviewState> {
  const res = await fetch(`${API_BASE}/api/interview/handoff-text`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJsonResponse<InterviewState>(res);
}

export interface MissingInfoQuestion {
  field: string;
  question: string;
  placeholder: string;
}

export async function polishText(
  field: "cv" | "target_role" | "jd",
  text: string
): Promise<{
  field: string;
  polished_text: string;
  summary: string;
  missing_questions: MissingInfoQuestion[];
  role_suggestions: string[];
  suggested_skills?: string[];
}> {
  const res = await fetch(`${API_BASE}/api/ai/polish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ field, text }),
  });
  return handleJsonResponse<{
    field: string;
    polished_text: string;
    summary: string;
    missing_questions: MissingInfoQuestion[];
    role_suggestions: string[];
    suggested_skills?: string[];
  }>(res);
}

// ---------- LocalStorage Persistence (No-Login Frictionless Memory) ----------

const PLANS_STORAGE_KEY = "pathforge_saved_plans_v1";
const INTERVIEW_MAP_KEY = "pathforge_plan_interviews_v1";

export function getSavedPlans(): SavedPlanMeta[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PLANS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePlanToHistory(meta: SavedPlanMeta): void {
  if (typeof window === "undefined") return;
  try {
    const current = getSavedPlans().filter((p) => p.id !== meta.id);
    const updated = [meta, ...current].slice(0, 4);
    window.localStorage.setItem(PLANS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage quota errors
  }
}

export function saveInterviewIdForPlan(
  planId: string,
  interviewId: string
): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(INTERVIEW_MAP_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[planId] = interviewId;
    window.localStorage.setItem(INTERVIEW_MAP_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function getInterviewIdForPlan(planId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(INTERVIEW_MAP_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return map[planId] || null;
  } catch {
    return null;
  }
}

export function clearLocalUserData(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PLANS_STORAGE_KEY);
    window.localStorage.removeItem(INTERVIEW_MAP_KEY);
    const localKeys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith("pathforge_tasks_")) {
        localKeys.push(k);
      }
    }
    for (const k of localKeys) {
      window.localStorage.removeItem(k);
    }
    const sessionKeys: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (
        k &&
        (k.startsWith("pathforge_plan_cache_") ||
          k.startsWith("pathforge_iv_cache_"))
      ) {
        sessionKeys.push(k);
      }
    }
    for (const k of sessionKeys) {
      window.sessionStorage.removeItem(k);
    }
  } catch {
    // ignore storage errors
  }
}
