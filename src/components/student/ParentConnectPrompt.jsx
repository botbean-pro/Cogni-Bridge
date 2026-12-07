import React, { useState } from "react";
import { createPortal } from "react-dom";
import { Copy, Users, X } from "lucide-react";
import { createParentLinkCode } from "../../parentPortal";
import "./ParentConnectPrompt.css";

// The first thing a new student sees after signing in: make a one-time code so a parent or
// guardian can follow their learning. It can be skipped, and once it is answered either way the
// flag below keeps it from coming back. The same code can always be made again in Settings.
//
// Parent linking is a Supabase feature, so App only renders this when Supabase is configured.
const PROMPT_PREFIX = "cognibridge_parent_prompt";

const promptKey = (studentKey) => `${PROMPT_PREFIX}:${encodeURIComponent(String(studentKey || "student").toLowerCase())}`;

export function parentPromptAnswered(studentKey) {
  if (!studentKey) return true;
  try {
    return localStorage.getItem(promptKey(studentKey)) === "true";
  } catch {
    // Without storage the prompt would return every visit; treat it as answered instead.
    return true;
  }
}

function markAnswered(studentKey) {
  try {
    localStorage.setItem(promptKey(studentKey), "true");
  } catch {
    // Nothing to do: the prompt simply isn't remembered this visit.
  }
}

export function ParentConnectPrompt({ studentId, onDone, t = (key) => key }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const close = () => {
    markAnswered(studentId);
    onDone();
  };

  const create = async () => {
    setBusy(true);
    setError("");
    try {
      setCode(await createParentLinkCode(studentId));
    } catch {
      setError(t("createParentCodeError"));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      setError(t("copyCodeError"));
    }
  };

  return createPortal(<div className="parent-prompt-scrim">
    <section className="parent-prompt-card" role="dialog" aria-modal="true" aria-labelledby="parent-prompt-title">
      <button type="button" className="parent-prompt-close" onClick={close} aria-label={t("close")}><X size={18} /></button>
      <span className="parent-prompt-icon" aria-hidden="true"><Users size={24} /></span>
      <p className="eyebrow">{t("pp_eyebrow")}</p>
      <h2 id="parent-prompt-title">{t("connectParentGuardian")}</h2>
      <p>{t("pp_copy")}</p>

      {code
        ? <div className="parent-prompt-code" role="status">
          <span>{t("ms_pcShare")}</span>
          <strong>{code}</strong>
          <button type="button" className="secondary-btn" onClick={copy}>
            <Copy size={15} /> {t(copied ? "copied" : "copyCode")}
          </button>
        </div>
        : <button type="button" className="primary-btn" onClick={create} disabled={busy}>
          {t(busy ? "ms_pcCreating" : "ms_pcCreate")}
        </button>}

      {error && <p className="parent-prompt-error" role="alert">{error}</p>}

      <div className="parent-prompt-actions">
        <button type="button" className={code ? "primary-btn" : "parent-prompt-skip"} onClick={close}>
          {t(code ? "pp_done" : "pp_later")}
        </button>
      </div>
      <p className="parent-prompt-note">{t("pp_note")}</p>
    </section>
  </div>, document.body);
}
