// Science: merges the life/earth/space part and the physical/chemistry/physics part.
import * as life from "./life.js";
import * as phys from "./physical.js";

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
export const GENERATORS = { ...life.GENERATORS, ...phys.GENERATORS };
export const SKILLS = [...life.SKILLS, ...phys.SKILLS];
export const VISUALS = { ...life.VISUALS, ...phys.VISUALS };
export { ELEMENTS } from "./physical.js";
