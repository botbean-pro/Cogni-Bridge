import { supabase, supabaseConfigured } from "./supabaseClient";

// Google sign-in through Google's own script (Google Identity Services) instead of Supabase's
// redirect. The redirect sends people to Google with the Supabase project's address as the site
// they are signing in to; this way Google shows our own site, the sign-in happens in a popup, and
// a visitor already signed in to Google gets a closable "Continue as …" prompt (One Tap).
// Google hands back an ID token, which Supabase exchanges for a session (signInWithIdToken).
//
// Needs VITE_GOOGLE_CLIENT_ID (a Web OAuth client whose Authorized JavaScript origins list this
// site), and that client ID added to the Google provider's "Client IDs" in Supabase.

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
export const googleIdentityAvailable = Boolean(supabaseConfigured && clientId);

let scriptPromise = null;
const loadGoogleIdentity = () => {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      let script = document.querySelector("script[data-google-identity]");
      if (!script) {
        script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.dataset.googleIdentity = "true";
        document.head.appendChild(script);
      }
      script.addEventListener("load", () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error("Google sign-in did not load."))));
      script.addEventListener("error", () => {
        scriptPromise = null;
        reject(new Error("Google sign-in could not load."));
      });
    });
  }
  return scriptPromise;
};

const randomNonce = () => {
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
};

const sha256Hex = async (text) => {
  const digest = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
};

// Google keeps one configuration per page, so whoever showed the prompt or the button last sets
// which side the sign-in is for ("student", "parent", or "auto" for One Tap, where App takes the
// account's own role) and where errors go. The nonce ties Google's token to this request:
// Google gets its hash, Supabase gets the original and checks they match.
let current = { role: "auto", onError: null, nonce: "" };

async function handleCredential({ credential }) {
  const { role, onError, nonce } = current;
  try {
    window.sessionStorage.setItem("cognibridge_oauth_role", role);
    window.sessionStorage.setItem("cognibridge_oauth_provider", "Google");
  } catch { /* storage unavailable */ }
  const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token: credential, nonce });
  if (error) {
    try { window.sessionStorage.removeItem("cognibridge_oauth_role"); } catch { /* storage unavailable */ }
    onError?.(error);
  }
}

async function configure(role, onError) {
  const id = await loadGoogleIdentity();
  const nonce = randomNonce();
  current = { role, onError, nonce };
  id.initialize({
    client_id: clientId,
    nonce: await sha256Hex(nonce),
    callback: handleCredential,
    auto_select: false,
    cancel_on_tap_outside: false,
    context: "signin",
    itp_support: true,
    use_fedcm_for_prompt: true,
  });
  return id;
}

// One Tap: only shows if the visitor is signed in to Google in this browser, and has a close
// button. Shown once per page load, so it doesn't come back straight after someone signs out.
let oneTapShown = false;
export async function showGoogleOneTap(onError) {
  if (!googleIdentityAvailable || oneTapShown) return;
  oneTapShown = true;
  try {
    const id = await configure("auto", onError);
    id.prompt();
  } catch {
    // No One Tap (script blocked, offline): the sign-in buttons still work.
  }
}

export function cancelGoogleOneTap() {
  window.google?.accounts?.id?.cancel();
}

// Google's own "Continue with Google" button, drawn into `element` at the given width.
export async function renderGoogleButton(element, { role, onError, width, dark }) {
  const id = await configure(role, onError);
  element.replaceChildren();
  id.renderButton(element, {
    type: "standard",
    theme: dark ? "filled_black" : "outline",
    size: "large",
    text: "continue_with",
    shape: "pill",
    logo_alignment: "center",
    width: Math.max(200, Math.min(400, Math.round(width || 0))),
  });
}
