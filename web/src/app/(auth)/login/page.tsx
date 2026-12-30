"use client";

import React, { Suspense, useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ManufacturingRole } from "@/types";
import { ROLES } from "@/lib/mock-data";
import { loginUser, loginWithGoogle, registerUser, subscribeAuth } from "@/lib/api";
import { Brand } from "@/components/ui/MdipLogo";
import { Button } from "@/components/ui/Button";
import { Scene3D, useScene } from "@/components/three/Scene3D";
import { LangSwitch, useT } from "@/lib/i18n";

function AuthModeSync({
  onRegisterMode,
  onSessionExpired,
  onOAuthError,
}: {
  onRegisterMode: () => void;
  onSessionExpired: () => void;
  onOAuthError: (message: string) => void;
}) {
  const searchParams = useSearchParams();
  const syncedRef = useRef<string | null>(null);

  useEffect(() => {
    const mode = searchParams.get("mode");
    const expired = searchParams.get("expired");
    const oauthError = searchParams.get("error_description") || searchParams.get("error");
    const key = `${mode}|${expired}|${oauthError}`;
    if (syncedRef.current === key) return;
    syncedRef.current = key;
    if (mode === "register") {
      onRegisterMode();
    }
    if (expired === "1") {
      onSessionExpired();
    }
    if (oauthError) {
      onOAuthError(oauthError);
    }
  }, [searchParams, onRegisterMode, onSessionExpired, onOAuthError]);

  return null;
}

/** What a signed-in user gets; each one is an object in the scene above the text. */
const COCKPIT_FEATURES: { part: string; mark: [string, string]; tone: string; text: [string, string] }[] = [
  {
    part: "press",
    mark: ["Hold", "Tahan"],
    tone: "text-hold",
    text: [
      "Tasks likely to slip, scored by the delay-risk model with the reasons behind each score.",
      "Tugas yang berpotensi mundur, dinilai model risiko keterlambatan beserta alasan tiap nilainya.",
    ],
  },
  {
    part: "doc",
    mark: ["Authorize", "Sahkan"],
    tone: "text-stamp-deep",
    text: [
      "Recommended actions wait for a named reviewer before they enter the audit log.",
      "Tindakan yang disarankan menunggu peninjau bernama sebelum masuk ke log audit.",
    ],
  },
  {
    part: "books",
    mark: ["Cited", "Dikutip"],
    tone: "text-stamp-deep",
    text: [
      "Copilot answers quote the SOP clause or schedule line they rely on.",
      "Jawaban Copilot mengutip klausul SOP atau baris jadwal yang menjadi dasarnya.",
    ],
  },
];

export default function LoginPage() {
  const router = useRouter();
  const t = useT();
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedDemoRole, setSelectedDemoRole] = useState<ManufacturingRole>("Operations Manager");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const gate = useScene();
  const [part, setPart] = useState<string | null>(null);
  const registering = authMode === "register";

  const switchMode = (mode: "login" | "register") => {
    setAuthMode(mode);
    setErrorMsg(null);
    setPassword("");
    setIsSubmitting(false);
  };

  const showPart = (id: string) => {
    setPart(id);
    gate.select(id);
  };

  useEffect(() => {
    return subscribeAuth(
      (user) => {
        router.replace(`/dashboard?role=${encodeURIComponent(user.role)}`);
      },
      () => {}
    );
  }, [router]);

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      await loginWithGoogle(selectedDemoRole);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t("Google sign-in failed.", "Masuk dengan Google gagal."));
      setIsSubmitting(false);
    }
  };

  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);

    const cleanEmail = email.trim();
    const cleanName = fullName.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setErrorMsg(t("Enter a valid work email address (for example, name@plant.co.id).", "Masukkan email kerja yang valid (misalnya nama@pabrik.co.id)."));
      return;
    }
    if (password.length < 8) {
      setErrorMsg(t("Password must be at least 8 characters.", "Kata sandi minimal 8 karakter."));
      return;
    }
    if (authMode === "register" && cleanName.length < 2) {
      setErrorMsg(t("Enter your full name to register.", "Masukkan nama lengkap untuk mendaftar."));
      return;
    }

    setIsSubmitting(true);
    try {
      const session =
        authMode === "register"
          ? await registerUser(cleanEmail, password, cleanName, selectedDemoRole)
          : await loginUser(cleanEmail, password);
      if (!session) {
        setErrorMsg(t("Check your email to confirm your account before signing in.", "Periksa email Anda untuk mengonfirmasi akun sebelum masuk."));
        setIsSubmitting(false);
        return;
      }
      router.push(`/dashboard?role=${encodeURIComponent(session.user.role)}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t("Authentication failed.", "Autentikasi gagal."));
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:grid-rows-[auto_1fr]">
      <Suspense fallback={null}>
        <AuthModeSync
          onRegisterMode={() => {
            setAuthMode("register");
            setPassword("");
            setIsSubmitting(false);
          }}
          onSessionExpired={() => setErrorMsg(t("Your session expired. Please sign in again.", "Sesi Anda berakhir. Silakan masuk lagi."))}
          onOAuthError={(msg) => setErrorMsg(msg)}
        />
      </Suspense>

      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 bg-sheet-sunk px-[18px] pb-4 pt-6 sm:px-[58px]">
        <Link href="/" aria-label={t("MDIP home", "Beranda MDIP")}>
          <Brand sub={t("Operations gateway", "Gerbang operasional")} />
        </Link>
        <Link href="/" className="textlink text-sm">
          {t("Back to start page", "Kembali ke halaman awal")}
        </Link>
      </header>

      <main className="px-[18px] pb-14 pt-6 sm:px-[58px] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:px-[clamp(32px,4.8vw,70px)]">
        <div className="flex justify-end">
          <LangSwitch />
        </div>
        <form onSubmit={handleLogin} className="mx-auto mt-6 max-w-[520px] space-y-6 lg:mt-9">
          <div>
            <h1 className="title-2">{registering ? t("Create operator account", "Buat akun operator") : t("Sign in to cockpit", "Masuk ke kokpit")}</h1>
            <p className="mt-2">
              {registering
                ? t("Create your plant account with email and password", "Buat akun pabrik dengan email dan kata sandi")
                : t("Continue with Google or use your email and password", "Lanjut dengan Google atau gunakan email dan kata sandi")}
            </p>
          </div>

          <div role="tablist" aria-label={t("Account", "Akun")} className="flex gap-[30px] border-b-2 border-rule">
            {(["login", "register"] as const).map((mode) => (
              <button key={mode} type="button" role="tab" aria-selected={authMode === mode} onClick={() => switchMode(mode)} className="tab -mb-0.5 text-lg">
                {mode === "login" ? t("Sign in", "Masuk") : t("Sign up", "Daftar")}
              </button>
            ))}
          </div>

          {errorMsg && (
            <p role="alert" className="rounded-md bg-hold-wash px-4 py-3 text-sm font-medium text-hold">
              {errorMsg}
            </p>
          )}

          <div>
            <label htmlFor="demo-role" className="mb-2 block text-sm font-semibold">
              {t("Plant role", "Peran di pabrik")}
            </label>
            <select id="demo-role" value={selectedDemoRole} onChange={(e) => setSelectedDemoRole(e.target.value as ManufacturingRole)} className="field">
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {t(r)}
                </option>
              ))}
            </select>
          </div>

          <Button variant="secondary" size="lg" onClick={handleGoogleSignIn} disabled={isSubmitting} className="w-full">
            <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            {registering ? t("Sign up with Google", "Daftar dengan Google") : t("Continue with Google", "Lanjut dengan Google")}
          </Button>
          <p className="text-center text-sm text-ink-2">{t("or continue with work email", "atau lanjut dengan email kerja")}</p>

          {registering && (
            <div>
              <label htmlFor="demo-name" className="mb-2 block text-sm font-semibold">
                {t("Full name", "Nama lengkap")}
              </label>
              <input
                id="demo-name"
                name="name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="field"
                placeholder={t("e.g. Ahmad Fauzi", "mis. Ahmad Fauzi")}
              />
            </div>
          )}

          <div>
            <label htmlFor="demo-email" className="mb-2 block text-sm font-semibold">
              {t("Corporate email", "Email perusahaan")}
            </label>
            <input
              id="demo-email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              enterKeyHint="next"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="field"
              placeholder={t("you@company.com", "anda@perusahaan.com")}
            />
          </div>

          <div>
            <div className="mb-2 flex items-baseline justify-between gap-4 text-sm">
              <label htmlFor="demo-password" className="font-semibold">
                {t("Password", "Kata sandi")}
              </label>
              {registering && <span className="text-ink-2">{t("At least 8 characters", "Minimal 8 karakter")}</span>}
            </div>
            <input
              id="demo-password"
              name="password"
              type="password"
              autoComplete={registering ? "new-password" : "current-password"}
              enterKeyHint="done"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={registering ? 8 : 1}
              className="field"
            />
          </div>

          <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
            {isSubmitting
              ? t("Signing in…", "Memproses…")
              : registering
                ? t("Create account and enter cockpit", "Buat akun dan masuk kokpit")
                : t("Sign in to cockpit", "Masuk ke kokpit")}
          </Button>

          <p>
            {t("Selected role:", "Peran terpilih:")} <b className="font-bold">{t(selectedDemoRole)}</b>
          </p>
        </form>
      </main>

      <section aria-labelledby="gateway-title" className="bg-sheet-sunk px-[18px] pb-14 pt-10 sm:px-[58px] lg:pt-6">
        <h2 id="gateway-title" className="text-[clamp(32px,3.6vw,50px)] font-bold leading-[1.18] tracking-[-0.02em]">
          {t("Manufacturing Decision Intelligence Platform", "Platform Intelijen Keputusan Manufaktur")}
        </h2>
        <p className="lead">
          {t(
            "Sign in with your Google or plant account to open your role-scoped cockpit and HITL approval queue.",
            "Masuk dengan akun Google atau akun pabrik untuk membuka kokpit sesuai peran dan antrean persetujuan HITL Anda."
          )}
        </p>
        <Scene3D
          name="gate"
          control={gate}
          params={{ labels: COCKPIT_FEATURES.map((f) => t(...f.mark)) }}
          onPick={(id) => showPart(String(id))}
          className="mt-3 h-[290px] sm:h-[clamp(320px,calc(100vh-560px),470px)]"
        />
        <ul aria-label={t("What the cockpit gives you", "Yang diberikan kokpit")} className="grid gap-x-[26px] gap-y-6 sm:grid-cols-3">
          {COCKPIT_FEATURES.map((f) => (
            <li key={f.part} className="rail">
              <h3 className={`text-xl font-bold ${f.tone}`}>
                <button type="button" aria-pressed={part === f.part} onClick={() => showPart(f.part)}>
                  {t(...f.mark)}
                </button>
              </h3>
              <p className="mt-1.5 text-sm text-ink-2">{t(...f.text)}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
