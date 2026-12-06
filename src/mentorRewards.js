// Mentor rewards: what a mentor can do with the points the leaderboard gives them.
//
// Two ways to claim a reward:
//   * manual  — the mentor presses Redeem and the points are spent now.
//   * automatic — once the mentor passes the reward's threshold it is claimed for them on the
//     next visit, without spending points. Each automatic reward is issued once.
//
// The ledger lives in localStorage, like the rest of the prototype's mentor-side storage: it is
// per browser and not server-verified. Making the certificate file itself, and emailing it to the
// mentor's registered address, is still to be built — a claim here only records the request and
// the address it should go to.

const LEDGER_PREFIX = "cognibridge_mentor_rewards";

export const mentorRewardCatalog = [
  {
    id: "recommendation",
    titleKey: "mr_certRecommendation",
    noteKey: "mr_certRecommendationNote",
    cost: 300,
    claim: "manual",
  },
  {
    id: "appreciation",
    titleKey: "mr_certAppreciation",
    noteKey: "mr_certAppreciationNote",
    cost: 120,
    claim: "manual",
  },
  {
    id: "milestone",
    titleKey: "mr_certMilestone",
    noteKey: "mr_certMilestoneNote",
    cost: 0,
    claim: "automatic",
    threshold: 200,
  },
  {
    id: "yearTop",
    titleKey: "mr_certYearTop",
    noteKey: "mr_certYearTopNote",
    cost: 0,
    claim: "automatic",
    threshold: 500,
  },
];

export const mentorRewardById = (id) => mentorRewardCatalog.find((reward) => reward.id === id);

const ledgerKey = (mentorKey) => `${LEDGER_PREFIX}:${encodeURIComponent(String(mentorKey || "mentor").toLowerCase())}`;

const emptyLedger = () => ({ claims: [] });

export function readMentorRewards(mentorKey) {
  try {
    const saved = JSON.parse(localStorage.getItem(ledgerKey(mentorKey)) || "null");
    if (!saved || !Array.isArray(saved.claims)) return emptyLedger();
    return { claims: saved.claims.filter((claim) => claim && mentorRewardById(claim.rewardId)) };
  } catch {
    return emptyLedger();
  }
}

function writeMentorRewards(mentorKey, ledger) {
  try {
    localStorage.setItem(ledgerKey(mentorKey), JSON.stringify(ledger));
  } catch {
    // The claim stays in this session only if storage is unavailable.
  }
  return ledger;
}

// Points already committed to a manual claim. Automatic awards cost nothing.
export const mentorPointsSpent = (ledger) => ledger.claims
  .reduce((total, claim) => total + (mentorRewardById(claim.rewardId)?.claim === "manual" ? claim.cost : 0), 0);

export const mentorPointsLeft = (earnedPoints, ledger) => Math.max(0, Number(earnedPoints || 0) - mentorPointsSpent(ledger));

export const hasMentorClaim = (ledger, rewardId) => ledger.claims.some((claim) => claim.rewardId === rewardId);

// Awards every automatic reward the mentor has reached and hasn't been given yet. Returns the
// ledger plus the rewards that were just issued, so the page can say what happened.
export function settleAutomaticMentorRewards(mentorKey, earnedPoints, email) {
  const ledger = readMentorRewards(mentorKey);
  const due = mentorRewardCatalog.filter((reward) => reward.claim === "automatic"
    && Number(earnedPoints || 0) >= reward.threshold
    && !hasMentorClaim(ledger, reward.id));
  if (!due.length) return { ledger, issued: [] };
  const issuedAt = new Date().toISOString();
  const next = {
    claims: [
      ...due.map((reward) => ({ rewardId: reward.id, cost: 0, claim: "automatic", issuedAt, email: email || "", status: "queued" })),
      ...ledger.claims,
    ],
  };
  return { ledger: writeMentorRewards(mentorKey, next), issued: due };
}

// Spends points on a manual reward. Returns { ledger } or { error } with a catalog key.
export function claimMentorReward(mentorKey, rewardId, earnedPoints, email) {
  const reward = mentorRewardById(rewardId);
  if (!reward) return { error: "mr_errUnknown" };
  const ledger = readMentorRewards(mentorKey);
  if (hasMentorClaim(ledger, rewardId)) return { error: "mr_errAlready" };
  if (mentorPointsLeft(earnedPoints, ledger) < reward.cost) return { error: "mr_errShort" };
  const next = {
    claims: [
      { rewardId, cost: reward.cost, claim: "manual", issuedAt: new Date().toISOString(), email: email || "", status: "queued" },
      ...ledger.claims,
    ],
  };
  return { ledger: writeMentorRewards(mentorKey, next) };
}

// Mentor ranks. Purely for recognition: a title that grows with the points the leaderboard gives,
// shown beside the name so the board says something more than a number.
export const mentorRanks = [
  { at: 0, key: 'mr_rankNew' },
  { at: 60, key: 'mr_rankSteady' },
  { at: 150, key: 'mr_rankMainstay' },
  { at: 280, key: 'mr_rankPillar' },
  { at: 450, key: 'mr_rankLegend' },
];

export const mentorRankFor = (points) => [...mentorRanks]
  .reverse()
  .find((rank) => Number(points || 0) >= rank.at) || mentorRanks[0];

// How many points to the next rank, or null at the top.
export function pointsToNextMentorRank(points) {
  const next = mentorRanks.find((rank) => rank.at > Number(points || 0));
  return next ? { key: next.key, needed: next.at - Number(points || 0) } : null;
}
