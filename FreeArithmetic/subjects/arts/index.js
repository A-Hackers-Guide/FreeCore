// FreeArithmetic: Art & music subject (area "arts"). Generator prefix "art.", skill ids "art-".
// Parts: music.js (reading music & theory), color.js (colour, design, proportion, film maths),
// banks.js (original factual banks: art history, composers, instruments, drama, dance, film),
// visuals.js (custom SVG visuals arts-staff / arts-rhythm / arts-keyboard / arts-wheel / arts-swatch).
import { GENERATORS as MUSIC } from "./music.js";
import { GENERATORS as COLOR } from "./color.js";
import { GENERATORS as BANKG } from "./banks.js";
import { VISUALS } from "./visuals.js";
import { GENERATORS as MOREG, SKILLS as MORE_SKILLS } from "./more.js";
import { GENERATORS as FACTG } from "./morebanks.js";

export const SUBJECT = {
  id: "arts", name: "Art & music", categories: [
    { id: "color", name: "Colour & design" }, { id: "visual", name: "Visual art & art history" }, { id: "reading", name: "Reading music" },
    { id: "rhythm", name: "Rhythm & metre" }, { id: "theory", name: "Music theory" }, { id: "instruments", name: "Instruments & ensembles" },
    { id: "history", name: "Music history & styles" }, { id: "drama", name: "Drama, dance & film" },
  ],
};

export const GENERATORS = { ...MUSIC, ...COLOR, ...BANKG, ...MOREG, ...FACTG };
export { VISUALS };

// National Core Arts Standards style codes (discipline:process anchor.grade).
const GS = { prek: "PK", k: "K", 9: "HSI", 10: "HSI", 11: "HSII", 12: "HSIII" };
const std = (code, grade) => (grade === "college" ? undefined : code + "." + (GS[grade] || grade));
const S = (id, name, grade, category, topic, gen, params = {}, code, extra = {}) => {
  const s = { id, name, grade, category, topic, gen, params, ...extra };
  const st = code ? std(code, grade) : undefined;
  if (st) s.std = st;
  return s;
};

export const SKILLS = [
  /* ---------- Pre-K ---------- */
  S("art-pk-colors", "Name the colour", "prek", "color", "Colour names", "art.colorName", {}, "VA:Re7.1", { keywords: ["colors", "red", "blue"] }),
  S("art-pk-color-objects", "What colour is it?", "prek", "color", "Colour names", "art.colorName", { mode: "object" }, "VA:Re7.1"),
  S("art-pk-art-tools", "Art tools", "prek", "visual", "Making art", "art.quiz", { bank: "artTools" }, "VA:Cr2.2", { keywords: ["crayon", "scissors", "paintbrush"] }),
  S("art-pk-high-low", "High or low sounds", "prek", "reading", "Pitch", "art.opposites", { dim: "pitch" }, "MU:Re7.2"),
  S("art-pk-loud-soft", "Loud or soft sounds", "prek", "theory", "Dynamics", "art.opposites", { dim: "volume" }, "MU:Re7.2"),
  S("art-pk-fast-slow", "Fast or slow", "prek", "rhythm", "Tempo", "art.opposites", { dim: "tempo" }, "MU:Re7.2"),
  S("art-pk-play", "How do we play it?", "prek", "instruments", "Playing instruments", "art.instrument", { mode: "howPlayed", young: true }, "MU:Pr4.2", { keywords: ["drum", "guitar", "trumpet"] }),
  S("art-pk-pretend", "Pretend play", "prek", "drama", "Acting", "art.quiz", { bank: "dramaYoung", maxLv: 1 }, "TH:Cr1.1"),

  /* ---------- Kindergarten ---------- */
  S("art-k-mix-primary", "Mix two primary colours", "k", "color", "Mixing colours", "art.mixing", { mode: "primary" }, "VA:Cr1.2"),
  S("art-k-primary", "Primary colours", "k", "color", "Colour wheel", "art.colorWheel", { mode: "classify", set: "ps" }, "VA:Re7.1"),
  S("art-k-lines", "Kinds of lines", "k", "visual", "Lines", "art.pairs", { bank: "lines", dir: "term", maxLv: 2 }, "VA:Cr2.1"),
  S("art-k-claps", "Clap the beat", "k", "rhythm", "Steady beat", "art.noteValue", { mode: "count" }, "MU:Pr4.2"),
  S("art-k-piano-high-low", "High and low on the piano", "k", "reading", "Pitch", "art.keyboard", { mode: "higher" }, "MU:Pr4.2"),
  S("art-k-instruments", "Name the instrument", "k", "instruments", "Instruments", "art.instrument", { mode: "name" }, "MU:Re7.2"),
  S("art-k-drama", "Actors and audiences", "k", "drama", "Acting", "art.quiz", { bank: "dramaYoung" }, "TH:Pr4.1"),
  S("art-k-moving", "Moving to music", "k", "drama", "Dance", "art.quiz", { bank: "danceYoung", maxLv: 2 }, "DA:Cr1.1"),

  /* ---------- Grade 1 ---------- */
  S("art-1-secondary", "Make secondary colours", "1", "color", "Mixing colours", "art.mixing", { mode: "secondary" }, "VA:Cr1.2"),
  S("art-1-warm-cool", "Warm and cool colours", "1", "color", "Colour wheel", "art.colorWheel", { mode: "warmcool" }, "VA:Re7.2"),
  S("art-1-shapes", "Geometric and organic shapes", "1", "visual", "Shapes and forms", "art.quiz", { bank: "shapes" }, "VA:Cr2.1"),
  S("art-1-note-beats", "Whole, half and quarter notes", "1", "rhythm", "Note values", "art.noteValue", { mode: "single", set: "basic" }, "MU:Pr4.2"),
  S("art-1-beat-sum", "Add up the beats", "1", "rhythm", "Note values", "art.noteValue", { mode: "sum", set: "basic" }, "MU:Pr4.2"),
  S("art-1-piano-keys", "Name the piano keys", "1", "reading", "Piano keyboard", "art.keyboard", { mode: "name" }, "MU:Pr4.2"),
  S("art-1-families", "Instrument families", "1", "instruments", "Instrument families", "art.instrument", { mode: "family" }, "MU:Re7.2"),
  S("art-1-dance", "Dance moves and levels", "1", "drama", "Dance", "art.quiz", { bank: "danceYoung" }, "DA:Cr1.1"),

  /* ---------- Grade 2 ---------- */
  S("art-2-tertiary", "Tertiary colours", "2", "color", "Mixing colours", "art.mixing", { mode: "tertiary" }, "VA:Cr1.2"),
  S("art-2-tint-shade", "Tints, shades and tones", "2", "color", "Value", "art.tintShade", { mode: "which" }, "VA:Cr1.2"),
  S("art-2-elements", "Elements of art", "2", "visual", "Elements of art", "art.pairs", { bank: "elements" }, "VA:Re8.1"),
  S("art-2-treble", "Treble clef lines and spaces", "2", "reading", "Treble clef", "art.staffNote", { clef: "treble" }, "MU:Pr4.2"),
  S("art-2-rests", "Rest values", "2", "rhythm", "Note values", "art.noteValue", { mode: "single", rest: true, set: "basic" }, "MU:Pr4.2"),
  S("art-2-dynamics", "Piano and forte", "2", "theory", "Dynamics", "art.pairs", { bank: "dynamics", maxLv: 1 }, "MU:Pr4.3"),
  S("art-2-how-played", "How instruments make sound", "2", "instruments", "Playing instruments", "art.instrument", { mode: "howPlayed" }, "MU:Re7.2"),

  /* ---------- Grade 3 ---------- */
  S("art-3-wheel", "The 12-colour wheel", "3", "color", "Colour wheel", "art.colorWheel", { mode: "name" }, "VA:Re7.1"),
  S("art-3-symmetry", "Symmetry in art", "3", "visual", "Symmetry", "art.symmetry", {}, "VA:Re7.2"),
  S("art-3-famous-art", "Famous artworks and artists", "3", "visual", "Art history", "art.history", { mode: "workArtist", maxLv: 1 }, "VA:Cn11.1"),
  S("art-3-treble-octave", "Treble clef notes and octaves", "3", "reading", "Treble clef", "art.staffNote", { clef: "treble", mode: "octave" }, "MU:Pr4.2"),
  S("art-3-measure", "Complete the measure", "3", "rhythm", "Time signatures", "art.measure", { mode: "missingNote", sigs: "simple" }, "MU:Pr4.2"),
  S("art-3-eighths", "Eighth notes and rests", "3", "rhythm", "Note values", "art.noteValue", { mode: "sum", set: "eighths" }, "MU:Pr4.2"),
  S("art-3-dynamics-order", "Order the dynamics", "3", "theory", "Dynamics", "art.order", { bank: "dynamics" }, "MU:Pr4.3"),
  S("art-3-orchestra", "Orchestra families", "3", "instruments", "Instrument families", "art.instrument", { mode: "family", set: "orchestra" }, "MU:Re7.2"),
  S("art-3-stage", "Stage directions", "3", "drama", "Theatre", "art.quiz", { bank: "stage" }, "TH:Pr5.1"),

  /* ---------- Grade 4 ---------- */
  S("art-4-complementary", "Complementary colours", "4", "color", "Colour schemes", "art.harmony", { mode: "complement" }, "VA:Cr1.2"),
  S("art-4-principles", "Principles of design", "4", "visual", "Principles of design", "art.pairs", { bank: "principles" }, "VA:Re8.1"),
  S("art-4-bass-clef", "Bass clef notes", "4", "reading", "Bass clef", "art.staffNote", { clef: "bass" }, "MU:Pr4.2"),
  S("art-4-dotted", "Dotted notes", "4", "rhythm", "Note values", "art.noteValue", { mode: "dotted", set: "eighths" }, "MU:Pr4.2"),
  S("art-4-ties", "Tied notes", "4", "rhythm", "Note values", "art.noteValue", { mode: "tie", set: "eighths" }, "MU:Pr4.2"),
  S("art-4-tempo", "Tempo terms", "4", "theory", "Tempo", "art.pairs", { bank: "tempo" }, "MU:Pr4.3"),
  S("art-4-sharps-flats", "Sharps and flats on the keyboard", "4", "reading", "Piano keyboard", "art.keyboard", { mode: "accidental" }, "MU:Pr4.2"),
  S("art-4-voices", "Voice types", "4", "instruments", "Voices", "art.quiz", { bank: "voices" }, "MU:Re7.2"),
  S("art-4-dance-styles", "Dance styles of the world", "4", "drama", "Dance", "art.quiz", { bank: "danceStyles" }, "DA:Cn11.1"),

  /* ---------- Grade 5 ---------- */
  S("art-5-analogous", "Analogous colours", "5", "color", "Colour schemes", "art.harmony", { mode: "analogous" }, "VA:Cr1.2"),
  S("art-5-perspective", "Perspective and depth", "5", "visual", "Perspective", "art.quiz", { bank: "perspective" }, "VA:Cr2.1"),
  S("art-5-media", "Art media and techniques", "5", "visual", "Media and techniques", "art.pairs", { bank: "media" }, "VA:Cr2.1"),
  S("art-5-half-whole", "Half steps and whole steps", "5", "theory", "Piano keyboard", "art.keyboard", { mode: "step" }, "MU:Pr4.2"),
  S("art-5-missing-beats", "Missing beats in a measure", "5", "rhythm", "Time signatures", "art.measure", { mode: "missingBeats", sigs: "simple" }, "MU:Pr4.2"),
  S("art-5-ledger", "Ledger lines", "5", "reading", "Treble clef", "art.staffNote", { clef: "treble", mode: "ledger" }, "MU:Pr4.2"),
  S("art-5-ensembles", "Duets, trios and quartets", "5", "instruments", "Ensembles", "art.instrument", { mode: "ensemble" }, "MU:Re7.2"),
  S("art-5-shots", "Camera shots", "5", "drama", "Film", "art.pairs", { bank: "shots" }, "MA:Cr2.1"),

  /* ---------- Grade 6 ---------- */
  S("art-6-triadic", "Triadic colour schemes", "6", "color", "Colour schemes", "art.harmony", { mode: "triadic" }, "VA:Cr1.2"),
  S("art-6-value-scale", "Value scales", "6", "color", "Value", "art.tintShade", { mode: "order" }, "VA:Cr2.1"),
  S("art-6-step-pattern", "Major scale step pattern", "6", "theory", "Scales", "art.scale", { mode: "pattern" }, "MU:Pr4.2"),
  S("art-6-scales-easy", "Major scales (easy keys)", "6", "theory", "Scales", "art.scale", { mode: "spell", type: "major", keys: "easy" }, "MU:Pr4.2"),
  S("art-6-time-sig", "How many notes fill a measure?", "6", "rhythm", "Time signatures", "art.timeSig", { mode: "howMany" }, "MU:Pr4.2"),
  S("art-6-interval-number", "Interval numbers", "6", "theory", "Intervals", "art.interval", { mode: "number" }, "MU:Pr4.2"),
  S("art-6-composers", "Composers and periods", "6", "history", "Music history", "art.history", { mode: "composerPeriod" }, "MU:Cn11.0"),
  S("art-6-artists", "Which work is by this artist?", "6", "visual", "Art history", "art.history", { mode: "artistWork" }, "VA:Cn11.1"),
  S("art-6-drama-terms", "Drama vocabulary", "6", "drama", "Theatre", "art.pairs", { bank: "drama" }, "TH:Cr1.1"),

  /* ---------- Grade 7 ---------- */
  S("art-7-split", "Split-complementary colours", "7", "color", "Colour schemes", "art.harmony", { mode: "split" }, "VA:Cr1.2"),
  S("art-7-face", "Face proportions", "7", "visual", "Proportion", "art.proportion", { mode: "face" }, "VA:Cr2.1"),
  S("art-7-keysig", "Name the major key", "7", "theory", "Key signatures", "art.keySig", { mode: "name", type: "major" }, "MU:Pr4.2"),
  S("art-7-semitones", "Counting half steps", "7", "theory", "Intervals", "art.interval", { mode: "semitones" }, "MU:Pr4.2"),
  S("art-7-sharp-order", "Order of sharps and flats", "7", "reading", "Key signatures", "art.keySig", { mode: "order" }, "MU:Pr4.2"),
  S("art-7-meter", "Simple and compound metre", "7", "rhythm", "Metre", "art.timeSig", { mode: "classify" }, "MU:Pr4.2"),
  S("art-7-world", "World music styles", "7", "history", "World music", "art.history", { mode: "styleOrigin" }, "MU:Cn11.0"),
  S("art-7-string-ranges", "String family ranges", "7", "instruments", "Instrument ranges", "art.order", { bank: "strings" }, "MU:Re7.2"),
  S("art-7-brass-ranges", "Brass family ranges", "7", "instruments", "Instrument ranges", "art.order", { bank: "brass" }, "MU:Re7.2"),
  S("art-7-careers", "Careers in the arts", "7", "visual", "Careers", "art.pairs", { bank: "careers" }, "VA:Cn11.1"),
  S("art-7-reeds", "Reeds and woodwinds", "7", "instruments", "Instrument families", "art.instrument", { mode: "reed" }, "MU:Re7.2"),

  /* ---------- Grade 8 ---------- */
  S("art-8-thirds", "Rule of thirds", "8", "visual", "Composition", "art.proportion", { mode: "thirds" }, "VA:Cr2.1"),
  S("art-8-scale-drawing", "Scale drawings and grid enlargement", "8", "visual", "Proportion", "art.proportion", { mode: "scale" }, "VA:Cr2.1"),
  S("art-8-movements", "Art movements", "8", "visual", "Art history", "art.history", { mode: "workMovement" }, "VA:Cn11.1"),
  S("art-8-minor-scales", "Natural minor scales", "8", "theory", "Scales", "art.scale", { mode: "spell", type: "minor" }, "MU:Pr4.2"),
  S("art-8-keysig-count", "Sharps and flats in a key", "8", "theory", "Key signatures", "art.keySig", { mode: "count", type: "mixed" }, "MU:Pr4.2"),
  S("art-8-interval-quality", "Major, minor and perfect intervals", "8", "theory", "Intervals", "art.interval", { mode: "quality" }, "MU:Pr4.2"),
  S("art-8-triads", "Build a triad", "8", "theory", "Chords", "art.triad", { mode: "build" }, "MU:Pr4.2"),
  S("art-8-articulation", "Articulation and expression", "8", "reading", "Musical terms", "art.pairs", { bank: "articulation" }, "MU:Pr4.3"),
  S("art-8-ballet", "Ballet terms", "8", "drama", "Dance", "art.pairs", { bank: "ballet" }, "DA:Pr5.1"),
  S("art-8-seating", "Orchestra seating", "8", "instruments", "The orchestra", "art.quiz", { bank: "seating" }, "MU:Re7.2"),

  /* ---------- Grade 9 ---------- */
  S("art-9-golden", "The golden ratio", "9", "visual", "Proportion", "art.proportion", { mode: "golden" }, "VA:Cr2.1"),
  S("art-9-light-ink", "Mixing light and ink", "9", "color", "Digital colour", "art.rgb", { mode: "additive" }, "MA:Cr2.1"),
  S("art-9-tetradic", "Square colour schemes", "9", "color", "Colour schemes", "art.harmony", { mode: "tetradic" }, "VA:Cr1.2"),
  S("art-9-fifths", "Circle of fifths", "9", "theory", "Key signatures", "art.keySig", { mode: "fifths" }, "MU:Pr4.2"),
  S("art-9-relative", "Relative major and minor", "9", "theory", "Key signatures", "art.keySig", { mode: "relative" }, "MU:Pr4.2"),
  S("art-9-triad-quality", "Triad qualities", "9", "theory", "Chords", "art.triad", { mode: "identify" }, "MU:Pr4.2"),
  S("art-9-composer-works", "Composers and their works", "9", "history", "Music history", "art.history", { mode: "composerWork" }, "MU:Cn11.0"),
  S("art-9-film-tech", "Film techniques", "9", "drama", "Film", "art.pairs", { bank: "filmTech" }, "MA:Cr2.1"),
  S("art-9-movement-traits", "Recognise art movements", "9", "visual", "Art history", "art.history", { mode: "movementTrait" }, "VA:Re7.2"),

  /* ---------- Grade 10 ---------- */
  S("art-10-hex", "Reading hex colour codes", "10", "color", "Digital colour", "art.rgb", { mode: "hex2rgb" }, "MA:Cr2.1"),
  S("art-10-harmonic", "Harmonic minor scales", "10", "theory", "Scales", "art.scale", { mode: "spell", type: "harmonic" }, "MU:Pr4.2"),
  S("art-10-melodic", "Melodic minor scales", "10", "theory", "Scales", "art.scale", { mode: "spell", type: "melodic" }, "MU:Pr4.2"),
  S("art-10-build-interval", "Build an interval", "10", "theory", "Intervals", "art.interval", { mode: "build" }, "MU:Pr4.2"),
  S("art-10-roman", "Roman numeral analysis", "10", "theory", "Harmony", "art.roman", { mode: "numeral" }, "MU:Pr4.2"),
  S("art-10-octaves", "Octaves and frequency", "10", "reading", "Sound and pitch", "art.frequency", { mode: "octave" }, "MU:Cn11.0"),
  S("art-10-movement-order", "Timeline of art movements", "10", "visual", "Art history", "art.history", { mode: "movementOrder" }, "VA:Cn11.1"),
  S("art-10-period-order", "Timeline of music history", "10", "history", "Music history", "art.history", { mode: "periodOrder" }, "MU:Cn11.0"),
  S("art-10-theatre-history", "Theatre history", "10", "drama", "Theatre", "art.quiz", { bank: "theatreHistory" }, "TH:Cn11.2"),
  S("art-10-film-maths", "Frames and aspect ratios", "10", "drama", "Film", "art.film", {}, "MA:Pr5.1"),

  /* ---------- Grade 11 ---------- */
  S("art-11-rgb-hex", "Writing hex codes", "11", "color", "Digital colour", "art.rgb", { mode: "rgb2hex" }, "MA:Cr2.1"),
  S("art-11-invert", "Inverse colours", "11", "color", "Digital colour", "art.rgb", { mode: "invert" }, "MA:Cr2.1"),
  S("art-11-cadences", "Cadences", "11", "theory", "Harmony", "art.progression", { mode: "cadence" }, "MU:Pr4.2"),
  S("art-11-chords-in-key", "Chords in a key", "11", "theory", "Harmony", "art.roman", { mode: "chord" }, "MU:Pr4.2"),
  S("art-11-sevenths", "Seventh chords", "11", "theory", "Chords", "art.triad", { mode: "seventh" }, "MU:Pr4.2"),
  S("art-11-inversions", "Chord inversions", "11", "reading", "Chords", "art.triad", { mode: "inversion" }, "MU:Pr4.2"),
  S("art-11-equal", "Equal temperament", "11", "theory", "Sound and pitch", "art.frequency", { mode: "et" }, "MU:Cn11.0"),
  S("art-11-century", "When was it made?", "11", "visual", "Art history", "art.history", { mode: "workEra" }, "VA:Cn11.1"),
  S("art-11-critique", "Art criticism", "11", "visual", "Criticism and aesthetics", "art.quiz", { bank: "critique" }, "VA:Re9.1"),
  S("art-11-period-traits", "The sound of each music period", "11", "history", "Music history", "art.history", { mode: "periodTrait" }, "MU:Re7.2"),

  /* ---------- Grade 12 ---------- */
  S("art-12-gray", "Greyscale conversion", "12", "color", "Digital colour", "art.rgb", { mode: "gray" }, "MA:Cr2.1"),
  S("art-12-progressions", "Chord progressions", "12", "theory", "Harmony", "art.progression", { mode: "chords" }, "MU:Pr4.2"),
  S("art-12-modes", "Church modes", "12", "theory", "Scales", "art.scale", { mode: "spell", type: "modes" }, "MU:Pr4.2"),
  S("art-12-transpose", "Transposing melodies", "12", "reading", "Transposition", "art.interval", { mode: "transpose" }, "MU:Cr2.1"),
  S("art-12-invert-intervals", "Interval inversion", "12", "theory", "Intervals", "art.interval", { mode: "invert" }, "MU:Pr4.2"),
  S("art-12-nationality", "Composers' nationalities", "12", "history", "Music history", "art.history", { mode: "composerNationality" }, "MU:Cn11.0"),
  S("art-12-forms", "Musical forms", "12", "history", "Form", "art.pairs", { bank: "forms" }, "MU:Re7.2"),
  S("art-12-film-analysis", "Film analysis", "12", "drama", "Film", "art.pairs", { bank: "filmAdv" }, "MA:Re8.1"),
  S("art-12-theatre-theory", "Theatre theory", "12", "drama", "Theatre", "art.pairs", { bank: "dramaAdv" }, "TH:Cn11.2"),

  /* ---------- College ---------- */
  S("art-c-cents", "Cents and frequency ratios", "college", "theory", "Tuning", "art.frequency", { mode: "cents" }),
  S("art-c-just", "Just intonation vs equal temperament", "college", "theory", "Tuning", "art.frequency", { mode: "just" }),
  S("art-c-secondary", "Secondary dominants", "college", "theory", "Harmony", "art.roman", { mode: "secondary" }),
  S("art-c-mode-id", "Identify the mode", "college", "reading", "Scales", "art.scale", { mode: "modeId" }),
  S("art-c-pcsets", "Pitch-class sets", "college", "theory", "Post-tonal theory", "art.pcset", {}),
  S("art-c-hue", "RGB to hue", "college", "color", "Digital colour", "art.rgb", { mode: "hue" }),
  S("art-c-art-theory", "Art and design theory", "college", "visual", "Theory", "art.quiz", { bank: "artTheory" }),
  S("art-c-style-traits", "World music styles by sound", "college", "history", "World music", "art.history", { mode: "styleTrait" }),
  S("art-c-artist-movement", "Artists and movements", "college", "visual", "Art history", "art.history", { mode: "artistMovement" }),
  ...MORE_SKILLS, // expansion pack (more.js, morebanks.js, glossary.js)
];
