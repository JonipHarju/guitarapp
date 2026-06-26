import {
  STANDARD_TUNING,
  type MappedPosition,
  type Tuning,
} from "../theory/fretboard";
import type { Barre } from "../theory/voicings";
import { displayName } from "../theory/notes";

interface FretboardProps {
  /** Positions to highlight across the neck (already mapped from notes). */
  positions?: MappedPosition[];
  tuning?: Tuning;
  fretCount?: number;
  /** String indices to mark muted (×) at the nut — for chord-voicing diagrams. */
  mutedStrings?: number[];
  /** Index barres to draw under the note marks — for chord-voicing diagrams. */
  barres?: Barre[];
  /** Called with a position's pitch (MIDI) when its note mark is clicked. */
  onPlayNote?: (midi: number) => void;
}

// Geometry (SVG user units). The board is drawn at a fixed natural size and
// scaled responsively via the viewBox.
const NUT_WIDTH = 8;
const FRET_SPACING = 38;
const STRING_SPACING = 28;
const OPEN_COL_WIDTH = 30; // space left of the nut for open-string notes
const PAD_X = 16;
const PAD_TOP = 24;
const PAD_BOTTOM = 40;
const INLAY_RADIUS = 5;
const NOTE_RADIUS = 11;

const SINGLE_DOT_FRETS = [3, 5, 7, 9, 15, 17, 19, 21];
const DOUBLE_DOT_FRETS = [12, 24];
const NUMBERED_FRETS = [...SINGLE_DOT_FRETS, ...DOUBLE_DOT_FRETS];

/**
 * SVG fretboard: nut on the left, frets running left→right, low E on the bottom
 * (tab orientation). Pass `notes` to highlight a scale/chord across the neck.
 */
export function Fretboard({
  positions = [],
  tuning = STANDARD_TUNING,
  fretCount = 24,
  mutedStrings = [],
  barres = [],
  onPlayNote,
}: FretboardProps) {
  const stringCount = tuning.openStrings.length;

  const nutX = PAD_X + OPEN_COL_WIDTH;
  const boardRight = nutX + fretCount * FRET_SPACING;
  const topY = PAD_TOP;
  const bottomY = topY + (stringCount - 1) * STRING_SPACING;
  const midY = (topY + bottomY) / 2;
  const width = boardRight + PAD_X;
  const height = bottomY + PAD_BOTTOM;

  // Visual rows run top→bottom; low E (string index 0) sits on the bottom row.
  const rowOf = (stringIndex: number) => stringCount - 1 - stringIndex;
  const rowY = (row: number) => topY + row * STRING_SPACING;
  const fretWireX = (fret: number) => nutX + fret * FRET_SPACING;
  const fretCenterX = (fret: number) => nutX + (fret - 0.5) * FRET_SPACING;
  // Open notes sit in the column left of the nut; fretted notes in the fret space.
  const noteX = (fret: number) =>
    fret === 0 ? PAD_X + OPEN_COL_WIDTH / 2 : fretCenterX(fret);
  // Lower (thicker) strings get a heavier line.
  const stringWidth = (stringIndex: number) =>
    1 + (stringCount - 1 - stringIndex) * 0.4;

  const frets = Array.from({ length: fretCount }, (_, i) => i + 1);
  const rows = Array.from({ length: stringCount }, (_, row) => row);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      // Keep a min-width on small screens (the parent scrolls) so frets stay
      // readable; at the desktop breakpoint drop it so the whole board scales
      // to fit the column — no scrolling.
      className="w-full min-w-[860px] lg:min-w-0"
      role="img"
      aria-label={`Guitar fretboard, ${tuning.name}, ${fretCount} frets`}
    >
      <defs>
        {/* Fingerboard grain: darker in the middle, lifting at the edges.
            Colors come from the theme tokens (see index.css). */}
        <linearGradient id="fb-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: "var(--color-board-top)" }} />
          <stop offset="50%" style={{ stopColor: "var(--color-board-mid)" }} />
          <stop offset="100%" style={{ stopColor: "var(--color-board-bottom)" }} />
        </linearGradient>
        {/* Mother-of-pearl inlay. */}
        <radialGradient id="fb-pearl" cx="38%" cy="32%" r="75%">
          <stop offset="0%" style={{ stopColor: "var(--color-inlay-light)" }} />
          <stop offset="60%" style={{ stopColor: "var(--color-inlay-mid)" }} />
          <stop offset="100%" style={{ stopColor: "var(--color-inlay-dark)" }} />
        </radialGradient>
      </defs>

      {/* Fingerboard */}
      <rect
        x={nutX}
        y={topY - 12}
        width={boardRight - nutX}
        height={bottomY - topY + 24}
        rx={5}
        fill="url(#fb-wood)"
        className="stroke-line"
        strokeWidth={1}
      />

      {/* Inlay markers (under strings/frets) */}
      {SINGLE_DOT_FRETS.filter((f) => f <= fretCount).map((f) => (
        <circle
          key={`inlay-${f}`}
          cx={fretCenterX(f)}
          cy={midY}
          r={INLAY_RADIUS}
          fill="url(#fb-pearl)"
        />
      ))}
      {DOUBLE_DOT_FRETS.filter((f) => f <= fretCount).map((f) => (
        <g key={`inlay2-${f}`} fill="url(#fb-pearl)">
          <circle
            cx={fretCenterX(f)}
            cy={midY - STRING_SPACING}
            r={INLAY_RADIUS}
          />
          <circle
            cx={fretCenterX(f)}
            cy={midY + STRING_SPACING}
            r={INLAY_RADIUS}
          />
        </g>
      ))}

      {/* Fret wires */}
      {frets.map((f) => (
        <line
          key={`fret-${f}`}
          x1={fretWireX(f)}
          x2={fretWireX(f)}
          y1={topY}
          y2={bottomY}
          className="stroke-line"
          strokeWidth={2}
        />
      ))}

      {/* Nut */}
      <line
        x1={nutX}
        x2={nutX}
        y1={topY}
        y2={bottomY}
        className="stroke-nut"
        strokeWidth={NUT_WIDTH}
        strokeLinecap="round"
      />

      {/* Strings (row 0 = highest string at top, low E on the bottom) */}
      {rows.map((row) => {
        const stringIndex = stringCount - 1 - row;
        return (
          <line
            key={`string-${stringIndex}`}
            x1={nutX}
            x2={boardRight}
            y1={rowY(row)}
            y2={rowY(row)}
            className="stroke-string/70"
            strokeWidth={stringWidth(stringIndex)}
          />
        );
      })}

      {/* Fret numbers */}
      {NUMBERED_FRETS.filter((f) => f <= fretCount).map((f) => (
        <text
          key={`num-${f}`}
          x={fretCenterX(f)}
          y={bottomY + 24}
          textAnchor="middle"
          className="fill-fg-subtle font-mono text-[11px]"
        >
          {f}
        </text>
      ))}

      {/* Barres (a finger laid across strings at one fret), under the note marks */}
      {barres.map((barre) => {
        const rowA = rowOf(barre.fromString);
        const rowB = rowOf(barre.toString);
        return (
          <line
            key={`barre-${barre.fret}-${barre.fromString}`}
            x1={noteX(barre.fret)}
            x2={noteX(barre.fret)}
            y1={rowY(Math.min(rowA, rowB))}
            y2={rowY(Math.max(rowA, rowB))}
            strokeWidth={NOTE_RADIUS * 1.9}
            strokeLinecap="round"
            className="stroke-nut/25"
          />
        );
      })}

      {/* Muted-string markers (chord diagrams), left of the nut */}
      {mutedStrings.map((stringIndex) => (
        <text
          key={`mute-${stringIndex}`}
          x={PAD_X + OPEN_COL_WIDTH / 2}
          y={rowY(rowOf(stringIndex))}
          textAnchor="middle"
          dominantBaseline="central"
          className="fill-fg-subtle font-mono text-[14px] font-bold"
        >
          ×
        </text>
      ))}

      {/* Highlighted notes — root in the accent color with a crisp ring, rest neutral */}
      {positions.map((pos) => {
        const cx = noteX(pos.fret);
        const cy = rowY(rowOf(pos.stringIndex));
        const isRoot = pos.note.isRoot;
        return (
          <g
            key={`note-${pos.stringIndex}-${pos.fret}`}
            onClick={onPlayNote ? () => onPlayNote(pos.midi) : undefined}
            className={onPlayNote ? "cursor-pointer" : undefined}
          >
            {isRoot && (
              <circle
                cx={cx}
                cy={cy}
                r={NOTE_RADIUS + 2.5}
                className="fill-none stroke-accent-strong"
                strokeWidth={1.5}
              />
            )}
            <circle
              cx={cx}
              cy={cy}
              r={NOTE_RADIUS}
              className={isRoot ? "fill-accent" : "fill-note"}
            />
            <text
              x={cx}
              y={cy}
              textAnchor="middle"
              dominantBaseline="central"
              className={`font-mono text-[11px] font-bold ${
                isRoot ? "fill-on-accent" : "fill-note-label"
              }`}
            >
              {displayName(pos.note)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
