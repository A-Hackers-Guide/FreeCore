// English language arts: Pre-K-5 part + grades 6-college part.
import * as early from "./early.js";
import * as upper from "./upper.js";
import { GLOSSARY } from "./glossary.js";
import { vocabGen } from "../../engine/vocab.js";

export const SUBJECT = {
  id: "ela", name: "English", categories: [
    { id: "phonics", name: "Phonics & phonemic awareness" },
    { id: "sightwords", name: "Sight words & fluency" },
    { id: "spelling", name: "Spelling" },
    { id: "vocab", name: "Vocabulary & word study" },
    { id: "grammar", name: "Grammar & usage" },
    { id: "punctuation", name: "Punctuation & capitalisation" },
    { id: "reading", name: "Reading comprehension" },
    { id: "literature", name: "Literature & poetry" },
    { id: "writing", name: "Writing & rhetoric" },
    { id: "figurative", name: "Figurative language" },
    { id: "research", name: "Research & media literacy" },
  ],
};
export const GENERATORS = { ...early.GENERATORS, ...upper.GENERATORS, "ela.vocab": vocabGen(GLOSSARY) };
// English vocabulary skills from glossary.js, one per grade band.
const V = (grade, from, to, name) => ({ id: "ela-vocab-" + grade, name, grade, category: "vocab", topic: "English vocabulary", gen: "ela.vocab", params: { from, to } });
export const VOCAB_SKILLS = [
  V("k", "prek", "1", "Reading and writing words (Pre-K–1)"),
  V("2", "2", "3", "English vocabulary (grades 2–3)"),
  V("4", "4", "5", "English vocabulary (grades 4–5)"),
  V("6", "6", "8", "English vocabulary (grades 6–8)"),
  V("9", "9", "10", "English vocabulary (grades 9–10)"),
  V("11", "11", "12", "English vocabulary (grades 11–12)"),
  V("college", "college", "college", "English vocabulary (college)"),
];
export const SKILLS = [...early.SKILLS, ...upper.SKILLS, ...VOCAB_SKILLS];
export const VISUALS = { ...early.VISUALS, ...upper.VISUALS };
