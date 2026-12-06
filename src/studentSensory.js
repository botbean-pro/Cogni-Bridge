import { supabase } from "./supabaseClient";

export const moodLabels = ["Not at my peak", "A little off", "Okay", "Good", "Great"];

export const emotionOptions = [
  ["happy", "Happy"], ["sad", "Feeling low"], ["angry", "Grumpy"], ["anxious", "Uneasy"],
  ["stressed", "A bit tense"], ["tired", "Sleepy"], ["lonely", "Missing company"],
  ["confused", "Puzzled"], ["excited", "Excited"], ["overwhelmed", "A lot on my plate"],
  ["calm", "Calm"], ["frustrated", "Stuck"], ["other", "Other"],
];

export const causeOptions = [
  ["school", "School/classes"], ["homework", "Homework/studying"], ["friends", "Friends"],
  ["family", "Family"], ["social", "Social situations"], ["sensory", "Sensory environment"],
  ["sleep", "Sleep"], ["discomfort", "Physical discomfort"], ["event", "Something that happened today"],
  ["unknown", "I don't know"], ["other", "Other"],
];

export const helpfulOptions = [
  ["talking", "Talking to someone"], ["break", "Taking a break"], ["music", "Music"],
  ["alone", "Being alone"], ["outside", "Going outside"], ["movement", "Exercise/movement"],
  ["breathing", "Breathing/relaxation"], ["someone_helped", "Someone helped me"],
  ["nothing_yet", "Nothing yet"], ["other", "Other"],
];

export const mentorHelpOptions = [
  ["none", "No, I'm okay"], ["check_in", "I'd like someone to check in with me"],
  ["school", "I need help with school"], ["personal", "I need help with something personal"],
  ["feelings", "I need help understanding how I'm feeling"],
  ["specific_mentor", "I'd like to talk to a specific mentor"],
];

// Demo check-ins stay in this tab's memory only. They are never written to
// localStorage or sent to mentors, and clear on sign-out or page reload.
const demoCheckinsByStudent = new Map();
const demoStudentKey = (studentId) => String(studentId || "").trim().toLowerCase();

export function clearDemoStudentCheckins(studentId) {
  const key = demoStudentKey(studentId);
  if (key) demoCheckinsByStudent.delete(key);
}

const throwIfError = ({ data, error }) => {
  if (error) throw error;
  return data;
};

export async function loadStudentCheckins(studentId) {
  if (!supabase) {
    const key = demoStudentKey(studentId);
    return [...(demoCheckinsByStudent.get(key) || [])]
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  return throwIfError(await supabase
    .from("sensory_checkins")
    .select("*")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false }));
}

export async function loadAssignedMentors(studentId) {
  if (!supabase) return [];
  const assignments = throwIfError(await supabase
    .from("mentor_student_assignments")
    .select("mentor_id")
    .eq("student_id", studentId));
  if (!assignments.length) return [];
  return throwIfError(await supabase
    .from("profiles")
    .select("id, display_name")
    .in("id", assignments.map(({ mentor_id: mentorId }) => mentorId)));
}

// Parents linked to this student. They can see check-in ratings, never written notes.
export async function loadLinkedParents(studentId) {
  if (!supabase) return [];
  const links = throwIfError(await supabase
    .from("parent_student_links")
    .select("parent_id")
    .eq("student_id", studentId));
  if (!links.length) return [];
  return throwIfError(await supabase
    .from("profiles")
    .select("id, display_name")
    .in("id", links.map(({ parent_id: parentId }) => parentId)));
}

export async function saveStudentCheckin(studentId, checkin) {
  if (!supabase) {
    const key = demoStudentKey(studentId);
    if (!key) throw new Error("A signed-in demo student is required.");
    const createdAt = new Date().toISOString();
    const entryId = `demo-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const entry = {
      checkin_type: "quick",
      mood: 3,
      mood_note: "",
      emotions: [],
      emotion_note: "",
      energy: null,
      comfort: null,
      day_note: "",
      causes: [],
      cause_note: "",
      overwhelm_note: "",
      helpful_actions: [],
      helpful_note: "",
      mentor_help: "none",
      selected_mentor_id: null,
      mentor_message: "",
      shared_with_mentor: false,
      ...checkin,
      id: entryId,
      student_id: key,
      created_at: createdAt,
      mentor_help: "none",
      selected_mentor_id: null,
      mentor_message: "",
      shared_with_mentor: false,
    };
    demoCheckinsByStudent.set(key, [entry, ...(demoCheckinsByStudent.get(key) || [])]);
    return { id: entry.id, created_at: entry.created_at };
  }
  return throwIfError(await supabase
    .from("sensory_checkins")
    .insert({ ...checkin, student_id: studentId })
    .select("id, created_at")
    .single());
}

export async function deleteStudentCheckin(studentId, checkinId) {
  if (!supabase) {
    const key = demoStudentKey(studentId);
    demoCheckinsByStudent.set(key, (demoCheckinsByStudent.get(key) || []).filter((entry) => entry.id !== checkinId));
    return null;
  }
  return throwIfError(await supabase
    .from("sensory_checkins")
    .delete()
    .eq("student_id", studentId)
    .eq("id", checkinId));
}

export async function loadStudentResponses() {
  if (!supabase) return [];
  return throwIfError(await supabase
    .from("sensory_notifications")
    .select("checkin_id, addressed_at, mentor_message")
    .not("mentor_message", "eq", ""));
}

// Shared check-ins written for the mentor inbox so the page shows what a real week looks like on a
// project with few assigned students. They are flagged `sample`, carry no student id a mentor could
// open, and are appended after the real rows. Timestamps are relative so they never look stale.
const hoursAgo = (hours) => new Date(Date.now() - hours * 3600 * 1000).toISOString();

export const sampleSharedCheckins = [
  {
    id: "sample-checkin-1", student_id: "sample-student-1", student_name: "Aarav Kulkarni", sample: true,
    created_at: hoursAgo(3), mood: 2, emotions: ["overwhelmed", "tired"], energy: 2, comfort: 2,
    causes: ["sensory"], mentor_help: "check_in", shared_with_mentor: true,
    mentor_message: "The classroom was really loud today and I couldn't follow the last part of the lesson.",
  },
  {
    id: "sample-checkin-2", student_id: "sample-student-2", student_name: "Ishita Raman", sample: true,
    created_at: hoursAgo(9), mood: 4, emotions: ["calm", "excited"], energy: 4, comfort: 4,
    causes: ["school"], mentor_help: "none", shared_with_mentor: true,
    day_note: "The practice questions made sense today.",
  },
  {
    id: "sample-checkin-3", student_id: "sample-student-3", student_name: "Zoya Khan", sample: true,
    created_at: hoursAgo(20), mood: 1, emotions: ["anxious", "stressed"], energy: 2, comfort: 1,
    causes: ["homework"], mentor_help: "school", shared_with_mentor: true,
    mentor_message: "I have three submissions due on the same day and I don't know which to start.",
  },
  {
    id: "sample-checkin-4", student_id: "sample-student-4", student_name: "Neel Prasad", sample: true,
    created_at: hoursAgo(28), mood: 3, emotions: ["confused"], energy: 3, comfort: 3,
    causes: ["school"], mentor_help: "feelings", shared_with_mentor: true,
    mentor_message: "I get frustrated halfway through writing and I'm not sure why.",
  },
  {
    id: "sample-checkin-5", student_id: "sample-student-5", student_name: "Tara Menon", sample: true,
    created_at: hoursAgo(34), mood: 2, emotions: ["lonely"], energy: 3, comfort: 2,
    causes: ["friends"], mentor_help: "check_in", shared_with_mentor: true,
    day_note: "Group work was hard. I'd rather work on my own next time.",
  },
  {
    id: "sample-checkin-6", student_id: "sample-student-6", student_name: "Dev Chatterjee", sample: true,
    created_at: hoursAgo(46), mood: 5, emotions: ["happy"], energy: 5, comfort: 4,
    causes: ["event"], mentor_help: "none", shared_with_mentor: true,
    day_note: "Finished the whole worksheet without a break.",
  },
];

export async function loadMentorCheckins(mentorId) {
  if (!supabase) return { checkins: sampleSharedCheckins, notifications: [], students: [] };
  const assignments = throwIfError(await supabase
    .from("mentor_student_assignments")
    .select("student_id")
    .eq("mentor_id", mentorId));
  const studentIds = assignments.map(({ student_id: studentId }) => studentId);
  if (!studentIds.length) return { checkins: sampleSharedCheckins, notifications: [], students: [] };

  const [checkins, notifications, students] = await Promise.all([
    supabase.from("sensory_checkins")
      .select("*")
      .in("student_id", studentIds)
      .eq("shared_with_mentor", true)
      .order("created_at", { ascending: false }),
    supabase.from("sensory_notifications")
      .select("*")
      .eq("recipient_id", mentorId)
      .order("created_at", { ascending: false }),
    supabase.from("profiles")
      .select("id, display_name")
      .in("id", studentIds),
  ]);
  return {
    checkins: [...throwIfError(checkins), ...sampleSharedCheckins],
    notifications: throwIfError(notifications),
    students: throwIfError(students),
  };
}

export async function markMentorNotificationViewed(mentorId, notificationId) {
  if (!supabase) return null;
  return throwIfError(await supabase
    .from("sensory_notifications")
    .update({ viewed_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("recipient_id", mentorId)
    .is("viewed_at", null));
}

export async function respondToMentorRequest(mentorId, notificationId, message, addressed = false) {
  if (!supabase) throw new Error("Mentor responses are unavailable in demo mode.");
  const update = { mentor_message: message.trim().slice(0, 2000) };
  if (addressed) update.addressed_at = new Date().toISOString();
  return throwIfError(await supabase
    .from("sensory_notifications")
    .update(update)
    .eq("id", notificationId)
    .eq("recipient_id", mentorId)
    .is("addressed_at", null));
}
