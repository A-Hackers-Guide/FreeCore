// All FreeArithmetic games. Each is { id, name, icon, desc, players, input, art, howTo, mount }.
// (target and pairs are selfContained: they make their own puzzles / load a
// glossary and ignore ctx.next.)
import race from "./race.js";
import tower from "./tower.js";
import catchGame from "./catch.js";
import memory from "./memory.js";
import numberline from "./numberline.js";
import target from "./target.js";
import bubble from "./bubble.js";
import quiz from "./quiz.js";
import lava from "./lava.js";
import garden from "./garden.js";
import rocket from "./rocket.js";
import dungeon from "./dungeon.js";
import pairs from "./pairs.js";

export const GAMES = [race, bubble, quiz, tower, catchGame, memory, numberline, target, lava, garden, rocket, dungeon, pairs];
export const gameById = (id) => GAMES.find((g) => g.id === id);
