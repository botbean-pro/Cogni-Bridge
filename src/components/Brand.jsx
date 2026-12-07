import React, { useState } from "react";
import { Sparkles } from "lucide-react";
import logoWithoutText from "../assets/logo-mark.png";

export function Card() {
  return (
    <div className="brand-stat-card">
      <div className="brand-stat-outer">
        <div className="brand-stat-dot" />
        <div className="brand-stat-panel">
          <div className="brand-stat-ray" />
          <span className="brand-stat-logo-badge">
            <img className="brand-stat-logo" src={logoWithoutText} alt="CogniBridge" />
          </span>
          <div className="brand-stat-line brand-stat-topl" />
          <div className="brand-stat-line brand-stat-leftl" />
          <div className="brand-stat-line brand-stat-bottoml" />
          <div className="brand-stat-line brand-stat-rightl" />
        </div>
      </div>
    </div>
  );
}

export function LogoImage({ size = 28 }) {
  const [hasLogo, setHasLogo] = useState(true);
  return hasLogo
    ? <img src={logoWithoutText} alt="" width={size} height={size} onError={() => setHasLogo(false)} />
    : <Sparkles size={size} aria-hidden="true" />;
}
// The loading logo: cut corner to corner into four triangles that fly in from the top, left, right
// and bottom. The whole logo fades in over them at the end, so no seam shows where they meet.
const introPieces = ["top", "left", "right", "bottom"];

export function AnimatedLogo() {
  return (
    <div className="intro-mark" aria-hidden="true">
      {introPieces.map((side) => (
        <span key={side} className={`intro-piece intro-${side}`}>
          <img src={logoWithoutText} alt="" width={140} height={140} />
        </span>
      ))}
      <span className="intro-piece intro-whole">
        <img src={logoWithoutText} alt="" width={140} height={140} />
      </span>
    </div>
  );
}
