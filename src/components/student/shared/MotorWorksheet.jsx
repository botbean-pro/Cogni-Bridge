import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Printer } from "lucide-react";
import "./MotorWorksheet.css";

// Printable fine-motor worksheets: each session has its own sheet, printed from the session page
// before class and done during it. The sheets are drawn as SVG so they print crisply at any size.
// Nothing here is marked or stored.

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
// Add a sheet here (with its ws_*Title / ws_*Note strings) and sessions spread over it automatically.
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

// A session always gets the same sheet, and neighbouring sessions usually get different ones.
export const worksheetForSession = (sessionId) => {
  let hash = 0;
  for (const character of String(sessionId ?? "")) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return worksheets[hash % worksheets.length];
};

// The button above a session's Register button. Printing renders just this session's sheet into
// a print-only layer on <body> (MotorWorksheet.css hides everything else on paper), then removes it.
export function PrintWorksheetButton({ session, sessionTitle, sessionWhen, t = (key) => key }) {
  const sheet = worksheetForSession(session?.id);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (!printing) return undefined;
    document.body.classList.add("printing-worksheet");
    const finish = () => setPrinting(false);
    window.addEventListener("afterprint", finish);
    // Let the sheet render before the print dialog takes a snapshot of the page.
    const timer = window.setTimeout(() => window.print(), 60);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", finish);
      document.body.classList.remove("printing-worksheet");
    };
  }, [printing]);

  return <div className="worksheet-print-action">
    <button type="button" className="secondary-btn worksheet-print-button" onClick={() => setPrinting(true)} disabled={printing}>
      <Printer size={16} /> {t("ws_printForClass")}
    </button>
    <small>{t("ws_printHint", { sheet: t(sheet.titleKey) })}</small>
    {printing && createPortal(<div className="worksheet-print-layer">
      <p className="worksheet-print-session">{sessionTitle}{sessionWhen ? ` · ${sessionWhen}` : ""}</p>
      <h1>{t(sheet.titleKey)}</h1>
      <p>{t(sheet.noteKey)}</p>
      {sheet.render()}
      <p className="worksheet-print-foot">{t("ws_fiveMinutes")}</p>
      <p className="worksheet-print-foot">{t("ws_note")}</p>
    </div>, document.body)}
  </div>;
}
