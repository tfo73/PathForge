"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { AnimatePresence, motion } from "framer-motion";
import {
  X,
  Mail,
  Lock,
  User as UserIcon,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Cloud,
} from "lucide-react";
import { getSupabaseClient, isSupabaseEnabled } from "@/lib/supabase";
import {
  clearActiveCloudUser,
  fetchCloudPlans,
  markActiveCloudUser,
} from "@/lib/cloudSync";
import type { SavedPlanMeta } from "@/lib/types";

// Common 10-minute / disposable email providers blocked at signup
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "10minutemail.com",
  "10minutemail.net",
  "10minmail.com",
  "tempmail.com",
  "temp-mail.org",
  "temp-mail.io",
  "guerrillamail.com",
  "guerrillamail.net",
  "guerrillamail.org",
  "sharklasers.com",
  "mailinator.com",
  "yopmail.com",
  "yopmail.fr",
  "yopmail.net",
  "trashmail.com",
  "trashmail.net",
  "getnada.com",
  "nada.email",
  "mohmal.com",
  "dispostable.com",
  "fakeinbox.com",
  "maildrop.cc",
  "throwawaymail.com",
  "mintemail.com",
  "emailondeck.com",
  "tempail.com",
  "tmpmail.org",
  "tmpmail.net",
  "moakt.com",
  "dropmail.me",
  "mailnesia.com",
  "inboxbear.com",
  "burnermail.io",
  "mytemp.email",
  "tmailor.com",
  "crazymailing.com",
]);

function validateSignupEmail(rawEmail: string): string | null {
  const cleaned = rawEmail.trim().toLowerCase();
  const match = cleaned.match(/^[^\s@]+@([a-z0-9.-]+\.[a-z]{2,})$/);
  if (!match) {
    return "Lütfen geçerli bir e-posta adresi gir.";
  }
  const domain = match[1];
  if (
    DISPOSABLE_EMAIL_DOMAINS.has(domain) ||
    Array.from(DISPOSABLE_EMAIL_DOMAINS).some((d) => domain.endsWith(`.${d}`))
  ) {
    return "Geçici (10 dakikalık) e-posta adresleri kabul edilmiyor. Lütfen kişisel veya kurumsal gerçek bir e-posta adresi kullan.";
  }
  return null;
}

export interface OpenAuthModalOptions {
  reason?: string;
  redirectTo?: string;
  onSuccess?: (signedInUser: User) => void;
}

interface AuthContextValue {
  user: User | null;
  cloudPlans: SavedPlanMeta[];
  refreshCloudPlans: () => Promise<void>;
  loading: boolean;
  signingOut: boolean;
  isConfigured: boolean;
  openAuthModal: (
    defaultTab?: "login" | "signup",
    options?: OpenAuthModalOptions
  ) => void;
  closeAuthModal: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  cloudPlans: [],
  refreshCloudPlans: async () => {},
  loading: false,
  signingOut: false,
  isConfigured: false,
  openAuthModal: () => {},
  closeAuthModal: () => {},
  signOut: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [cloudPlans, setCloudPlans] = useState<SavedPlanMeta[]>([]);
  const [loading, setLoading] = useState<boolean>(isSupabaseEnabled);
  const [signingOut, setSigningOut] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [tab, setTab] = useState<"login" | "signup">("login");
  const [modalReason, setModalReason] = useState<string | null>(null);

  const redirectToRef = useRef<string | undefined>(undefined);
  const onSuccessRef = useRef<((u: User) => void) | undefined>(undefined);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);

  useEffect(() => {
    const sb = getSupabaseClient();
    if (!sb) {
      setLoading(false);
      return;
    }

    let mounted = true;
    sb.auth.getUser().then(({ data }) => {
      if (!mounted) return;
      setUser(data.user ?? null);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      setLoading(false);
      if (event === "SIGNED_IN" && nextUser) {
        markActiveCloudUser(nextUser.id);
      } else if (event === "SIGNED_OUT") {
        clearActiveCloudUser();
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const refreshCloudPlans = useCallback(async () => {
    if (!user) {
      setCloudPlans([]);
      return;
    }
    const plans = await fetchCloudPlans(user.id);
    setCloudPlans(plans);
  }, [user]);

  // Pre-fetch the signed-in user's cloud plans immediately (even while on Landing /) so /app opens with 0 ms delay!
  useEffect(() => {
    if (!user) {
      setCloudPlans([]);
      return;
    }
    let cancelled = false;
    fetchCloudPlans(user.id).then((plans) => {
      if (!cancelled) setCloudPlans(plans);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const openAuthModal = useCallback(
    (
      defaultTab: "login" | "signup" = "login",
      options?: OpenAuthModalOptions
    ) => {
      setTab(defaultTab);
      setModalReason(options?.reason || null);
      redirectToRef.current = options?.redirectTo;
      onSuccessRef.current = options?.onSuccess;
      setAuthError(null);
      setAuthInfo(null);
      setModalOpen(true);
    },
    []
  );

  const closeAuthModal = useCallback(() => {
    setModalOpen(false);
    setAuthError(null);
    setAuthInfo(null);
    setModalReason(null);
    redirectToRef.current = undefined;
    onSuccessRef.current = undefined;
  }, []);

  const signOut = useCallback(async () => {
    const sb = getSupabaseClient();
    setSigningOut(true);
    clearActiveCloudUser();
    setCloudPlans([]);
    setUser(null);
    // Navigate immediately to Landing Page (/) without waiting for network roundtrip
    router.replace("/");
    if (sb) {
      sb.auth.signOut().catch(() => {});
    }
    window.setTimeout(() => setSigningOut(false), 1500);
  }, [router]);

  const handleGoogleSignIn = useCallback(async () => {
    const sb = getSupabaseClient();
    if (!sb) {
      setAuthError("Bulut hesap servisi şu an yapılandırılmamış.");
      return;
    }
    setGoogleLoading(true);
    setAuthError(null);
    try {
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      const targetPath = redirectToRef.current || "/app";
      const { error } = await sb.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${origin}${targetPath}`,
        },
      });
      if (error) {
        setAuthError(
          error.message.includes("provider is not enabled")
            ? "Google ile giriş henüz Supabase panelinden etkinleştirilmemiş (Authentication → Providers → Google)."
            : error.message
        );
        setGoogleLoading(false);
      }
    } catch {
      setAuthError("Google ile giriş başlatılamadı.");
      setGoogleLoading(false);
    }
  }, []);

  async function finalizeAuthSuccess(signedInUser: User) {
    markActiveCloudUser(signedInUser.id);
    setUser(signedInUser);

    const targetRedirect = redirectToRef.current;
    const successCb = onSuccessRef.current;

    setPassword("");
    setModalOpen(false);
    setModalReason(null);
    redirectToRef.current = undefined;
    onSuccessRef.current = undefined;

    if (successCb) {
      successCb(signedInUser);
    } else if (targetRedirect) {
      router.push(targetRedirect);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const sb = getSupabaseClient();
    if (!sb) {
      setAuthError("Bulut hesap servisi şu an yapılandırılmamış.");
      return;
    }

    setSubmitting(true);
    setAuthError(null);
    setAuthInfo(null);

    try {
      if (tab === "login") {
        const { data, error } = await sb.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setAuthError(
            error.message.includes("Invalid login credentials")
              ? "E-posta veya şifre hatalı."
              : error.message.includes("Email not confirmed")
              ? "Lütfen önce e-posta adresine gönderilen doğrulama linkine tıkla."
              : error.message
          );
          return;
        }
        if (data.user) {
          await finalizeAuthSuccess(data.user);
        }
      } else {
        const emailValidationError = validateSignupEmail(email);
        if (emailValidationError) {
          setAuthError(emailValidationError);
          return;
        }
        if (password.length < 8) {
          setAuthError("Şifren en az 8 karakter olmalıdır.");
          return;
        }
        const { data, error } = await sb.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
          },
        });
        if (error) {
          const msg = error.message.toLowerCase();
          if (msg.includes("invalid") && msg.includes("email")) {
            setAuthError(
              "Bu e-posta adresi Supabase tarafından geçersiz veya test adresi olarak reddedildi. Lütfen gerçek bir e-posta adresi kullan."
            );
          } else if (msg.includes("rate limit")) {
            setAuthError(
              "E-posta gönderim limiti aşıldı (Supabase ücretsiz dahili SMTP saatlik limiti). Bir süre bekle veya Supabase panelinden 'Confirm email' ayarını kapat."
            );
          } else if (msg.includes("already registered")) {
            setAuthError(
              "Bu e-posta adresiyle zaten bir hesap mevcut. Giriş Yap sekmesini kullanabilirsin."
            );
          } else {
            setAuthError(error.message);
          }
          return;
        }
        // Supabase returns a user with empty identities[] when email is already registered
        if (
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          setAuthError(
            "Bu e-posta adresiyle zaten kayıtlı bir hesap var. Giriş Yap sekmesinden devam edebilirsin."
          );
          return;
        }
        if (data.session && data.user) {
          await sb.from("user_profiles").upsert(
            {
              user_id: data.user.id,
              full_name: fullName.trim(),
            },
            { onConflict: "user_id" }
          );
          await finalizeAuthSuccess(data.user);
        } else {
          setAuthInfo(
            "Hesabın oluşturuldu! Eğer e-posta doğrulama açıksa kutundaki linke tıkla; doğrudan giriş için Supabase panelinden 'Confirm email' ayarını kapatabilirsin."
          );
          setPassword("");
        }
      }
    } catch {
      setAuthError("Bağlantı hatası oluştu. Lütfen tekrar dene.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        cloudPlans,
        refreshCloudPlans,
        loading,
        signingOut,
        isConfigured: isSupabaseEnabled,
        openAuthModal,
        closeAuthModal,
        signOut,
      }}
    >
      {children}

      {/* Apple-Minimal Auth Modal */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeAuthModal}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-white border border-[#E5E5EA] shadow-2xl p-6 sm:p-7 space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-[22px] font-semibold tracking-tight text-[#1D1D1F]">
                    {tab === "login"
                      ? "PathForge'a Giriş Yap"
                      : "Ücretsiz Hesap Oluştur"}
                  </h2>
                  <p className="text-[13px] text-[#6E6E73] leading-relaxed">
                    {modalReason ||
                      "CV bilgilerin, yol haritaların ve mülakat karnelerin hesabına kaydedilir; tüm cihazlarından kaldığın yerden devam edebilirsin."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeAuthModal}
                  aria-label="Kapat"
                  className="rounded-full p-1.5 text-[#86868B] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Google (Gmail) OAuth Button */}
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={googleLoading || submitting}
                className="w-full flex items-center justify-center gap-2.5 rounded-xl border border-[#E5E5EA] bg-white hover:bg-[#F5F5F7] py-2.5 px-4 text-[14px] font-medium text-[#1D1D1F] shadow-sm transition-colors disabled:opacity-50"
              >
                {googleLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#0A4DA2]" />
                ) : (
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.29v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l4-3.1z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76z"
                    />
                  </svg>
                )}
                <span>Google ile Devam Et</span>
              </button>

              <div className="relative flex items-center justify-center">
                <div className="h-px w-full bg-[#E5E5EA]" />
                <span className="bg-white px-3 text-[11.5px] font-medium text-[#86868B] shrink-0">
                  veya e-posta ile
                </span>
                <div className="h-px w-full bg-[#E5E5EA]" />
              </div>

              {/* Segmented Tab Switch */}
              <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[#F5F5F7] p-1 border border-[#E5E5EA]/70">
                <button
                  type="button"
                  onClick={() => {
                    setTab("login");
                    setAuthError(null);
                    setAuthInfo(null);
                  }}
                  className={`rounded-xl py-2 text-[13px] font-semibold transition-all ${
                    tab === "login"
                      ? "bg-white text-[#1D1D1F] shadow-sm"
                      : "text-[#6E6E73] hover:text-[#1D1D1F]"
                  }`}
                >
                  Giriş Yap
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab("signup");
                    setAuthError(null);
                    setAuthInfo(null);
                  }}
                  className={`rounded-xl py-2 text-[13px] font-semibold transition-all ${
                    tab === "signup"
                      ? "bg-white text-[#1D1D1F] shadow-sm"
                      : "text-[#6E6E73] hover:text-[#1D1D1F]"
                  }`}
                >
                  Kayıt Ol
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <AnimatePresence initial={false}>
                  {tab === "signup" && (
                    <motion.div
                      key="signup-fullname"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="pb-0.5">
                        <label className="block text-[12px] font-semibold text-[#1D1D1F] mb-1">
                          Ad Soyad
                        </label>
                        <div className="relative">
                          <UserIcon className="h-4 w-4 text-[#86868B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="Örn: Bora Fazlı"
                            required
                            className="apple-input pl-10 py-2.5 text-[14px]"
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div>
                  <label className="block text-[12px] font-semibold text-[#1D1D1F] mb-1">
                    E-posta
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-[#86868B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ornek@mail.com"
                      required
                      className="apple-input pl-10 py-2.5 text-[14px]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-[#1D1D1F] mb-1">
                    Şifre
                  </label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-[#86868B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={tab === "signup" ? "En az 8 karakter" : "Şifren"}
                      required
                      minLength={tab === "signup" ? 8 : 6}
                      className="apple-input pl-10 py-2.5 text-[14px]"
                    />
                  </div>
                </div>

                {authError && (
                  <div className="rounded-xl border border-[#B26A00]/30 bg-[#FDF4E7] px-3.5 py-2.5 text-[12.5px] text-[#B26A00] flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{authError}</span>
                  </div>
                )}

                {authInfo && (
                  <div className="rounded-xl border border-[#2E7D5B]/30 bg-[#EBF5F0] px-3.5 py-2.5 text-[12.5px] text-[#2E7D5B] flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{authInfo}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="apple-btn-primary w-full py-3 text-[14.5px]"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>İşleniyor...</span>
                    </>
                  ) : tab === "login" ? (
                    "Giriş Yap ve Devam Et"
                  ) : (
                    "Hesap Oluştur ve Devam Et"
                  )}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AuthContext.Provider>
  );
}
