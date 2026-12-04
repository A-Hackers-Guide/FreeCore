// Science: merges the life/earth/space part, the physical/chemistry/physics part and the extra (more-*) parts.
import * as life from "./life.js";
import * as phys from "./physical.js";
import * as moreElem from "./more-elem.js";
import * as moreHigh from "./more-high.js";
import { polishGenerators } from "./more-util.js";

export const SUBJECT = {
  id: "science", name: "Science", categories: [
    { id: "method", name: "Scientific method & engineering" },
    { id: "physical", name: "Physical science" },
    { id: "life", name: "Life science & biology" },
    { id: "body", name: "Human body & anatomy" },
    { id: "earth", name: "Earth science" },
    { id: "space", name: "Space science" },
    { id: "environment", name: "Ecology & environment" },
    { id: "chemistry", name: "Chemistry" },
    { id: "physics", name: "Physics" },
  ],
};
export const GENERATORS = polishGenerators({ ...life.GENERATORS, ...phys.GENERATORS, ...moreElem.GENERATORS, ...moreHigh.GENERATORS });
export const SKILLS = [...life.SKILLS, ...phys.SKILLS, ...moreElem.SKILLS, ...moreHigh.SKILLS];
export const VISUALS = { ...life.VISUALS, ...phys.VISUALS };
export { ELEMENTS } from "./physical.js";
export { GLOSSARY } from "./glossary.js";
