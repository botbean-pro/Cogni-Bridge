import { supabase } from "./supabaseClient";
import { fromReport, toReport } from "./personalityTest";

// Personality test results on their way from a student to their mentors. The database decides who may read them:
// supabase/migrations/20261230000200_personality_reports.sql.

const throwIfError = ({ data, error }) => {
  if (error) throw error;
  return data;
};

// The time limit keeps a stuck request from holding up a delete. Older browsers go without one.
const request = async (query) => throwIfError(await query.abortSignal(AbortSignal.timeout?.(20000)));

let sending = Promise.resolve();
export const sendPersonalityReport = (result) => {
  sending = request(supabase.rpc("send_personality_report", { p_report: toReport(result) }));
  return sending;
};
export async function deletePersonalityReport(studentId) {
  // A report that is still on its way would arrive after the delete and stay there.
  await sending.catch(() => {});
  await request(supabase.from("personality_reports").delete().eq("student_id", studentId));
}

// For mentors. Null when this student hasn't finished the test.
export async function loadPersonalityReport(studentId) {
  const row = throwIfError(await supabase.from("personality_reports").select("report, finished_at").eq("student_id", studentId).maybeSingle());
  return row && { ...fromReport(row.report), finishedAt: row.finished_at };
}

// The mentor's own students who have finished, and everyone who has finished but has no mentor. Names and dates only.
export const loadPersonalityNotices = async () => throwIfError(await supabase.rpc("personality_notices"));
