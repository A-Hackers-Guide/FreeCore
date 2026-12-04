// English language arts: Pre-K-5 part + grades 6-college part.
import * as early from "./early.js";
import * as upper from "./upper.js";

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
export const GENERATORS = { ...early.GENERATORS, ...upper.GENERATORS };
export const SKILLS = [...early.SKILLS, ...upper.SKILLS];
export const VISUALS = { ...early.VISUALS, ...upper.VISUALS };
