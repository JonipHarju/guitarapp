import { useRef, useState } from "react";
import { OscillatorPlayer, type NotePlayer } from "./audio";
import {
    NOTE_NAMES_SHARP,
    displayName,
    midiToSpn,
    type AnnotatedNote,
} from "./theory/notes";
import { notesInScale, type ScaleType } from "./theory/scales";
import { notesInChord, type ChordType } from "./theory/chords";
import {
    DEFAULT_FRET_COUNT,
    positionsForNotes,
    standardTuning,
} from "./theory/fretboard";
import { hasPositions, scalePositions } from "./theory/positions";
import { chordVoicings } from "./theory/voicings";
import { useUrlState, type Kind } from "./state/urlState";
import { Fretboard } from "./components/Fretboard";

const ROOTS = [...NOTE_NAMES_SHARP];
const NATURAL_ROOTS = new Set(["C", "D", "E", "F", "G", "A", "B"]);
const STRING_COUNTS = [6, 7, 8];
const INVERSION_LABELS = [
    "root position",
    "1st inversion",
    "2nd inversion",
    "3rd inversion",
];

// The scale/chord menus are grouped by musical family so the picker reads as a
// short labelled list instead of a wall of equal buttons.
const SCALE_GROUPS: { label: string; types: ScaleType[] }[] = [
    { label: "Common", types: ["major", "naturalMinor"] },
    {
        label: "Modes",
        types: ["dorian", "phrygian", "lydian", "mixolydian", "locrian"],
    },
    { label: "Minor", types: ["harmonicMinor", "melodicMinor"] },
    {
        label: "Pentatonic & blues",
        types: ["majorPentatonic", "minorPentatonic", "blues"],
    },
];
const CHORD_GROUPS: { label: string; types: ChordType[] }[] = [
    { label: "Triads", types: ["major", "minor", "diminished", "augmented"] },
    { label: "Suspended", types: ["sus2", "sus4"] },
    {
        label: "Sevenths",
        types: ["major7", "minor7", "dominant7", "diminished7", "minor7b5"],
    },
    { label: "Sixths", types: ["major6", "minor6"] },
];

/** Selectable open-string notes (C1–E5) for the per-string tuning dropdowns. */
const NOTE_OPTIONS = Array.from({ length: 76 - 24 + 1 }, (_, i) => 24 + i).map(
    (midi) => ({
        midi,
        label: midiToSpn(midi),
    }),
);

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
        .replace(/([A-Z])/g, " $1")
        .replace(/(\d)/g, " $1")
        .toLowerCase()
        .trim();
}

// ── Shared control styles ────────────────────────────────────────────────────
// A chip is the small all-purpose pick button; accent when active.
const chip = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-sm font-medium transition focus-visible:outline-2 ${
        active
            ? "bg-accent text-on-accent"
            : "bg-surface-raised text-fg-muted hover:bg-surface-hover hover:text-fg"
    }`;

// A segmented control reads as one connected switch (mode, common/all).
const segItem = (active: boolean) =>
    `rounded px-3.5 py-1.5 text-sm font-medium capitalize transition ${
        active ? "bg-accent text-on-accent" : "text-fg-muted hover:text-fg"
    }`;

function App() {
    const [selection, setSelection] = useUrlState();
    const { root, kind, scale, chord } = selection;
    const [box, setBox] = useState<number | null>(null); // null = all positions
    const [voicing, setVoicing] = useState<number | null>(null); // null = all chord notes
    const [voicingMode, setVoicingMode] = useState<"common" | "all">("common");
    const [includeInversions, setIncludeInversions] = useState(false);
    const [openStrings, setOpenStrings] = useState<number[]>(
        () => standardTuning(6).openStrings,
    );
    const [setupOpen, setSetupOpen] = useState(false);

    // One player for the app's lifetime; its AudioContext lazily inits on first click.
    const playerRef = useRef<NotePlayer | null>(null);
    const playNote = (midi: number) => {
        playerRef.current ??= new OscillatorPlayer();
        playerRef.current.play(midi);
    };

    // Any of these can shift how many positions/voicings exist, so clear every
    // stepper selection to avoid pointing at a stale index.
    const resetSteppers = () => {
        setBox(null);
        setVoicing(null);
    };
    const updateTuning = (next: number[]) => {
        setOpenStrings(next);
        resetSteppers();
    };
    const selectRoot = (r: string) => {
        setSelection({ ...selection, root: r });
        resetSteppers();
    };
    const selectKind = (k: Kind) => {
        setSelection({ ...selection, kind: k });
        resetSteppers();
    };
    const selectScale = (s: ScaleType) => {
        setSelection({ ...selection, scale: s });
        resetSteppers();
    };
    const selectChord = (c: ChordType) => {
        setSelection({ ...selection, chord: c });
        resetSteppers();
    };

    const tuning = { name: "Custom", openStrings };
    const stringCount = openStrings.length;
    const isStandardTuning =
        openStrings.length === standardTuning(stringCount).openStrings.length &&
        openStrings.every(
            (m, i) => m === standardTuning(stringCount).openStrings[i],
        );

    const notes =
        kind === "scale"
            ? notesInScale(root, scale)
            : notesInChord(root, chord);
    const selectedType = kind === "scale" ? scale : chord;

    // Scales get the position selector; chords get the voicing stepper. With no
    // selection both show the whole scale/chord across the neck. Indices are
    // looked up defensively — counts differ after a root/chord/tuning change.
    const hasBoxes = kind === "scale" && hasPositions(scale);
    const boxes = hasBoxes ? scalePositions(root, scale, tuning) : [];
    const selectedBox = hasBoxes && box !== null ? boxes[box - 1] : undefined;

    const voicings =
        kind === "chord"
            ? chordVoicings(root, chord, tuning, DEFAULT_FRET_COUNT, {
                  common: voicingMode === "common",
                  includeInversions,
              })
            : [];
    const selectedVoicing = voicing !== null ? voicings[voicing] : undefined;

    const playSequence = () => {
        // Scales arpeggiate (one note at a time); chords strum (a quick downstroke).
        const gap = kind === "chord" ? STRUM_GAP_MS : NOTE_GAP_MS;
        noteSequence(notes).forEach((midi, i) =>
            setTimeout(() => playNote(midi), i * gap),
        );
    };

    const fretPositions =
        selectedBox?.positions ??
        selectedVoicing?.positions ??
        positionsForNotes(notes, tuning, DEFAULT_FRET_COUNT);
    // Mark the unused strings (×) and draw the barre only for a single voicing.
    const mutedStrings = selectedVoicing
        ? Array.from({ length: stringCount }, (_, s) => s).filter(
              (s) =>
                  !selectedVoicing.positions.some((p) => p.stringIndex === s),
          )
        : [];
    const barres = selectedVoicing?.barre ? [selectedVoicing.barre] : [];

    // Mode/inversion changes shift the voicing count, so reset the selection.
    const selectVoicingMode = (mode: "common" | "all") => {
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
            return (
                (((cur + dir) % voicings.length) + voicings.length) %
                voicings.length
            );
        });
    };

    const groups = kind === "scale" ? SCALE_GROUPS : CHORD_GROUPS;

    return (
        <div className="relative min-h-screen bg-page text-fg">
            {/* Accent stage-light wash from the top — the single ambient flourish.
          Derived from the accent token, so it follows any retheme. */}
            <div
                aria-hidden
                className="pointer-events-none fixed inset-x-0 top-0 h-[460px] bg-[radial-gradient(58%_100%_at_50%_0%,color-mix(in_oklab,var(--color-accent)_13%,transparent),transparent_72%)]"
            />

            <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
                {/* ── Top bar: wordmark · mode · setup ──────────────────────────── */}
                <header className="flex flex-wrap items-center gap-4 border-b border-border py-5">
                    <div className="flex items-center gap-3">
                        <span className="grid size-8 place-items-center rounded-md bg-accent/15 text-accent">
                            <span className="size-2.5 rounded-full bg-accent" />
                        </span>
                        <span className="font-display text-xl font-bold tracking-tight">
                            Guitar app thingy
                        </span>
                    </div>

                    <div
                        aria-label="Show scales or chords"
                        className="ml-auto inline-flex rounded-lg bg-surface-soft p-1 ring-1 ring-border"
                    >
                        {(["scale", "chord"] as Kind[]).map((k) => (
                            <button
                                key={k}
                                aria-pressed={k === kind}
                                onClick={() => selectKind(k)}
                                className={segItem(k === kind)}
                            >
                                {k === "scale" ? "Scales" : "Chords"}
                            </button>
                        ))}
                    </div>

                    <button
                        onClick={() => setSetupOpen((o) => !o)}
                        aria-expanded={setupOpen}
                        className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium text-fg-muted ring-1 ring-border transition hover:bg-surface-soft hover:text-fg"
                    >
                        <span aria-hidden>⛭</span>
                        Setup
                    </button>
                </header>

                {/* ── Setup disclosure: tuning + string count (advanced) ─────────── */}
                {setupOpen && (
                    <div className="mt-4 rounded-xl border border-border bg-surface/70 p-5">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="mr-2 font-mono text-xs uppercase tracking-widest text-fg-subtle">
                                Strings
                            </span>
                            {STRING_COUNTS.map((n) => (
                                <button
                                    key={n}
                                    onClick={() =>
                                        updateTuning(
                                            standardTuning(n).openStrings,
                                        )
                                    }
                                    aria-pressed={n === stringCount}
                                    className={chip(n === stringCount)}
                                >
                                    {n}
                                </button>
                            ))}
                            <button
                                onClick={() =>
                                    updateTuning(
                                        standardTuning(stringCount).openStrings,
                                    )
                                }
                                disabled={isStandardTuning}
                                className="ml-2 rounded-md px-3 py-1.5 text-sm font-medium text-fg-muted ring-1 ring-border transition hover:bg-surface-raised hover:text-fg disabled:opacity-35 disabled:hover:bg-transparent"
                            >
                                Reset to standard
                            </button>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-2">
                            <span className="mr-2 font-mono text-xs uppercase tracking-widest text-fg-subtle">
                                Tuning · low → high
                            </span>
                            {openStrings.map((midi, s) => (
                                <select
                                    key={s}
                                    value={midi}
                                    onChange={(e) =>
                                        updateTuning(
                                            openStrings.map((m, i) =>
                                                i === s
                                                    ? Number(e.target.value)
                                                    : m,
                                            ),
                                        )
                                    }
                                    className="rounded-md bg-surface-raised px-2 py-1.5 font-mono text-sm text-fg transition hover:bg-surface-hover"
                                >
                                    {NOTE_OPTIONS.map((o) => (
                                        <option key={o.midi} value={o.midi}>
                                            {o.label}
                                        </option>
                                    ))}
                                </select>
                            ))}
                        </div>
                    </div>
                )}

                {/* ── Main grid: control rail + fretboard stage ──────────────────── */}
                <div className="grid gap-8 py-8 lg:grid-cols-[270px_1fr]">
                    {/* Control rail */}
                    <aside className="flex flex-col gap-7">
                        <section>
                            <h2 className="font-mono text-xs uppercase tracking-widest text-fg-subtle">
                                Root
                            </h2>
                            <div className="mt-3 flex flex-wrap gap-1.5">
                                {ROOTS.map((r) => {
                                    const active = r === root;
                                    const natural = NATURAL_ROOTS.has(r);
                                    return (
                                        <button
                                            key={r}
                                            onClick={() => selectRoot(r)}
                                            aria-pressed={active}
                                            className={`min-w-9 flex-1 rounded-md py-2 text-center text-sm font-semibold transition ${
                                                active
                                                    ? "bg-accent text-on-accent"
                                                    : natural
                                                      ? "bg-surface-raised text-fg hover:bg-surface-hover"
                                                      : "bg-surface-soft text-fg-subtle hover:bg-surface-raised hover:text-fg-muted"
                                            }`}
                                        >
                                            {r}
                                        </button>
                                    );
                                })}
                            </div>
                        </section>

                        <section>
                            <h2 className="font-mono text-xs uppercase tracking-widest text-fg-subtle">
                                {kind === "scale" ? "Scale" : "Chord"}
                            </h2>
                            <div className="mt-3 flex flex-col gap-4">
                                {groups.map((group) => (
                                    <div key={group.label}>
                                        <h3 className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-fg-subtle/70">
                                            {group.label}
                                        </h3>
                                        <div className="flex flex-col gap-1">
                                            {group.types.map((t) => {
                                                const active =
                                                    t === selectedType;
                                                return (
                                                    <button
                                                        key={t}
                                                        onClick={() =>
                                                            kind === "scale"
                                                                ? selectScale(
                                                                      t as ScaleType,
                                                                  )
                                                                : selectChord(
                                                                      t as ChordType,
                                                                  )
                                                        }
                                                        aria-pressed={active}
                                                        className={`flex items-center rounded-md border-l-2 px-3 py-1.5 text-left text-sm font-medium capitalize transition ${
                                                            active
                                                                ? "border-accent bg-accent/12 text-fg"
                                                                : "border-transparent text-fg-muted hover:bg-surface-soft hover:text-fg"
                                                        }`}
                                                    >
                                                        {label(t)}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </aside>

                    {/* Fretboard stage */}
                    <main className="min-w-0">
                        {/* Selection title + degree ribbon + play */}
                        <div className="flex flex-wrap items-end justify-between gap-4">
                            <div>
                                <p className="font-mono text-xs uppercase tracking-widest text-fg-subtle">
                                    {kind === "scale" ? "Scale" : "Chord"}
                                </p>
                                <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                                    <span className="text-accent">{root}</span>{" "}
                                    {label(selectedType)}
                                </h1>
                            </div>
                            <button
                                onClick={playSequence}
                                className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent transition hover:bg-accent-strong"
                            >
                                <span aria-hidden>▶</span>
                                {kind === "chord" ? "Strum" : "Play"}
                            </button>
                        </div>

                        <div className="mt-4 flex flex-wrap gap-2">
                            {notes.map((note, i) => (
                                <div
                                    key={i}
                                    className={`flex min-w-13 flex-col items-center rounded-lg px-3.5 py-2 ${
                                        note.isRoot
                                            ? "bg-accent/15 ring-1 ring-accent/50"
                                            : "bg-surface-soft ring-1 ring-border"
                                    }`}
                                >
                                    <span className="font-mono text-lg font-bold text-fg">
                                        {displayName(note)}
                                    </span>
                                    <span
                                        className={`mt-0.5 font-mono text-[11px] ${
                                            note.isRoot
                                                ? "text-accent"
                                                : "text-fg-subtle"
                                        }`}
                                    >
                                        {note.label}
                                    </span>
                                </div>
                            ))}
                        </div>

                        {/* The board */}
                        <div className="mt-6 overflow-x-auto rounded-xl border border-border bg-surface/60 p-4 shadow-xl shadow-black/15">
                            <Fretboard
                                positions={fretPositions}
                                tuning={tuning}
                                mutedStrings={mutedStrings}
                                barres={barres}
                                onPlayNote={playNote}
                            />
                        </div>

                        {/* Contextual controls: positions (scales) or voicings (chords) */}
                        {hasBoxes && (
                            <div className="mt-5 flex flex-wrap items-center gap-2">
                                <span className="mr-1 font-mono text-xs uppercase tracking-widest text-fg-subtle">
                                    Positions
                                </span>
                                <button
                                    onClick={() => setBox(null)}
                                    aria-pressed={box === null}
                                    className={chip(box === null)}
                                >
                                    All
                                </button>
                                {boxes.map((b) => (
                                    <button
                                        key={b.index}
                                        onClick={() => setBox(b.index)}
                                        aria-pressed={box === b.index}
                                        className={chip(box === b.index)}
                                    >
                                        {b.name}
                                    </button>
                                ))}
                            </div>
                        )}

                        {kind === "chord" && (
                            <div className="mt-5 space-y-3">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="mr-1 font-mono text-xs uppercase tracking-widest text-fg-subtle">
                                        Voicings
                                    </span>
                                    <button
                                        onClick={() => setVoicing(null)}
                                        aria-pressed={voicing === null}
                                        className={chip(voicing === null)}
                                    >
                                        All notes
                                    </button>
                                    <button
                                        onClick={() => stepVoicing(-1)}
                                        disabled={voicings.length === 0}
                                        className={`${chip(false)} disabled:opacity-35`}
                                        aria-label="Previous voicing"
                                    >
                                        ◀
                                    </button>
                                    <span className="min-w-20 text-center font-mono text-sm tabular-nums text-fg-muted">
                                        {voicing === null
                                            ? `${voicings.length} shapes`
                                            : `${voicing + 1} / ${voicings.length}`}
                                    </span>
                                    <button
                                        onClick={() => stepVoicing(1)}
                                        disabled={voicings.length === 0}
                                        className={`${chip(false)} disabled:opacity-35`}
                                        aria-label="Next voicing"
                                    >
                                        ▶
                                    </button>

                                    <span className="ml-auto inline-flex rounded-lg bg-surface-soft p-1 ring-1 ring-border">
                                        {(["common", "all"] as const).map(
                                            (m) => (
                                                <button
                                                    key={m}
                                                    onClick={() =>
                                                        selectVoicingMode(m)
                                                    }
                                                    aria-pressed={
                                                        m === voicingMode
                                                    }
                                                    className={segItem(
                                                        m === voicingMode,
                                                    )}
                                                >
                                                    {m}
                                                </button>
                                            ),
                                        )}
                                    </span>
                                    <label className="flex cursor-pointer items-center gap-1.5 text-sm text-fg-muted">
                                        <input
                                            type="checkbox"
                                            checked={includeInversions}
                                            onChange={toggleInversions}
                                            className="size-4 accent-[var(--color-accent)]"
                                        />
                                        Inversions
                                    </label>
                                </div>

                                {/* Voicing detail caption, or an actionable empty state. */}
                                <p className="font-mono text-xs text-fg-subtle">
                                    {selectedVoicing
                                        ? `fret ${selectedVoicing.baseFret} · ${selectedVoicing.fingers}-finger${
                                              selectedVoicing.barre
                                                  ? " barre"
                                                  : ""
                                          } · ${INVERSION_LABELS[selectedVoicing.inversion]}`
                                        : voicings.length === 0
                                          ? "No playable shapes here — try “all”, or turn on inversions."
                                          : "Showing every chord tone across the neck. Step through with ◀ ▶."}
                                </p>
                            </div>
                        )}
                    </main>
                </div>
            </div>
        </div>
    );
}

export default App;
