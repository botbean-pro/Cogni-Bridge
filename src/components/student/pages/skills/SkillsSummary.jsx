import React from "react";
import { CircleCheck, Clock3, MessageCircle } from "lucide-react";
import { summarize } from "../../../../skillsCheck";
import { languageLabelKeys } from "../../../../skillsCheckContent";
import { formatLocalizedDate } from "../../../../constants";

const levelIcons = { clear: CircleCheck, recheck: Clock3, refer: MessageCircle };
const percent = (value) => `${Math.round(value * 100)}%`;

export function SkillsSummary({ check, t }) {
  const { scores, areas } = summarize(check);
  const text = ({ key, values }) => t(key, values?.language ? { language: t(languageLabelKeys[values.language]) } : values);
  const keyOf = (item) => item.key + (item.values?.language || "");
  const list = (heading, notes = []) => notes.length > 0 && <><h4>{t(heading)}</h4><ul>{notes.map((item) => <li key={keyOf(item)}>{text(item)}</li>)}</ul></>;
  const languages = [...new Set(scores.flatMap((score) => Object.keys(score.languages)))];
  const rows = [
    ...languages.flatMap((language) => [
      ["sk_words", (item) => percent(item.accuracy)],
      ["sk_read", (item) => t("sk_wpm", { count: item.wpm })],
      ["sk_spelling", (item) => item.spelling && t("sk_progress", { done: item.spelling.right, total: item.spelling.total })],
    ].map(([key, show]) => [`${t(key)} (${t(languageLabelKeys[language])})`, (score) => score.languages[language] && show(score.languages[language])])),
    [t("sk_sounds"), (score) => score.sounds && percent(score.sounds.accuracy)],
    [t("sk_naming"), (score) => score.naming && t("sk_perMinute", { count: score.naming.perMinute })],
    [t("sk_compare"), (score) => score.compare && percent(score.compare.accuracy)],
    [t("sk_sums"), (score) => score.compare && t("sk_perMinute", { count: score.sums })],
  ].filter(([, show]) => scores.some(show));
  return (
    <>
      <h2>{t("sk_summary")}</h2>
      <div className="sk-areas">
        {areas.map(({ area, level, why, holds, notes, mistakes = [], neat }) => {
          const Icon = levelIcons[level];
          return (
            <section key={area} className={`sk-area is-${level}`}>
              <h3>{t(`sk_a_${area}`)}</h3>
              <p className="sk-level"><Icon size={18} aria-hidden="true" /> {t(`sk_l_${level}`)}</p>
              {list("sk_why", why)}
              {list("sk_unsure", holds)}
              {mistakes.length > 0 && <><h4>{t("sk_mistakes")}</h4><p>{mistakes.map(({ word, read }) => (read && read !== word ? `${word} (${read})` : word)).join(", ")}</p></>}
              {list("sk_neat", neat)}
              {notes.map((item) => <p key={keyOf(item)}>{text(item)}</p>)}
              {(area === "attention" || area === "social") && <p>{t("sk_adultsOnly")}</p>}
              {level === "refer" && <p><strong>{t("sk_next")}</strong></p>}
            </section>
          );
        })}
      </div>
      <p>{t("sk_notMedical")}</p>
      <details className="sk-scores">
        <summary>{t("sk_scores")}</summary>
        <div className="sk-scores-scroll">
          <table>
            <thead><tr><td />{scores.map((score, index) => <th key={score.at} scope="col">{t("sk_checkN", { n: index + 1 })}<small>{formatLocalizedDate(score.at, { day: "numeric", month: "short" })}</small></th>)}</tr></thead>
            <tbody>{rows.map(([label, show]) => <tr key={label}><th scope="row">{label}</th>{scores.map((score) => <td key={score.at}>{show(score) || "–"}</td>)}</tr>)}</tbody>
          </table>
        </div>
        <p>{t("sk_limits")}</p>
      </details>
    </>
  );
}
