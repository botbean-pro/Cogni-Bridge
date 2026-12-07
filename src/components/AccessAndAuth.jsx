import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Contrast,
  Eye,
  EyeOff,
  Languages,
  ShieldCheck,
  Sparkles,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  DEMO_STUDENT_EMAIL,
  DEMO_STUDENT_PASSWORD,
  MENTOR_EMAIL,
  MENTOR_PASSWORD,
  classNames,
  emailAddressProblem,
  learningLanguages,
  readStudents,
} from "../constants";
import { supabase, supabaseConfigured } from "../supabaseClient";
import { googleIdentityAvailable, renderGoogleButton } from "../googleIdentity";
import { supportsReadAloud } from "./student/flow/readAloud";

export const LanguagePicker = ({ value, onChange, t, compact = false }) => (
  <label className={`language-picker${compact ? " language-picker-compact" : ""}`}>
    {!compact && <span>
      <Languages size={18} />
      <strong>{t("language")}</strong>
    </span>}
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label={t("chooseLearningLanguage")}
    >
      {learningLanguages.map(([native, english]) => (
        <option key={english} value={english}>
          {native}
        </option>
      ))}
    </select>
    {!compact && <small>{t("languageHint")}</small>}
  </label>
);

// An error is either a catalog key or { key, values } from emailAddressProblem.
const errorText = (t, error) => (typeof error === "string" ? t(error) : t(error.key, error.values));

const SocialIcon = ({ provider }) => {
  if (provider === "Google") {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
      </svg>
    );
  }

  if (provider === "Microsoft") {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path fill="#F35325" d="M1 1h10v10H1z" />
        <path fill="#81BC06" d="M13 1h10v10H13z" />
        <path fill="#05A6F0" d="M1 13h10v10H1z" />
        <path fill="#FFBA08" d="M13 13h10v10H13z" />
      </svg>
    );
  }

  return null;
};

// The sign-in buttons, by the name shown on them, and Supabase's name for each provider.
// Microsoft accounts go through Supabase's Azure provider, which needs the email scope
// or it can return an account with no address.
const oauthProviders = {
  Google: { id: "google" },
  Microsoft: { id: "azure", scopes: "email" },
};
// Microsoft is switched off until its Azure app and Supabase provider are set up; add it back here.
const socialProviders = ["Google"];

// Sign-in leaves the page; App.jsx reads the role on return to enforce it, and the provider to
// name it if the sign-in fails. sessionStorage keeps both in this tab, like the session itself,
// so an abandoned attempt can't make another tab's sign-in look like the wrong role.
const startOAuthSignIn = (provider, role, setError) => {
  const { id, scopes } = oauthProviders[provider];
  try {
    window.sessionStorage.setItem("cognibridge_oauth_role", role);
    window.sessionStorage.setItem("cognibridge_oauth_provider", provider);
  } catch { /* storage unavailable */ }
  supabase.auth.signInWithOAuth({
    provider: id,
    // The trailing slash matters: a project's "https://host/**" redirect entry doesn't match
    // a bare origin, so Supabase would fall back to the project's own site URL instead.
    options: { redirectTo: `${window.location.origin}/`, ...(scopes ? { scopes } : {}) },
  }).then(({ error: authError }) => {
    if (authError) setError({ key: "googleIdentityError", values: { provider } });
  });
};

// Google's own button (a popup that names this site, see googleIdentity.js), sized to its grid cell.
// Until it has drawn, and wherever Google's script can't load, the plain redirect button shows instead.
const GoogleIdentityButton = ({ role, onError, fallback }) => {
  const cell = useRef(null);
  const holder = useRef(null);
  const [drawn, setDrawn] = useState(false);
  const errorRef = useRef(onError);
  errorRef.current = onError;

  useEffect(() => {
    let cancelled = false;
    const element = holder.current;
    const dark = Boolean(cell.current?.closest(".theme-dark")) || document.body.classList.contains("theme-dark");
    renderGoogleButton(element, {
      role,
      dark,
      width: cell.current?.clientWidth,
      onError: (error) => errorRef.current?.(error),
    }).then(() => {
      if (!cancelled) setDrawn(true);
    }).catch(() => { /* keep the redirect button */ });
    return () => { cancelled = true; };
  }, [role]);

  return (
    <div className="google-identity-cell" ref={cell}>
      <div ref={holder} className="google-identity-button" />
      {!drawn && fallback}
    </div>
  );
};

const SocialButton = ({ provider, role, onClick, onError }) => {
  const plain = (
    <button type="button" className="social-btn" onClick={onClick}>
      <SocialIcon provider={provider} />
      {provider}
    </button>
  );
  if (provider === "Google" && googleIdentityAvailable) {
    return <GoogleIdentityButton role={role} onError={onError} fallback={plain} />;
  }
  return plain;
};

const AuthModal = ({ onClose, onStudentSuccess, onCreateAccount, onMentor, onParent, t }) => {
  const [tab, setTab] = useState("student");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [parentSignUp, setParentSignUp] = useState(false);
  const [parentName, setParentName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  useEffect(() => {
    if (
      tab !== "student" ||
      !googleClientId ||
      document.querySelector("script[data-google-identity]")
    ) {
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.dataset.googleIdentity = "true";
    document.head.appendChild(script);
  }, [tab, googleClientId]);

  const changeTab = (nextTab) => {
    setTab(nextTab);
    setError("");
    setParentSignUp(false);

    if (nextTab === "mentor" && !supabaseConfigured) {
      setEmail(MENTOR_EMAIL);
      setPassword(MENTOR_PASSWORD);
      return;
    }

    setEmail("");
    setPassword("");
  };

  const submit = async (event) => {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();

    if (supabaseConfigured) {
      setError("");
      if (tab === "parent" && parentSignUp) {
        if (!parentName.trim()) { setError("ms_enterName"); return; }
        const parentEmailProblem = emailAddressProblem(normalizedEmail);
        if (parentEmailProblem) { setError(parentEmailProblem); return; }
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: { data: { full_name: parentName.trim(), account_type: "parent" } },
        });
        if (signUpError) { setError(signUpError.message.toLowerCase().includes("already") ? "accountExists" : "ms_parentCreateFail"); return; }
        if (data.session && data.user) onParent(data.user.id, data.user.email, parentName.trim());
        else setError("ms_parentConfirmEmail");
        return;
      }
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (authError || !data.user) {
        setError("invalidCredentials");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("id, display_name, role, preferred_subjects")
        .eq("id", data.user.id)
        .maybeSingle();
      if (profileError || !profile || profile.role !== tab) {
        await supabase.auth.signOut();
        setError(tab === "mentor" ? "mentorAccessDenied" : tab === "parent" ? "parentAccessDenied" : "studentAccessDenied");
        return;
      }

      if (tab === "mentor") onMentor(data.user.id);
      else if (tab === "parent") onParent(data.user.id, data.user.email, profile.display_name);
      else onStudentSuccess(data.user.email, data.user.id, profile);
      return;
    }

    if (tab === "parent") {
      setError("ms_parentSecure");
      return;
    }

    if (tab === "mentor") {
      if (normalizedEmail === MENTOR_EMAIL && password === MENTOR_PASSWORD) {
        onMentor();
      } else {
        setError("invalidCredentials");
      }
      return;
    }

    if (!normalizedEmail || !password.trim()) {
      setError("enterEmailPassword");
      return;
    }

    if (
      normalizedEmail === DEMO_STUDENT_EMAIL &&
      password === DEMO_STUDENT_PASSWORD
    ) {
      onStudentSuccess(normalizedEmail);
      return;
    }

    const students = readStudents();
    const student = students.find(
      (item) => item.email.toLowerCase() === normalizedEmail,
    );

    if (student) {
      onStudentSuccess(normalizedEmail);
      return;
    }

    setError("accountNotFound");
  };

  const googleError = () => setError({ key: "googleIdentityError", values: { provider: "Google" } });

  const socialSignIn = (provider) => {
    setError("");
    if (supabaseConfigured) {
      startOAuthSignIn(provider, tab, setError);
      return;
    }

    if (tab === "parent") {
      setError("ms_parentSecure");
      return;
    }

    // Demo mode has no auth server; only Google can sign in there, through Google's own script.
    if (provider !== "Google") {
      setError({ key: "em_googleNeedsBackend", values: { provider } });
      return;
    }

    if (!googleClientId) {
      setError("googleClientMissing");
      return;
    }

    if (!window.google?.accounts?.id) {
      setError("googleLoading");
      return;
    }

    window.google.accounts.id.initialize({
      client_id: googleClientId,
      callback: ({ credential }) => {
        try {
          const encodedPayload = credential?.split(".")[1];
          if (!encodedPayload) throw new Error("Missing Google identity claim.");

          const normalizedPayload = encodedPayload
            .replace(/-/g, "+")
            .replace(/_/g, "/");
          const payload = JSON.parse(
            window.atob(normalizedPayload.padEnd(Math.ceil(normalizedPayload.length / 4) * 4, "=")),
          );
          if (typeof payload.email !== "string" || !payload.email.trim()) {
            throw new Error("Missing student email.");
          }
          onStudentSuccess(payload.email);
        } catch {
          setError({ key: "googleIdentityError", values: { provider: "Google" } });
        }
      },
    });
    window.google.accounts.id.prompt();
  };

  const tabLabels = [
    ["student", "studentLogin"],
    ["mentor", "mentorLogin"],
    ["parent", "parentLogin"],
  ];

  const description = {
    student: t("studentLoginDescription"),
    mentor: t("mentorDescription"),
    parent: t("parentLoginDescription"),
  }[tab];

  return (
    <div className="modal-backdrop">
      <section
        className="auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          className="modal-close-btn"
          onClick={onClose}
          aria-label={t("closeSignIn")}
        >
          <X size={20} />
        </button>

        <h2 id="login-title">{t("welcomeBack")}</h2>

        <div className="auth-tabs" role="tablist">
          {tabLabels.map(([key, labelKey]) => (
            <button
              key={key}
              className={classNames("auth-tab", tab === key && "active")}
              onClick={() => changeTab(key)}
              role="tab"
              aria-selected={tab === key}
            >
              {t(labelKey)}
            </button>
          ))}
        </div>

        <p className="modal-copy">{description}</p>

        <form className="auth-form" onSubmit={submit}>
          {tab === "parent" && parentSignUp && <label className="input-label">{t("ms_fullName")}<input className="auth-input" value={parentName} onChange={(event) => setParentName(event.target.value)} autoComplete="name" required /></label>}
          <label className="input-label">
            {t("email")}
            <input
              type="email"
              name={tab === "student" || tab === "mentor" ? "username" : "email"}
              autoComplete={tab === "parent" && parentSignUp ? "email" : "username"}
              className="auth-input"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={t("emailPlaceholder")}
              required
            />
          </label>

          <label className="input-label">
            {t("password")}
            <div className="password-input-wrapper">
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete={tab === "parent" && parentSignUp ? "new-password" : "current-password"}
                className="auth-input"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={t("enterPassword")}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((isVisible) => !isVisible)}
                aria-label={t(showPassword ? "hidePassword" : "showPassword")}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>

          {error && (
            <div className="error-popup" role="alert">
              <ShieldCheck size={18} />
              {errorText(t, error)}
            </div>
          )}

          {tab === "student" ? (
            <div className="auth-button-group">
              <button className="auth-login-btn" type="submit">
                {t("logIn")} <ChevronRight size={18} />
              </button>
              <div className="create-account-prompt">
                <span>{t("noAccount")}</span>
                <button
                  type="button"
                  className="create-account-link"
                  onClick={onCreateAccount}
                >
                  {t("createAccount")}
                </button>
              </div>
              <div className="auth-divider">{t("continueWith")}</div>
              <div className="social-buttons-grid">
                {socialProviders.map((provider) => (
                  <SocialButton key={provider} provider={provider} role={tab} onClick={() => socialSignIn(provider)} onError={googleError} />
                ))}
              </div>
              {!supabaseConfigured && (
                <small className="demo-login">
                  {t("demo")}: student@cognibridge.com / student123
                </small>
              )}
            </div>
          ) : tab === "parent" ? (
            <div className="auth-button-group">
              <button className="auth-login-btn" type="submit">{parentSignUp ? t("ms_createParent") : t("logIn")} <ChevronRight size={18} /></button>
              <div className="create-account-prompt"><span>{t(parentSignUp ? "ms_haveParent" : "ms_newParent")}</span><button type="button" className="create-account-link" onClick={() => { setParentSignUp((value) => !value); setError(""); }}>{parentSignUp ? t("logIn") : t("createAccount")}</button></div>
              {!parentSignUp && (
                <>
                  <div className="auth-divider">{t("continueWith")}</div>
                  <div className="social-buttons-grid">
                    {socialProviders.map((provider) => (
                      <SocialButton key={provider} provider={provider} role={tab} onClick={() => socialSignIn(provider)} onError={googleError} />
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : (
            <button className="auth-login-btn" type="submit">
              {tab === "mentor" ? t("enterMentorSpace") : t("continue")}
              <ChevronRight size={18} />
            </button>
          )}
        </form>
      </section>
    </div>
  );
};

const AccessibilityPanel = ({
  textScale,
  setTextScale,
  appearance,
  setAppearance,
  contrast = "normal",
  setContrast = () => {},
  lowSensory = false,
  setLowSensory = () => {},
  language,
  setLanguage,
  showLanguage = true,
  readAloud,
  setReadAloud,
  onClose,
  className = "",
  t,
}) => {
  const panelRef = useRef(null);

  // Clicking or tapping anywhere outside the panel closes it. The toggle buttons are skipped
  // (they carry data-accessibility-toggle) so they can still close it themselves.
  useEffect(() => {
    const closeOnOutsidePress = (event) => {
      if (panelRef.current?.contains(event.target) || event.target.closest?.("[data-accessibility-toggle]")) return;
      onClose();
    };
    document.addEventListener("pointerdown", closeOnOutsidePress);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePress);
  }, [onClose]);

  return (
  <aside ref={panelRef} className={`accessibility-panel ${className}`} aria-label={t("accessibilityOptions")}>
    <div className="panel-heading">
      <div className="accessibility-panel-title">
        <span className="accessibility-panel-icon"><Sparkles size={18} /></span>
        <strong>{t("accessibility")}</strong>
      </div>
      <button
        className="icon-btn accessibility-close"
        onClick={onClose}
        aria-label={t("close")}
      >
        <X size={18} />
      </button>
    </div>

    <label className="range-row">
      <span>
        <Eye size={17} /> {t("textSize")}
      </span>
      <input
        type="range"
        min=".85"
        max="1.35"
        step=".05"
        value={textScale}
        onChange={(event) => setTextScale(Number(event.target.value))}
      />
    </label>

    {showLanguage && <LanguagePicker value={language} onChange={setLanguage} t={t} />}

    {readAloud && (
      <div className="read-aloud-settings">
        <label className="appearance-row">
          <strong><Volume2 size={17} /> {t("readAloud")}</strong>
          <input
            type="checkbox"
            role="switch"
            className="read-aloud-switch"
            checked={readAloud.enabled && supportsReadAloud(language)}
            disabled={!supportsReadAloud(language)}
            onChange={(event) => setReadAloud((current) => ({ ...current, enabled: event.target.checked }))}
          />
        </label>
        {!supportsReadAloud(language) && <p className="read-aloud-note">{t("readAloudLanguageNote")}</p>}
        <label className="range-row">
          <span>{t("readAloudVolume")}</span>
          <input
            type="range"
            min="0"
            max="1"
            step=".05"
            value={readAloud.volume}
            disabled={!readAloud.enabled || !supportsReadAloud(language)}
            onChange={(event) => setReadAloud((current) => ({ ...current, volume: Number(event.target.value) }))}
          />
        </label>
      </div>
    )}

    <label className="appearance-row">
      <strong>{t("appearance")}</strong>
      <select
        value={appearance}
        onChange={(event) => setAppearance(event.target.value)}
      >
        <option value="light">{t("lightMode")}</option>
        <option value="dark">{t("darkMode")}</option>
      </select>
    </label>

    {/* Contrast is separate from light/dark: the theme picks the colours, this spreads them apart
        (high) or brings them closer together (low, for eyes that find strong edges tiring). */}
    <label className="appearance-row">
      <strong><Contrast size={17} /> {t("contrastLabel")}</strong>
      <select
        value={contrast}
        onChange={(event) => setContrast(event.target.value)}
      >
        <option value="normal">{t("contrastNormal")}</option>
        <option value="high">{t("contrastHigh")}</option>
        <option value="low">{t("contrastLow")}</option>
      </select>
    </label>
    <p className="read-aloud-note">{t(contrast === "high" ? "contrastHighNote" : contrast === "low" ? "contrastLowNote" : "contrastNormalNote")}</p>

    <label className="appearance-row">
      <strong><VolumeX size={17} /> {t("sn_lowMode")}</strong>
      <input
        type="checkbox"
        role="switch"
        className="read-aloud-switch"
        checked={lowSensory}
        onChange={(event) => setLowSensory(event.target.checked)}
      />
    </label>
    <p className="read-aloud-note">{t("ms_lowSensoryNote")}</p>

    <button className="reset-button" onClick={() => setTextScale(1)}>
      {t("resetTextSize")}
    </button>
  </aside>
  );
};

const SignupPage = ({ email, onBack, onComplete, t }) => {
  const [form, setForm] = useState({ name: "", studentClass: "", age: "" });

  const submit = (event) => {
    event.preventDefault();

    try {
      const students = readStudents();
      localStorage.setItem(
        "cognibridge_students",
        JSON.stringify([
          ...students,
          { ...form, email, createdAt: new Date().toISOString() },
        ]),
      );
      onComplete();
    } catch {
      // Demo storage may be unavailable in private browsing.
    }
  };

  return (
    <main className="signup-page">
      <button className="mentor-back" onClick={onBack}>
        <ArrowLeft size={18} /> {t("backToSignIn")}
      </button>

      <section className="signup-card">
        <div className="auth-icon">
          <UserRound size={24} />
        </div>
        <p className="eyebrow">{t("newStudentProfile")}</p>
        <h1>{t("setUpLearningProfile")}</h1>
        <p className="modal-copy">
          {t("studentProfileNotFound")} <strong>{email}</strong> {t("studentProfileNotFoundTail")}
        </p>

        <form className="auth-form" onSubmit={submit}>
          <label>
            {t("fullName")}
            <input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder={t("enterFullName")}
              required
            />
          </label>

          <div className="signup-columns">
            <label>
              {t("class")}
              <input
                value={form.studentClass}
                onChange={(event) =>
                  setForm({ ...form, studentClass: event.target.value })
                }
                placeholder={t("classPlaceholder")}
                required
              />
            </label>
            <label>
              {t("age")}
              <input
                type="number"
                min="5"
                max="25"
                value={form.age}
                onChange={(event) => setForm({ ...form, age: event.target.value })}
                placeholder={t("agePlaceholder")}
                required
              />
            </label>
          </div>

          <div className="quiz-placeholder">
            <Sparkles size={19} />
            <div>
              <strong>{t("learningStyleQuiz")}</strong>
              <p>{t("learningStyleQuizDescription")}</p>
            </div>
          </div>

          <button className="primary-btn" type="submit">
            {t("createStudentProfile")} <ChevronRight size={18} />
          </button>
        </form>
      </section>
    </main>
  );
};

const CreateAccountPage = ({ onBack, onComplete, t }) => {
  const [form, setForm] = useState({
    email: "",
    password: "",
    confirmPassword: "",
    name: "",
    studentClass: "",
  });
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const updateField = (field, value) => {
    setForm((currentForm) => ({ ...currentForm, [field]: value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");

    if (
      !form.name.trim() ||
      !form.studentClass.trim() ||
      !form.email.trim() ||
      !form.password ||
      !form.confirmPassword
    ) {
      setError("completeFields");
      return;
    }

    // A valid-looking domain, checked before the account is created rather than after.
    const emailProblem = emailAddressProblem(form.email);
    if (emailProblem) {
      setError(emailProblem);
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError("passwordsMismatch");
      return;
    }

    if (form.password.length < 8) {
      setError("passwordTooShort");
      return;
    }

    const students = readStudents();
    const normalizedEmail = form.email.trim().toLowerCase();
    if (supabaseConfigured) {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: normalizedEmail,
        password: form.password,
        options: { data: { full_name: form.name.trim(), student_class: form.studentClass.trim() } },
      });
      if (signUpError) {
        setError(signUpError.message.toLowerCase().includes("already") ? "accountExists" : "accountCreateError");
        return;
      }
      if (data.session && data.user) {
        onComplete({ email: data.user.email, id: data.user.id, name: form.name.trim(), studentClass: form.studentClass.trim() });
      } else {
        setError("checkEmailToConfirm");
      }
      return;
    }

    const existingStudent = students.find(
      (student) => student.email.toLowerCase() === normalizedEmail,
    );

    if (existingStudent) {
      setError("accountExists");
      return;
    }

    try {
      localStorage.setItem(
        "cognibridge_students",
        JSON.stringify([
          ...students,
          {
            email: normalizedEmail,
            password: form.password,
            name: form.name.trim(),
            studentClass: form.studentClass.trim(),
            role: "Student",
            createdAt: new Date().toISOString(),
          },
        ]),
      );
      onComplete({ email: normalizedEmail, name: form.name.trim(), studentClass: form.studentClass.trim(), requiresProfileSetup: true });
    } catch {
      setError("accountCreateError");
    }
  };

  // Supabase runs the OAuth round trip and App.jsx creates the student profile when the browser comes back.
  const socialSignUp = (provider) => {
    setError("");
    if (!supabaseConfigured) {
      setError({ key: "em_googleNeedsBackend", values: { provider } });
      return;
    }
    startOAuthSignIn(provider, "student", setError);
  };

  return (
    <div className="modal-backdrop">
      <div
        className="create-account-modal"
        onClick={(event) => event.stopPropagation()}
      >
        <button className="modal-close-btn" onClick={onBack} aria-label={t("close")}>
          <X size={20} />
        </button>

        <div className="create-account-content">
          <h1 className="create-account-heading">{t("createYourAccount")}</h1>
          <p className="create-account-subtitle">
            {t("joinLearning")}
          </p>

          <form className="create-account-form" onSubmit={submit}>
            <label className="create-account-label">
              <span>{t("fullName")}</span>
              <input
                type="text"
                className="create-account-input"
                value={form.name}
                onChange={(event) => updateField("name", event.target.value)}
                placeholder={t("enterFullName")}
                required
              />
            </label>

            <label className="create-account-label">
              <span>{t("class")}</span>
              <input
                type="text"
                className="create-account-input"
                value={form.studentClass}
                onChange={(event) => updateField("studentClass", event.target.value)}
                placeholder={t("class")}
                required
              />
            </label>

            <label className="create-account-label">
              <span>{t("email")}</span>
              <input
                type="email"
                className="create-account-input"
                value={form.email}
                onChange={(event) => updateField("email", event.target.value)}
                placeholder={t("emailPlaceholder")}
                required
              />
            </label>

            <label className="create-account-label">
              <span>{t("password")}</span>
              <div className="password-input-wrapper">
                <input
                  type={showPassword ? "text" : "password"}
                  className="create-account-input"
                  value={form.password}
                  onChange={(event) => updateField("password", event.target.value)}
                  placeholder={t("createPassword")}
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((isVisible) => !isVisible)}
                  aria-label={t(showPassword ? "hidePassword" : "showPassword")}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <small className="password-hint">
                {t("passwordRequirement")}
              </small>
            </label>

            <label className="create-account-label">
              <span>{t("confirmPassword")}</span>
              <div className="password-input-wrapper">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  className="create-account-input"
                  value={form.confirmPassword}
                  onChange={(event) =>
                    updateField("confirmPassword", event.target.value)
                  }
                  placeholder={t("reenterPassword")}
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() =>
                    setShowConfirmPassword((isVisible) => !isVisible)
                  }
                  aria-label={
                    t(showConfirmPassword ? "hidePassword" : "showPassword")
                  }
                >
                  {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>

            {error && (
              <div className="error-popup" role="alert">
                <ShieldCheck size={18} />
                {errorText(t, error)}
              </div>
            )}

            <button className="create-account-btn" type="submit">
              {t("createAccount")} <ChevronRight size={18} />
            </button>

            <div className="auth-divider">{t("continueWith")}</div>

            <div className="social-buttons-grid">
              {socialProviders.map((provider) => (
                <SocialButton
                  key={provider}
                  provider={provider}
                  role="student"
                  onClick={() => socialSignUp(provider)}
                  onError={() => setError({ key: "googleIdentityError", values: { provider: "Google" } })}
                />
              ))}
            </div>

            <div className="login-link-section">
              <span>{t("alreadyHaveAccount")}</span>
              <button type="button" className="login-link-btn" onClick={onBack}>
                {t("logIn")}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export {
  AccessibilityPanel,
  AuthModal,
  CreateAccountPage,
  SignupPage,
};
