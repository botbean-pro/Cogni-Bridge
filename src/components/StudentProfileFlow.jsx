import React, { useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, ImagePlus, Loader2, Upload } from "lucide-react";
import { readStudents } from "../constants";
import { LogoImage } from "./Brand";
import { supabase, supabaseConfigured } from "../supabaseClient";
import { saveHandwriting } from "../studentHandwriting";
import { classifyHandwritingSample } from "../handwritingAnalysis";
import "./StudentProfileFlow.css";

const readImage = (file) => new Promise((resolve, reject) => {
  const image = new Image();
  const reader = new FileReader();
  reader.onerror = reject;
  reader.onload = () => {
    image.onload = () => {
      const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    image.onerror = reject;
    image.src = reader.result;
  };
  reader.readAsDataURL(file);
});

export const StudentProfileFlow = ({ email, studentId, onBack, onComplete, onHandwriting, existingProfile, initialClass = "", handwritingPrompt = false, t }) => {
  // A new demo account already gave its name on the create-account form; don't ask for it twice.
  const [profile, setProfile] = useState(() => existingProfile || {
    name: readStudents().find((student) => student.email === email)?.name || "",
    studentClass: initialClass,
    age: "",
    section: "",
    school: "",
  });
  const [image, setImage] = useState("");
  const [imageName, setImageName] = useState("");
  const [step, setStep] = useState("form");
  const [error, setError] = useState("");
  // Set once a photo picked here has replaced the sample on file.
  const [rechecked, setRechecked] = useState(false);
  const fileRef = useRef(null);
  const analyzingRef = useRef(false);
  const alreadyChecked = Array.isArray(profile?.handwritingSigns);

  const sampleResult = (analysis, dataUrl, name) => ({
    ...profile,
    email,
    handwritingImage: dataUrl,
    handwritingImageName: name,
    handwritingType: analysis.type,
    handwritingPatternKey: analysis.patternKey,
    handwritingMeaningKey: analysis.meaningKey,
    handwritingSigns: analysis.signs || [],
    analyzedAt: new Date().toISOString(),
  });

  // Only the newest sample is kept. In Supabase saveHandwriting writes the new row and then deletes
  // the student's older photo and result, so the mentor's copy is this one; in demo mode the
  // browser record is overwritten.
  const storeSample = async (result) => {
    if (supabaseConfigured && existingProfile?.id) {
      await saveHandwriting(existingProfile.id, result.handwritingImage, result.handwritingType, result.handwritingSigns);
      return;
    }
    // A new Supabase student (no profile row in the form yet) still keeps the sample in the database.
    if (supabaseConfigured && studentId) {
      await saveHandwriting(studentId, result.handwritingImage, result.handwritingType, result.handwritingSigns);
    }
    try {
      const students = readStudents();
      const updated = students.some((student) => student.email === email)
        ? students.map((student) => student.email === email ? { ...student, ...result } : student)
        : [...students, { ...result, createdAt: new Date().toISOString() }];
      localStorage.setItem("cognibridge_students", JSON.stringify(updated));
    } catch {
      // Keep the result available in this session if browser storage is disabled.
    }
  };

  // A student who already has an account gets the check as soon as they pick a photo, so importing
  // one is all it takes to be analysed again. The account's other details save on their own.
  const checkNewSample = async (dataUrl, name) => {
    analyzingRef.current = true;
    setError("");
    setStep("loading");
    let analysis;
    try {
      analysis = await classifyHandwritingSample(dataUrl);
    } catch {
      analyzingRef.current = false;
      setError("handwritingAnalysisReadError");
      setStep("form");
      return;
    }
    const result = sampleResult(analysis, dataUrl, name);
    try {
      await storeSample(result);
    } catch {
      analyzingRef.current = false;
      setError("hw_saveFail");
      setStep("form");
      return;
    }
    analyzingRef.current = false;
    setProfile(result);
    // The rest of the app reads the new check straight away, without waiting for this page to close.
    if (onHandwriting) onHandwriting(result);
    window.setTimeout(() => {
      setRechecked(true);
      // The one-time prompt ends on the result screen; editing an account returns to the form so
      // details typed before the photo aren't lost.
      setStep(handwritingPrompt ? "result" : "form");
    }, 2200);
  };

  const chooseImage = async (event) => {
    const file = event.target.files?.[0];
    // Clearing the input lets the same photo be picked again for another check.
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("chooseHandwritingImage");
      return;
    }
    if (analyzingRef.current || step !== "form") return;
    let dataUrl;
    try {
      dataUrl = await readImage(file);
    } catch {
      setError("handwritingReadError");
      return;
    }
    setImage(dataUrl);
    setImageName(file.name);
    setError("");
    if (existingProfile) checkNewSample(dataUrl, file.name);
  };

  // Saves the edited account details: in Supabase the name is the profile's display_name and the
  // rest lives in the auth user's metadata; in demo mode it all goes to the localStorage record.
  const saveDetails = async () => {
    const details = {
      name: profile.name.trim(),
      studentClass: profile.studentClass.trim(),
      age: String(profile.age ?? "").trim(),
      section: (profile.section || "").trim(),
      school: (profile.school || "").trim(),
    };
    if (supabaseConfigured && existingProfile?.id) {
      // Name first: updateUser makes App reload the profile, which should already see the new name.
      if (details.name !== existingProfile.name) {
        const { error: nameError } = await supabase.from("profiles").update({ display_name: details.name }).eq("id", existingProfile.id);
        if (nameError) throw nameError;
      }
      const { error: metadataError } = await supabase.auth.updateUser({
        data: { full_name: details.name, student_class: details.studentClass, age: details.age, section: details.section, school: details.school },
      });
      if (metadataError) throw metadataError;
    } else {
      const students = readStudents();
      localStorage.setItem("cognibridge_students", JSON.stringify(
        students.map((student) => student.email === email ? { ...student, ...details } : student),
      ));
    }
    return details;
  };

  const submit = async (event) => {
    event.preventDefault();
    // Analysis needs a real image and only runs once per submission (double-clicks are ignored).
    if (analyzingRef.current || step !== "form") return;
    if (existingProfile) {
      // The photo is checked and stored the moment it is imported, so this only saves the details.
      // The handwriting prompt is only done once a new sample has been analysed.
      if (handwritingPrompt && !rechecked) {
        setError("chooseHandwritingImage");
        return;
      }
      analyzingRef.current = true;
      let details;
      try {
        details = await saveDetails();
      } catch {
        analyzingRef.current = false;
        setError("profileSaveFail");
        return;
      }
      analyzingRef.current = false;
      onComplete({ ...profile, ...details });
      return;
    }
    if (!image) {
      setError("chooseHandwritingImage");
      return;
    }
    analyzingRef.current = true;
    setStep("loading");
    let analysis;
    try {
      analysis = await classifyHandwritingSample(image);
    } catch {
      analyzingRef.current = false;
      setError("handwritingAnalysisReadError");
      setStep("form");
      return;
    }
    const result = sampleResult(analysis, image, imageName);
    try {
      await storeSample(result);
    } catch {
      analyzingRef.current = false;
      setError("hw_saveFail");
      setStep("form");
      return;
    }
    analyzingRef.current = false;
    setProfile(result);
    window.setTimeout(() => setStep("result"), 2200);
  };

  let uploadHint = t("hw_requiredHint");
  if (alreadyChecked) {
    uploadHint = t("hw_replaceHint");
  }
  let submitLabel = t("analyzeImage");
  if (existingProfile && !handwritingPrompt) {
    submitLabel = t("saveChanges");
  }

  if (step === "loading") {
    return (
      <main className="handwriting-loading" role="status" aria-live="polite">
        <div className="handwriting-loader"><LogoImage size={62} /><Loader2 size={104} aria-hidden="true" /></div>
        <p>{t("analyzingHandwriting")}</p>
      </main>
    );
  }

  if (step === "result") {
    return (
      <main className="profile-flow-page">
        <section className="profile-flow-card handwriting-result">
          <div className="analysis-burst" aria-hidden="true">
            <span className="burst-shape burst-triangle burst-one" />
            <span className="burst-shape burst-circle burst-two" />
            <span className="burst-shape burst-square burst-three" />
            <span className="burst-shape burst-triangle burst-four" />
            <span className="burst-shape burst-circle burst-five" />
            <span className="burst-shape burst-square burst-six" />
          </div>
          <div className="profile-result-mark"><CheckCircle2 size={26} /></div>
          <p className="eyebrow">{t("handwritingAnalysis")}</p>
          <h1>{profile.name || t("profileYourProfile")}</h1>
          <p className="handwriting-type">{t("hw_checkDone")}</p>
          {profile.handwritingImage && <img className="handwriting-preview" src={profile.handwritingImage} alt={t("hw_altUploaded")} />}
          <p className="profile-result-copy">{t("hw_checkDoneCopy")}</p>
          <button className="primary-btn" onClick={() => onComplete(profile)}>{existingProfile && !handwritingPrompt ? t("backToAccount") : t("continueToCogniBridge")}</button>
        </section>
      </main>
    );
  }

  return (
    <main className="profile-flow-page">
      <button className="profile-flow-back" onClick={onBack}><ArrowLeft size={18} /> {t(handwritingPrompt ? "skipForNow" : "back")}</button>
      <section className="profile-flow-card">
        <div className="profile-flow-icon"><ImagePlus size={24} /></div>
        <p className="eyebrow">{existingProfile ? t("studentAccount") : t("newStudentProfile")}</p>
        <h1>{handwritingPrompt ? t("handwritingPromptTitle") : existingProfile ? t("editProfile") : t("setUpLearningProfile")}</h1>
        <p className="profile-flow-copy">{handwritingPrompt ? t("hw_promptCopy") : <>{t("addSchoolDetails")} {t("emailAccount")}: <strong>{email}</strong></>}</p>
        {alreadyChecked && <>
          <div className="current-handwriting-result" aria-live="polite"><span>{t("hw_checkLabel")}</span><strong>{t("hw_checkStatusDone")}</strong>{profile.handwritingImage && <img src={profile.handwritingImage} alt={t("currentHandwritingSample")} />}{rechecked && <small className="handwriting-recheck">{t("hw_recheckDone")}</small>}</div>
        </>}
        <form className="profile-details-form" onSubmit={submit}>
          <label>{existingProfile ? t("profileName") : t("childName")}<input value={profile.name || ""} maxLength={80} onChange={(event) => setProfile({ ...profile, name: event.target.value })} autoComplete="name" required /></label>
          <div className="profile-form-row">
            <label>{t("class")}<input value={profile.studentClass || ""} onChange={(event) => setProfile({ ...profile, studentClass: event.target.value })} required /></label>
            <label>{t("age")}<input type="number" min="5" max="25" value={profile.age || ""} onChange={(event) => setProfile({ ...profile, age: event.target.value })} required={!existingProfile} /></label>
          </div>
          {/* Section is no longer asked for; a value saved earlier is kept and passed through. */}
          <label>{t("school")}<input value={profile.school || ""} onChange={(event) => setProfile({ ...profile, school: event.target.value })} required={!existingProfile} /></label>
          <input ref={fileRef} className="profile-file-input" type="file" accept="image/*" onChange={chooseImage} />
          <button type="button" className="handwriting-upload" onClick={() => fileRef.current?.click()}>
            {image ? <img src={image} alt={t("hw_altPreview")} /> : <Upload size={22} />}
            <span><strong>{image ? t("changeHandwritingImage") : t("uploadHandwriting")}</strong><small>{imageName || uploadHint}</small></span>
          </button>
          {error && <p className="profile-flow-error" role="alert">{t(error)}</p>}
          {/* Until the one-time check is done, the main button analyses the photo (and needs one). */}
          <button className="primary-btn" type="submit" disabled={existingProfile ? (handwritingPrompt && !rechecked) : !image}>{submitLabel}</button>
        </form>
      </section>
    </main>
  );
};
