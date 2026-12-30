import { createClient } from "@supabase/supabase-js";

// Checks that the caller is signed in and counts the photo against their day. api/graphology.js and api/spelling.js
// ask this before every AI call, because each photo costs money and shares its credit with the chat. The counting is
// claim_ai_photo() in 20261230000100_ai_photo_limit.sql. The underscore stops Vercel from serving this file.

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

// Null when the photo may be read, or else the status and message to answer with.
export async function refusePhoto(request, kind, dailyLimit) {
  // Without Supabase (demo mode) there are no accounts to count, matching /api/chat.
  if (!supabaseUrl || !supabaseAnonKey) return null;

  const token = request.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return { status: 401, error: "Sign in to have the photo read." };
  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return { status: 401, error: "Sign in to have the photo read." };

  const { data: allowed, error: limitError } = await client.rpc("claim_ai_photo", { p_kind: kind, p_limit: dailyLimit });
  if (limitError) {
    console.error("The photo limit couldn't be checked:", limitError.message);
    return { status: 503, error: "Photos can't be read right now." };
  }
  return allowed ? null : { status: 429, error: "That's all the photos for today." };
}
