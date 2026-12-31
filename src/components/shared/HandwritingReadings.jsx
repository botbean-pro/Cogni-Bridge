import React from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import "./HandwritingReadings.css";

// What the graphology book says about each look (api/graphology.js), for the student's results and the mentor's report.
// `arrows` marks the ones that point to more or less of the trait they are listed under. The book comes in English and
// Hindi; the other languages show the English.
export function HandwritingReadings({ list, arrows = false, language, t }) {
  const hindi = language === "Hindi";
  return (
    <ul className="pe-readings">
      {list.map((finding) => {
        const { feature, look, meaning } = hindi ? finding.hi : finding;
        const Arrow = finding.points === "up" ? ArrowUp : ArrowDown;
        return (
          <li key={finding.id}>
            {arrows && finding.points && <Arrow size={18} role="img" aria-label={t(finding.points === "up" ? "pe_handUp" : "pe_handDown")} />}
            <div>
              <p lang={hindi ? "hi" : "en"}>{meaning}</p>
              <p><small><span lang={hindi ? "hi" : "en"}>{feature}: {look}</span> · <span className="pe-page-number">{t("pe_page", { n: finding.page })}</span></small></p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// Where those readings come from, and whether the author has gone through them.
export const HandwritingSource = ({ writing, t }) => (
  <p className="pe-source"><small>{t("pe_source", { title: writing.title, author: writing.author })} {!writing.reviewed && t("pe_unchecked")}</small></p>
);
