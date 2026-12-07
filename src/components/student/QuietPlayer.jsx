import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Pause, Play, Square, Volume2 } from "lucide-react";
import {
  browseQuiet,
  getQuietState,
  quietCategoryById,
  quietEmbedUrl,
  setQuietPlaying,
  setQuietVolume,
  stopQuiet,
  subscribeQuiet,
} from "../../quietSpace";
import "./QuietPlayer.css";

// The one and only Quiet space <iframe>. App mounts this outside the page content, so changing
// tab doesn't unmount it and the music carries on. It renders nothing until something is playing.
//
// On the Quiet space page the card tucks itself into the corner the same way: one player means the
// sound never restarts, and the controls are in the same place wherever the student walks to.
export function useQuietState() {
  const [state, setState] = useState(getQuietState);
  useEffect(() => subscribeQuiet(setState), []);
  return state;
}

const command = (frame, func, args = []) => frame?.contentWindow?.postMessage(
  JSON.stringify({ event: "command", func, args }),
  "https://www.youtube-nocookie.com",
);

export function QuietPlayer({ t = (key) => key }) {
  const state = useQuietState();
  const frame = useRef(null);
  const category = quietCategoryById(state.categoryId);
  const url = category ? quietEmbedUrl(state) : "";

  // The player only takes a volume once it has loaded, so it is set again on every change and
  // after each new src.
  useEffect(() => {
    if (!category) return undefined;
    const apply = () => command(frame.current, "setVolume", [state.volume]);
    const timer = window.setTimeout(apply, 900);
    apply();
    return () => window.clearTimeout(timer);
  }, [state.volume, url, category]);

  useEffect(() => {
    if (!category) return;
    command(frame.current, state.playing ? "playVideo" : "pauseVideo");
  }, [state.playing, category]);

  if (!category) return null;

  const move = (direction) => {
    // A playlist category has no list of ours to step through: ask the player to move instead.
    if (!browseQuiet(direction).handled) {
      command(frame.current, direction === "previous" ? "previousVideo" : "nextVideo");
    }
  };

  return createPortal(<aside className="quiet-player" aria-label={t("qs_playerLabel")}>
    <div className="quiet-player-video">
      <iframe
        ref={frame}
        key={url}
        title={t(category.titleKey) || category.title}
        src={url}
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-presentation"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
      />
    </div>
    <div className="quiet-player-body">
      <strong>{t(category.titleKey) || category.title}</strong>
      <div className="quiet-player-row" role="group" aria-label={t("qs_controls")}>
        <button type="button" onClick={() => move("previous")} aria-label={t("qs_previous")}><ChevronLeft size={17} /></button>
        <button type="button" onClick={() => setQuietPlaying(!state.playing)} aria-label={t(state.playing ? "qs_pause" : "qs_play")}>
          {state.playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button type="button" onClick={() => move("next")} aria-label={t("qs_next")}><ChevronRight size={17} /></button>
        <button type="button" onClick={stopQuiet} aria-label={t("qs_stop")}><Square size={14} /></button>
      </div>
      <label className="quiet-player-volume">
        <Volume2 size={16} aria-hidden="true" />
        <span className="quiet-player-volume-label">{t("qs_volume")}</span>
        <input
          type="range"
          min="0"
          max="100"
          step="5"
          value={state.volume}
          onChange={(event) => setQuietVolume(Number(event.target.value))}
        />
        <output>{state.volume}</output>
      </label>
    </div>
  </aside>, document.body);
}
