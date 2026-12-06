import React, { useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Music2, Pause, Play, Volume2, Youtube } from "lucide-react";
import {
  browseQuiet,
  playQuietCategory,
  quietCategories,
  setQuietPlaying,
  setQuietVolume,
  stopQuiet,
} from "../quietSpace";
import { useQuietState } from "./student/QuietPlayer";
import { speakQuietInstructions } from "./student/pages/quietCornerVoice";
import { stopSpeaking } from "./student/flow/readAloud";
import "./RelaxationRoom.css";

// The Quiet space. The sound itself is played by QuietPlayer, which App mounts outside the page,
// so walking to another tab doesn't stop the music. This page chooses what plays, and offers the
// same browse / volume controls for every category.
export function RelaxationRoom({ onBack, t = (key) => key }) {
  const quiet = useQuietState();
  const [spoken, setSpoken] = useState(false);

  const explainPurpose = () => {
    stopSpeaking();
    setSpoken(true);
    // What the space is for, then how to use it — the same words the page shows.
    speakQuietInstructions(
      [t("quietSpaceTitle"), t("qs_purposeSpoken"), t("quietSpaceCopy")].join(". "),
      (document.documentElement.lang || "en-IN").toLowerCase(),
    );
  };

  return <div className="relax-room">
    <div className="relax-room-glow relax-room-glow-one" aria-hidden="true" /><div className="relax-room-glow relax-room-glow-two" aria-hidden="true" />
    <header className="relax-room-header"><button type="button" className="relax-back" onClick={onBack}><ArrowLeft size={17} />{t("backToPortal")}</button></header>
    <section className="relax-room-intro">
      <div className="relax-room-orb" aria-hidden="true"><span>☼</span></div>
      <h1>{t("quietSpaceTitle")}</h1>
      <p>{t("qs_purpose")}</p>
      <p>{t("quietSpaceCopy")}</p>
      <button type="button" className="relax-speak" onClick={explainPurpose}>
        <Volume2 size={17} /> {t(spoken ? "qs_hearAgain" : "qs_hearPurpose")}
      </button>
      <p className="relax-keeps-playing">{t("qs_keepsPlaying")}</p>
    </section>

    <section className="relax-sound-grid" aria-label={t("soundscapes")}>
      {quietCategories.map((category) => {
        const isOpen = quiet.categoryId === category.id;
        const Icon = category.playlist ? Youtube : Music2;
        return <article className={`relax-sound-card${isOpen ? " is-playing" : ""}`} key={category.id}>
          <span className="relax-sound-icon"><Icon size={23} /></span>
          <h2>{t(category.titleKey) || category.title}</h2>
          <p>{t(category.detailKey) || category.detail}</p>
          <button type="button" aria-pressed={isOpen} onClick={() => (isOpen ? stopQuiet() : playQuietCategory(category.id))}>
            {isOpen ? t("qs_stop") : t("qs_playThis")}
          </button>
          {/* Browse works for every category: our own list of videos, or the channel's playlist. */}
          <div className="relax-browse" role="group" aria-label={t("qs_browseIn", { name: t(category.titleKey) || category.title })}>
            <button type="button" onClick={() => { if (!isOpen) playQuietCategory(category.id); browseQuiet("previous"); }}>
              <ChevronLeft size={16} /> {t("qs_previous")}
            </button>
            <button type="button" onClick={() => { if (!isOpen) playQuietCategory(category.id); browseQuiet("next"); }}>
              {t("qs_next")} <ChevronRight size={16} />
            </button>
          </div>
        </article>;
      })}
    </section>

    <section className="relax-controls-card" aria-label={t("qs_controls")}>
      <div className="relax-controls">
        <button type="button" disabled={!quiet.categoryId} onClick={() => setQuietPlaying(!quiet.playing)}>
          {quiet.playing ? <Pause size={17} /> : <Play size={17} />}
          {t(quiet.playing ? "qs_pause" : "qs_play")}
        </button>
        <label>
          <Volume2 size={17} aria-hidden="true" /> {t("qs_volume")}
          <input
            type="range"
            min="0"
            max="100"
            step="5"
            value={quiet.volume}
            onChange={(event) => setQuietVolume(Number(event.target.value))}
          />
          <output>{quiet.volume}</output>
        </label>
      </div>
      <p>{quiet.categoryId ? t("qs_nowPlaying", { name: t(quietCategories.find((item) => item.id === quiet.categoryId).titleKey) }) : t("qs_nothingPlaying")}</p>
    </section>

    <p className="relax-kind-note">{t("quietSpaceNote")}</p>
  </div>;
}
