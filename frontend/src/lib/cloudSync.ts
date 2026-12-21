"use client";

import { getSupabaseClient } from "@/lib/supabase";
import { clearLocalUserData } from "@/lib/api";
import type { InterviewState, PlanDetail, SavedPlanMeta } from "@/lib/types";

const ACTIVE_USER_KEY = "pathforge_active_user_id";

export function markActiveCloudUser(userId: string): void {
  if (typeof window === "undefined") return;
  const previous = window.localStorage.getItem(ACTIVE_USER_KEY);
  if (previous && previous !== userId) {
    // Different user logged in on the same browser: strictly wipe previous user's local cache!
    clearLocalUserData();
  }
  window.localStorage.setItem(ACTIVE_USER_KEY, userId);
}

export function clearActiveCloudUser(): void {
  if (typeof window === "undefined") return;
  clearLocalUserData();
  window.localStorage.removeItem(ACTIVE_USER_KEY);
}

export async function syncPlanMetaToCloud(
  userId: string,
  meta: SavedPlanMeta,
  snapshot?: PlanDetail
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb || !userId || !meta.id) return;

  const payload: Record<string, unknown> = {
    id: meta.id,
    user_id: userId,
    target_role: meta.target_role,
    current_match_score: meta.current_match_score,
    completed_days: meta.completed_days,
    total_days: meta.total_days,
  };
  if (snapshot) {
    payload.initial_match_score = snapshot.initial_match_score;
    payload.plan_snapshot = snapshot;
  }

  await sb.from("user_plans").upsert(payload, { onConflict: "id" });
}

export async function fetchCloudPlans(userId: string): Promise<SavedPlanMeta[]> {
  const sb = getSupabaseClient();
  if (!sb || !userId) return [];

  const { data, error } = await sb
    .from("user_plans")
    .select(
      "id, target_role, current_match_score, completed_days, total_days, updated_at"
    )
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(20);

  if (error || !data) return [];

  return data.map((row) => ({
    id: String(row.id),
    target_role: String(row.target_role),
    current_match_score: Number(row.current_match_score ?? 0),
    completed_days: Number(row.completed_days ?? 0),
    total_days: Number(row.total_days ?? 7),
    updated_at: String(row.updated_at || new Date().toISOString()),
  }));
}

export async function saveUserProfileInputs(
  userId: string,
  inputs: { githubUsername?: string; defaultTargetRole?: string }
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb || !userId) return;
  const payload: Record<string, unknown> = { user_id: userId };
  if (typeof inputs.githubUsername === "string") {
    payload.github_username = inputs.githubUsername.trim();
  }
  if (typeof inputs.defaultTargetRole === "string") {
    payload.default_target_role = inputs.defaultTargetRole.trim();
  }
  await sb.from("user_profiles").upsert(payload, { onConflict: "user_id" });
}

export async function syncInterviewToCloud(
  userId: string,
  interview: InterviewState
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb || !userId || !interview.id || !interview.plan_id) return;

  await sb.from("user_interviews").upsert(
    {
      id: interview.id,
      user_id: userId,
      plan_id: interview.plan_id,
      target_role: interview.target_role || "",
      status: interview.status,
      final_score: interview.final_score,
      interview_snapshot: interview,
    },
    { onConflict: "id" }
  );
}
