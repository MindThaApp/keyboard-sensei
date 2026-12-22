import { stopFraction } from "@keyboard-sensei/music-theory/violin";
import { markKey, uniqueMarks, type BoardMark } from "../logic/notation";
import { VIOLIN_STRINGS } from "../logic/pitch";

const W = 220;
const TOP = 34;
const LENGTH = 200;

/** The top of the fingerboard as the player sees it: G on the left, the nut at the top, a numbered dot per finger. */
export function Fingerboard({ marks, label, current }: { marks: readonly BoardMark[]; label: string; current?: BoardMark | null }) {
  const shown = uniqueMarks(marks);
  const reach = stopFraction(Math.max(7, ...shown.map((m) => m.offset)) + 1);
  const x = (s: string) => 35 + VIOLIN_STRINGS.findIndex((v) => v.name === s) * 50;
  const y = (offset: number) => (offset === 0 ? TOP - 14 : TOP + (stopFraction(offset) / reach) * LENGTH);
  const now = current ? markKey(current) : null;
  return (
    <svg className="board" viewBox={`0 0 ${W} ${TOP + LENGTH + 26}`} role="img" aria-label={`${label}: ${shown.map((m) => `${m.string}${m.finger}`).join(", ")}`}>
      <rect x={14} y={TOP} width={W - 28} height={LENGTH} className="board-wood" />
      <rect x={14} y={TOP - 3} width={W - 28} height={5} className="board-nut" />
      {VIOLIN_STRINGS.map((s, i) => (
        <g key={s.name}>
          <line x1={x(s.name)} x2={x(s.name)} y1={TOP} y2={TOP + LENGTH} className="board-string" strokeWidth={3 - i * 0.6} />
          <text x={x(s.name)} y={TOP + LENGTH + 20} textAnchor="middle" className="board-name">{s.name}</text>
        </g>
      ))}
      {shown.map((m) => (
        <g key={markKey(m)} className="board-mark" data-open={m.finger === 0} data-current={markKey(m) === now}>
          <circle cx={x(m.string)} cy={y(m.offset)} r={m.finger === 0 ? 9 : 12} />
          <text x={x(m.string)} y={y(m.offset) + 4.5} textAnchor="middle">{m.finger}</text>
        </g>
      ))}
    </svg>
  );
}
