// FreeArithmetic CS: extra skills for every grade (merged into index.js).
// Parts: more-young.js (Pre-K to 6), more-mid.js (6-10), more-adv.js (11-college),
// more-banks.js (concept banks), glossary.js (vocabulary). All content original.
import { GENERATORS as Y } from "./more-young.js";
import { GENERATORS as M } from "./more-mid.js";
import { GENERATORS as A } from "./more-adv.js";
import { GENERATORS as B } from "./more-banks.js";
import { GLOSSARY } from "./glossary.js";
import { vocabGen } from "../../engine/vocab.js";

export const GENERATORS = { ...Y, ...M, ...A, ...B, "cs.vocab": vocabGen(GLOSSARY) };

/* ------------------------------------------------------------- visuals */
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// { type: "cs-lights", bulbs: [1, 0, 1, -1] }   1 = on, 0 = off, -1 = unknown (?)
function lights(v) {
  const b = v.bulbs || [], S = 46, W = Math.max(60, b.length * S + 10), H = 74;
  let body = "";
  b.forEach((x, i) => {
    const cx = 5 + i * S + S / 2, cy = 30;
    if (x === 1) body += `<circle cx="${cx}" cy="${cy}" r="21" fill="#fde68a" opacity="0.55"/>`;
    body += `<circle cx="${cx}" cy="${cy}" r="15" fill="${x === 1 ? "#facc15" : x === 0 ? "#6b7280" : "var(--panel)"}" stroke="${x === 1 ? "#a16207" : "var(--line)"}" stroke-width="2"${x === -1 ? ' stroke-dasharray="4 3"' : ""}/>`;
    body += `<rect x="${cx - 7}" y="${cy + 14}" width="14" height="9" rx="2" fill="#9ca3af" stroke="#4b5563"/>`;
    if (x === -1) body += `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-size="18" font-weight="700" fill="var(--text)">?</text>`;
  });
  const label = b.map((x) => (x === 1 ? "on" : x === 0 ? "off" : "unknown")).join(", ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="max-width:100%;height:auto" role="img" aria-label="${esc("lights: " + label)}" font-family="system-ui,sans-serif">${body}</svg>`;
}
export const VISUALS = { "cs-lights": lights };

/* -------------------------------------------------------------- skills */
const S = (id, name, grade, category, topic, gen, params = {}, std) => (std ? { id, name, grade, category, topic, gen, params, std } : { id, name, grade, category, topic, gen, params });
const V = (id, grade, from, to) => S(id, "Computer science words", grade, "thinking", "Vocabulary", "cs.vocab", { from, to });
const C = (id, name, grade, category, topic, bank, extra = {}) => S(id, name, grade, category, topic, "cs.concept2", { bank, ...extra });

export const SKILLS = [
  /* ---------------- Pre-K ---------------- */
  S("cs-pk-size-order", "Line them up: smallest to biggest", "prek", "algorithms", "Sorting", "cs.sizeOrder", { max: 3 }),
  S("cs-pk-odd-one", "Which one is different?", "prek", "thinking", "Patterns", "cs.oddOne", { attrs: ["color"], max: 4 }),
  S("cs-pk-repeat-count", "Repeat it! Count what the robot draws", "prek", "coding", "Loops", "cs.repeatDraw"),
  S("cs-pk-hop", "Hop along the number track", "prek", "coding", "Following instructions", "cs.hopTrack", { max: 5 }),
  S("cs-pk-wrong-step", "Silly step! Spot the step that does not belong", "prek", "thinking", "Debugging", "cs.wrongStep", { maxSteps: 3 }),
  S("cs-pk-sort-group", "Sort things into groups", "prek", "thinking", "Sorting", "cs.sortGroup", { max: 3 }),
  S("cs-pk-lights", "Lights on, lights off", "prek", "data", "On and off", "cs.lights", { kind: "count" }),
  C("cs-pk-machines", "Machines that use electricity", "prek", "systems", "Using computers", "machines", { n: 3 }),
  V("cs-pk-vocab", "prek", "prek", "k"),

  /* ---------------- Kindergarten ---------------- */
  S("cs-k-size-order", "Put four things in size order", "k", "algorithms", "Sorting", "cs.sizeOrder", { max: 4 }),
  S("cs-k-odd-one", "Odd one out: colour or shape", "k", "thinking", "Patterns", "cs.oddOne", { attrs: ["color", "shape"], max: 4 }),
  S("cs-k-repeat-count", "Loops that draw pictures", "k", "coding", "Loops", "cs.repeatDraw", { shift: 1 }),
  S("cs-k-hop", "Hop forward and back", "k", "coding", "Following instructions", "cs.hopTrack", { max: 10, back: true }),
  S("cs-k-wrong-step", "Debug the steps: what is missing?", "k", "thinking", "Debugging", "cs.wrongStep", { maxSteps: 3, missing: true, max: 4 }, "1A-AP-14"),
  S("cs-k-sort-group", "Which group does it belong in?", "k", "thinking", "Sorting", "cs.sortGroup", { max: 4 }),
  S("cs-k-lights-next", "Flashing light patterns", "k", "thinking", "Patterns", "cs.lights", { kind: "next" }),
  C("cs-k-tech-use", "Which tool for the job?", "k", "systems", "Using computers", "techUse", { n: 3 }, "1A-CS-01"),
  V("cs-k-vocab", "k", "prek", "1"),

  /* ---------------- Grade 1 ---------------- */
  S("cs-g1-hop-repeat", "Number-track programs with repeat", "1", "coding", "Loops", "cs.hopTrack", { max: 20, back: true, loops: true }, "1A-AP-10"),
  S("cs-g1-find-loop", "Find the loop in a dance", "1", "coding", "Loops", "cs.findLoop", {}, "1A-AP-10"),
  S("cs-g1-sort-cards", "Sort the number cards", "1", "algorithms", "Sorting", "cs.sortCards", { max: 5 }),
  S("cs-g1-data-chart", "Read a bar chart of class data", "1", "data", "Data & charts", "cs.dataChart", {}, "1A-DA-07"),
  S("cs-g1-odd-one", "Odd one out with mixed shapes", "1", "thinking", "Patterns", "cs.oddOne", { attrs: ["color", "shape"] }),
  S("cs-g1-missing-step", "Find the missing step", "1", "thinking", "Debugging", "cs.wrongStep", { minSteps: 4, missing: true }, "1A-AP-14"),
  S("cs-g1-lights-next", "What comes next? Light patterns", "1", "thinking", "Patterns", "cs.lights", { kind: "next" }),
  C("cs-g1-digital-life", "Healthy and smart technology habits", "1", "citizenship", "Digital citizenship", "digitalLife", {}, "1A-IC-16"),
  V("cs-g1-vocab", "1", "k", "2"),

  /* ---------------- Grade 2 ---------------- */
  S("cs-g2-find-loop", "Loops in longer dances", "2", "coding", "Loops", "cs.findLoop", { shift: 1 }),
  S("cs-g2-binary-count", "Counting in binary (3 bits)", "2", "data", "Binary numbers", "cs.binaryCount", { bits: 3 }, "1A-DA-05"),
  S("cs-g2-data-chart", "Answer questions with a bar chart", "2", "data", "Data & charts", "cs.dataChart", {}, "1A-DA-07"),
  S("cs-g2-sort-words", "Sort words into ABC order", "2", "algorithms", "Sorting", "cs.sortCards", { words: true, max: 5 }),
  S("cs-g2-compress-loop", "Shorten a program with repeat", "2", "coding", "Loops", "cs.compressLoop", { max: 3 }, "1A-AP-10"),
  S("cs-g2-table-query", "Count rows in a pets table", "2", "data", "Databases", "cs.tableQuery", { mode: "one" }),
  S("cs-g2-repeat-nested", "Loops inside loops: count the pictures", "2", "coding", "Loops", "cs.repeatDraw", { shift: 2 }),
  C("cs-g2-hwsw", "Hardware or software?", "2", "systems", "Hardware & software", "hwsw", { to: 8, n: 3 }, "1A-CS-02"),
  V("cs-g2-vocab", "2", "1", "3"),

  /* ---------------- Grade 3 ---------------- */
  S("cs-g3-binary-count", "Counting in binary (4 bits)", "3", "data", "Binary numbers", "cs.binaryCount", { bits: 4 }),
  S("cs-g3-compress-loop", "Repeat programs and nested loops", "3", "coding", "Loops", "cs.compressLoop", { shift: 1 }, "1B-AP-10"),
  S("cs-g3-table-query", "Database rules with AND", "3", "data", "Databases", "cs.tableQuery", { mode: "and" }),
  S("cs-g3-caesar-letter", "Shift-cipher letters", "3", "data", "Encryption", "cs.caesarLetter"),
  S("cs-g3-swap-trace", "Variables: copy, change and swap", "3", "coding", "Variables", "cs.swapTrace", {}, "1B-AP-09"),
  S("cs-g3-flowchart", "Follow a flowchart", "3", "thinking", "Algorithms", "cs.flowchart", {}, "1B-AP-08"),
  S("cs-g3-image-pixels", "Pixels in a picture", "3", "data", "Pixels & pictures", "cs.imgPixels"),
  C("cs-g3-hwsw", "Programs, drivers and devices", "3", "systems", "Hardware & software", "hwsw", { from: 4 }, "1B-CS-01"),
  V("cs-g3-vocab", "3", "2", "4"),

  /* ---------------- Grade 4 ---------------- */
  S("cs-g4-binary-count", "Counting in binary (5 bits)", "4", "data", "Binary numbers", "cs.binaryCount", { bits: 5 }, "1B-DA-06"),
  S("cs-g4-parity", "Parity bits catch errors", "4", "data", "Error detection", "cs.parity", { kind: "add" }),
  S("cs-g4-table-query", "Database queries with two rules", "4", "data", "Databases", "cs.tableQuery", { mode: "and" }),
  S("cs-g4-flowchart", "Flowcharts with loops", "4", "thinking", "Algorithms", "cs.flowchart", { shift: 1 }),
  S("cs-g4-swap-trace", "Swapping and rotating variables", "4", "coding", "Variables", "cs.swapTrace", { shift: 1 }),
  S("cs-g4-image-bits", "Bits and bytes for pictures", "4", "data", "Pixels & pictures", "cs.imgPixels", { shift: 1 }, "1B-DA-06"),
  S("cs-g4-list-positions", "Lists and positions (starting at 1)", "4", "coding", "Lists", "cs.listIndex", { base: 1 }),
  C("cs-g4-net-basics", "Networks, servers and the cloud", "4", "systems", "Networks & the internet", "netBasics", {}, "1B-NI-04"),
  V("cs-g4-vocab", "4", "3", "5"),

  /* ---------------- Grade 5 ---------------- */
  S("cs-g5-parity-check", "Find the damaged message", "5", "data", "Error detection", "cs.parity", { kind: "check" }),
  S("cs-g5-table-query", "Database queries with AND and OR", "5", "data", "Databases", "cs.tableQuery", { mode: "or" }),
  S("cs-g5-decision-tree", "Decision trees", "5", "theory", "Artificial intelligence", "cs.decisionTree", {}, "1B-DA-07"),
  S("cs-g5-image-colours", "Colours, bits and image size", "5", "data", "Pixels & pictures", "cs.imgPixels", { shift: 2 }),
  S("cs-g5-loop-count", "How many times does the loop run?", "5", "coding", "Loops", "cs.loopRuns", { lang: "blocks" }, "1B-AP-10"),
  S("cs-g5-flowchart", "Flowcharts that loop until done", "5", "thinking", "Algorithms", "cs.flowchart", { shift: 2 }),
  S("cs-g5-hamming", "Hamming distance between codes", "5", "data", "Error detection", "cs.hamming"),
  C("cs-g5-history", "Pioneers of computing", "5", "systems", "History of computing", "history", { to: 10 }),
  V("cs-g5-vocab", "5", "4", "6"),

  /* ---------------- Grade 6 ---------------- */
  S("cs-g6-loop-count", "range() and off-by-one errors", "6", "coding", "Loops", "cs.loopRuns", { lang: "py" }, "2-AP-12"),
  S("cs-g6-list-index", "List indexes starting at 0", "6", "coding", "Lists", "cs.listIndex", { base: 0 }, "2-AP-11"),
  S("cs-g6-check-digit", "Check digits", "6", "data", "Error detection", "cs.checkDigit"),
  S("cs-g6-str-trace", "String slicing and joining", "6", "coding", "Strings", "cs.strTrace", {}, "2-AP-11"),
  S("cs-g6-str-order", "How computers sort text", "6", "data", "Text encoding", "cs.strOrder"),
  S("cs-g6-flowchart", "Algorithms as flowcharts", "6", "thinking", "Algorithms", "cs.flowchart", { shift: 3 }),
  C("cs-g6-citizen", "Credit, licences and reliable sources", "6", "citizenship", "Digital citizenship", "citizen", {}, "2-IC-23"),
  C("cs-g6-ai-basics", "How machines learn", "6", "theory", "Artificial intelligence", "aiml", { to: 8 }),
  V("cs-g6-vocab", "6", "5", "7"),

  /* ---------------- Grade 7 ---------------- */
  S("cs-g7-while-count", "While loops: < or <=?", "7", "coding", "Loops", "cs.loopRuns", { lang: "py", while: true }),
  S("cs-g7-list-ops", "Python list methods", "7", "coding", "Lists", "cs.listOps", {}, "2-AP-11"),
  S("cs-g7-str-trace", "String tricks: repeat and reverse", "7", "coding", "Strings", "cs.strTrace", { shift: 2 }),
  S("cs-g7-sql-count", "SQL: count with WHERE", "7", "data", "Databases", "cs.sql", { mode: "count" }, "2-DA-09"),
  S("cs-g7-check-digit", "Weighted check digits", "7", "data", "Error detection", "cs.checkDigit", { shift: 2 }),
  S("cs-g7-bitwise", "Bitwise AND, OR and XOR", "7", "data", "Binary numbers", "cs.bitwise"),
  S("cs-g7-bsearch-mid", "Binary search: which index is checked?", "7", "algorithms", "Searching", "cs.bsearchMid", {}, "2-AP-13"),
  C("cs-g7-cyber", "Malware, firewalls and two-factor login", "7", "citizenship", "Cybersecurity", "cyber", { to: 9 }, "2-NI-05"),
  V("cs-g7-vocab", "7", "6", "8"),

  /* ---------------- Grade 8 ---------------- */
  S("cs-g8-sql-logic", "SQL: AND, OR, ORDER BY and LIMIT", "8", "data", "Databases", "cs.sql", { mode: "and" }),
  S("cs-g8-sound-size", "Sound files: sample rate and bit depth", "8", "data", "Storage", "cs.soundSize", {}, "2-DA-07"),
  S("cs-g8-gcd", "Euclid's algorithm", "8", "algorithms", "Algorithms", "cs.gcdTrace"),
  S("cs-g8-brackets", "Matching brackets with a stack", "8", "algorithms", "Data structures", "cs.brackets"),
  S("cs-g8-shift", "Bit shifts: double and halve", "8", "data", "Binary numbers", "cs.bitwise", { kind: "shift" }),
  S("cs-g8-merge", "Merging sorted lists", "8", "algorithms", "Sorting", "cs.merge", { kind: "merge" }),
  C("cs-g8-history", "From transistors to the Web", "8", "systems", "History of computing", "history", { from: 5 }),
  C("cs-g8-ml", "Training, testing and bias", "8", "theory", "Artificial intelligence", "aiml", { from: 4, to: 14 }, "2-DA-09"),
  V("cs-g8-vocab", "8", "7", "9"),

  /* ---------------- Grade 9 ---------------- */
  S("cs-g9-bitwise", "8-bit masks: AND, OR, XOR, NOT", "9", "data", "Binary numbers", "cs.bitwise", { small: false }),
  S("cs-g9-rec-trace", "What does the recursive function return?", "9", "coding", "Recursion", "cs.recTrace", {}, "3A-AP-15"),
  S("cs-g9-sql-agg", "SQL: SUM, MAX, MIN and AVG", "9", "data", "Databases", "cs.sql", { mode: "agg" }, "3A-DA-10"),
  C("cs-g9-cyber", "Attacks and defences", "9", "citizenship", "Cybersecurity", "cyber", { from: 6 }, "3A-NI-05"),
  S("cs-g9-base-any", "Octal, hexadecimal and binary", "9", "data", "Number bases", "cs.baseAny", { octal: true }),
  S("cs-g9-growth", "Big-O by the numbers", "9", "algorithms", "Efficiency", "cs.growth", {}, "3A-AP-15"),
  S("cs-g9-linked-list", "Follow a linked list", "9", "algorithms", "Data structures", "cs.linkedList"),
  S("cs-g9-entropy", "Password entropy in bits", "9", "citizenship", "Cybersecurity", "cs.entropy"),
  V("cs-g9-vocab", "9", "8", "10"),

  /* ---------------- Grade 10 ---------------- */
  S("cs-g10-xor-cipher", "XOR encryption", "10", "data", "Encryption", "cs.xorCipher", {}, "3A-NI-06"),
  S("cs-g10-partition", "Quicksort partition", "10", "algorithms", "Sorting", "cs.partition"),
  S("cs-g10-rec-calls", "Counting recursive calls", "10", "coding", "Recursion", "cs.recTrace", { kind: "calls" }),
  C("cs-g10-ml", "Machine learning in depth", "10", "theory", "Artificial intelligence", "aiml", { from: 8 }, "3A-IC-24"),
  S("cs-g10-merge-sort", "Merge sort round by round", "10", "algorithms", "Sorting", "cs.merge", { kind: "sort" }),
  S("cs-g10-sql-group", "SQL: GROUP BY and HAVING", "10", "data", "Databases", "cs.sql", { mode: "group" }),
  S("cs-g10-linked-ops", "Insert and delete in a linked list", "10", "algorithms", "Data structures", "cs.linkedList", { ops: true }),
  S("cs-g10-base-any", "Converting between any bases", "10", "data", "Number bases", "cs.baseAny"),
  V("cs-g10-vocab", "10", "9", "11"),

  /* ---------------- Grade 11 ---------------- */
  S("cs-g11-utf8", "Unicode and UTF-8 bytes", "11", "data", "Text encoding", "cs.utf8"),
  S("cs-g11-perceptron", "Perceptrons: weights, bias and learning", "11", "theory", "Artificial intelligence", "cs.perceptron"),
  S("cs-g11-bst-more", "Binary search trees: depth, successor, delete", "11", "algorithms", "Data structures", "cs.bstMore", {}, "3B-AP-12"),
  S("cs-g11-equiv", "Equivalent Boolean expressions", "11", "theory", "Boolean logic", "cs.equivExpr"),
  S("cs-g11-subnet-addr", "Network and broadcast addresses", "11", "systems", "Networks & the internet", "cs.subnet", {}, "3B-NI-03"),
  S("cs-g11-clock", "Clock speed, CPI and CPU time", "11", "systems", "Computer architecture", "cs.clock", {}, "3B-CS-02"),
  C("cs-g11-data-ethics", "Privacy, consent and fair algorithms", "11", "citizenship", "Ethics & law", "dataEthics", {}, "3B-IC-26"),
  C("cs-g11-protocols", "Protocols, ports and layers", "11", "systems", "Networks & the internet", "netLayers", {}, "3B-NI-03"),
  V("cs-g11-vocab", "11", "10", "12"),

  /* ---------------- Grade 12 ---------------- */
  S("cs-g12-heap", "Min-heaps: insert and remove", "12", "algorithms", "Data structures", "cs.heap"),
  S("cs-g12-huffman", "Huffman coding", "12", "data", "Compression", "cs.huffman"),
  S("cs-g12-mst", "Minimum spanning trees", "12", "algorithms", "Graphs", "cs.mst"),
  S("cs-g12-topo", "Topological ordering", "12", "algorithms", "Graphs", "cs.topo"),
  S("cs-g12-hash-chain", "Hash tables with chaining", "12", "algorithms", "Data structures", "cs.hashChain"),
  S("cs-g12-rsa", "Modular arithmetic and toy RSA", "12", "citizenship", "Cryptography", "cs.modCrypto", {}, "3B-NI-04"),
  S("cs-g12-kmeans", "k-means clustering", "12", "theory", "Artificial intelligence", "cs.kmeans"),
  S("cs-g12-sched", "CPU scheduling: FCFS and SJF", "12", "systems", "Operating systems", "cs.sched"),
  C("cs-g12-databases", "Keys, joins and transactions", "12", "data", "Databases", "dbConcepts"),
  V("cs-g12-vocab", "12", "11", "college"),

  /* ---------------- College ---------------- */
  S("cs-col-rr", "Round Robin scheduling", "college", "systems", "Operating systems", "cs.sched", { alg: "rr" }),
  S("cs-col-cache", "Cache performance (AMAT)", "college", "systems", "Computer architecture", "cs.cache"),
  S("cs-col-paging", "Page replacement: FIFO and LRU", "college", "systems", "Operating systems", "cs.paging"),
  S("cs-col-pipeline", "Pipelining and speedup", "college", "systems", "Computer architecture", "cs.pipeline"),
  S("cs-col-regex-count", "Counting strings matched by a regex", "college", "theory", "Regular expressions", "cs.regexCount"),
  S("cs-col-turing", "Trace a Turing machine", "college", "theory", "Theory of computation", "cs.turing"),
  S("cs-col-equiv", "Simplify Boolean expressions (3 variables)", "college", "theory", "Boolean logic", "cs.equivExpr", { three: true }),
  S("cs-col-dh", "Diffie-Hellman key exchange", "college", "citizenship", "Cryptography", "cs.modCrypto", { kind: "dh" }),
  S("cs-col-lru", "LRU page replacement", "college", "systems", "Operating systems", "cs.paging", { alg: "lru" }),
  C("cs-col-os", "Processes, threads and deadlock", "college", "systems", "Operating systems", "osConcepts"),
  V("cs-col-vocab", "college", "12", "college"),
];
