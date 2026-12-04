// FreeArithmetic: Social studies subject. Generator prefix "soc.", skill ids "soc-".
// Parts: gen-facts (fact banks, sorting, sequencing), gen-maps (maps, directions, coordinates, world),
// gen-places (states, countries, time zones), gen-time (timelines, centuries, amendments, lawmaking, Electoral College),
// gen-econ (economics), gen-data (population, voting); visuals.js draws the social-* SVG visuals.
import { GENERATORS as FACTS } from "./gen-facts.js";
import { GENERATORS as MAPS } from "./gen-maps.js";
import { GENERATORS as PLACES } from "./gen-places.js";
import { GENERATORS as TIME } from "./gen-time.js";
import { GENERATORS as ECON } from "./gen-econ.js";
import { GENERATORS as DATA } from "./gen-data.js";
import { SKILLS } from "./skills.js";
import { VISUALS } from "./visuals.js";

export const SUBJECT = {
  id: "social", name: "Social studies", categories: [
    { id: "community", name: "Community & citizenship" }, { id: "geography", name: "Geography & maps" },
    { id: "ushistory", name: "U.S. history" }, { id: "worldhistory", name: "World history" },
    { id: "civics", name: "Civics & government" }, { id: "economics", name: "Economics" },
    { id: "cultures", name: "Cultures & world religions" },
  ],
};

export const GENERATORS = { ...FACTS, ...MAPS, ...PLACES, ...TIME, ...ECON, ...DATA };
export { SKILLS, VISUALS };
