import React, { useMemo, useRef, useState } from "react";
import { Camera, Volume2 } from "lucide-react";
import { readDictationPhoto } from "../../../../handwritingAnalysis";
import { dictationWords, markDictation } from "../../../../skillsCheck";
import { languageLabelKeys, languageTags } from "../../../../skillsCheckContent";
import { classNames } from "../../../../constants";
import { speak } from "../../flow/readAloud";

const choices = [[true, "sk_right"], [false, "sk_wrong"]];

// The adult reads the words out, the child writes them on paper, and a photo of the page is read by two AIs (see
// api/spelling.js). Words the AIs agree on are filled in, the adult settles the rest and can change any of them.
// Without a photo, or if it can't be read, the adult marks every word.
export function DictationTask({ language, form, classNumber, onDone, t }) {
  const words = useMemo(() => dictationWords(language, form, classNumber), [language, form, classNumber]);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  // Set once marking starts: `rows` has one entry per word, with `right` null until it's settled.
  const [marking, setMarking] = useState(null);
  const fileRef = useRef(null);
  const lang = languageTags[language];

  const mark = ({ photo = "", readings = [], neat = null, notice = "" } = {}) => setMarking({
    photo,
    neat,
    notice,
    rows: markDictation(words, readings).map(({ word, read, mark: found }) => ({ word, read, settled: found !== "check", right: found === "check" ? null : found === "right" })),
  });
  const readPhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setReading(true);
    const url = URL.createObjectURL(file);
    try {
      const { signedOut, ...page } = await readDictationPhoto(url, { language, count: words.length });
      mark({ ...page, notice: page.readings.length ? "" : signedOut ? "sk_photoSignIn" : "sk_photoFailed" });
    } catch (photoError) {
      console.error("Skills check: no writing found in the photo", photoError);
      setError("sk_photoNone");
    } finally {
      URL.revokeObjectURL(url);
      setReading(false);
    }
  };

  if (marking) {
    const choose = (index, right) => setMarking({ ...marking, rows: marking.rows.map((row, position) => (position === index ? { ...row, right } : row)) });
    const finish = (event) => {
      event.preventDefault();
      onDone({ words: marking.rows.map(({ word, read, right }) => ({ word, read, right })), neat: marking.neat });
    };
    return (
      <form className="sk-task" onSubmit={finish}>
        <h2>{t("sk_dictation")}</h2>
        {marking.notice && <p className="sk-error" role="alert">{t(marking.notice)}</p>}
        <p>{t("sk_markHelp")}</p>
        <div className={classNames("sk-marking", marking.photo && "has-photo")}>
          {marking.photo && <img src={marking.photo} alt={t("sk_photoAlt")} />}
          <ol>
            {marking.rows.map(({ word, read, settled, right }, index) => (
              <li key={word} className={classNames(right === null && read && "is-open")}>
                <p>
                  <strong lang={lang}>{word}</strong>
                  {read && !(settled && right) && <span>{t("sk_appRead")} <b lang={lang}>{read}</b></span>}
                  {right === null && read && <em>{t("sk_pleaseCheck")}</em>}
                </p>
                <div role="radiogroup" aria-label={word}>
                  {choices.map(([value, labelKey]) => (
                    <label key={labelKey}><input type="radio" name={`word-${index}`} required checked={right === value} onChange={() => choose(index, value)} /> <span>{t(labelKey)}</span></label>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        </div>
        <button type="submit" className="primary-btn">{t("continue")}</button>
      </form>
    );
  }
  return (
    <div className="sk-task">
      <h2>{t("sk_dictation")}</h2>
      <p>{t("sk_dictationHelp", { language: t(languageLabelKeys[language]), count: words.length })}</p>
      <ol className="sk-dictation" lang={lang}>
        {words.map((word) => (
          <li key={word}>
            <strong>{word}</strong>
            <button type="button" className="secondary-btn" aria-label={t("sk_hear", { sound: word })} onClick={() => speak(word, { language })}><Volume2 size={18} /></button>
          </li>
        ))}
      </ol>
      {reading
        ? <p role="status">{t("sk_photoReading")}</p>
        : (
          <div className="sk-actions">
            <input ref={fileRef} type="file" accept="image/*" onChange={readPhoto} hidden />
            <button type="button" className="primary-btn" onClick={() => fileRef.current?.click()}><Camera size={18} /> {t("sk_photo")}</button>
            <button type="button" className="secondary-btn" onClick={() => mark()}>{t("sk_markMyself")}</button>
          </div>
        )}
      {error && <p className="sk-error" role="alert">{t(error)}</p>}
      <small className="sk-small">{t("sk_photoNote")}</small>
    </div>
  );
}
