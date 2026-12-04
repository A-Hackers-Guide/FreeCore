// FreeArithmetic: "Computer science" subject. Generator prefix "cs.", skill ids "cs-".
// Pure ES modules, no DOM. See engine/contract.js (sections 2-5 and 7).
// Parts: grid.js (thinking, robots, loops, events), code.js (programs), data.js (binary & data),
// algo.js (algorithms, data structures, theory), banks.js (concept banks), visuals.js (SVG).
// All questions, programs, puzzles and explanations are original.
import { GENERATORS as G1 } from "./grid.js";
import { GENERATORS as G2 } from "./code.js";
import { GENERATORS as G3 } from "./data.js";
import { GENERATORS as G4 } from "./algo.js";
import { GENERATORS as G5 } from "./banks.js";
import { GENERATORS as G6, SKILLS as MORE, VISUALS as V2 } from "./more.js";
import { VISUALS as V1 } from "./visuals.js";
export const VISUALS = { ...V1, ...V2 };

export const SUBJECT = {
  id: "cs", name: "Computer science", categories: [
    { id: "thinking", name: "Computational thinking" },
    { id: "algorithms", name: "Algorithms & puzzles" },
    { id: "coding", name: "Coding" },
    { id: "data", name: "Binary & data" },
    { id: "systems", name: "Computers & networks" },
    { id: "citizenship", name: "Digital citizenship & safety" },
    { id: "theory", name: "CS theory" },
  ],
};

export const GENERATORS = { ...G1, ...G2, ...G3, ...G4, ...G5, ...G6 };

const S = (id, name, grade, category, topic, gen, params = {}, std) => (std ? { id, name, grade, category, topic, gen, params, std } : { id, name, grade, category, topic, gen, params });
const P = (lang, kind) => ({ lang, kind });

export const SKILLS = [
  /* ---------------- Pre-K ---------------- */
  S("cs-pk-sequence", "Put pictures in order: first, next, last", "prek", "thinking", "Sequencing", "cs.sequence", { bank: "daily", base: 2, max: 4 }),
  S("cs-pk-pattern", "What comes next? Colour and shape patterns", "prek", "thinking", "Patterns", "cs.pattern"),
  S("cs-pk-robot-steps", "Count the robot's steps", "prek", "algorithms", "Robot puzzles", "cs.grid", { mode: "count" }),
  S("cs-pk-robot-arrow", "Which arrow reaches the star?", "prek", "coding", "Directions & arrows", "cs.grid", { mode: "arrow" }),
  S("cs-pk-devices", "Computers and their parts", "prek", "systems", "Using computers", "cs.concept", { bank: "devices", n: 3 }),
  S("cs-pk-safety", "Staying safe with grown-ups online", "prek", "citizenship", "Online safety", "cs.concept", { bank: "safetyYoung", n: 3 }),
  S("cs-pk-if-then", "If it rains... (simple rules)", "prek", "coding", "Conditionals", "cs.ruleIf", { young: true }),

  /* ---------------- Kindergarten ---------------- */
  S("cs-k-sequence", "Order the steps of an everyday task", "k", "thinking", "Sequencing", "cs.sequence", { bank: "daily", base: 3, max: 4 }, "1A-AP-08"),
  S("cs-k-robot-steps-2d", "Robot steps across and up", "k", "algorithms", "Robot puzzles", "cs.grid", { mode: "count", axis: "both" }),
  S("cs-k-robot-pick", "Choose the program that reaches the star", "k", "coding", "Programs with arrows", "cs.grid", { mode: "pick", walls: false }, "1A-AP-10"),
  S("cs-k-loops-clap", "Repeat loops: clap and stomp", "k", "coding", "Loops", "cs.loopCount"),
  S("cs-k-pattern", "Growing and repeating patterns", "k", "thinking", "Patterns", "cs.pattern"),
  S("cs-k-devices", "Parts of a computer", "k", "systems", "Using computers", "cs.concept", { bank: "devices", n: 3 }, "1A-CS-01"),
  S("cs-k-safety", "Private information and passwords", "k", "citizenship", "Online safety", "cs.concept", { bank: "safetyYoung", n: 3 }, "1A-NI-04"),
  S("cs-k-rules", "Follow a rule: if... otherwise...", "k", "coding", "Conditionals", "cs.ruleIf", { young: true }),

  /* ---------------- Grade 1 ---------------- */
  S("cs-g1-sequence-tech", "Order the steps for a computer task", "1", "thinking", "Algorithms", "cs.sequence", { bank: "tech", base: 3 }, "1A-AP-08"),
  S("cs-g1-robot-final", "Where does the robot stop?", "1", "coding", "Programs with arrows", "cs.grid", { mode: "final", walls: false }, "1A-AP-10"),
  S("cs-g1-robot-pick", "Robot programs around walls", "1", "algorithms", "Robot puzzles", "cs.grid", { mode: "pick" }),
  S("cs-g1-loops", "How many times? Repeat blocks", "1", "coding", "Loops", "cs.loopCount", {}, "1A-AP-10"),
  S("cs-g1-events", "Events: when a button is pressed", "1", "coding", "Events", "cs.events", {}, "1A-AP-10"),
  S("cs-g1-kindness", "Being kind online", "1", "citizenship", "Digital citizenship", "cs.concept", { bank: "kindness" }, "1A-IC-18"),
  S("cs-g1-binary-cards", "Binary dot cards", "1", "data", "Binary numbers", "cs.base", { kind: "cards" }, "1A-DA-05"),
  S("cs-g1-pixels-count", "Count the pixels", "1", "data", "Pixels & pictures", "cs.pixels", { kind: "count" }),

  /* ---------------- Grade 2 ---------------- */
  S("cs-g2-robot-debug", "Debug the robot's program", "2", "algorithms", "Debugging", "cs.grid", { mode: "debug" }, "1A-AP-14"),
  S("cs-g2-robot-loops", "Robot programs with repeat", "2", "coding", "Loops", "cs.grid", { mode: "final", loops: true }, "1A-AP-10"),
  S("cs-g2-events", "Scoreboard events", "2", "coding", "Events", "cs.events"),
  S("cs-g2-conditionals", "Conditionals: if, else if, else", "2", "coding", "Conditionals", "cs.ruleIf"),
  S("cs-g2-pixels-decode", "Pictures made of 0s and 1s", "2", "data", "Pixels & pictures", "cs.pixels", { kind: "decode" }, "1A-DA-05"),
  S("cs-g2-hardware", "Input and output devices", "2", "systems", "Hardware", "cs.concept", { bank: "hardware" }, "1A-CS-02"),
  S("cs-g2-footprint", "Your digital footprint", "2", "citizenship", "Privacy", "cs.concept", { bank: "footprint" }, "1A-NI-04"),
  S("cs-g2-sequence-tech", "Longer algorithms in order", "2", "thinking", "Algorithms", "cs.sequence", { bank: "tech", base: 4 }),

  /* ---------------- Grade 3 ---------------- */
  S("cs-g3-shortest", "Shortest path for the robot", "3", "algorithms", "Robot puzzles", "cs.grid", { mode: "shortest" }),
  S("cs-g3-blocks-vars", "Variables in pseudocode", "3", "coding", "Variables", "cs.program", P("blocks", "vars"), "1B-AP-09"),
  S("cs-g3-blocks-loop", "For loops in pseudocode", "3", "coding", "Loops", "cs.program", P("blocks", "loop"), "1B-AP-10"),
  S("cs-g3-bin2dec", "Binary to decimal (up to 5 bits)", "3", "data", "Binary numbers", "cs.base", { kind: "bin2dec", maxBits: 5 }, "1B-DA-06"),
  S("cs-g3-pixel-runs", "Run lengths for pixel rows", "3", "data", "Pixels & pictures", "cs.pixels", { kind: "runs" }),
  S("cs-g3-internet", "What is the internet?", "3", "systems", "Networks & the internet", "cs.concept", { bank: "internet" }, "1B-NI-04"),
  S("cs-g3-thinking", "Decomposition, patterns and abstraction", "3", "thinking", "Computational thinking", "cs.concept", { bank: "thinking" }, "1B-AP-11"),
  S("cs-g3-safety", "Online kindness and upstanders", "3", "citizenship", "Digital citizenship", "cs.concept", { bank: "kindness" }),

  /* ---------------- Grade 4 ---------------- */
  S("cs-g4-turtle", "Turn left, turn right: robot headings", "4", "algorithms", "Robot puzzles", "cs.grid", { mode: "turtle" }),
  S("cs-g4-blocks-if", "If-then-else in pseudocode", "4", "coding", "Conditionals", "cs.program", P("blocks", "ifs"), "1B-AP-10"),
  S("cs-g4-blocks-nested", "Loops inside loops (pseudocode)", "4", "coding", "Loops", "cs.program", P("blocks", "nested")),
  S("cs-g4-dec2bin", "Decimal to binary", "4", "data", "Binary numbers", "cs.base", { kind: "dec2bin", maxBits: 6 }, "1B-DA-06"),
  S("cs-g4-caesar-enc", "Caesar cipher: encrypt", "4", "data", "Encryption", "cs.cipher", { kind: "caesarEnc" }, "1B-NI-05"),
  S("cs-g4-rle-encode", "Run-length encoding", "4", "data", "Compression", "cs.rle", { kind: "encode" }),
  S("cs-g4-software", "Software, apps and files", "4", "systems", "Software", "cs.concept", { bank: "software" }, "1B-CS-01"),
  S("cs-g4-security", "Strong passwords and staying secure", "4", "citizenship", "Cybersecurity", "cs.concept", { bank: "security" }, "1B-NI-05"),

  /* ---------------- Grade 5 ---------------- */
  S("cs-g5-py-vars", "Python variables: trace the values", "5", "coding", "Variables", "cs.program", P("py", "vars"), "1B-AP-09"),
  S("cs-g5-blocks-while", "Repeat-while loops (pseudocode)", "5", "coding", "Loops", "cs.program", P("blocks", "whiles")),
  S("cs-g5-bool", "True or false? AND, OR, NOT", "5", "theory", "Boolean logic", "cs.boolean", { kind: "eval" }),
  S("cs-g5-rle-decode", "Decode run-length encoding", "5", "data", "Compression", "cs.rle", { kind: "decode" }),
  S("cs-g5-caesar-dec", "Caesar cipher: decrypt", "5", "data", "Encryption", "cs.cipher", { kind: "caesarDec" }),
  S("cs-g5-linear-search", "Linear search: count the checks", "5", "algorithms", "Searching", "cs.search", { kind: "linear" }),
  S("cs-g5-ascii", "Letters as numbers (ASCII)", "5", "data", "Text encoding", "cs.ascii"),
  S("cs-g5-ai", "What is artificial intelligence?", "5", "systems", "Artificial intelligence", "cs.concept", { bank: "ai" }),
  S("cs-g5-packets", "Packets: splitting messages", "5", "systems", "Networks & the internet", "cs.netmath", { kind: "packets" }, "1B-NI-04"),
  S("cs-g5-phishing", "Spot the phishing message", "5", "citizenship", "Cybersecurity", "cs.concept", { bank: "phishing" }),

  /* ---------------- Grade 6 ---------------- */
  S("cs-g6-py-loops", "Python for loops and range", "6", "coding", "Loops", "cs.program", P("py", "loop"), "2-AP-12"),
  S("cs-g6-py-if", "Python if / elif / else", "6", "coding", "Conditionals", "cs.program", P("py", "ifs"), "2-AP-12"),
  S("cs-g6-py-lists", "Python lists: index, length, append", "6", "coding", "Lists", "cs.program", P("py", "list"), "2-AP-11"),
  S("cs-g6-bytes", "Bits, bytes, KB and GB", "6", "data", "Storage", "cs.bytes", { kind: "units" }, "2-DA-07"),
  S("cs-g6-rgb", "RGB colours", "6", "data", "Pixels & colour", "cs.pixels", { kind: "rgb" }, "2-DA-07"),
  S("cs-g6-binary-search", "Binary search: count the comparisons", "6", "algorithms", "Searching", "cs.search", { kind: "binary" }),
  S("cs-g6-bubble", "Bubble sort: one pass", "6", "algorithms", "Sorting", "cs.sort", { alg: "bubble" }, "2-AP-13"),
  S("cs-g6-password-combos", "How many passwords are possible?", "6", "citizenship", "Cybersecurity", "cs.password", { kind: "combos" }, "2-NI-05"),
  S("cs-g6-datatypes", "Data types: int, float, str, bool", "6", "coding", "Data types", "cs.dataType", {}, "2-AP-11"),
  S("cs-g6-bits-patterns", "How many patterns from n bits?", "6", "data", "Binary numbers", "cs.base", { kind: "bitsNeeded" }, "2-DA-07"),

  /* ---------------- Grade 7 ---------------- */
  S("cs-g7-py-functions", "Python functions and return values", "7", "coding", "Functions", "cs.program", P("py", "func"), "2-AP-14"),
  S("cs-g7-py-while", "Python while loops", "7", "coding", "Loops", "cs.program", P("py", "whiles"), "2-AP-12"),
  S("cs-g7-py-strings", "Python strings: index, slice, length", "7", "coding", "Strings", "cs.program", P("py", "string"), "2-AP-11"),
  S("cs-g7-truth-table", "Truth tables", "7", "theory", "Boolean logic", "cs.boolean", { kind: "count" }),
  S("cs-g7-hex", "Hexadecimal and decimal", "7", "data", "Number bases", "cs.base", { kind: "hex2dec" }),
  S("cs-g7-dec2hex", "Decimal to hexadecimal", "7", "data", "Number bases", "cs.base", { kind: "dec2hex" }),
  S("cs-g7-selection", "Selection sort passes", "7", "algorithms", "Sorting", "cs.sort", { alg: "selection" }, "2-AP-13"),
  S("cs-g7-stack", "Stacks: push and pop", "7", "algorithms", "Data structures", "cs.stackQueue", { kind: "stack" }),
  S("cs-g7-image-size", "Image file sizes", "7", "data", "Storage", "cs.bytes", { kind: "image" }, "2-DA-07"),
  S("cs-g7-knn", "Nearest-neighbour classifier", "7", "theory", "Artificial intelligence", "cs.ai", { kind: "knn" }),
  S("cs-g7-os", "Operating systems", "7", "systems", "Operating systems", "cs.concept", { bank: "os" }, "2-CS-02"),

  /* ---------------- Grade 8 ---------------- */
  S("cs-g8-js-loops", "JavaScript for loops", "8", "coding", "Loops", "cs.program", P("js", "loop"), "2-AP-12"),
  S("cs-g8-js-nested", "JavaScript nested loops", "8", "coding", "Loops", "cs.program", P("js", "nested")),
  S("cs-g8-js-print", "JavaScript: list every output", "8", "coding", "Loops", "cs.program", P("js", "printloop")),
  S("cs-g8-insertion", "Insertion sort passes", "8", "algorithms", "Sorting", "cs.sort", { alg: "insertion" }),
  S("cs-g8-hexcol", "Hex colour codes", "8", "data", "Pixels & colour", "cs.pixels", { kind: "hexcol" }),
  S("cs-g8-gates", "Logic gate circuits", "8", "theory", "Logic gates", "cs.gates", { ask: "out" }, "2-CS-02"),
  S("cs-g8-rle-saving", "Does compression help? RLE lengths", "8", "data", "Compression", "cs.rle", { kind: "saved" }),
  S("cs-g8-caesar-shift", "Crack the Caesar shift", "8", "data", "Encryption", "cs.cipher", { kind: "caesarShift" }, "2-NI-06"),
  S("cs-g8-ip", "Valid IP addresses", "8", "systems", "Networks & the internet", "cs.netmath", { kind: "ip" }, "2-NI-04"),
  S("cs-g8-netpro", "Internet protocols: DNS, TCP, HTTPS", "8", "systems", "Networks & the internet", "cs.concept", { bank: "netpro" }, "2-NI-04"),
  S("cs-g8-accuracy", "Model accuracy", "8", "theory", "Artificial intelligence", "cs.ai", { kind: "accuracy" }),

  /* ---------------- Grade 9 ---------------- */
  S("cs-g9-recursion", "Trace recursive functions", "9", "coding", "Recursion", "cs.program", P("py", "recursion"), "3A-AP-15"),
  S("cs-g9-bigo", "Big-O of loops", "9", "algorithms", "Efficiency", "cs.bigO", {}, "3A-AP-15"),
  S("cs-g9-search-worst", "Worst-case searches", "9", "algorithms", "Searching", "cs.search", { kind: "worst" }),
  S("cs-g9-queue", "Queues: enqueue and dequeue", "9", "algorithms", "Data structures", "cs.stackQueue", { kind: "queue" }),
  S("cs-g9-debug-py", "Find the bug (Python)", "9", "coding", "Debugging", "cs.debugCode", { lang: "py" }, "3A-AP-21"),
  S("cs-g9-vigenere-enc", "Vigenère cipher: encrypt", "9", "data", "Encryption", "cs.cipher", { kind: "vigEnc" }, "3A-NI-06"),
  S("cs-g9-bin-hex", "Binary to hexadecimal", "9", "data", "Number bases", "cs.base", { kind: "bin2hex" }),
  S("cs-g9-crypto", "Encryption, hashing and signatures", "9", "citizenship", "Cybersecurity", "cs.concept", { bank: "crypto" }, "3A-NI-06"),
  S("cs-g9-password-strength", "Which password is strongest?", "9", "citizenship", "Cybersecurity", "cs.password", { kind: "strongest" }, "3A-NI-05"),
  S("cs-g9-binary-add", "Binary addition", "9", "data", "Binary numbers", "cs.base", { kind: "add" }),

  /* ---------------- Grade 10 ---------------- */
  S("cs-g10-bfs", "Breadth-first search order", "10", "algorithms", "Graphs", "cs.graph", { kind: "bfs" }, "3A-AP-13"),
  S("cs-g10-dfs", "Depth-first search order", "10", "algorithms", "Graphs", "cs.graph", { kind: "dfs" }, "3A-AP-13"),
  S("cs-g10-tree-traverse", "Tree traversals", "10", "algorithms", "Data structures", "cs.tree", { kind: "traverse" }),
  S("cs-g10-gate-count", "Truth tables for circuits", "10", "theory", "Logic gates", "cs.gates", { ask: "count" }),
  S("cs-g10-transfer", "Download times", "10", "systems", "Networks & the internet", "cs.bytes", { kind: "transfer" }),
  S("cs-g10-sort-swaps", "Counting swaps in sorting", "10", "algorithms", "Sorting", "cs.sort", { alg: "bubble", swaps: true }),
  S("cs-g10-ai-ethics", "AI ethics: bias, privacy, deepfakes", "10", "citizenship", "Artificial intelligence", "cs.concept", { bank: "aiEthics" }, "3A-IC-24"),
  S("cs-g10-js-functions", "JavaScript functions", "10", "coding", "Functions", "cs.program", P("js", "func")),
  S("cs-g10-arch", "Inside the CPU", "10", "systems", "Computer architecture", "cs.concept", { bank: "arch" }, "3A-CS-02"),

  /* ---------------- Grade 11 ---------------- */
  S("cs-g11-twos-dec", "Two's complement to decimal", "11", "data", "Binary numbers", "cs.twos", { kind: "toDec" }),
  S("cs-g11-twos-bin", "Negative numbers in two's complement", "11", "data", "Binary numbers", "cs.twos", { kind: "toBin" }),
  S("cs-g11-subnet", "Hosts in a subnet", "11", "systems", "Networks & the internet", "cs.netmath", { kind: "hosts" }, "3B-NI-03"),
  S("cs-g11-vigenere-dec", "Vigenère cipher: decrypt", "11", "data", "Encryption", "cs.cipher", { kind: "vigDec" }),
  S("cs-g11-hash", "Hash tables and linear probing", "11", "algorithms", "Data structures", "cs.hash"),
  S("cs-g11-bst", "Binary search trees", "11", "algorithms", "Data structures", "cs.tree", { kind: "insert" }, "3B-AP-12"),
  S("cs-g11-debug-js", "Find the bug (JavaScript)", "11", "coding", "Debugging", "cs.debugCode", { lang: "js" }),
  S("cs-g11-bool-simplify", "Boolean laws", "11", "theory", "Boolean logic", "cs.boolean", { kind: "simplify" }),
  S("cs-g11-ethics", "Copyright, open source and ethics", "11", "citizenship", "Ethics & law", "cs.concept", { bank: "ethics" }, "3A-IC-29"),
  S("cs-g11-guess-time", "How long to crack a PIN?", "11", "citizenship", "Cybersecurity", "cs.password", { kind: "guessTime" }),

  /* ---------------- Grade 12 ---------------- */
  S("cs-g12-dijkstra", "Shortest weighted routes", "12", "algorithms", "Graphs", "cs.graph", { kind: "weighted" }, "3B-AP-10"),
  S("cs-g12-hops", "Fewest hops between nodes", "12", "algorithms", "Graphs", "cs.graph", { kind: "hops" }),
  S("cs-g12-dfa", "Finite automata: accept or reject?", "12", "theory", "Automata", "cs.automaton", { ask: "accept" }),
  S("cs-g12-regex", "Regular expressions", "12", "theory", "Regular expressions", "cs.regex"),
  S("cs-g12-precision", "Precision and recall", "12", "theory", "Artificial intelligence", "cs.ai", { kind: "accuracy" }),
  S("cs-g12-py-lists", "Python list algorithms", "12", "coding", "Lists", "cs.program", P("py", "list")),
  S("cs-g12-swe", "Software engineering practices", "12", "systems", "Software engineering", "cs.concept", { bank: "swe" }, "3B-AP-20"),
  S("cs-g12-overflow", "Overflow in 8-bit arithmetic", "12", "data", "Binary numbers", "cs.twos", { kind: "overflow" }),

  /* ---------------- College ---------------- */
  S("cs-col-dfa-multi", "Which strings does the DFA accept?", "college", "theory", "Automata", "cs.automaton", { ask: "multi" }),
  S("cs-col-dfa-state", "Trace a DFA's final state", "college", "theory", "Automata", "cs.automaton", { ask: "state" }),
  S("cs-col-regex", "Regular expression matching", "college", "theory", "Regular expressions", "cs.regex"),
  S("cs-col-bool-simplify", "Boolean simplification", "college", "theory", "Boolean logic", "cs.boolean", { kind: "simplify" }),
  S("cs-col-gates", "Universal gates: NAND, NOR, XOR", "college", "theory", "Logic gates", "cs.gates", { ask: "count" }),
  S("cs-col-theory", "Computability and complexity", "college", "theory", "Theory of computation", "cs.concept", { bank: "theory" }),
  S("cs-col-js-recursion", "Recursion in JavaScript", "college", "coding", "Recursion", "cs.program", P("js", "recursion")),
  S("cs-col-hash", "Hashing with collisions", "college", "algorithms", "Data structures", "cs.hash"),
  S("cs-col-bits-needed", "Bits needed to encode values", "college", "data", "Information", "cs.base", { kind: "bitsNeeded" }),
  S("cs-col-bigo", "Asymptotic complexity", "college", "algorithms", "Efficiency", "cs.bigO"),
  ...MORE,
];
