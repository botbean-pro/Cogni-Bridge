import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Printer } from "lucide-react";
import { studentTabPaths } from "../../../routes";
import "./MotorWorksheetsPage.css";

// Printable fine-motor worksheets, for the five minutes before or after a session.
//
// The sheets are drawn as SVG so they print crisply at any size, and the one the handwriting check
// suggests is listed first: compact writing gets spacing work, open writing gets size control, and
// everything else gets the general pencil-control sheets. Nothing here is marked or stored.

const guideLine = (y, width) => <g key={y}>
  <line x1="30" y1={y} x2={width - 30} y2={y} stroke="#9fb3b1" strokeWidth="1" />
  <line x1="30" y1={y - 18} x2={width - 30} y2={y - 18} stroke="#cfdbd9" strokeWidth="1" strokeDasharray="5 5" />
  <line x1="30" y1={y - 36} x2={width - 30} y2={y - 36} stroke="#9fb3b1" strokeWidth="1" />
</g>;

const Sheet = ({ children, width = 720, height = 300 }) => <svg
  className="worksheet-sheet"
  viewBox={`0 0 ${width} ${height}`}
  role="img"
  aria-hidden="true"
>{children}</svg>;

// Each worksheet: an id, which handwriting type it helps most, and the drawing itself.
const worksheets = [
  {
    id: "waves",
    titleKey: "ws_wavesTitle",
    noteKey: "ws_wavesNote",
    helps: "any",
    render: () => <Sheet>
      {[90, 180, 270].map((y) => <g key={y}>
        <line x1="30" y1={y} x2="690" y2={y} stroke="#cfdbd9" strokeWidth="1" />
        <path
          d={`M30 ${y} ${Array.from({ length: 11 }, (_, i) => `q 15 -30 30 0 q 15 30 30 0`).join(" ")}`}
          fill="none"
          stroke="#8fc6bb"
          strokeWidth="2"
          strokeDasharray="6 7"
        />
      </g>)}
    </Sheet>,
  },
  {
    id: "loops",
    titleKey: "ws_loopsTitle",
    noteKey: "ws_loopsNote",
    helps: "any",
    render: () => <Sheet>
      {[100, 200, 290].map((y) => <g key={y}>
        <line x1="30" y1={y} x2="690" y2={y} stroke="#cfdbd9" strokeWidth="1" />
        {Array.from({ length: 11 }, (_, i) => <ellipse
          key={i}
          cx={60 + i * 60}
          cy={y - 22}
          rx="20"
          ry="30"
          fill="none"
          stroke="#8fc6bb"
          strokeWidth="2"
          strokeDasharray="6 7"
        />)}
      </g>)}
    </Sheet>,
  },
  {
    id: "spacing",
    titleKey: "ws_spacingTitle",
    noteKey: "ws_spacingNote",
    helps: "Compact spacing",
    render: () => <Sheet>
      {[90, 180, 270].map((y) => <g key={y}>
        <line x1="30" y1={y} x2="690" y2={y} stroke="#9fb3b1" strokeWidth="1" />
        {/* A box for the word, then a shaded box for the gap, so the gap is something to fill. */}
        {Array.from({ length: 5 }, (_, i) => <g key={i}>
          <rect x={40 + i * 130} y={y - 40} width="86" height="40" fill="none" stroke="#cfdbd9" strokeWidth="1" />
          <rect x={126 + i * 130} y={y - 40} width="26" height="40" fill="#eef5f3" stroke="#dce7e5" strokeWidth="1" />
        </g>)}
      </g>)}
    </Sheet>,
  },
  {
    id: "size",
    titleKey: "ws_sizeTitle",
    noteKey: "ws_sizeNote",
    helps: "Open spacing",
    render: () => <Sheet>
      {[96, 192, 288].map((y) => guideLine(y, 720))}
    </Sheet>,
  },
  {
    id: "maze",
    titleKey: "ws_mazeTitle",
    noteKey: "ws_mazeNote",
    helps: "any",
    render: () => <Sheet>
      {[0, 1, 2].map((row) => {
        const y = 70 + row * 90;
        const gap = 26 - row * 7;
        return <g key={row}>
          <path d={`M40 ${y - gap} C 200 ${y - gap - 50}, 360 ${y - gap + 50}, 680 ${y - gap}`} fill="none" stroke="#8fc6bb" strokeWidth="2" />
          <path d={`M40 ${y + gap} C 200 ${y + gap - 50}, 360 ${y + gap + 50}, 680 ${y + gap}`} fill="none" stroke="#8fc6bb" strokeWidth="2" />
        </g>;
      })}
    </Sheet>,
  },
  {
    id: "dots",
    titleKey: "ws_dotsTitle",
    noteKey: "ws_dotsNote",
    helps: "any",
    render: () => <Sheet>
      {[0, 1].map((row) => Array.from({ length: 4 }, (_, column) => {
        const cx = 110 + column * 165;
        const cy = 85 + row * 140;
        const points = Array.from({ length: 6 }, (_, i) => {
          const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
          return [cx + Math.cos(angle) * 52, cy + Math.sin(angle) * 52];
        });
        return <g key={`${row}-${column}`}>
          {points.map(([x, y], i) => <g key={i}>
            <circle cx={x} cy={y} r="4" fill="#4e7f78" />
            <text x={x + 9} y={y + 4} fontSize="12" fill="#4e7f78">{i + 1}</text>
          </g>)}
        </g>;
      }))}
    </Sheet>,
  },
];

export function MotorWorksheetsPage({ handwritingType = "", t = (key) => key }) {
  // The stored spacing reading ("Open spacing" / "Balanced spacing" / "Compact spacing"), which
  // App already has on the student profile.
  const spacing = handwritingType || "";
  const [only, setOnly] = useState("");
  const navigate = useNavigate();

  // The sheet matching the handwriting check first, then the rest.
  const ordered = [...worksheets].sort((left, right) =>
    Number(right.helps === spacing) - Number(left.helps === spacing));
  const shown = only ? ordered.filter((sheet) => sheet.id === only) : ordered;

  // There's no rail tab for this page (it opens from a session), so it leads back the way it came.
  const goBack = () => (window.history.length > 1 ? navigate(-1) : navigate(studentTabPaths.sessions));

  // `content` gives the page the same padding as every other student page.
  return <section className="content"><div className="worksheets-page">
    <button type="button" className="back-link worksheets-back" onClick={goBack}><ArrowLeft size={17} /> {t("backToSessions")}</button>
    <div className="worksheets-head">
      <div>
        <p className="eyebrow">{t("ws_eyebrow")}</p>
        <h1>{t("ws_title")}</h1>
        <p>{t("ws_intro")}</p>
        {spacing
          ? <p className="worksheets-suggested">{t("ws_suggested", { spacing })}</p>
          : <p className="worksheets-suggested">{t("ws_noCheck")}</p>}
      </div>
      <button type="button" className="primary-btn worksheets-print" onClick={() => window.print()}>
        <Printer size={17} /> {t("ws_print")}
      </button>
    </div>

    <div className="worksheets-filters" role="group" aria-label={t("ws_choose")}>
      <button type="button" className={only ? "" : "active"} aria-pressed={!only} onClick={() => setOnly("")}>{t("ws_all")}</button>
      {ordered.map((sheet) => <button
        key={sheet.id}
        type="button"
        className={only === sheet.id ? "active" : ""}
        aria-pressed={only === sheet.id}
        onClick={() => setOnly(sheet.id)}
      >{t(sheet.titleKey)}</button>)}
    </div>

    {shown.map((sheet) => <section className="worksheet-card" key={sheet.id}>
      <header>
        <h2>{t(sheet.titleKey)}{sheet.helps === spacing && <span className="worksheet-tag">{t("ws_forYou")}</span>}</h2>
        <p>{t(sheet.noteKey)}</p>
      </header>
      {sheet.render()}
      <p className="worksheet-foot">{t("ws_fiveMinutes")}</p>
    </section>)}

    <p className="worksheets-note">{t("ws_note")}</p>
  </div></section>;
}
