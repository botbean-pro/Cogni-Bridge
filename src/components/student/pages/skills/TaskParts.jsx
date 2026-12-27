import React from "react";

// `example` is something to try with the child before starting; `children` go below the Start button.
export const TaskIntro = ({ title, help, example, onStart, children, t }) => (
  <div className="sk-task sk-task-intro">
    <h2>{title}</h2>
    <p>{help}</p>
    {example}
    <button type="button" className="primary-btn" onClick={onStart}>{t("sk_begin")}</button>
    {children}
  </div>
);

export const TaskProgress = ({ done, total, t }) => (
  <p className="sk-progress"><progress value={done - 1} max={total} aria-hidden="true" /> <span>{t("sk_progress", { done, total })}</span></p>
);
