import React, { useState } from "react";
import { adultItems } from "../../../../skillsCheckContent";

const places = [["school", "sk_school"], ["home", "sk_home"]];
const choices = [[0, "sk_no"], [1, "sk_sometimes"], [2, "sk_often"]];

// Nothing is picked in advance and every row is required, so a skipped question can't pass as "No". A teacher always
// answers for school; if no parent is there, home is left out and the summary says so.
export function AdultQuestions({ numbers, onDone, t }) {
  const [answers, setAnswers] = useState({ home: {}, school: {} });
  const [parentHere, setParentHere] = useState(true);
  const items = Object.entries(adultItems).filter(([area]) => area !== "maths" || numbers).flatMap(([, list]) => list);
  const asked = places.filter(([place]) => place === "school" || parentHere);
  return (
    <form className="sk-task sk-adults" onSubmit={(event) => { event.preventDefault(); onDone(Object.fromEntries(asked.map(([place]) => [place, answers[place]]))); }}>
      <h2>{t("sk_adults")}</h2>
      <p>{t("sk_adultsHelp")}</p>
      <label className="sk-check"><input type="checkbox" checked={parentHere} onChange={() => setParentHere(!parentHere)} /> <span>{t("sk_parentHere")}</span></label>
      {items.map((item) => (
        <fieldset key={item}>
          <legend>{t(item)}</legend>
          {asked.map(([place, placeKey]) => (
            <div className="sk-answer-row" key={place} role="radiogroup" aria-label={`${t(item)}: ${t(placeKey)}`}>
              <span>{t(placeKey)}</span>
              {choices.map(([value, labelKey]) => (
                <label key={value}>
                  <input type="radio" name={`${item}-${place}`} required checked={answers[place][item] === value} onChange={() => setAnswers((current) => ({ ...current, [place]: { ...current[place], [item]: value } }))} />
                  <span>{t(labelKey)}</span>
                </label>
              ))}
            </div>
          ))}
        </fieldset>
      ))}
      <button type="submit" className="primary-btn">{t("continue")}</button>
    </form>
  );
}
