"use client";

import { useEffect, useRef, useState } from "react";
import { PET_NAME, PetCharacter, type CharacterPet } from "@/components/PetCharacter";

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A pet that looks back: its eyes follow a finger or a mouse (and wander when there
 * is none), and a tap pets it, so it squints and bounces. Ported from the
 * PetCommerce card on the portfolio site.
 */
export function LivePet({ type, className = "" }: { type: CharacterPet; className?: string }) {
  const face = useRef<SVGSVGElement>(null);
  const timer = useRef(0);
  const [glad, setGlad] = useState(false);

  useEffect(() => {
    const svg = face.current;
    if (!svg || reducedMotion()) return;
    let seen = 0;
    const look = (x: number, y: number) => {
      svg.style.setProperty("--lx", x.toFixed(2));
      svg.style.setProperty("--ly", y.toFixed(2));
    };
    const follow = (e: PointerEvent) => {
      seen = performance.now();
      const box = svg.getBoundingClientRect();
      const dx = e.clientX - (box.left + box.width / 2);
      const dy = e.clientY - (box.top + box.height * 0.5);
      const far = Math.hypot(dx, dy) || 1;
      const pull = Math.min(1, far / (box.width * 0.6));
      look((dx / far) * pull, (dy / far) * pull);
    };
    const wander = window.setInterval(() => {
      if (performance.now() - seen < 2500) return;
      const spots = [[0, 0], [-0.8, -0.6], [0, -0.9], [0.8, -0.6], [0, 0.2]];
      const [x, y] = spots[Math.floor(Math.random() * spots.length)];
      look(x, y);
    }, 1500);
    window.addEventListener("pointermove", follow, { passive: true });
    window.addEventListener("pointerdown", follow, { passive: true });
    return () => {
      window.clearInterval(wander);
      window.removeEventListener("pointermove", follow);
      window.removeEventListener("pointerdown", follow);
    };
  }, [type]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const pet = () => {
    window.clearTimeout(timer.current);
    setGlad(true);
    timer.current = window.setTimeout(() => setGlad(false), 1300);
  };

  return (
    <button
      type="button"
      onClick={pet}
      aria-label={`Elus ${PET_NAME[type]}`}
      className={`pet-character pet-enter cursor-pointer [-webkit-tap-highlight-color:transparent] ${
        glad ? "is-glad" : ""
      } ${className}`}
    >
      <PetCharacter type={type} svgRef={face} className="h-full w-full" />
    </button>
  );
}
