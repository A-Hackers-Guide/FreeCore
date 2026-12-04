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
import * as ko from "./korean.js";
import * as ar from "./arabic.js";
import * as hi from "./hindi.js";
import * as ru from "./russian.js";

export const SUBJECT = {
  id: "languages", name: "Languages", categories: [
    { id: "spanish", name: "Spanish" }, { id: "french", name: "French" }, { id: "german", name: "German" },
    { id: "italian", name: "Italian" }, { id: "portuguese", name: "Portuguese" }, { id: "japanese", name: "Japanese" },
    { id: "chinese", name: "Mandarin Chinese" }, { id: "latin", name: "Latin" }, { id: "esl", name: "English as a new language" },
    { id: "korean", name: "Korean" }, { id: "arabic", name: "Arabic" }, { id: "hindi", name: "Hindi" }, { id: "russian", name: "Russian" },
  ],
};
const PARTS = [es, fr, de, it, pt, ja, zh, la, en, ko, ar, hi, ru];
export const GENERATORS = Object.assign({}, COMMON, ...PARTS.map((m) => m.GENERATORS || {}));
export const SKILLS = PARTS.flatMap((m) => m.SKILLS);
export const VISUALS = {};
export { LANGS };
