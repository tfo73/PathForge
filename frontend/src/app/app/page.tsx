"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  UploadCloud,
  Sparkles,
  ArrowRight,
  Clock,
  Calendar,
  X,
  AlertCircle,
  CheckCircle2,
  History,
  ChevronLeft,
  ChevronRight,
  Wand2,
  Loader2,
  RotateCcw,
  Github,
  Linkedin,
  PlusCircle,
  Search,
  Briefcase,
  Eye,
  Info,
  ExternalLink,
  Link2,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import LoadingSteps, { type LiveStepState } from "@/components/LoadingSteps";
import { useAuth } from "@/components/AuthProvider";
import {
  fetchCloudPlans,
  saveUserProfileInputs,
  syncPlanMetaToCloud,
} from "@/lib/cloudSync";
import {
  analyzePlanWithProgress,
  fetchJobFromUrl,
  getDemoProfiles,
  getHealth,
  getSavedPlans,
  polishText,
  savePlanToHistory,
  searchLiveJobs,
  type LiveJobItem,
  type LiveJobSource,
  type MissingInfoQuestion,
} from "@/lib/api";
import type {
  DemoData,
  HealthStatus,
  SavedPlanMeta,
  StreamProgressEvent,
} from "@/lib/types";

const INITIAL_STEPS: LiveStepState[] = [
  {
    step: 1,
    tool: "analyze_profile_and_gap",
    label: "CV, profil uyumu ve beceri boşlukları analiz ediliyor...",
    status: "pending",
  },
  {
    step: 2,
    tool: "match_verified_resources",
    label: "Doğrulanmış kaynaklar ve sertifikalar eşleştiriliyor...",
    status: "pending",
  },
];

const SHORT_TIME_OPTIONS = [
  { id: "1h", label: "Odaklı Sprint", sub: "Günde ~1 sa • Toplam ~7 sa" },
  { id: "2h", label: "Yoğun Sprint", sub: "Günde ~2–3 sa • Toplam ~15–20 sa" },
  { id: "weekend", label: "Hafta Sonu Kampı", sub: "2 gün blok • Toplam ~10–12 sa" },
] as const;

const LONG_TIME_OPTIONS = [
  { id: "1h", label: "Sürdürülebilir Tempo", sub: "Haftada ~5–7 sa • Ayda ~25 sa" },
  { id: "2h", label: "Dengeli Gelişim", sub: "Haftada ~10–14 sa • Ayda ~50 sa" },
  { id: "weekend", label: "Hafta Sonu + Proje", sub: "Blok çalışma • Ayda ~35–40 sa" },
] as const;

const TECH_SKILL_CHIPS = [
  "Python",
  "JavaScript",
  "TypeScript",
  "React",
  "Next.js",
  "FastAPI",
  "SQL / PostgreSQL",
  "Docker",
  "Git",
  "Java",
  "Node.js",
  "Tailwind CSS",
  "Linux",
  "Pandas",
];

const ART_EDU_SKILL_CHIPS = [
  "Desen & Eskiz",
  "Renk Teorisi",
  "Perspektif & Kompozisyon",
  "Yağlıboya / Akrilik",
  "Suluboya",
  "Sanat Tarihi",
  "Dijital İllüstrasyon",
  "Adobe Photoshop / Illustrator",
  "Pedagoji & Sınıf Yönetimi",
  "Müfredat Planlama",
  "Atölye Yönetimi",
  "Portfolyo Hazırlama",
];

function getContextSkillChips(roleText: string): string[] {
  const low = roleText.toLowerCase();
  if (
    /(sanat|ressam|resim|çizim|cizim|öğretmen|ogretmen|tasarım|tasarim|illüstrasyon|müzik|muzik|heykel|seramik|mimar)/.test(
      low
    )
  ) {
    return ART_EDU_SKILL_CHIPS;
  }
  if (
    /(developer|yazılım|yazilim|backend|frontend|data|veri|ai|yapay zeka|mühendis|muhendis|cloud|devops|mobil|siber|python|react|java)/.test(
      low
    ) ||
    !low.trim()
  ) {
    return TECH_SKILL_CHIPS;
  }
  return [];
}

const DEFAULT_JOB_SOURCES: LiveJobSource[] = [
  { name: "Remotive", url: "https://remotive.com", scope: "Global & EMEA Remote teknoloji ilanları" },
  { name: "Arbeitnow", url: "https://www.arbeitnow.com", scope: "Avrupa & Remote yazılım/veri ilanları" },
  { name: "Jobicy", url: "https://jobicy.com", scope: "EMEA / Türkiye erişimli uzaktan ilanlar" },
  { name: "RemoteOK", url: "https://remoteok.com", scope: "Uluslararası yazılım ve AI ilanları" },
  { name: "Himalayas", url: "https://himalayas.app", scope: "Global & EMEA teknoloji ve startup ilanları" },
];

export default function HomePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dateInputRef = useRef<HTMLInputElement | null>(null);

  const [cvFile, setCvFile] = useState<File | null>(null);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [cvText, setCvText] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [linkedinText, setLinkedinText] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [jdText, setJdText] = useState("");
  const [planMode, setPlanMode] = useState<"short" | "long">("short");
  const [targetDate, setTargetDate] = useState("");
  const [timeCommitment, setTimeCommitment] = useState<
    "1h" | "2h" | "weekend"
  >("2h");

  const [loadingDemo, setLoadingDemo] = useState(false);
  const [demoProfiles, setDemoProfiles] = useState<DemoData[]>([]);
  const [demoIndex, setDemoIndex] = useState<number>(-1);
  const [isGenerating, setIsGenerating] = useState(false);
  const [liveSteps, setLiveSteps] = useState<LiveStepState[]>(INITIAL_STEPS);
  const [error, setError] = useState<string | null>(null);
  const [savedPlans, setSavedPlans] = useState<SavedPlanMeta[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const plansStripRef = useRef<HTMLDivElement | null>(null);
  const { user, isConfigured: isAuthConfigured, openAuthModal } = useAuth();

  useEffect(() => {
    if (!user) {
      setSavedPlans([]);
      return;
    }
    let cancelled = false;
    fetchCloudPlans(user.id).then((cloud) => {
      if (!cancelled) {
        setSavedPlans(cloud);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  // AI Polish & Missing Q&A states
  const [polishingField, setPolishingField] = useState<
    "cv" | "target_role" | null
  >(null);
  const [cvUndoText, setCvUndoText] = useState<string | null>(null);
  const [roleUndoText, setRoleUndoText] = useState<string | null>(null);
  const [cvPolishNote, setCvPolishNote] = useState<string | null>(null);
  const [rolePolishNote, setRolePolishNote] = useState<string | null>(null);
  const [roleSuggestions, setRoleSuggestions] = useState<string[]>([]);
  const [missingQuestions, setMissingQuestions] = useState<
    MissingInfoQuestion[]
  >([]);
  const [suggestedSkills, setSuggestedSkills] = useState<string[]>([]);
  const [missingAnswers, setMissingAnswers] = useState<Record<string, string>>(
    {}
  );
  const [skillTags, setSkillTags] = useState<Record<string, string[]>>({});
  const [skillDraft, setSkillDraft] = useState<Record<string, string>>({});

  // Live Internet Job Picker states
  const [jobPickerOpen, setJobPickerOpen] = useState(false);
  const [jobQuery, setJobQuery] = useState("");
  const [jobRegion, setJobRegion] = useState<"all" | "tr_emea" | "remote">("all");
  const [showSourcesInfo, setShowSourcesInfo] = useState(false);
  const [searchingJobs, setSearchingJobs] = useState(false);
  const [translatingJob, setTranslatingJob] = useState(false);
  const [jobUrlInput, setJobUrlInput] = useState("");
  const [fetchingJobUrl, setFetchingJobUrl] = useState(false);
  const [jobUrlError, setJobUrlError] = useState<string | null>(null);
  const [jobResults, setJobResults] = useState<LiveJobItem[]>([]);
  const [jobSources, setJobSources] = useState<LiveJobSource[]>(DEFAULT_JOB_SOURCES);
  const [jobSearchError, setJobSearchError] = useState<string | null>(null);

  useEffect(() => {
    if (!cvFile) {
      setPdfPreviewUrl(null);
      setShowPdfPreview(false);
      return;
    }
    const url = URL.createObjectURL(cvFile);
    setPdfPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [cvFile]);

  useEffect(() => {
    setSavedPlans(getSavedPlans());
    getHealth()
      .then((h) => setHealth(h))
      .catch(() => setHealth(null));
    getDemoProfiles()
      .then((profiles) => setDemoProfiles(profiles))
      .catch(() => {});
  }, []);

  async function handleLoadDemo() {
    setLoadingDemo(true);
    setError(null);
    try {
      let profiles = demoProfiles;
      if (profiles.length === 0) {
        profiles = await getDemoProfiles();
        setDemoProfiles(profiles);
      }
      if (profiles.length === 0) {
        throw new Error("Örnek CV listesi alınamadı.");
      }
      const nextIdx = (demoIndex + 1) % profiles.length;
      const demo = profiles[nextIdx];
      setDemoIndex(nextIdx);
      setCvFile(null);
      setCvText(demo.cv_text);
      setTargetRole(demo.target_role);
      setJobQuery(demo.target_role);
      setJdText(demo.jd_text);
      setPlanMode(demo.plan_mode);
      setTimeCommitment(demo.time_commitment);
      setCvUndoText(null);
      setRoleUndoText(null);
      setCvPolishNote(null);
      setRolePolishNote(null);
      setMissingQuestions([]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Örnek veriler yüklenemedi."
      );
    } finally {
      setLoadingDemo(false);
    }
  }

  async function handlePolish(field: "cv" | "target_role") {
    const raw = field === "cv" ? cvText.trim() : targetRole.trim();
    if (field === "cv" && raw.length < 15) {
      setError("CV metnini düzenlemek için önce en az birkaç cümle yazın.");
      return;
    }
    if (field === "target_role" && raw.length < 2) {
      setError("Hedef pozisyonu düzenlemek için önce bir ifade yazın.");
      return;
    }

    setPolishingField(field);
    setError(null);
    try {
      const res = await polishText(field, raw);
      if (field === "cv") {
        setCvUndoText(cvText);
        setCvText(res.polished_text);
        setCvPolishNote(res.summary);
        setMissingQuestions(res.missing_questions || []);
        setSuggestedSkills(res.suggested_skills || []);
        setMissingAnswers({});
        setSkillTags({});
        setSkillDraft({});
      } else {
        setRoleUndoText(targetRole);
        setTargetRole(res.polished_text);
        setJobQuery(res.polished_text);
        setRolePolishNote(res.summary);
        setRoleSuggestions(res.role_suggestions || []);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Yapay zeka düzenlemesi sırasında bir hata oluştu."
      );
    } finally {
      setPolishingField(null);
    }
  }

  function handleApplyMissingAnswers() {
    const filledEntries = missingQuestions
      .map((q, idx) => {
        const qKey = `${idx}_${q.field}`;
        const isSkillField = /yetkinlik|teknik|beceri|skill|dil/i.test(q.field);
        if (isSkillField) {
          const tags = [...(skillTags[qKey] || [])];
          const extra = (skillDraft[qKey] || "").trim();
          if (extra) {
            for (const part of extra.split(",")) {
              const c = part.trim();
              if (c && !tags.some((t) => t.toLowerCase() === c.toLowerCase())) {
                tags.push(c);
              }
            }
          }
          return { field: q.field, value: tags.join(", ") };
        }
        return {
          field: q.field,
          value: (missingAnswers[qKey] || "").trim(),
        };
      })
      .filter((item) => item.value.length > 0);

    if (filledEntries.length === 0) {
      setMissingQuestions([]);
      return;
    }

    const appendedBlock = filledEntries
      .map((item) => `${item.field.toUpperCase()}\n- ${item.value}`)
      .join("\n\n");

    setCvUndoText(cvText);
    setCvText((prev) => `${prev.trim()}\n\n${appendedBlock}`);
    setMissingQuestions([]);
    setMissingAnswers({});
    setSkillTags({});
    setSkillDraft({});
    setCvPolishNote(`${filledEntries.length} eksik bilgi CV metnine eklendi.`);
  }

  function addSkillTag(qKey: string, rawSkill: string) {
    const cleaned = rawSkill.replace(/,/g, "").trim();
    if (!cleaned) return;
    setSkillTags((prev) => {
      const current = prev[qKey] || [];
      if (current.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
        return prev;
      }
      return { ...prev, [qKey]: [...current, cleaned] };
    });
  }

  function removeSkillTag(qKey: string, skill: string) {
    setSkillTags((prev) => ({
      ...prev,
      [qKey]: (prev[qKey] || []).filter(
        (s) => s.toLowerCase() !== skill.toLowerCase()
      ),
    }));
  }

  function handleToggleSkillChip(qKey: string, skill: string) {
    const current = skillTags[qKey] || [];
    if (current.some((s) => s.toLowerCase() === skill.toLowerCase())) {
      removeSkillTag(qKey, skill);
    } else {
      addSkillTag(qKey, skill);
    }
  }

  async function handleSearchJobs(
    overrideRegion?: "all" | "tr_emea" | "remote",
    overrideQuery?: string
  ) {
    const activeRegion = overrideRegion ?? jobRegion;
    const q = (overrideQuery ?? jobQuery ?? targetRole).trim();
    if (q.length < 2) {
      setJobResults([]);
      setJobSearchError(
        "Aramak için bir anahtar kelime yaz (örn: Python, React, Data)."
      );
      return;
    }
    setSearchingJobs(true);
    setJobSearchError(null);
    setJobResults([]);
    try {
      const { jobs, sources } = await searchLiveJobs(q, activeRegion);
      setJobResults(jobs);
      if (sources.length > 0) setJobSources(sources);
      if (jobs.length === 0) {
        setJobSearchError(
          "Aradığın kritere uygun kaynaklarda güncel ilan bulunamadı."
        );
      }
    } catch (err) {
      setJobSearchError(
        err instanceof Error ? err.message : "İlanlar çekilemedi."
      );
    } finally {
      setSearchingJobs(false);
    }
  }

  async function handleSelectLiveJob(job: LiveJobItem) {
    const rawJd = `${job.title} — ${job.company} (${job.location})\n\n${job.description}`;
    setJobPickerOpen(false);
    setJdText(rawJd);
    // Translate & structure job description into Turkish automatically
    setTranslatingJob(true);
    try {
      const res = await polishText("jd", rawJd);
      setJdText(res.polished_text);
    } catch {
      // Keep raw JD if translation fails
    } finally {
      setTranslatingJob(false);
    }
  }

  async function handleFetchJobUrl() {
    const cleaned = jobUrlInput.trim();
    if (cleaned.length < 6) {
      setJobUrlError("Lütfen geçerli bir iş ilanı linki yapıştırın.");
      return;
    }
    setFetchingJobUrl(true);
    setJobUrlError(null);
    try {
      const res = await fetchJobFromUrl(cleaned);
      setJdText(res.jd_text);
      if (!targetRole.trim() && res.title) {
        setTargetRole(res.title.split("|")[0].split("-")[0].trim());
      }
      setJobUrlInput("");
    } catch (err) {
      setJobUrlError(
        err instanceof Error ? err.message : "İlan linkinden veri çekilemedi."
      );
    } finally {
      setFetchingJobUrl(false);
    }
  }

  function validateAndSetFile(file: File | null) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError("Yalnızca .pdf uzantılı CV dosyaları yüklenebilir.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("PDF dosyası en fazla 5 MB olabilir.");
      return;
    }
    setError(null);
    setCvFile(file);
  }

  function handleProgressEvent(event: StreamProgressEvent) {
    if (event.type === "step_start" && event.step !== undefined) {
      setLiveSteps((prev) =>
        prev.map((s) =>
          s.step === event.step
            ? { ...s, status: "running", label: event.label || s.label }
            : s
        )
      );
    } else if (event.type === "step_done" && event.step !== undefined) {
      setLiveSteps((prev) =>
        prev.map((s) =>
          s.step === event.step
            ? {
                ...s,
                status: "done",
                summary: event.summary,
                duration_ms: event.duration_ms,
              }
            : s
        )
      );
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (targetRole.trim().length < 2) {
      setError("Lütfen hedeflediğiniz mesleği veya pozisyonu yazın.");
      return;
    }

    if (!cvFile && cvText.trim().length < 30) {
      setError(
        "Lütfen en az 30 karakterlik CV bilgisi yazın veya bir PDF CV yükleyin."
      );
      return;
    }

    // Require account creation / sign-in before generating the roadmap so all CV data,
    // progress, and interview scorecards are safely persisted to the user's cloud account.
    if (isAuthConfigured && !user) {
      openAuthModal("signup", {
        reason:
          "Girdiğin CV bilgilerinin, sana özel oluşturulacak yol haritasının, günlük ilerlemenin ve mülakat karnelerinin kaybolmaması ve tüm cihazlarından erişebilmen için ücretsiz hesabını oluştur.",
        onSuccess: (signedInUser) => {
          void runPlanGeneration(signedInUser.id);
        },
      });
      return;
    }

    await runPlanGeneration(user?.id);
  }

  async function runPlanGeneration(activeUserId?: string) {
    const cleanGithubUser = githubUrl
      .trim()
      .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
      .replace(/^\/+|\/+$/g, "");
    const fullGithub = cleanGithubUser
      ? `https://github.com/${cleanGithubUser}`
      : "";

    if (activeUserId) {
      void saveUserProfileInputs(activeUserId, {
        githubUsername: cleanGithubUser,
        defaultTargetRole: targetRole.trim(),
      });
    }

    const formData = new FormData();
    formData.append("target_role", targetRole.trim());
    formData.append("jd_text", jdText.trim());
    formData.append("github_url", fullGithub);
    formData.append("plan_mode", effectiveLongMode ? "long" : "short");
    formData.append("time_commitment", timeCommitment);
    if (customDays !== null) {
      formData.append("target_days", String(customDays));
    }
    if (cvFile) {
      formData.append("cv_file", cvFile);
    }
    if (cvText.trim().length > 0) {
      formData.append("cv_text", cvText.trim());
    }

    // Build inspection steps strictly from the actual inputs the user provided (no fabricated items)
    const dynamicSteps: LiveStepState[] = [];
    let stepNum = 1;
    if (cvFile) {
      dynamicSteps.push({
        step: stepNum++,
        tool: "pdf_cv",
        label: `Yüklenen PDF CV (${cvFile.name}) okunuyor ve bölümleri ayrıştırılıyor...`,
        status: "pending",
      });
    }
    if (cvText.trim().length > 0) {
      dynamicSteps.push({
        step: stepNum++,
        tool: "cv_text",
        label: "CV metnindeki mevcut yetkinliklerin ve deneyimlerin inceleniyor...",
        status: "pending",
      });
    }
    if (cleanGithubUser) {
      dynamicSteps.push({
        step: stepNum++,
        tool: "fetch_external_profiles",
        label: `GitHub (@${cleanGithubUser}) repoları ve kullanılan diller taranıyor...`,
        status: "pending",
      });
    }
    dynamicSteps.push({
      step: stepNum++,
      tool: "target_role",
      label: `"${targetRole.trim()}" pozisyonu için gereken temel yetkinlikler belirleniyor...`,
      status: "pending",
    });
    if (jdText.trim().length >= 20) {
      dynamicSteps.push({
        step: stepNum++,
        tool: "job_readiness",
        label: "Eklediğin iş ilanı gereksinimleriyle hazırlık oranın hesaplanıyor...",
        status: "pending",
      });
    }
    dynamicSteps.push({
      step: stepNum++,
      tool: "analyze_profile_and_gap",
      label: "Mevcut profilin ile hedefin arasındaki yetkinlik boşluğu çıkarılıyor...",
      status: "pending",
    });
    dynamicSteps.push({
      step: stepNum++,
      tool: "match_verified_resources",
      label: `${activeDayCount} günlük planın için hedef alanına uygun eğitim kaynakları eşleştiriliyor...`,
      status: "pending",
    });

    setLiveSteps(
      dynamicSteps.map((s, idx) =>
        idx === 0 ? { ...s, status: "running" } : { ...s, status: "pending" }
      )
    );
    setIsGenerating(true);

    // Progressive step reveal with natural randomized pacing (~2.2s minimum)
    const startedAt = Date.now();
    const minDurationMs = 2200;
    let revealedIdx = 0;
    let progressTimer: number | null = null;
    let stopped = false;

    const scheduleNextReveal = () => {
      if (stopped || revealedIdx >= dynamicSteps.length - 1) return;
      const randomDelay = 210 + Math.floor(Math.random() * 320);
      progressTimer = window.setTimeout(() => {
        if (stopped) return;
        revealedIdx += 1;
        setLiveSteps((prev) => {
          const lastIdx = prev.length - 1;
          const currentIdx = Math.min(revealedIdx, lastIdx);
          return prev.map((item, idx) => {
            if (idx < currentIdx) return { ...item, status: "done" };
            if (idx === currentIdx) return { ...item, status: "running" };
            return item;
          });
        });
        scheduleNextReveal();
      }, randomDelay);
    };
    scheduleNextReveal();

    try {
      const result = await analyzePlanWithProgress(formData, (evt) => {
        // Attach real backend summaries to matching real steps without inventing new ones
        if (evt.type === "step_done" && evt.summary) {
          setLiveSteps((prev) =>
            prev.map((item) =>
              item.tool === evt.tool
                ? { ...item, summary: evt.summary, duration_ms: evt.duration_ms }
                : item
            )
          );
        }
      });

      const elapsed = Date.now() - startedAt;
      if (elapsed < minDurationMs) {
        await new Promise((resolve) =>
          window.setTimeout(resolve, minDurationMs - elapsed)
        );
      }
      stopped = true;
      if (progressTimer !== null) window.clearTimeout(progressTimer);
      setLiveSteps((prev) => prev.map((item) => ({ ...item, status: "done" })));
      await new Promise((resolve) => window.setTimeout(resolve, 220));

      const newMeta: SavedPlanMeta = {
        id: result.plan_id,
        target_role: result.target_role,
        current_match_score: result.initial_match_score,
        completed_days: 0,
        total_days: result.total_days,
        updated_at: new Date().toISOString(),
      };
      savePlanToHistory(newMeta);
      const ownerId = activeUserId || user?.id;
      if (ownerId) {
        void syncPlanMetaToCloud(ownerId, newMeta);
      }
      router.push(`/plan/${result.plan_id}`);
    } catch (err) {
      stopped = true;
      if (progressTimer !== null) window.clearTimeout(progressTimer);
      setIsGenerating(false);
      setError(
        err instanceof Error
          ? err.message
          : "Yol haritası oluşturulurken beklenmeyen bir hata oluştu."
      );
    }
  }

  const showCvPolish = cvText.trim().length >= 15;
  const showRolePolish = targetRole.trim().length >= 2;

  // Compute custom target days if user picked a target date
  const todayStr = new Date().toISOString().split("T")[0];
  const minDateObj = new Date();
  minDateObj.setDate(minDateObj.getDate() + 2);
  const minDateStr = minDateObj.toISOString().split("T")[0];
  const maxDateObj = new Date();
  maxDateObj.setDate(maxDateObj.getDate() + 45);
  const maxDateStr = maxDateObj.toISOString().split("T")[0];

  let customDays: number | null = null;
  if (targetDate) {
    const startMs = new Date(todayStr).getTime();
    const endMs = new Date(targetDate).getTime();
    const diff = Math.round((endMs - startMs) / (1000 * 60 * 60 * 24));
    if (!Number.isNaN(diff) && diff >= 2) {
      customDays = Math.min(45, diff);
    }
  }
  const effectiveLongMode =
    customDays !== null ? customDays > 7 : planMode === "long";
  const activeDayCount = customDays ?? (planMode === "short" ? 7 : 30);
  const formattedTargetDate = targetDate
    ? new Intl.DateTimeFormat("tr-TR", {
        day: "numeric",
        month: "long",
      }).format(new Date(`${targetDate}T00:00:00`))
    : "";

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar activeSection="home" />

      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {/* Top Cloud-Synced Previous Plans Strip (Horizontal scroll + arrows when >4 plans) */}
        {!isGenerating && user && savedPlans.length > 0 && (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="mb-6 apple-card p-5 sm:p-6"
          >
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#0A4DA2]" />
                <h2 className="text-[15px] font-semibold tracking-tight text-[#1D1D1F]">
                  Önceki Planların ({savedPlans.length})
                </h2>
              </div>

              {savedPlans.length > 4 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      plansStripRef.current?.scrollBy({
                        left: -280,
                        behavior: "smooth",
                      })
                    }
                    aria-label="Önceki planları sola kaydır"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E5EA] bg-white text-[#6E6E73] hover:text-[#1D1D1F] hover:border-[#C7C7CC] transition-colors"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      plansStripRef.current?.scrollBy({
                        left: 280,
                        behavior: "smooth",
                      })
                    }
                    aria-label="Önceki planları sağa kaydır"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E5EA] bg-white text-[#6E6E73] hover:text-[#1D1D1F] hover:border-[#C7C7CC] transition-colors"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {savedPlans.length > 4 ? (
              <div
                ref={plansStripRef}
                className="flex items-stretch gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {savedPlans.map((plan) => (
                  <Link
                    key={plan.id}
                    href={`/plan/${plan.id}`}
                    className="group shrink-0 w-[230px] flex items-center justify-between gap-3 rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/65 px-4 py-3.5 transition-all hover:bg-white hover:shadow-sm"
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#1D1D1F] group-hover:text-[#0A4DA2] truncate">
                        {plan.target_role}
                      </p>
                      <p className="text-[12px] text-[#6E6E73] mt-0.5">
                        Uyum %{plan.current_match_score} • {plan.completed_days}/
                        {plan.total_days} Gün
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#86868B] group-hover:text-[#0A4DA2]" />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {savedPlans.map((plan) => (
                  <Link
                    key={plan.id}
                    href={`/plan/${plan.id}`}
                    className="group flex items-center justify-between gap-3 rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/65 px-4 py-3.5 transition-all hover:bg-white hover:shadow-sm"
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#1D1D1F] group-hover:text-[#0A4DA2] truncate">
                        {plan.target_role}
                      </p>
                      <p className="text-[12px] text-[#6E6E73] mt-0.5">
                        Uyum %{plan.current_match_score} • {plan.completed_days}/
                        {plan.total_days} Gün
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#86868B] group-hover:text-[#0A4DA2]" />
                  </Link>
                ))}
              </div>
            )}
          </motion.section>
        )}

        {health && !health.llm_configured && !isGenerating && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 rounded-2xl border border-[#B26A00]/30 bg-[#B26A00]/[0.08] px-5 py-3.5 flex items-start gap-3"
          >
            <AlertCircle className="h-5 w-5 text-[#B26A00] shrink-0 mt-0.5" />
            <div className="text-[13px] text-[#1D1D1F] leading-relaxed">
              <span className="font-semibold">API anahtarı bekleniyor:</span>{" "}
              Backend hazır, ancak gerçek agent çağrıları için{" "}
              <code className="rounded bg-black/[0.06] px-1.5 py-0.5 text-[12px]">
                backend/.env
              </code>{" "}
              dosyasına{" "}
              <code className="rounded bg-black/[0.06] px-1.5 py-0.5 text-[12px]">
                LLM_API_KEY
              </code>{" "}
              eklenmelidir.
            </div>
          </motion.div>
        )}

        {isGenerating ? (
          <LoadingSteps
            steps={liveSteps}
            targetRole={targetRole || "Hedef Pozisyon"}
          />
        ) : (
          <motion.form
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.05 }}
            onSubmit={handleSubmit}
            className="apple-card p-6 sm:p-9 space-y-7"
          >
            {/* Clean One-Click Demo Bar */}
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#F5F5F7]/80 border border-black/[0.05] px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0A4DA2]/10 text-[#0A4DA2]">
                  <Sparkles className="h-4 w-4" />
                </span>
                <p className="text-[14px] font-semibold text-[#1D1D1F]">
                  Hızlı Deneme
                </p>
              </div>
              <motion.button
                type="button"
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.985 }}
                onClick={handleLoadDemo}
                disabled={loadingDemo}
                className="apple-btn-secondary shrink-0 text-[13px] py-2 px-4 text-[#0A4DA2] border-[#0A4DA2]/20 hover:bg-[#0A4DA2]/[0.05]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {loadingDemo ? "Yükleniyor..." : "Örnek CV & Hedef Yükle"}
              </motion.button>
            </div>

            {/* Section 1: CV Input (Always-visible fixed textarea + PDF Upload button, both combined!) */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="cv-text"
                  className="text-[15px] font-semibold tracking-tight text-[#1D1D1F]"
                >
                  1. Mevcut CV Bilgilerin
                </label>

                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      validateAndSetFile(e.target.files?.[0] || null);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5F5F7] hover:bg-black/[0.06] border border-black/[0.07] px-3.5 py-1.5 text-[13px] font-medium text-[#1D1D1F] transition-colors"
                  >
                    <UploadCloud className="h-4 w-4 text-[#0A4DA2]" />
                    <span>{cvFile ? "PDF Değiştir" : "PDF Yükle"}</span>
                  </button>
                </div>
              </div>

              {/* Attached PDF pill (user can ALSO keep typing text below; both are processed together) */}
              <AnimatePresence>
                {cvFile && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, height: 0 }}
                    animate={{ opacity: 1, y: 0, height: "auto" }}
                    exit={{ opacity: 0, y: -6, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-[#2E7D5B]/35 bg-[#2E7D5B]/[0.07] px-3.5 py-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="h-4 w-4 text-[#2E7D5B] shrink-0" />
                        <span className="text-[13px] font-medium text-[#1D1D1F] truncate">
                          {cvFile.name}
                        </span>
                        <span className="text-[12px] text-[#6E6E73] shrink-0">
                          ({(cvFile.size / 1024).toFixed(0)} KB) • Metinle birlikte
                          işlenir
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {pdfPreviewUrl && (
                          <button
                            type="button"
                            onClick={() => setShowPdfPreview(true)}
                            className="inline-flex items-center gap-1 rounded-lg bg-white border border-black/[0.08] px-2.5 py-1 text-[12px] font-medium text-[#0A4DA2] hover:bg-[#0A4DA2]/[0.06] transition-colors"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Önizle
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setCvFile(null)}
                          className="rounded-lg p-1 text-[#6E6E73] hover:text-[#B26A00] hover:bg-white/70 transition-colors"
                          aria-label="PDF dosyasını kaldır"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <textarea
                id="cv-text"
                rows={7}
                value={cvText}
                onChange={(e) => {
                  setCvText(e.target.value);
                  if (cvPolishNote) setCvPolishNote(null);
                }}
                placeholder="Eğitim bilgilerin, bildiğin teknolojiler, yaptığın projeler ve deneyimlerini buraya yazabilir veya yukarıdan PDF yükleyebilirsin..."
                className="apple-input resize-none overflow-y-auto leading-relaxed"
              />

              {/* Animated AI Polish bar appears only after user enters CV text */}
              <AnimatePresence>
                {showCvPolish && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, height: 0 }}
                    animate={{ opacity: 1, y: 0, height: "auto" }}
                    exit={{ opacity: 0, y: -6, height: 0 }}
                    transition={{ duration: 0.22 }}
                    className="overflow-hidden"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F5F5F7]/75 border border-black/[0.05] px-3.5 py-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <Wand2 className="h-3.5 w-3.5 text-[#0A4DA2] shrink-0" />
                        <span className="text-[12.5px] text-[#6E6E73] truncate">
                          {cvPolishNote
                            ? cvPolishNote
                            : "Dağınık CV metnini yazım ve yapı açısından stabil hale getir."}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {cvUndoText !== null && (
                          <button
                            type="button"
                            onClick={() => {
                              setCvText(cvUndoText);
                              setCvUndoText(null);
                              setCvPolishNote(null);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#6E6E73] border border-black/[0.08] hover:text-[#1D1D1F] transition-colors"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Geri Al
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handlePolish("cv")}
                          disabled={polishingField !== null}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#0A4DA2] border border-[#0A4DA2]/20 shadow-sm hover:bg-[#0A4DA2]/[0.06] disabled:opacity-45 disabled:pointer-events-none transition-all"
                        >
                          {polishingField === "cv" ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Düzenleniyor...
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-3.5 w-3.5" />
                              Yapay Zeka ile Düzenle
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Interactive Missing CV Info Q&A Card */}
              <AnimatePresence>
                {missingQuestions.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="rounded-2xl border border-[#B26A00]/30 bg-[#B26A00]/[0.06] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="h-4 w-4 text-[#B26A00] shrink-0 mt-0.5" />
                        <div>
                          <p className="text-[13.5px] font-semibold text-[#1D1D1F]">
                            CV&apos;nde eksik kalan alanlar tespit edildi
                          </p>
                          <p className="text-[12px] text-[#6E6E73]">
                            Aşağıdaki kısa soruları yanıtlayarak CV&apos;ni
                            tamamlayabilirsin.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMissingQuestions([])}
                        className="text-[#86868B] hover:text-[#1D1D1F]"
                        aria-label="Kapat"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="space-y-3">
                      {missingQuestions.map((q, idx) => {
                        const qKey = `${idx}_${q.field}`;
                        const isSkillField = /yetkinlik|teknik|beceri|skill|dil/i.test(
                          q.field
                        );
                        const currentVal = missingAnswers[qKey] || "";
                        const currentTags = skillTags[qKey] || [];
                        const draft = skillDraft[qKey] || "";
                        return (
                          <div key={qKey} className="space-y-1.5">
                            <label className="block text-[12.5px] font-medium text-[#1D1D1F]">
                              <span className="font-semibold text-[#B26A00]">
                                {q.field}:
                              </span>{" "}
                              {q.question}
                            </label>

                            {isSkillField ? (
                              <div className="space-y-2 w-full max-w-full">
                                <div className="w-full max-w-full flex flex-wrap items-center gap-1.5 rounded-xl bg-white border border-black/[0.08] px-3 py-2 focus-within:ring-4 focus-within:ring-[#0A4DA2]/15 focus-within:border-[#0A4DA2]">
                                  {currentTags.map((tag) => (
                                    <span
                                      key={tag}
                                      className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#0A4DA2]/10 border border-[#0A4DA2]/20 px-2.5 py-0.5 text-[12px] font-medium text-[#0A4DA2] break-all"
                                    >
                                      {tag}
                                      <button
                                        type="button"
                                        onClick={() => removeSkillTag(qKey, tag)}
                                        className="hover:text-[#B26A00] shrink-0"
                                        aria-label={`${tag} kaldır`}
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    </span>
                                  ))}
                                  <input
                                    type="text"
                                    value={draft}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val.includes(",")) {
                                        const parts = val.split(",");
                                        parts.slice(0, -1).forEach((p) => addSkillTag(qKey, p));
                                        setSkillDraft((prev) => ({
                                          ...prev,
                                          [qKey]: parts[parts.length - 1],
                                        }));
                                      } else {
                                        setSkillDraft((prev) => ({
                                          ...prev,
                                          [qKey]: val,
                                        }));
                                      }
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        if (draft.trim()) {
                                          addSkillTag(qKey, draft);
                                          setSkillDraft((prev) => ({
                                            ...prev,
                                            [qKey]: "",
                                          }));
                                        }
                                      } else if (
                                        e.key === "Backspace" &&
                                        !draft &&
                                        currentTags.length > 0
                                      ) {
                                        removeSkillTag(
                                          qKey,
                                          currentTags[currentTags.length - 1]
                                        );
                                      }
                                    }}
                                    placeholder={
                                      currentTags.length === 0
                                        ? "Yazıp virgül veya Enter'a bas..."
                                        : "Ekle..."
                                    }
                                    className="flex-1 min-w-[80px] w-24 bg-transparent text-[13.5px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none py-0.5"
                                  />
                                </div>

                                <div className="flex flex-wrap gap-1.5">
                                  {(suggestedSkills.length > 0
                                    ? suggestedSkills
                                    : getContextSkillChips(`${targetRole} ${cvText.slice(0, 400)}`)
                                  ).map((chip) => {
                                    const selected = currentTags.some(
                                      (s) =>
                                        s.toLowerCase() === chip.toLowerCase()
                                    );
                                    return (
                                      <button
                                        key={chip}
                                        type="button"
                                        onClick={() =>
                                          handleToggleSkillChip(qKey, chip)
                                        }
                                        className={`rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium transition-colors ${
                                          selected
                                            ? "bg-[#0A4DA2] text-white border-[#0A4DA2]"
                                            : "bg-white text-[#1D1D1F] border-black/[0.08] hover:border-[#0A4DA2]/40"
                                        }`}
                                      >
                                        {selected ? "✓ " : "+ "}
                                        {chip}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            ) : (
                              <input
                                type="text"
                                value={currentVal}
                                onChange={(e) =>
                                  setMissingAnswers((prev) => ({
                                    ...prev,
                                    [qKey]: e.target.value,
                                  }))
                                }
                                placeholder={
                                  q.placeholder || "Kısa yanıtını yaz..."
                                }
                                className="apple-input bg-white py-2 text-[13.5px]"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setMissingQuestions([])}
                        className="apple-btn-secondary text-[12.5px] py-1.5 px-3"
                      >
                        Şimdilik Geç
                      </button>
                      <button
                        type="button"
                        onClick={handleApplyMissingAnswers}
                        className="apple-btn-primary text-[12.5px] py-1.5 px-3.5"
                      >
                        <PlusCircle className="h-3.5 w-3.5" />
                        Cevapları CV&apos;ye Ekle
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* External Profile: GitHub Only */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-semibold tracking-tight text-[#1D1D1F]">
                  GitHub Profil Linki
                </span>
                <span className="text-[12px] text-[#86868B]">Opsiyonel</span>
              </div>
              <div className="flex items-center rounded-xl bg-[#F5F5F7]/80 border border-[#E5E5EA] focus-within:bg-white focus-within:ring-4 focus-within:ring-[#0A4DA2]/25 focus-within:border-[#0A4DA2] transition-all overflow-hidden">
                <span className="flex items-center gap-1.5 pl-3.5 pr-1 py-3 text-[13.5px] font-medium text-[#6E6E73] select-none shrink-0">
                  <Github className="h-4 w-4 text-[#1D1D1F] shrink-0" />
                  <span>github.com/</span>
                </span>
                <input
                  type="text"
                  value={githubUrl}
                  onChange={(e) =>
                    setGithubUrl(
                      e.target.value
                        .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
                        .replace(/^\/+/, "")
                    )
                  }
                  placeholder="kullaniciadi"
                  className="w-full min-w-0 bg-transparent pr-3.5 py-3 text-[14px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none"
                />
              </div>
            </div>

            {/* Section 2: Target Role & Optional JD + Live Job Picker */}
            <div className="grid grid-cols-1 gap-4">
              <div>
                <label
                  htmlFor="target-role"
                  className="block text-[15px] font-semibold tracking-tight text-[#1D1D1F] mb-2"
                >
                  2. Hedef Pozisyon / Meslek
                </label>
                <input
                  id="target-role"
                  type="text"
                  value={targetRole}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setTargetRole(nextVal);
                    setJobQuery(nextVal);
                    if (nextVal.trim().length === 0) {
                      setJobResults([]);
                      setJobSearchError(null);
                    }
                    if (rolePolishNote) setRolePolishNote(null);
                  }}
                  placeholder="Örn: Junior Backend Developer (Python), Frontend Developer, Data Analyst..."
                  className="apple-input"
                  required
                />

                {/* Animated AI Polish bar appears only after user enters Target Role */}
                <AnimatePresence>
                  {showRolePolish && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, height: 0 }}
                      animate={{ opacity: 1, y: 0, height: "auto" }}
                      exit={{ opacity: 0, y: -6, height: 0 }}
                      transition={{ duration: 0.22 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F5F5F7]/75 border border-black/[0.05] px-3.5 py-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <Wand2 className="h-3.5 w-3.5 text-[#0A4DA2] shrink-0" />
                          <span className="text-[12.5px] text-[#6E6E73] truncate">
                            {rolePolishNote
                              ? rolePolishNote
                              : "Serbest yazdığın hedefi net, standart bir pozisyon unvanına dönüştür."}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {roleUndoText !== null && (
                            <button
                              type="button"
                              onClick={() => {
                                setTargetRole(roleUndoText);
                                setJobQuery(roleUndoText);
                                setRoleUndoText(null);
                                setRolePolishNote(null);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#6E6E73] border border-black/[0.08] hover:text-[#1D1D1F] transition-colors"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Geri Al
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handlePolish("target_role")}
                            disabled={polishingField !== null}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#0A4DA2] border border-[#0A4DA2]/20 shadow-sm hover:bg-[#0A4DA2]/[0.06] disabled:opacity-45 disabled:pointer-events-none transition-all"
                          >
                            {polishingField === "target_role" ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                Düzenleniyor...
                              </>
                            ) : (
                              <>
                                <Sparkles className="h-3.5 w-3.5" />
                                Yapay Zeka ile Düzenle
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {roleSuggestions.length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 px-1">
                          <span className="text-[12px] font-medium text-[#6E6E73] mr-1">
                            Şunu mu demek istedin?
                          </span>
                          {roleSuggestions.map((sugg) => (
                            <button
                              key={sugg}
                              type="button"
                              onClick={() => {
                                setTargetRole(sugg);
                                setJobQuery(sugg);
                                setRoleSuggestions([]);
                                if (jobPickerOpen) {
                                  handleSearchJobs(jobRegion, sugg);
                                }
                              }}
                              className="rounded-full bg-white border border-[#0A4DA2]/25 px-3 py-1 text-[12px] font-medium text-[#0A4DA2] hover:bg-[#0A4DA2] hover:text-white transition-colors"
                            >
                              {sugg}
                            </button>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="jd-text"
                    className="text-[14px] font-medium text-[#1D1D1F]"
                  >
                    İş İlanı Metni / Beklenen Nitelikler
                  </label>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        const willOpen = !jobPickerOpen;
                        setJobPickerOpen(willOpen);
                        if (willOpen) {
                          const initialQ = (jobQuery || targetRole).trim();
                          if (initialQ.length >= 2) {
                            if (!jobQuery) setJobQuery(initialQ);
                            handleSearchJobs(jobRegion, initialQ);
                          } else {
                            setJobResults([]);
                            setJobSearchError(null);
                          }
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A4DA2]/[0.08] hover:bg-[#0A4DA2]/[0.14] px-2.5 py-1 text-[12px] font-medium text-[#0A4DA2] transition-colors"
                    >
                      <Briefcase className="h-3.5 w-3.5" />
                      İnternetten İlan Seç
                    </button>
                    <span className="text-[12px] font-normal text-[#86868B]">
                      Opsiyonel
                    </span>
                  </div>
                </div>

                {/* Live Internet Job Search Picker */}
                <AnimatePresence>
                  {jobPickerOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="rounded-2xl border border-[#0A4DA2]/20 bg-[#F5F5F7]/80 p-3.5 space-y-3">
                        {/* Filter bar + Info (i) button */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(
                              [
                                { id: "all", label: "Tümü" },
                                { id: "tr_emea", label: "Türkiye / EMEA Öncelikli" },
                                { id: "remote", label: "Remote" },
                              ] as const
                            ).map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => {
                                  setJobRegion(f.id);
                                  if ((jobQuery || targetRole).trim().length >= 2) {
                                    handleSearchJobs(f.id);
                                  }
                                }}
                                className={`rounded-lg px-2.5 py-1 text-[12px] font-medium transition-colors ${
                                  jobRegion === f.id
                                    ? "bg-[#0A4DA2] text-white"
                                    : "bg-white text-[#6E6E73] border border-black/[0.06] hover:text-[#1D1D1F]"
                                }`}
                              >
                                {f.label}
                              </button>
                            ))}
                          </div>

                          <button
                            type="button"
                            onClick={() => setShowSourcesInfo((prev) => !prev)}
                            className="inline-flex items-center gap-1 rounded-lg bg-white border border-black/[0.08] px-2.5 py-1 text-[12px] font-medium text-[#6E6E73] hover:text-[#0A4DA2] transition-colors"
                            title="Veri kaynaklarını gör"
                          >
                            <Info className="h-3.5 w-3.5" />
                            <span>Kaynaklar</span>
                          </button>
                        </div>

                        {showSourcesInfo && (
                          <div className="rounded-xl bg-white border border-black/[0.06] p-3 space-y-1.5 text-[12px]">
                            <p className="font-semibold text-[#1D1D1F]">
                              Canlı İş İlanı Veri Kaynakları (Türkiye/EMEA öncelikli):
                            </p>
                            <ul className="space-y-1 text-[#6E6E73]">
                              {jobSources.map((src) => (
                                <li key={src.name} className="flex items-center justify-between gap-2">
                                  <span>
                                    <strong className="text-[#1D1D1F]">{src.name}:</strong>{" "}
                                    {src.scope}
                                  </span>
                                  <a
                                    href={src.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[#0A4DA2] shrink-0"
                                  >
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#86868B]" />
                            <input
                              type="text"
                              value={jobQuery}
                              onChange={(e) => setJobQuery(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleSearchJobs();
                                }
                              }}
                              placeholder="Örn: Python, React, Backend, Data Analyst..."
                              className="apple-input bg-white pl-9 py-2 text-[13.5px]"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSearchJobs()}
                            disabled={searchingJobs}
                            className="apple-btn-primary py-2 px-4 text-[13px]"
                          >
                            {searchingJobs ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              "Ara"
                            )}
                          </button>
                        </div>

                        {jobSearchError && (
                          <p className="text-[12.5px] text-[#B26A00]">
                            {jobSearchError}
                          </p>
                        )}

                        {jobResults.length > 0 && (
                          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                            {jobResults.map((job) => (
                              <button
                                key={job.id}
                                type="button"
                                onClick={() => handleSelectLiveJob(job)}
                                className="w-full text-left rounded-xl bg-white border border-black/[0.06] hover:border-[#0A4DA2]/40 px-3.5 py-2.5 transition-all"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-[13.5px] font-semibold text-[#1D1D1F] truncate">
                                    {job.title}
                                  </p>
                                  {job.source && (
                                    <span className="rounded-md bg-[#F5F5F7] px-2 py-0.5 text-[10.5px] font-medium text-[#6E6E73] shrink-0">
                                      {job.source}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[12px] text-[#6E6E73]">
                                  {job.company} · {job.location}
                                </p>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Paste Job URL to auto-extract JD */}
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Link2 className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#86868B]" />
                    <input
                      type="url"
                      value={jobUrlInput}
                      onChange={(e) => {
                        setJobUrlInput(e.target.value);
                        if (jobUrlError) setJobUrlError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleFetchJobUrl();
                        }
                      }}
                      placeholder="İş ilanı linki yapıştır (otomatik doldurulsun)..."
                      className="apple-input pl-10 py-2.5 text-[13.5px]"
                      disabled={fetchingJobUrl}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleFetchJobUrl}
                    disabled={fetchingJobUrl || jobUrlInput.trim().length < 6}
                    className="apple-btn-secondary py-2.5 px-4 text-[13px] shrink-0 text-[#0A4DA2] border-[#0A4DA2]/25 hover:bg-[#EDF4FC]"
                  >
                    {fetchingJobUrl ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Çekiliyor...
                      </>
                    ) : (
                      "İlanı Çek"
                    )}
                  </button>
                </div>

                {jobUrlError && (
                  <p className="text-[12.5px] text-[#B26A00] font-medium">
                    {jobUrlError}
                  </p>
                )}

                <div className="relative">
                  <textarea
                    id="jd-text"
                    rows={4}
                    value={jdText}
                    onChange={(e) => setJdText(e.target.value)}
                    placeholder="Başvurmak istediğin iş ilanının aranan nitelikler kısmını yapıştırabilir veya yukarıdan güncel bir ilan seçebilirsin..."
                    className="apple-input resize-none overflow-y-auto leading-relaxed"
                  />
                  {translatingJob && (
                    <div className="absolute inset-0 rounded-xl bg-white/80 backdrop-blur-[2px] flex items-center justify-center gap-2 text-[13px] font-medium text-[#0A4DA2]">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>İlan nitelikleri Türkçeye çevriliyor...</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Section 3 & 4: Plan Duration (+ Target Date) & Study Tempo (Equal Height) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              <div className="flex flex-col">
                <label className="block text-[15px] font-semibold tracking-tight text-[#1D1D1F] mb-2.5">
                  3. Plan Süresi
                </label>
                <div className="flex-1 flex flex-col justify-between gap-3">
                  <div className="grid grid-cols-2 gap-3 flex-1">
                    {(
                      [
                        {
                          id: "short",
                          title: "Kısa Vadeli Sprint",
                          desc: "7 Günlük • Mülakat Modu",
                          icon: Clock,
                        },
                        {
                          id: "long",
                          title: "Uzun Vadeli Kariyer",
                          desc: "30 Günlük • Detaylı Kariyer",
                          icon: Calendar,
                        },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const selected = customDays === null && planMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setTargetDate("");
                            setPlanMode(opt.id);
                          }}
                          className={`rounded-2xl border p-4 text-left transition-all duration-200 flex flex-col justify-center ${
                            selected
                              ? "border-[#0A4DA2] bg-[#0A4DA2]/[0.05] ring-2 ring-[#0A4DA2]/15"
                              : "border-black/[0.08] bg-[#F5F5F7]/50 hover:bg-white"
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 mb-2 ${
                              selected ? "text-[#0A4DA2]" : "text-[#6E6E73]"
                            }`}
                          />
                          <p className="text-[14px] font-semibold text-[#1D1D1F]">
                            {opt.title}
                          </p>
                          <p className="text-[12px] text-[#6E6E73] mt-0.5">
                            {opt.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom Target Date Picker */}
                  <div
                    className={`rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                      customDays !== null
                        ? "border-[#0A4DA2] bg-[#0A4DA2]/[0.05]"
                        : "border-black/[0.08] bg-[#F5F5F7]/60"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold text-[#1D1D1F]">
                        {customDays !== null
                          ? `Hedef Tarih (${customDays} Günlük Plan)`
                          : "Veya Hedef Tarih Seç"}
                      </p>
                      <p className="text-[11px] text-[#6E6E73]">
                        Mülakat / başvuru tarihine göre gün hesaplanır
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        ref={dateInputRef}
                        type="date"
                        min={minDateStr}
                        max={maxDateStr}
                        value={targetDate}
                        onChange={(e) => setTargetDate(e.target.value)}
                        className="sr-only"
                        tabIndex={-1}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const el = dateInputRef.current;
                          if (!el) return;
                          if (typeof el.showPicker === "function") {
                            el.showPicker();
                          } else {
                            el.click();
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-black/[0.08] hover:border-[#0A4DA2]/40 px-3 py-1.5 text-[12.5px] font-medium text-[#1D1D1F] transition-colors"
                      >
                        <Calendar className="h-3.5 w-3.5 text-[#0A4DA2]" />
                        <span>{formattedTargetDate || "Tarih Seç"}</span>
                      </button>
                      {targetDate && (
                        <button
                          type="button"
                          onClick={() => setTargetDate("")}
                          className="rounded-lg p-1 text-[#6E6E73] hover:text-[#B26A00]"
                          aria-label="Tarihi temizle"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col">
                <label className="block text-[15px] font-semibold tracking-tight text-[#1D1D1F] mb-2.5">
                  4. Çalışma Tempon ({activeDayCount} Günlük)
                </label>
                <div className="flex-1 flex flex-col justify-between gap-2 rounded-2xl bg-[#F5F5F7]/75 p-1.5 border border-black/[0.05]">
                  {(effectiveLongMode
                    ? LONG_TIME_OPTIONS
                    : SHORT_TIME_OPTIONS
                  ).map((opt) => {
                    const active = timeCommitment === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTimeCommitment(opt.id)}
                        className={`relative flex-1 rounded-xl px-4 py-3 text-left transition-colors flex items-center ${
                          active
                            ? "text-[#1D1D1F]"
                            : "text-[#6E6E73] hover:text-[#1D1D1F]"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="time-commitment-pill"
                            transition={{
                              type: "spring",
                              stiffness: 400,
                              damping: 32,
                            }}
                            className="absolute inset-0 rounded-xl bg-white shadow-sm border border-black/[0.05]"
                          />
                        )}
                        <div className="relative z-10 w-full flex items-center justify-between gap-2">
                          <span className="text-[14px] font-medium">
                            {opt.label}
                          </span>
                          <span className="text-[12px] text-[#86868B]">
                            {opt.sub}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Error Alert */}
            {error && (
              <div className="rounded-2xl border border-[#B26A00]/25 bg-[#B26A00]/[0.06] p-4 flex items-start gap-2.5 text-[13px] text-[#B26A00]">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{error}</span>
              </div>
            )}

            {/* Submit CTA */}
            <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-black/[0.06]">
              <p className="text-[12px] text-[#86868B]">
                {user
                  ? "Planın ve ilerlemen bulut hesabına otomatik olarak kaydedilir."
                  : "Planını oluştururken ücretsiz hesabını açarak tüm bilgilerini güvenle saklayabilirsin."}
              </p>
              <motion.button
                type="submit"
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.985 }}
                className="apple-btn-primary px-7 py-3.5 text-[15px] w-full sm:w-auto"
              >
                <span>Yol Haritamı Oluştur</span>
                <ArrowRight className="h-4 w-4" />
              </motion.button>
            </div>
          </motion.form>
        )}
      </main>

      {/* PDF Preview Modal */}
      <AnimatePresence>
        {showPdfPreview && pdfPreviewUrl && cvFile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowPdfPreview(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl h-[82vh] rounded-3xl bg-white shadow-2xl border border-black/[0.08] flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-black/[0.06]">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[#1D1D1F] truncate">
                    {cvFile.name}
                  </p>
                  <p className="text-[11.5px] text-[#6E6E73]">
                    {(cvFile.size / 1024).toFixed(0)} KB • PDF Önizleme
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={pdfPreviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="apple-btn-secondary text-[12.5px] py-1.5 px-3"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Yeni Sekmede Aç
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowPdfPreview(false)}
                    className="rounded-xl p-2 text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
                    aria-label="Önizlemeyi kapat"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <iframe
                src={pdfPreviewUrl}
                title="CV PDF Önizleme"
                className="flex-1 w-full bg-[#F5F5F7]"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
