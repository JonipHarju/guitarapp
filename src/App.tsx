import { useRef, useState } from 'react';
import { OscillatorPlayer, type NotePlayer } from './audio';
import { NOTE_NAMES_SHARP, displayName, midiToSpn, type AnnotatedNote } from './theory/notes';
import { SCALE_TYPES, notesInScale, type ScaleType } from './theory/scales';
import { CHORD_TYPES, notesInChord, type ChordType } from './theory/chords';
import { DEFAULT_FRET_COUNT, positionsForNotes, standardTuning } from './theory/fretboard';
import { hasPositions, scalePositions } from './theory/positions';
import { chordVoicings } from './theory/voicings';
import { Fretboard } from './components/Fretboard';

const ROOTS = [...NOTE_NAMES_SHARP];
const STRING_COUNTS = [6, 7, 8];
const INVERSION_LABELS = ['root position', '1st inversion', '2nd inversion', '3rd inversion'];

/** Selectable open-string notes (C1–E5) for the per-string tuning dropdowns. */
const NOTE_OPTIONS = Array.from({ length: 76 - 24 + 1 }, (_, i) => 24 + i).map((midi) => ({
  midi,
  label: midiToSpn(midi),
}));

const NOTE_GAP_MS = 380; // spacing between notes when arpeggiating a scale
const STRUM_GAP_MS = 25; // tiny per-note offset so a chord feels like a downstroke

/**
 * Ascending MIDI pitches for a note group — one note per degree, root first,
 * each subsequent pitch the next one *up*. The group repeats at the octave, so
 * we stop after one pass (the octave-up root is never replayed). Used for both
 * scales and chords (an arpeggio).
 */
function noteSequence(notes: AnnotatedNote[]): number[] {
  if (notes.length === 0) return [];
  let prev = 48 + notes[0].pitchClass; // anchor the root in C3..B3
  const seq = [prev];
  for (const note of notes.slice(1)) {
    let midi = note.pitchClass;
    while (midi <= prev) midi += 12; // lift to the next occurrence above the last
    seq.push(midi);
    prev = midi;
  }
  return seq;
}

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
  const [voicing, setVoicing] = useState<number | null>(null); // null = all chord notes
  const [voicingMode, setVoicingMode] = useState<'common' | 'all'>('common');
  const [includeInversions, setIncludeInversions] = useState(false);
  const [openStrings, setOpenStrings] = useState<number[]>(() => standardTuning(6).openStrings);

  // One player for the app's lifetime; its AudioContext lazily inits on first click.
  const playerRef = useRef<NotePlayer | null>(null);
  const playNote = (midi: number) => {
    playerRef.current ??= new OscillatorPlayer();
    playerRef.current.play(midi);
  };
  const playSequence = () => {
    // Scales arpeggiate (one note at a time); chords strum (a quick downstroke).
    const gap = kind === 'chord' ? STRUM_GAP_MS : NOTE_GAP_MS;
    noteSequence(notes).forEach((midi, i) => setTimeout(() => playNote(midi), i * gap));
  };

  const tuning = { name: 'Custom', openStrings };
  const stringCount = openStrings.length;
  // Any of these can shift how many positions/voicings exist, so clear the
  // selections to avoid pointing at a stale index.
  const updateTuning = (next: number[]) => {
    setOpenStrings(next);
    setBox(null);
    setVoicing(null);
  };
  const selectRoot = (r: string) => {
    setRoot(r);
    setVoicing(null);
  };
  const selectKind = (k: 'scale' | 'chord') => {
    setKind(k);
    setVoicing(null);
  };
  const selectChord = (c: ChordType) => {
    setChord(c);
    setVoicing(null);
  };

  const notes = kind === 'scale' ? notesInScale(root, scale) : notesInChord(root, chord);
  const selectedType = kind === 'scale' ? scale : chord;

  // Scales get the position selector; chords get the voicing stepper. With no
  // selection both show the whole scale/chord across the neck. Indices are
  // looked up defensively — counts differ after a root/chord/tuning change.
  const hasBoxes = kind === 'scale' && hasPositions(scale);
  const boxes = hasBoxes ? scalePositions(root, scale, tuning) : [];
  const selectedBox = hasBoxes && box !== null ? boxes[box - 1] : undefined;

  const voicings =
    kind === 'chord'
      ? chordVoicings(root, chord, tuning, DEFAULT_FRET_COUNT, {
          common: voicingMode === 'common',
          includeInversions,
        })
      : [];
  const selectedVoicing = voicing !== null ? voicings[voicing] : undefined;

  const fretPositions =
    selectedBox?.positions ??
    selectedVoicing?.positions ??
    positionsForNotes(notes, tuning, DEFAULT_FRET_COUNT);
  // Mark the unused strings (×) and draw the barre only for a single voicing.
  const mutedStrings = selectedVoicing
    ? Array.from({ length: stringCount }, (_, s) => s).filter(
        (s) => !selectedVoicing.positions.some((p) => p.stringIndex === s),
      )
    : [];
  const barres = selectedVoicing?.barre ? [selectedVoicing.barre] : [];

  // Mode/inversion changes shift the voicing count, so reset the selection.
  const selectVoicingMode = (mode: 'common' | 'all') => {
    setVoicingMode(mode);
    setVoicing(null);
  };
  const toggleInversions = () => {
    setIncludeInversions((on) => !on);
    setVoicing(null);
  };

  // Step through voicings; from "All notes" (null), ◀/▶ enter at the ends.
  const stepVoicing = (dir: 1 | -1) => {
    if (voicings.length === 0) return;
    setVoicing((v) => {
      const cur = v === null ? (dir > 0 ? -1 : 0) : v;
      return (((cur + dir) % voicings.length) + voicings.length) % voicings.length;
    });
  };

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
                onClick={() => selectRoot(r)}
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
                onClick={() => selectKind(k)}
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
                    onClick={() => selectChord(c)}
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
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-medium uppercase tracking-wide text-neutral-500">
              {root} {label(selectedType)}
            </h2>
            <button
              onClick={playSequence}
              className="rounded-md bg-neutral-800 px-3 py-1 text-sm font-medium text-neutral-200 transition hover:bg-neutral-700"
            >
              ▶ Play {kind}
            </button>
          </div>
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

          {kind === 'chord' && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs uppercase tracking-wide text-neutral-500">Shape</span>
              <button
                onClick={() => setVoicing(null)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  voicing === null
                    ? 'bg-emerald-500 text-neutral-950'
                    : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                }`}
              >
                All notes
              </button>
              <button
                onClick={() => stepVoicing(-1)}
                disabled={voicings.length === 0}
                className="rounded-md bg-neutral-800 px-3 py-1.5 text-sm font-medium text-neutral-200 transition hover:bg-neutral-700 disabled:opacity-40"
                aria-label="Previous voicing"
              >
                ◀
              </button>
              <span className="min-w-20 text-center text-sm tabular-nums text-neutral-300">
                {voicing === null ? `${voicings.length} shapes` : `${voicing + 1} / ${voicings.length}`}
              </span>
              <button
                onClick={() => stepVoicing(1)}
                disabled={voicings.length === 0}
                className="rounded-md bg-neutral-800 px-3 py-1.5 text-sm font-medium text-neutral-200 transition hover:bg-neutral-700 disabled:opacity-40"
                aria-label="Next voicing"
              >
                ▶
              </button>
              {selectedVoicing && (
                <span className="ml-1 text-sm text-neutral-400">
                  fret {selectedVoicing.baseFret} · {selectedVoicing.fingers}-finger
                  {selectedVoicing.barre ? ' barre' : ''} · {INVERSION_LABELS[selectedVoicing.inversion]}
                </span>
              )}

              <span className="ml-auto inline-flex rounded-md bg-neutral-800 p-1">
                {(['common', 'all'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => selectVoicingMode(m)}
                    className={`rounded px-3 py-1 text-sm font-medium capitalize transition ${
                      m === voicingMode
                        ? 'bg-emerald-500 text-neutral-950'
                        : 'text-neutral-300 hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </span>
              <label className="flex cursor-pointer items-center gap-1.5 text-sm text-neutral-300">
                <input
                  type="checkbox"
                  checked={includeInversions}
                  onChange={toggleInversions}
                  className="accent-emerald-500"
                />
                inversions
              </label>
            </div>
          )}

          <div className="mt-3 overflow-x-auto">
            <Fretboard
              positions={fretPositions}
              tuning={tuning}
              mutedStrings={mutedStrings}
              barres={barres}
              onPlayNote={playNote}
            />
          </div>
        </section>
      </div>
    </main>
  );
}

export default App;
