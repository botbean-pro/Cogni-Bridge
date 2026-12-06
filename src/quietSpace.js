// The Quiet space player.
//
// What plays lives here rather than in the page, so a student can walk to Sessions or Cogni-Flow
// and the sound keeps going. The page and the floating player both read this store; whichever one
// is on screen shows the same track, because there is only ever one <iframe>.
//
// Browsing: a category either carries its own list of video ids (we move through it ourselves by
// swapping the id) or a YouTube playlist id (we ask the player for the next item). Adding more to
// a category is just adding ids to its `videos` array.

const VOLUME_KEY = "cognibridge_quiet_volume";

export const quietCategories = [
  {
    id: "rain",
    titleKey: "sound_rain",
    detailKey: "sound_rain_detail",
    title: "Healing Vibes",
    detail: "Soft and calm English love songs.",
    videos: ["5mxT40MnNi0", "FS93cEWcwQA", "WQhFl7RdBh8"],
  },
  {
    id: "ocean",
    titleKey: "sound_ocean",
    detailKey: "sound_ocean_detail",
    title: "Classical Music",
    detail: "Beautiful classical pieces for a peaceful pause.",
    videos: ["WQhFl7RdBh8", "5mxT40MnNi0", "FS93cEWcwQA"],
  },
  {
    id: "music",
    titleKey: "sound_music",
    detailKey: "sound_music_detail",
    title: "Featured Music",
    detail: "A music video for a quiet pause.",
    videos: ["FS93cEWcwQA", "WQhFl7RdBh8", "5mxT40MnNi0"],
  },
  {
    id: "channel",
    titleKey: "sound_channel",
    detailKey: "sound_channel_detail",
    title: "Calming Music",
    detail: "Browse calming music videos from this channel.",
    // A channel's uploads playlist: every new upload shows up without a change here.
    playlist: "UUXMznD66TYLRiJM4mx0ewog",
  },
];

export const quietCategoryById = (id) => quietCategories.find((category) => category.id === id);

const readVolume = () => {
  try {
    const saved = Number(localStorage.getItem(VOLUME_KEY));
    return Number.isFinite(saved) && saved >= 0 && saved <= 100 ? saved : 45;
  } catch {
    return 45;
  }
};

let state = { categoryId: "", index: 0, volume: readVolume(), playing: false };
const listeners = new Set();

export const getQuietState = () => state;

export function subscribeQuiet(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function set(changes) {
  state = { ...state, ...changes };
  listeners.forEach((listener) => listener(state));
}

// The video the player should be showing, or "" for a playlist category.
export function quietVideoId(current = state) {
  const category = quietCategoryById(current.categoryId);
  if (!category?.videos?.length) return "";
  return category.videos[((current.index % category.videos.length) + category.videos.length) % category.videos.length];
}

export const playQuietCategory = (categoryId) => set({ categoryId, index: 0, playing: true });
export const stopQuiet = () => set({ categoryId: "", index: 0, playing: false });
export const setQuietPlaying = (playing) => set({ playing });

export function setQuietVolume(volume) {
  const next = Math.max(0, Math.min(100, Math.round(volume)));
  try {
    localStorage.setItem(VOLUME_KEY, String(next));
  } catch {
    // Volume stays for this visit if storage is unavailable.
  }
  set({ volume: next });
}

// Moving within a category. A playlist category has no index of ours to move, so the player asks
// YouTube instead; `handled` tells the caller which happened.
export function browseQuiet(direction) {
  const category = quietCategoryById(state.categoryId);
  if (!category) return { handled: false };
  if (category.videos?.length) {
    set({ index: state.index + (direction === "previous" ? -1 : 1), playing: true });
    return { handled: true };
  }
  return { handled: false };
}

export const quietEmbedUrl = (current = state) => {
  const category = quietCategoryById(current.categoryId);
  if (!category) return "";
  const common = `enablejsapi=1&rel=0&autoplay=1&origin=${encodeURIComponent(window.location.origin)}`;
  if (category.playlist) {
    return `https://www.youtube-nocookie.com/embed/videoseries?list=${category.playlist}&${common}`;
  }
  return `https://www.youtube-nocookie.com/embed/${quietVideoId(current)}?${common}`;
};
