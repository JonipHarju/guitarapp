import { useState } from 'react';
import { NOTE_NAMES_SHARP, displayName, midiToSpn } from './theory/notes';
import { SCALE_TYPES, notesInScale, type ScaleType } from './theory/scales';
import { CHORD_TYPES, notesInChord, type ChordType } from './theory/chords';
import { DEFAULT_FRET_COUNT, positionsForNotes, standardTuning } from './theory/fretboard';
import { hasPositions, scalePositions } from './theory/positions';
import { Fretboard } from './components/Fretboard';

const ROOTS = [...NOTE_NAMES_SHARP];
const STRING_COUNTS = [6, 7, 8];

/** Selectable open-string notes (C1–E5) for the per-string tuning dropdowns. */
const NOTE_OPTIONS = Array.from({ length: 76 - 24 + 1 }, (_, i) => 24 + i).map((midi) => ({
  midi,
  label: midiToSpn(midi),
}));

/** "naturalMinor" -> "natural minor", "minor7b5" -> "minor 7 b5" */
function label(name: string): string {
  return name
    .replace(/([A-Z])/g, ' $1')
    .replace(/(\d)/g, ' $1')
    .toLowerCase()
    .trim();
}

function App() {
  const [root, setRoot] = useState('A');
  const [kind, setKind] = useState<'scale' | 'chord'>('scale');
  const [scale, setScale] = useState<ScaleType>('major');
  const [chord, setChord] = useState<ChordType>('major');
  const [box, setBox] = useState<number | null>(null); // null = all positions
  const [openStrings, setOpenStrings] = useState<number[]>(() => standardTuning(6).openStrings);

  const tuning = { name: 'Custom', openStrings };
  const stringCount = openStrings.length;
  // Any tuning change can shift how many positions exist, so clear the selection.
  const updateTuning = (next: number[]) => {
    setOpenStrings(next);
    setBox(null);
  };

  const notes = kind === 'scale' ? notesInScale(root, scale) : notesInChord(root, chord);
  const selectedType = kind === 'scale' ? scale : chord;

  // Scales get the position selector; everything else shows the whole
  // scale/chord across the neck. The selected box may be out of range after a
  // tuning change (position counts differ), so look it up defensively.
  const hasBoxes = kind === 'scale' && hasPositions(scale);
  const boxes = hasBoxes ? scalePositions(root, scale, tuning) : [];
  const selectedBox = hasBoxes && box !== null ? boxes[box - 1] : undefined;
  const fretPositions = selectedBox
    ? selectedBox.positions
    : positionsForNotes(notes, tuning, DEFAULT_FRET_COUNT);

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100 px-6 py-10">
      <div className="mx-auto max-w-5xl">
        <h1 className="text-3xl font-semibold tracking-tight">Fretboard</h1>
        <p className="mt-1 text-neutral-400">Pick a root and a scale or chord to see its notes.</p>

        <section className="mt-8">
          <h2 className="text-sm font-medium uppercase tracking-wide text-neutral-500">Root</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {ROOTS.map((r) => (
              <button
                key={r}
                onClick={() => setRoot(r)}
                className={`min-w-11 rounded-md px-3 py-2 text-sm font-medium transition ${
                  r === root
                    ? 'bg-emerald-500 text-neutral-950'
                    : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </section>

        <section className="mt-6">
          <div className="inline-flex rounded-md bg-neutral-800 p-1">
            {(['scale', 'chord'] as const).map((k) => (
              <button
                key={k}
                onClick={() => setKind(k)}
                className={`rounded px-4 py-1.5 text-sm font-medium capitalize transition ${
                  k === kind ? 'bg-emerald-500 text-neutral-950' : 'text-neutral-300 hover:text-white'
                }`}
              >
                {k}
              </button>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {kind === 'scale'
              ? SCALE_TYPES.map((s) => (
                  <button
                    key={s}
                    onClick={() => setScale(s)}
                    className={`rounded-md px-3 py-2 text-sm font-medium transition ${
                      s === scale
                        ? 'bg-emerald-500 text-neutral-950'
                        : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                    }`}
                  >
                    {label(s)}
                  </button>
                ))
              : CHORD_TYPES.map((c) => (
                  <button
                    key={c}
                    onClick={() => setChord(c)}
                    className={`rounded-md px-3 py-2 text-sm font-medium transition ${
                      c === chord
                        ? 'bg-emerald-500 text-neutral-950'
                        : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                    }`}
                  >
                    {label(c)}
                  </button>
                ))}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="text-sm font-medium uppercase tracking-wide text-neutral-500">
            {root} {label(selectedType)}
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {notes.map((note, i) => (
              <span
                key={i}
                className={`flex flex-col items-center rounded-lg px-4 py-3 ${
                  note.isRoot ? 'bg-emerald-500/20 ring-1 ring-emerald-500' : 'bg-neutral-800'
                }`}
              >
                <span className="text-xl font-semibold">{displayName(note)}</span>
                <span className="mt-1 text-xs text-neutral-400">{note.label}</span>
              </span>
            ))}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="text-sm font-medium uppercase tracking-wide text-neutral-500">Fretboard</h2>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs uppercase tracking-wide text-neutral-500">Strings</span>
            {STRING_COUNTS.map((n) => (
              <button
                key={n}
                onClick={() => updateTuning(standardTuning(n).openStrings)}
                className={`min-w-9 rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  n === stringCount
                    ? 'bg-emerald-500 text-neutral-950'
                    : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                }`}
              >
                {n}
              </button>
            ))}
            <button
              onClick={() => updateTuning(standardTuning(stringCount).openStrings)}
              className="ml-2 rounded-md bg-neutral-800 px-3 py-1.5 text-sm font-medium text-neutral-200 hover:bg-neutral-700"
            >
              Reset tuning
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs uppercase tracking-wide text-neutral-500">Tuning (low → high)</span>
            {openStrings.map((midi, s) => (
              <select
                key={s}
                value={midi}
                onChange={(e) => updateTuning(openStrings.map((m, i) => (i === s ? Number(e.target.value) : m)))}
                className="rounded-md bg-neutral-800 px-2 py-1.5 text-sm font-medium text-neutral-100 hover:bg-neutral-700"
              >
                {NOTE_OPTIONS.map((o) => (
                  <option key={o.midi} value={o.midi}>
                    {o.label}
                  </option>
                ))}
              </select>
            ))}
          </div>

          {hasBoxes && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs uppercase tracking-wide text-neutral-500">Position</span>
              <button
                onClick={() => setBox(null)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  box === null
                    ? 'bg-emerald-500 text-neutral-950'
                    : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                }`}
              >
                All
              </button>
              {boxes.map((b) => (
                <button
                  key={b.index}
                  onClick={() => setBox(b.index)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                    box === b.index
                      ? 'bg-emerald-500 text-neutral-950'
                      : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                  }`}
                >
                  {b.name}
                </button>
              ))}
            </div>
          )}

          <div className="mt-3 overflow-x-auto">
            <Fretboard positions={fretPositions} tuning={tuning} />
          </div>
        </section>
      </div>
    </main>
  );
}

export default App;
