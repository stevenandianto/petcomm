/* ─── The shoppers ───
   Hand-drawn pet characters, the same ones as the PetCommerce card on the
   portfolio site (stevenos repo, pet-art.tsx), plus a rabbit drawn to match. Every eye is a
   <g class="eye"> whose pupil follows the visitor; .glad and .tongue show while the
   pet is pleased. The motion lives in globals.css. */

import type { PetType } from "@/lib/types";

const INK = "#0b1a2c";

const Eye = ({ x, y, r = 13 }: { x: number; y: number; r?: number }) => (
  <g className="eye" style={{ transformOrigin: `${x}px ${y}px` }}>
    <circle cx={x} cy={y} r={r} fill="#fff" />
    <g className="pupil">
      <circle cx={x} cy={y} r={r * 0.62} fill={INK} />
      <circle cx={x + r * 0.22} cy={y - r * 0.24} r={r * 0.2} fill="#fff" />
    </g>
  </g>
);
/* Shown instead of the eyes while the pet is pleased. */
const Glad = ({ x, y, r = 13 }: { x: number; y: number; r?: number }) => (
  <path className="glad" d={`M${x - r} ${y + 3}q${r} ${-r * 1.5} ${r * 2} 0`} fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
);
const Eyes = ({ at, r }: { at: [number, number][]; r?: number }) => (
  <>
    {at.map(([x, y]) => <Eye key={x} x={x} y={y} r={r} />)}
    {at.map(([x, y]) => <Glad key={x} x={x} y={y} r={r} />)}
  </>
);

const ART = {
  cat: (
    <>
      <path className="tail" d="M176 170c22-10 30-34 20-52" fill="none" stroke="#ff9f3f" strokeWidth="17" strokeLinecap="round" />
      <path className="ear-l" d="M44 78L48 16q1-7 7-3l41 32z" fill="#ff9f3f" />
      <path className="ear-l" d="M56 62l3-30 23 19z" fill="#ffc9b0" />
      <path className="ear-r" d="M156 78l-4-62q-1-7-7-3l-41 32z" fill="#ff9f3f" />
      <path className="ear-r" d="M144 62l-3-30-23 19z" fill="#ffc9b0" />
      <path d="M100 34c40 0 66 28 66 66v90H34v-90c0-38 26-66 66-66z" fill="#ff9f3f" />
      <path d="M100 36v26M84 38l3 19M116 38l-3 19M34 104l20 4M35 122l19-1M166 104l-20 4M165 122l-19-1" stroke="#dc7415" strokeWidth="7" strokeLinecap="round" />
      <ellipse cx="100" cy="124" rx="31" ry="23" fill="#fff1df" />
      <Eyes at={[[70, 96], [130, 96]]} r={15} />
      <path d="M92 113h16l-8 8z" fill="#e5533c" stroke="#e5533c" strokeWidth="3" strokeLinejoin="round" />
      <path d="M100 121v5q-2 8-11 7M100 126q2 8 11 7" fill="none" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
    </>
  ),
  dog: (
    <>
      <path className="tail" d="M170 168c18-4 30-18 32-36" fill="none" stroke="#e8b06c" strokeWidth="18" strokeLinecap="round" />
      <path d="M100 26c38 0 62 26 62 64v100H38V90c0-38 24-64 62-64z" fill="#f0bd7c" />
      <path d="M130 32c22 8 32 30 32 58v18c-26 2-44-12-46-36-1-18 4-32 14-40z" fill="#8f5527" />
      <path className="ear-l" d="M54 38C30 32 14 50 14 84c0 20 8 34 20 34 15 0 22-22 28-46z" fill="#8f5527" />
      <path className="ear-r" d="M146 38c24-6 40 12 40 46 0 20-8 34-20 34-15 0-22-22-28-46z" fill="#6f3f1a" />
      <ellipse cx="100" cy="126" rx="35" ry="27" fill="#fff4e4" />
      <Eyes at={[[74, 90], [128, 90]]} r={13} />
      <ellipse cx="100" cy="112" rx="14" ry="10" fill={INK} />
      <path d="M100 122v8q-3 9-14 7M100 130q3 9 14 7" fill="none" stroke={INK} strokeWidth="3.8" strokeLinecap="round" />
      <path className="tongue" d="M91 139h18v10a9 9 0 0 1-18 0z" fill="#ff6f61" />
    </>
  ),
  rabbit: (
    <>
      <path className="ear-l" d="M66 70C52 46 50 16 60 6c12-4 22 22 24 58z" fill="#cfc3f0" />
      <path className="ear-l" d="M68 60c-8-16-9-36-4-44 6 0 13 18 14 42z" fill="#ffc9d6" />
      <path className="ear-r" d="M134 70c14-24 16-54 6-64-12-4-22 22-24 58z" fill="#cfc3f0" />
      <path className="ear-r" d="M132 60c8-16 9-36 4-44-6 0-13 18-14 42z" fill="#ffc9d6" />
      <path d="M100 50c40 0 64 26 64 62v78H36v-78c0-36 24-62 64-62z" fill="#cfc3f0" />
      <circle cx="56" cy="122" r="11" fill="#ffc9d6" opacity="0.8" />
      <circle cx="144" cy="122" r="11" fill="#ffc9d6" opacity="0.8" />
      <ellipse cx="100" cy="132" rx="28" ry="21" fill="#fff4e4" />
      <Eyes at={[[74, 104], [126, 104]]} r={14} />
      <path d="M93 120h14l-7 7z" fill="#e5537a" stroke="#e5537a" strokeWidth="3" strokeLinejoin="round" />
      <path d="M100 127v4q-2 7-10 6M100 131q2 7 10 6" fill="none" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
      <path className="tongue" d="M95 138h10v9q0 3-5 3t-5-3z" fill="#fff" stroke={INK} strokeWidth="2.4" />
    </>
  ),
  bird: (
    <>
      <path className="ear-l" d="M92 38C78 24 76 10 82 2c10 6 16 18 18 32zM106 36c-4-18 2-30 12-36 6 10 4 26-4 38z" fill="#ffd166" />
      <path d="M100 30c42 0 66 30 66 72v88H34v-88c0-42 24-72 66-72z" fill="#f04a5e" />
      <path className="wing-l" d="M38 116c-20 14-26 42-18 74h30z" fill="#c92f46" />
      <path className="wing-r" d="M162 116c20 14 26 42 18 74h-30z" fill="#c92f46" />
      <ellipse cx="66" cy="92" rx="25" ry="27" fill="#fff4e4" />
      <ellipse cx="134" cy="92" rx="25" ry="27" fill="#fff4e4" />
      <Eyes at={[[69, 90], [131, 90]]} r={13} />
      <path d="M78 104q22-26 44 0 0 34-22 40-22-6-22-40z" fill="#ffb52e" />
      <path d="M80 118q20 10 40 0" fill="none" stroke="#c97a08" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  fish: (
    <>
      <path d="M40 46h120c26 24 36 50 32 86-3 26-14 44-28 58H36c-14-14-25-32-28-58-4-36 6-62 32-86z" fill="#e8f6ff" opacity="0.5" />
      <path d="M12 96q22-10 44 0t44 0 44 0 44 0c8 40-4 72-24 94H36C16 168 4 136 12 96z" fill="#57b8ff" />
      <g className="swim">
        <path className="tail" d="M100 78c-10-18-4-28 0-32 4 4 10 14 0 32z" fill="#ffb52e" />
        <path className="wing-l" d="M54 128c-20-10-30-2-32 14 12 8 24 6 34-2z" fill="#ffb52e" />
        <path className="wing-r" d="M146 128c20-10 30-2 32 14-12 8-24 6-34-2z" fill="#ffb52e" />
        <ellipse cx="100" cy="126" rx="51" ry="46" fill="#ff7a3c" />
        <path d="M100 80c-12 14-12 24 0 32 12-8 12-18 0-32z" fill="#fff" />
        <Eyes at={[[74, 118], [126, 118]]} r={16} />
        <ellipse className="tongue" cx="100" cy="146" rx="9" ry="8" fill={INK} />
      </g>
      <g className="bubbles" fill="none" stroke="#fff" strokeWidth="4">
        <circle cx="42" cy="118" r="6" />
        <circle cx="164" cy="108" r="8" />
      </g>
      <path d="M36 46h128" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
    </>
  ),
};


export type CharacterPet = keyof typeof ART;

/** The wall colour behind each pet, picked to keep its face readable. */
export const PET_WALL: Record<CharacterPet, string> = {
  cat: "#4457f2",
  dog: "#13896b",
  rabbit: "#e76f51",
  bird: "#7a4be0",
  fish: "#0b5c86",
};

/** Each pet's name, so the page can talk about Mochi rather than "the cat". */
export const PET_NAME: Record<CharacterPet, string> = {
  cat: "Mochi",
  dog: "Bruno",
  rabbit: "Coco",
  bird: "Kiwi",
  fish: "Bubbles",
};

export const hasCharacter = (type: PetType): type is CharacterPet => type in ART;

/**
 * One pet's drawing. The full view is 200 by 190; `crop` frames the head and
 * shoulders for small round buttons.
 */
export function PetCharacter({
  type,
  crop = false,
  className,
  svgRef,
}: {
  type: CharacterPet;
  crop?: boolean;
  className?: string;
  svgRef?: React.Ref<SVGSVGElement>;
}) {
  return (
    <svg
      ref={svgRef}
      viewBox={crop ? "4 4 192 160" : "0 0 200 190"}
      className={className}
      aria-hidden="true"
      style={{ overflow: crop ? "hidden" : "visible" }}
    >
      {ART[type]}
    </svg>
  );
}
