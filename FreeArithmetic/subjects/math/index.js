// Maths: the generator modules in gen/ (their skills use `subject` = a maths strand,
// which becomes the category here).
import * as early from "../../gen/early.js";
import * as elem from "../../gen/elem.js";
import * as middle from "../../gen/middle.js";
import * as algebra from "../../gen/algebra.js";
import * as geometry from "../../gen/geometry.js";
import * as advanced from "../../gen/advanced.js";
import * as misc from "../../gen/misc.js";
import * as college from "../../gen/college.js";
import { SUBJECTS } from "../../engine/contract.js";

const MODS = [early, elem, middle, algebra, geometry, advanced, misc, college];
export const SUBJECT = { id: "math", name: "Maths", categories: SUBJECTS.map((s) => ({ id: s.id, name: s.name })) };
export const GENERATORS = Object.assign({}, ...MODS.map((m) => m.GENERATORS));
export const SKILLS = MODS.flatMap((m) => m.SKILLS.map((s) => ({ ...s, category: s.category || s.subject })));
export const VISUALS = {};
