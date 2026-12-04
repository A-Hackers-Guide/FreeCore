/* =============================================================================
   FreeArithmetic content contract. READ THIS before writing a generator module.
   Everything in engine/ and gen/ is pure JS (no DOM) so node tests can import it.
   =============================================================================

   1. GENERATOR MODULES (gen/<band>.js)
   ------------------------------------
   Each module exports two things:

     export const GENERATORS = {
       "<prefix>.<name>": {
         lesson: "markup" | (params) => "markup",   // short ORIGINAL explanation (2-6 short paragraphs)
         gen(r, level, params) { return Problem },  // r = seeded rng (engine/rng.js), level = 1..5
       },
       ...
     };
     export const SKILLS = [
       { id: "g3-mult-facts-5", name: "Multiply by 5", grade: "3", subject: "operations",
         topic: "Multiplication facts", std: "3.OA.C.7", gen: "<prefix>.multFacts",
         params: { factor: 5 }, keywords: ["times tables"], fact: true },
       ...
     ];

   - Generator ids are namespaced with the module prefix (early "e.", elem "el.",
     middle "m.", algebra "a.", geometry "g.", precalc/calc "pc." / "c.",
     misc "x."). Skill ids are globally unique (start with grade/course prefix).
   - `level` 1..5 is difficulty inside the skill (1 = gentlest numbers, 5 = hardest
     the skill allows). Practice raises/lowers it adaptively. It MUST change the
     problems (bigger numbers, more steps, negatives, harder forms...).
   - `params` lets one generator back several skills (e.g. add within 5/10/20).
   - `fact: true` marks fluency skills (single-step facts) usable in timed drills,
     flashcards and games. Their answers must be short numbers.
   - Generators must be deterministic for a given rng state, never loop forever
     (cap retries), never produce NaN/Infinity, and never ask ambiguous questions.

   2. PROBLEM OBJECT
   -----------------
     {
       q: "markup",                 // the question (required)
       a: Answer,                   // canonical answer (required, see 3)
       hints: ["markup", ...],      // >= 1 step-by-step hints, gentle -> revealing (required)
       steps: ["markup", ...],      // >= 1 full worked solution, ending with the answer (required)
       choices: ["markup", ...],    // only for multiple choice; then a = { kind: "choice", index }
       visual: Visual,              // optional picture (see 5)
       unit: "cm²",                 // optional label shown after the answer box
       data: { ... },               // REQUIRED: the raw parameters, so tests can recompute the answer
       keypad: "num",               // optional override: num|frac|expr|text|time|choice|compare|money|point
       prompt: "x =",               // optional label shown before the answer box
     }

   3. ANSWER KINDS (engine/check.js does the checking; equivalent forms are accepted)
   ---------------------------------------------------------------------------------
     { kind: "num", value: 12 }                 integer/decimal. Accepts "12", "12.0", "+12", "1,200",
                                                 and a fraction that equals it unless frac:false.
         tol: 0.01      absolute tolerance (rounding questions: give the rounded value + tol 1e-9,
                        or the exact value with tol)
         unit: "cm"     unit text the learner may type after the number (ignored when checking)
     { kind: "frac", n: 3, d: 4 }               fraction. Accepts 3/4, 6/8 (only if simplest:false),
                                                 0.75 (unless decimal:false), mixed "1 1/2" when value > 1.
         simplest: true (default)  unsimplified equivalent is marked "equivalent but not simplest"
         mixed: true               canonical display as a mixed number (improper still accepted
                                    unless mixedOnly: true)
     { kind: "money", value: 1.25 }             accepts "$1.25", "1.25", "1.25 dollars", "125c" if < $1 cents.
     { kind: "expr", value: "2*x^2+3*x-1", vars: ["x"] }
                                                 any algebraically equivalent expression (numeric
                                                 evaluation at random points). Syntax: + - * / ^ ( ),
                                                 implicit multiplication (2x, 3(x+1), xy), sqrt( ),
                                                 cbrt( ), root(n, x), abs( ), sin cos tan sec csc cot,
                                                 asin acos atan, ln, log (base 10), log(b, x), exp, e, pi, i (complex unit).
         form: "factored"   additionally require a product form (for factoring skills)
         form: "expanded"   additionally require no brackets (for expanding/multiplying skills)
         exact: true        reject decimal approximations (for answers like 3*sqrt(2), 2*pi)
         noVars: true       value has no variables (an exact number like "3*sqrt(2)")
     { kind: "eq", value: "y=2*x+3", vars: ["x","y"] }   equation, equivalent up to a non-zero factor
                                                 ("2x - y = -3" matches "y = 2x + 3").
     { kind: "set", items: [Answer, ...] }      unordered list, typed with commas ("2, -3" or "x=2, x=-3").
                                                 Use for "all solutions", "all factors" etc.
     { kind: "list", items: [Answer, ...] }     ordered list ("least to greatest", next 3 terms...).
     { kind: "tuple", items: [Answer, Answer] } point/vector/ordered pair: "(2, -3)", "2,-3", "<2,-3>".
     { kind: "choice", index: 2 }               multiple choice; problem.choices required (2-6 options).
     { kind: "text", accept: ["even"] }         one of the given words, case/space-insensitive.
                                                 Use sparingly (yes/no, even/odd, >,<,=, a shape name).
     { kind: "compare", value: "<" }            one of "<", ">", "=" (keypad shows the three symbols).
     { kind: "ineq", v: "x", op: ">=", value: 3 }   accepts "x >= 3", "x≥3", "3 <= x". value may be
                                                 a {n,d} fraction.
     { kind: "time", h: 3, m: 5 }               clock time "3:05" (12-hour, h 1..12).
     { kind: "complex", re: 3, im: -4 }         "3-4i", "3 - 4 i", "-4i+3", "i", "-i".
     { kind: "matrix", rows: [[1,2],[3,4]] }    "[[1,2],[3,4]]" or "1 2; 3 4".
     Every kind may also carry  display: "markup"  to override how the answer is shown.

   4. MARKUP (engine/render.js): plain text with TeX-subset maths between $...$
   ------------------------------------------------------------------------------
     Text: **bold**, *italic*, blank line = new paragraph, "\n" = line break,
           \_\_\_ or the token [[blank]] = an answer blank box.
     Maths ($...$): numbers, letters (italic vars), + - = < > ( ) [ ] | , .
       \frac{a}{b} \dfrac{a}{b}  \sqrt{x} \sqrt[3]{x}  x^{2} x^2  a_{n} a_1
       \times \div \cdot \pm \mp \le \ge \ne \approx \equiv \to \infty \circ (use 30^{\circ}) \degree
       \pi \theta \alpha \beta \gamma \delta \Delta \sigma \Sigma \mu \lambda \phi \omega \epsilon
       \angle \triangle \parallel \perp \cong \sim \overline{AB} \overleftrightarrow{AB} \overrightarrow{AB} \vec{v} \hat{x}
       \text{words}  \sin \cos \tan \sec \csc \cot \arcsin \arccos \arctan \log \ln \exp \lim \det \max \min
       \lim_{x \to 0}  \sum_{k=1}^{n}  \int_{0}^{1}  \int  \prod  \binom{n}{k}  \%  \$  \ldots \cdots
       \{ \} \cup \cap \in \notin \subset \subseteq \emptyset \mathbb{R} \mathbb{Z} \mathbb{N} \mathbb{Q}
       \land \lor \neg \Rightarrow \Leftrightarrow \forall \exists \therefore
       \mat{1,2;3,4}  (matrix, rows split by ;)   \vmat{...} (determinant bars)
       \left( \right) (sizing is automatic, these are accepted and ignored)  \quad \, (spaces)
       \boxed{x} \blank (an empty box inside maths)  \underline{x}  \color{red}{x} (red|green|blue|accent|muted)
     Money in text: write "\$5" or "$\$5$"... simplest: use the word or the ¢ sign; a bare "$" starts maths.
     ALWAYS escape a literal dollar sign as \$ (in JS strings: "\\$").

   5. VISUALS (engine/visual.js renders these to SVG; use only these types)
   -------------------------------------------------------------------------
     { type: "objects", groups: [{ n: 5, shape: "apple"|"star"|"ball"|"dot"|"square"|"heart"|"fish"|"car" , color? }], cross?: k }  counting pictures (cross out last k)
     { type: "tenframe", n: 7, n2?: 3 }                        one or two ten-frames (n2 = second colour)
     { type: "dice", values: [3, 5] }
     { type: "fingers", n: 7 }
     { type: "clock", h: 3, m: 15, showMinutes?: true }        analogue clock
     { type: "coins", coins: ["penny","nickel","dime","quarter","half","dollar","five","ten","twenty"] }
     { type: "base10", hundreds: 1, tens: 3, ones: 4, thousands?: 0 }
     { type: "numberline", min, max, step?: 1, labelEvery?: 1, points?: [{ x, label?, open?: bool }],
       jumps?: [{ from, to, label? }], ray?: { from, dir: 1|-1, open?: bool }, fractions?: d }
     { type: "fracbar", n: 3, d: 4, bars?: [{n,d}] }            shaded fraction bar(s)
     { type: "fraccircle", n: 3, d: 8 }
     { type: "array", rows: 3, cols: 4, shape?: "dot"|"square" }
     { type: "areamodel", a: 23, b: 15 }                        partial-products area model (splits by place value)
     { type: "grid", rows, cols, shaded?: [[r,c],...] }         unit-square grid (area by counting, percents of 100)
     { type: "shape", name: "circle"|"triangle"|"square"|"rectangle"|"pentagon"|"hexagon"|"octagon"|"rhombus"|
       "trapezoid"|"parallelogram"|"oval"|"star"|"heart"|"kite"|"cube"|"sphere"|"cone"|"cylinder"|"pyramid"|"prism", color? }
     { type: "shapes", items: [{ name, color? }, ...] }         a row of shapes (patterns, sorting, odd one out)
     { type: "polygon", points: [[x,y],...], sides?: ["5 cm", ...], angles?: ["60°", ...], vertices?: ["A","B","C"],
       rightAngles?: [i, ...], ticks?: [n per side], dims?: bool }   any labelled 2-D figure (coords in any units)
     { type: "rect", w: 5, h: 3, labels?: true, unit?: "cm", grid?: bool }
     { type: "circle", r: 4, show: "radius"|"diameter", label?: "4 cm", sector?: degrees, chord?: bool }
     { type: "solid", name: "prism"|"cube"|"cylinder"|"cone"|"sphere"|"pyramid", dims: { l, w, h, r }, labels?: { ... } }
     { type: "angle", deg: 40, label?: "x", ray2?: bool, protractor?: bool }
     { type: "lines", kind: "parallel-transversal"|"vertical"|"linear-pair"|"triangle-ext", angles: { a: "65°", b: "x" } }
     { type: "righttri", a?: "3", b?: "4", c?: "?", angle?: { at: "A"|"B", label: "θ" } }   legs a (vertical), b (horizontal), hypotenuse c
     { type: "plane", xmin: -10, xmax: 10, ymin: -10, ymax: 10, grid?: true,
       points?: [{ x, y, label? }], segments?: [[x1,y1,x2,y2]], polygons?: [[[x,y],...]],
       lines?: [{ m, b } | { x: 3 }], fns?: ["x^2-3"] (expr syntax), shade?: { m, b, op: ">"|"<"|">="|"<=" }, vectors?: [[x1,y1,x2,y2]] }
     { type: "bars", labels: ["Mon","Tue"], values: [3, 5], title?: "", yLabel?: "", horizontal?: bool }
     { type: "pictograph", labels: [...], values: [...], key: 2, icon?: "star" }
     { type: "lineplot", min, max, step?: 1, values: [..], label?: "" }   dot plot / line plot (x marks)
     { type: "linegraph", labels: [...], values: [...], title? }
     { type: "histogram", bins: [[0,10],[10,20]], counts: [3, 5] }
     { type: "boxplot", min, q1, med, q3, max, axis?: [lo, hi] }
     { type: "scatter", points: [[x,y],...], line?: { m, b } }
     { type: "pie", labels: [...], values: [...] }
     { type: "table", head: ["x","y"], rows: [[1,2],[2,4]] }    table cells may contain markup
     { type: "tally", n: 13 }
     { type: "spinner", sections: ["red","blue","red","green"] }
     { type: "venn", sets: ["A","B"], regions: { a: "3", b: "5", ab: "2", out?: "1" } } (2 or 3 sets: a,b,c,ab,ac,bc,abc)
     { type: "pattern", items: ["red-circle","blue-square","?"] }   colour-shape tokens; "?" = missing
     { type: "ruler", length: 6, unit: "cm"|"in", object?: 4.5 }    object measured against a ruler
     { type: "scale", value: 3, unit: "kg" }  { type: "thermometer", value: 25, unit: "°C", min, max }
     { type: "cup", value: 250, max: 500, unit: "mL" }
     { type: "tree", levels: [["H","T"],["H","T"]] }           probability tree
     { type: "graph", nodes: ["A","B","C"], edges: [["A","B", 3?], ...], directed?: bool }   network graph
     { type: "unitcircle", angle?: degrees, show?: "point"|"all" }
     { type: "vectors", items: [[x, y, "u"], ...] }
     { type: "transform", shape: [[x,y],...], image?: [[x,y],...], kind? }  coordinate transformation (on a plane)

   6. TESTS (tests/<band>.test.mjs, node --test)
   -----------------------------------------------
   For EVERY generator: run >= 200 seeds x levels 1..5 x each skill's params and
   recompute the answer INDEPENDENTLY from problem.data (back-substitute
   solutions, recount, re-solve with a different method) and compare with
   problem.a. Also assert: q/hints/steps are non-empty strings, choices (if any)
   contain the right answer exactly once and no duplicates, no "NaN"/"undefined"
   in any text, difficulty parameters behave (e.g. level 5 numbers larger on
   average than level 1). tests/all-skills.test.mjs additionally runs every
   skill through check(answerToInput(a), a) and the renderer.
============================================================================= */

/* =============================================================================
   7. ALL SUBJECTS (added): pluggable subject folders
   =============================================================================
   The app covers every school subject ("areas", see AREAS below). Maths lives in
   gen/*.js (its skills use `subject` = a maths strand from SUBJECTS). Every other
   area lives in subjects/<area>/ :

     subjects/<area>/<part>.js   exports GENERATORS, SKILLS, optional VISUALS
     subjects/<area>/index.js    exports SUBJECT, GENERATORS, SKILLS, VISUALS (merges the parts)

     export const SUBJECT = { id: "science", name: "Science", categories: [
       { id: "life", name: "Life science" }, { id: "earth", name: "Earth & space" }, ... ] };

   Skills in subject folders use `category` (an id from that SUBJECT.categories)
   INSTEAD of `subject`, plus grade/topic/std/gen/params as in section 1:
     { id: "sci5-food-chains", name: "Food chains", grade: "5", category: "life",
       topic: "Ecosystems", std: "5-LS2-1", gen: "sci.foodChain", params: {} }
   Generator ids are prefixed with the area prefix given in your brief. The same
   Problem object (section 2), answer kinds (3), markup (4) and visuals (5) apply.
   Every area must have skills in EVERY grade (prek, k, 1..12, college) at a level
   that fits the grade. Content may come from procedural generators or from large
   ORIGINAL question banks (a generator picks an item with r and may shuffle the
   choices / vary numbers and names). Never copy text from textbooks, test-prep
   sites, IXL, Khan Academy, Wikipedia, or song lyrics; write everything yourself.
   Reading passages must be your own original writing.

   Extra answer kinds (in addition to section 3):
     { kind: "multi", indices: [0, 2] }   select ALL that apply (problem.choices required)
     { kind: "order", order: [2, 0, 1] }  put problem.choices in order; order lists choice
                                          indices in the correct sequence (UI: tap to order)
   text answers: { kind: "text", accept: ["photosynthesis"], spell?: true }
                 spell:true means exact spelling (case-insensitive); otherwise the checker
                 forgives one typo for words >= 6 letters.

   Extra markup:
     [[say:es-ES|hola]]   a speaker button that reads "hola" aloud in that language
                          (speechSynthesis). Use BCP-47 tags (es-ES, fr-FR, de-DE, it-IT,
                          pt-BR, ja-JP, zh-CN, ko-KR, en-US...).
     [[img:emoji]]        a large picture made from an emoji, e.g. [[img:🐸]]
     > quoted line        a block quote (use for reading passages; one "> " per line)
     # Heading            a small heading inside lessons/passages

   Custom visuals: a subject may export VISUALS = { "staff": (v) => "<svg ...>...</svg>" }
   (pure functions returning an SVG/HTML string; type names must be prefixed with the
   area id + "-", e.g. "arts-staff", "sci-atom") and use them as visual: { type: "arts-staff", ... }.
   Use colours via CSS variables (var(--text), var(--accent), var(--muted), var(--panel),
   var(--line)) or fixed bright colours that work on light and dark backgrounds.

   =============================================================================
   8. SIMULATIONS (sims/<id>.js) — original interactive PhET-style labs
   =============================================================================
     export default {
       id: "circuits", title: "Circuit builder", area: "science", category: "physical",
       grades: ["4", "5", "6", "7", "8", "9"], icon: "💡", desc: "one sentence",
       lesson: "markup: what to try and the science behind it (original)",
       mount(root, ctx) { ...build DOM/canvas inside root...; return { destroy() {}, state() { return {...} } } },
       challenges: [ { text: "markup goal", check: (state) => boolean, hint: "markup" }, ... ],  // 3-6
       quiz(r) { return [Problem, ...] },   // 3-5 check-for-understanding problems (contract section 2)
     };
     export const model = { ...pure functions (physics, chemistry, ...) for unit tests... };
   - A sim module must NOT touch the DOM at import time (node tests import it).
   - ctx = { reducedMotion: bool, lowEnd: bool, say(text, lang?), onChange() (call after the
     learner changes something so challenges re-check), dark: bool, soundOn(): bool (the
     app-wide mute: a lab that makes its own sound checks it before playing, and its mount
     result may have silence() to stop a running tone when the learner mutes) }
   - Inject your CSS once via a <style data-sim="<id>"> element, class names prefixed "sim-<id>-",
     colours from CSS variables (--text, --muted, --panel, --panel-2, --line, --accent) so it
     works in light, dark and high-contrast themes. Layout must fit 360 px wide phones up to TVs,
     work with mouse, touch (pointer events) and keyboard (all controls are buttons/inputs/ranges).
     Stop animation loops in destroy(). Respect ctx.reducedMotion (step instead of animate) and
     ctx.lowEnd (fewer particles).
   - Also export `topics: ["keyword", ...]` so lessons link to the lab (engine/extras.js simsForSkill),
     and add a catalogue line to sims/index.js plus the file to sw.js's shell.

   =============================================================================
   9. HAND-WRITTEN LESSONS (lessons/<area>.js, round 4)
   =============================================================================
     export const UNIT_LESSONS = { "<grade>|<category>": "markup" };   // a short worked lesson
     export const SKILL_LESSONS = { "<skill id>": "markup" };          // replaces a generator lesson
   Unit lessons (# Big idea / # Key words / # Worked example / # Tip, ~80-200 words) show on
   #/unit?area=&grade=&cat= and are linked from each unit header, the learn page and the
   "New skill" card shown before a skill's first practice. Every area (round 5 added languages,
   CS, art & music, health, money and study skills) has one for every unit in every grade
   (tests/lessons.test.mjs keeps it that way); a unit without one falls back to a page built
   from its skill lessons.
============================================================================= */

export const AREAS = [
  { id: "math", name: "Maths", color: "#65a30d", icon: "🧮" },
  { id: "science", name: "Science", color: "#0284c7", icon: "🔬" },
  { id: "ela", name: "English", color: "#e11d48", icon: "📚" },
  { id: "social", name: "Social studies", color: "#b45309", icon: "🌍" },
  { id: "languages", name: "Languages", color: "#7c3aed", icon: "🗣️" },
  { id: "cs", name: "Computer science", color: "#0891b2", icon: "💻" },
  { id: "arts", name: "Art & music", color: "#db2777", icon: "🎨" },
  { id: "health", name: "Health & PE", color: "#ea580c", icon: "🍎" },
  { id: "finlit", name: "Money & life skills", color: "#ca8a04", icon: "💰" },
  { id: "study", name: "Study skills & typing", color: "#475569", icon: "⌨️" },
];
export const areaById = (id) => AREAS.find((a) => a.id === id);

export const GRADES = [
  { id: "prek", name: "Pre-K", short: "Pre-K", course: "Pre-kindergarten" },
  { id: "k", name: "Kindergarten", short: "K", course: "Kindergarten" },
  { id: "1", name: "Grade 1", short: "1", course: "1st grade" },
  { id: "2", name: "Grade 2", short: "2", course: "2nd grade" },
  { id: "3", name: "Grade 3", short: "3", course: "3rd grade" },
  { id: "4", name: "Grade 4", short: "4", course: "4th grade" },
  { id: "5", name: "Grade 5", short: "5", course: "5th grade" },
  { id: "6", name: "Grade 6", short: "6", course: "6th grade" },
  { id: "7", name: "Grade 7", short: "7", course: "7th grade" },
  { id: "8", name: "Grade 8", short: "8", course: "8th grade / Pre-algebra" },
  { id: "9", name: "Grade 9", short: "9", course: "Algebra 1" },
  { id: "10", name: "Grade 10", short: "10", course: "Geometry" },
  { id: "11", name: "Grade 11", short: "11", course: "Algebra 2" },
  { id: "12", name: "Grade 12", short: "12", course: "Precalculus & Trigonometry" },
  { id: "college", name: "College", short: "College", course: "Calculus, statistics, discrete & linear algebra" },
];

export const SUBJECTS = [
  { id: "counting", name: "Counting & cardinality", icon: "🔢" },
  { id: "number", name: "Number sense & place value", icon: "💯" },
  { id: "operations", name: "Addition, subtraction, multiplication & division", icon: "➕" },
  { id: "fractions", name: "Fractions & decimals", icon: "½" },
  { id: "measurement", name: "Measurement, time & money", icon: "📏" },
  { id: "geometry", name: "Geometry", icon: "📐" },
  { id: "data", name: "Data, statistics & probability", icon: "📊" },
  { id: "algebra", name: "Algebra, patterns & functions", icon: "𝑥" },
  { id: "ratios", name: "Ratios, rates & percents", icon: "%" },
  { id: "integers", name: "Integers & the number system", icon: "±" },
  { id: "trig", name: "Trigonometry & precalculus", icon: "∿" },
  { id: "calculus", name: "Calculus", icon: "∫" },
  { id: "discrete", name: "Discrete maths, logic & sets", icon: "∴" },
  { id: "linalg", name: "Linear algebra & matrices", icon: "▦" },
  { id: "numtheory", name: "Number theory", icon: "ℙ" },
  { id: "finance", name: "Financial maths", icon: "💵" },
  { id: "mental", name: "Mental maths & fluency", icon: "⚡" },
];

export const gradeIndex = (id) => GRADES.findIndex((g) => g.id === id);
export const gradeById = (id) => GRADES.find((g) => g.id === id);
export const subjectById = (id) => SUBJECTS.find((s) => s.id === id);
