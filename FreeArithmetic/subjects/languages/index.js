// FreeArithmetic Languages subject: merges the per-language files.
import { GENERATORS as COMMON, LANGS } from "./generators.js";
import * as es from "./spanish.js";
import * as fr from "./french.js";
import * as de from "./german.js";
import * as it from "./italian.js";
import * as pt from "./portuguese.js";
import * as ja from "./japanese.js";
import * as zh from "./chinese.js";
import * as la from "./latin.js";
import * as en from "./esl.js";

export const SUBJECT = {
  id: "languages", name: "Languages", categories: [
    { id: "spanish", name: "Spanish" }, { id: "french", name: "French" }, { id: "german", name: "German" },
    { id: "italian", name: "Italian" }, { id: "portuguese", name: "Portuguese" }, { id: "japanese", name: "Japanese" },
    { id: "chinese", name: "Mandarin Chinese" }, { id: "latin", name: "Latin" }, { id: "esl", name: "English as a new language" },
  ],
};
const PARTS = [es, fr, de, it, pt, ja, zh, la, en];
export const GENERATORS = Object.assign({}, COMMON, ...PARTS.map((m) => m.GENERATORS || {}));
export const SKILLS = PARTS.flatMap((m) => m.SKILLS);
export const VISUALS = {};
export { LANGS };
