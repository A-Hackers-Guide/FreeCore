// All FreeArithmetic games. Each is { id, name, icon, desc, players, input, art, howTo, mount }.
// (target is selfContained: it makes its own number puzzles and ignores ctx.next.)
import race from "./race.js";
import tower from "./tower.js";
import catchGame from "./catch.js";
import memory from "./memory.js";
import numberline from "./numberline.js";
import target from "./target.js";
import bubble from "./bubble.js";
import quiz from "./quiz.js";
import lava from "./lava.js";

export const GAMES = [race, bubble, quiz, tower, catchGame, memory, numberline, target, lava];
export const gameById = (id) => GAMES.find((g) => g.id === id);
