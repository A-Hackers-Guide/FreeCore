// CS extra skills, part A: Pre-K to grade 6 (unplugged thinking, loops, data, early coding).
// Every question is generated procedurally from small data, and problem.data holds what
// tests need to recompute the answer. All text is original.
import { L, mc, num, txt, code, orderQ, clamp, E, S, run, render } from "./util.js";

const G = {};
const ORDN = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"];
const bulbsVis = (bulbs) => ({ type: "cs-lights", bulbs });

/* ============================================================ size order */
export const SIZE_THEMES = [
  ["animals", ["🐜 ant", "🐭 mouse", "🐱 cat", "🐴 horse", "🐘 elephant", "🐋 whale"]],
  ["fruit", ["🍒 cherry", "🍎 apple", "🍍 pineapple", "🍉 watermelon"]],
  ["things", ["🔑 key", "⚽ football", "🚲 bicycle", "🚌 bus", "✈️ aeroplane"]],
  ["sea", ["🦐 shrimp", "🐠 little fish", "🐢 sea turtle", "🦈 shark", "🐋 whale"]],
];
G["cs.sizeOrder"] = {
  lesson: "Computers are very good at **sorting**: putting things in order. Before a computer can sort, someone has to decide the **rule**, such as smallest first.\n\nYou sort things every day. When you line up from shortest to tallest, or stack cups from biggest to smallest, you are following a sorting rule.\n\nLook at all the pictures first. Find the smallest one and put it first. Then find the smallest of the ones that are left, and keep going until every picture has a place.",
  gen(r, level, p = {}) {
    const [theme, list] = r.pick(SIZE_THEMES);
    const n = clamp(L(level, [3, 3, 3, 4, 4]), 2, Math.min(p.max || 4, list.length));
    const idx = r.sample(list.map((_, i) => i), n).sort((a, b) => a - b);
    const big = level >= 4 && r.chance(0.5);
    const items = idx.map((i) => list[i]);
    if (big) items.reverse();
    return orderQ(r, {
      q: `Put these in order from **${big ? "biggest to smallest" : "smallest to biggest"}**. Tap them in order.`,
      items,
      hints: [`Which one is the ${big ? "biggest" : "smallest"}? Put it first.`, `Start with **${items[0]}**.`],
      steps: [`In real life, ${big ? "biggest to smallest" : "smallest to biggest"}: **${items.join(" → ")}**.`],
      data: { theme, big },
    });
  },
};

/* ============================================================ odd one out */
const OCOL = ["red", "blue", "green", "yellow", "purple"], OSH = ["circle", "square", "triangle", "star", "heart"];
G["cs.oddOne"] = {
  lesson: "Computer scientists look for **patterns**: ways that things are the same. Spotting what is the same also helps you spot what is **different**.\n\nThings can be sorted by their **attributes**: colour, shape, size and so on. A red circle and a red square share a colour but not a shape.\n\nTo find the odd one out, check one attribute at a time. Are they all the same colour? Are they all the same shape? The odd one is the only one that does not match the others.",
  gen(r, level, p = {}) {
    const n = clamp(L(level, [3, 4, 4, 4, 5]), 3, p.max || 5);
    const attrs = p.attrs || ["color"];
    const odd = r.pick(attrs), other = odd === "color" ? "shape" : "color";
    const [mainV, oddV] = r.sample(odd === "color" ? OCOL : OSH, 2);
    let others;
    if (level >= 3 && n >= 4) {
      const [x, y] = r.sample(other === "color" ? OCOL : OSH, 2);
      const k = n === 4 ? 2 : r.pick([2, 3]);
      others = r.shuffle([...Array(k).fill(x), ...Array(n - k).fill(y)]);
    } else others = Array(n).fill(r.pick(other === "color" ? OCOL : OSH));
    const oi = r.int(0, n - 1);
    const items = others.map((o, i) => (odd === "color" ? { color: i === oi ? oddV : mainV, shape: o } : { shape: i === oi ? oddV : mainV, color: o }));
    const choices = items.map((it, i) => `${ORDN[i]}: ${it.color} ${it.shape}`);
    return {
      q: "Which one is **different** from all the others?", a: { kind: "choice", index: oi }, choices, keypad: "choice",
      visual: { type: "shapes", items: items.map((it) => ({ name: it.shape, color: it.color })) },
      hints: [`Look at the ${odd === "color" ? "colours" : "shapes"}.`, `Most of them are ${odd === "color" ? mainV : mainV + "s"}.`],
      steps: [`All the others are ${odd === "color" ? mainV : "a " + mainV}, but the ${ORDN[oi]} one is ${odd === "color" ? oddV : "a " + oddV}.`, `**${choices[oi]}**`],
      data: { items, odd },
    };
  },
};

/* ========================================================== repeat & draw */
const DRAW = [["⭐", "stars"], ["❤️", "hearts"], ["🌸", "flowers"], ["🍎", "apples"], ["🐟", "fish"]];
G["cs.repeatDraw"] = {
  lesson: "A **loop** tells a computer to do the same thing again and again. Instead of writing *draw a star, draw a star, draw a star*, we can write **repeat 3 times: draw a star**.\n\nTo count what a loop makes, multiply: if each time round draws 2 stars and it repeats 3 times, that is 2 + 2 + 2 = 6 stars.\n\nOnly the lines pushed in (indented) under **repeat** are repeated. A line before the loop happens just once. A loop inside a loop repeats the whole inner loop each time.",
  gen(r, level, p = {}) {
    const eff = clamp(level + (p.shift || 0), 1, 5);
    const [ic, word] = r.pick(DRAW);
    let pre = 0, rep, body = 0, inner = null;
    if (eff === 1) { rep = r.int(2, 3); body = 1; }
    else if (eff === 2) { rep = r.int(2, 4); body = 2; }
    else if (eff === 3) { rep = r.int(3, 5); body = r.int(2, 3); }
    else if (eff === 4) { pre = r.int(1, 3); rep = r.int(2, 4); body = r.int(2, 3); }
    else { rep = r.int(2, 3); inner = { rep: r.int(2, 3), n: r.int(1, 3) }; pre = r.chance(0.5) ? r.int(1, 2) : 0; }
    const lines = [];
    if (pre) lines.push(`draw ${pre} ${ic}`);
    lines.push(`repeat ${rep} times`);
    if (inner) lines.push(`    repeat ${inner.rep} times`, `        draw ${inner.n} ${ic}`);
    else lines.push(`    draw ${body} ${ic}`);
    const each = inner ? inner.rep * inner.n : body, total = pre + rep * each;
    return {
      q: `A robot follows this program:\n\n${code(lines)}\n\nHow many **${word}** does it draw?`, a: num(total),
      hints: [inner ? `The inner loop draws ${inner.rep} × ${inner.n} = ${each} each time the outer loop goes round.` : `Each time round it draws ${body}.`, `${rep} times round: ${Array(rep).fill(each).join(" + ")}${pre ? `, plus ${pre} at the start` : ""}.`],
      steps: [`${rep} × ${each} = ${rep * each}`, ...(pre ? [`${pre} + ${rep * each} = ${total}`] : []), `It draws **${total}** ${word}.`],
      data: { pre, rep, body, inner },
    };
  },
};

/* ============================================================ hop track */
const HOPPER = [["🐰", "Bunny"], ["🐸", "Frog"], ["🦘", "Kangaroo"], ["🤖", "Robot"]];
G["cs.hopTrack"] = {
  lesson: "A **program** is a list of instructions that are followed in order, one at a time. A robot (or a bunny!) does exactly what the instructions say, nothing more.\n\nOn a number track, **forward** means count up and **back** means count down. Start on the start number, then do each instruction in turn, keeping your finger on where you are.\n\nA **repeat** instruction saves writing: *repeat 3 times: hop forward 2* is the same as hopping forward 2, three times.",
  gen(r, level, p = {}) {
    const max = p.max || 10;
    const [ic, name] = r.pick(HOPPER);
    for (let t = 0; t < 200; t++) {
      const start = r.int(0, Math.floor(max / 2));
      const moves = [];
      const big = Math.max(2, Math.floor(max / 4));
      if (p.loops && level >= 3) {
        moves.push({ rep: r.int(2, level >= 5 ? 4 : 3), d: r.int(1, Math.min(3, big)) });
        if (level >= 4) moves.push({ rep: 1, d: -r.int(1, big) });
        if (level >= 5 && r.chance(0.5)) moves.push({ rep: 1, d: r.int(1, 2) });
      } else {
        const k = L(level, [1, 2, 2, 3, 3]);
        for (let i = 0; i < k; i++) moves.push({ rep: 1, d: (p.back && level >= 3 && i > 0 && r.chance(0.6) ? -1 : 1) * r.int(1, big) });
        if (p.back && level >= 3 && moves.every((m) => m.d > 0) && k > 1) moves[k - 1].d = -moves[k - 1].d;
      }
      let pos = start, okk = true;
      for (const m of moves) for (let i = 0; i < m.rep; i++) { pos += m.d; if (pos < 0 || pos > max) okk = false; }
      if (!okk) continue;
      const say = (m) => `hop ${m.d > 0 ? "forward" : "back"} ${Math.abs(m.d)}`;
      const lines = moves.flatMap((m) => (m.rep > 1 ? [`repeat ${m.rep} times`, `    ${say(m)}`] : [say(m)]));
      return {
        q: `${ic} ${name} starts on **${start}**. It follows these steps:\n\n${code(lines)}\n\nWhere does ${name} stop?`, a: num(pos),
        visual: { type: "numberline", min: 0, max, step: 1, labelEvery: max > 10 ? 2 : 1, points: [{ x: start, label: "start" }] },
        hints: ["Forward means count up, back means count down.", `Start with your finger on ${start}.`],
        steps: [...moves.map((m) => (m.rep > 1 ? `Repeat ${m.rep} times ${say(m)}: that is ${m.d > 0 ? "forward" : "back"} ${m.rep * Math.abs(m.d)} in all.` : `${cap1(say(m))}.`)), `${name} stops on **${pos}**.`],
        data: { start, moves, max },
      };
    }
    throw new Error("hopTrack");
  },
};
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* ============================================================ wrong step */
export const ROUTINES_YOUNG = [
  ["brush your teeth", ["Put toothpaste on the brush", "Brush all your teeth", "Spit and rinse"]],
  ["plant a seed", ["Fill a pot with soil", "Push the seed into the soil", "Water the soil"]],
  ["make a jam sandwich", ["Take two slices of bread", "Spread jam on one slice", "Put the other slice on top"]],
  ["draw a sun", ["Draw a circle", "Colour it yellow", "Draw lines around it for rays"]],
  ["take a photo", ["Open the camera app", "Point the camera at your picture", "Tap the round button"]],
  ["get ready for rain", ["Put on your raincoat", "Put on your wellies", "Open your umbrella outside"]],
  ["wash your hands", ["Turn on the tap", "Rub soap on your hands", "Rinse off the soap", "Dry your hands"]],
  ["go to sleep", ["Put on your pyjamas", "Get into bed", "Turn off the light", "Close your eyes"]],
  ["build a snowman", ["Roll a big snowball", "Roll a smaller snowball", "Put the small ball on top", "Add a carrot nose"]],
  ["send a message on a tablet", ["Open the messages app", "Choose who to send it to", "Type your message", "Press send"]],
  ["feed a pet fish", ["Open the fish food", "Sprinkle a little food on the water", "Close the food pot", "Wash your hands"]],
  ["make a smoothie", ["Put fruit in the blender", "Add milk or juice", "Put the lid on", "Blend until smooth", "Pour it into a cup"]],
  ["save a drawing on the computer", ["Click the File menu", "Click Save", "Type a name for the drawing", "Click OK"]],
  ["post a letter", ["Write the letter", "Fold it into an envelope", "Write the address on the front", "Stick on a stamp", "Drop it in the postbox"]],
];
export const SILLY = ["Hop like a frog", "Put a sock on your ear", "Paint the cat blue", "Sing to a banana", "Wear a pan as a hat", "Bark like a dog", "Put the TV in the fridge", "Tickle a tree", "Count to a million", "Wear your shoes on your hands"];
G["cs.wrongStep"] = {
  lesson: "An **algorithm** is a list of steps that solves a problem, like a recipe. For an algorithm to work, every step must be needed and the steps must be in the right order.\n\n**Debugging** means finding and fixing mistakes in an algorithm or program. A step that does not belong is a bug, and so is a step that is missing.\n\nTo debug, read each step and ask: *does this help with the job?* Then imagine doing the steps one after another. Where would you get stuck?",
  gen(r, level, p = {}) {
    const maxS = p.maxSteps || 5, minS = p.minSteps || 3;
    const pool = ROUTINES_YOUNG.filter(([, s]) => s.length <= maxS && s.length >= minS);
    const want = level <= 2 ? Math.min(...pool.map(([, s]) => s.length)) : level >= 4 ? Math.max(...pool.map(([, s]) => s.length)) : null;
    const pool2 = want ? pool.filter(([, s]) => s.length === want) : pool;
    const [job, steps] = r.pick(pool2);
    const nCh = p.max || 4;
    const mode = p.missing && level >= 3 && r.chance(0.6) ? "missing" : "extra";
    if (mode === "extra") {
      const silly = r.pick(SILLY);
      const at = r.int(0, steps.length);
      const shown = [...steps.slice(0, at), silly, ...steps.slice(at)];
      const choices = shown.map((s, i) => `Step ${i + 1}: ${s}`);
      return {
        q: `These steps should **${job}**, but one step does not belong. Which step is the bug?\n\n${shown.map((s, i) => `${i + 1}. ${s}`).join("\n")}`,
        a: { kind: "choice", index: at }, choices, keypad: "choice",
        hints: [`Imagine you are trying to ${job}. Which step does not help?`, "One step is silly!"],
        steps: [`“${silly}” does not help you ${job}.`, `The bug is **step ${at + 1}**.`],
        data: { job, mode, shown, at },
      };
    }
    const miss = r.int(0, steps.length - 1);
    const shown = steps.map((s, i) => (i === miss ? "❓ (missing step)" : s));
    const others = ROUTINES_YOUNG.filter(([j]) => j !== job).flatMap(([, s]) => s).filter((s) => !steps.includes(s));
    const wr = level >= 4 ? [...r.sample(others, 2), ...r.sample(SILLY, 2)] : r.sample(SILLY, 3);
    return mc(r, {
      q: `These steps should **${job}**, but one step is missing. Which step goes in the gap?\n\n${shown.map((s, i) => `${i + 1}. ${s}`).join("\n")}`,
      correct: steps[miss], wrongs: wr, n: nCh,
      hints: ["Read the step before the gap and the step after it.", `What must happen between “${steps[miss - 1] || "the start"}” and “${steps[miss + 1] || "the end"}”?`],
      steps: [`The missing step ${miss + 1} is: **${steps[miss]}**.`],
      data: { job, mode, miss },
    });
  },
};

/* ============================================================ sort groups */
export const GROUPS = {
  Fruit: ["🍌 banana", "🍎 apple", "🍇 grapes", "🍒 cherries", "🍐 pear", "🍓 strawberry"],
  Vehicles: ["🚗 car", "🚌 bus", "🚲 bicycle", "🚂 train", "✈️ aeroplane", "⛵ sailing boat"],
  Animals: ["🐶 dog", "🐱 cat", "🐮 cow", "🐷 pig", "🐸 frog", "🦁 lion"],
  Clothes: ["🎩 hat", "🧦 socks", "👟 trainers", "🧣 scarf", "🧤 gloves", "🧥 coat"],
  "Music makers": ["🥁 drum", "🎸 guitar", "🎺 trumpet", "🎻 violin", "🎹 piano"],
  "Computer things": ["💻 laptop", "📱 phone", "🖨️ printer", "⌨️ keyboard", "🖱️ computer mouse"],
};
G["cs.sortGroup"] = {
  lesson: "Sorting things into **groups** is something computers do all the time. An email app sorts messages into folders. A music app groups songs by singer.\n\nTo sort, we need a **rule** for each group: *fruit*, *animals*, *things you wear*. Then we look at each thing and ask which rule it fits.\n\nEvery thing goes in exactly one group here, so look for the group where it really belongs.",
  gen(r, level, p = {}) {
    const k = clamp(L(level, [2, 2, 3, 3, 4]), 2, p.max || 4);
    const names = r.sample(Object.keys(GROUPS), k);
    if (level <= 3) {
      const g = r.pick(names), item = r.pick(GROUPS[g]);
      return mc(r, {
        q: `We are sorting things into groups: ${names.map((x) => `**${x}**`).join(", ")}.\n\nWhich group does **${item}** go in?`,
        correct: g, wrongs: names.filter((x) => x !== g), n: k,
        hints: [`What is a ${item.split(" ").slice(1).join(" ")}? Is it something you eat, ride, wear...?`],
        steps: [`${item} belongs in **${g}**.`], data: { item, names },
      });
    }
    const g = r.pick(names), item = r.pick(GROUPS[g]);
    const wr = names.filter((x) => x !== g).map((x) => r.pick(GROUPS[x]));
    return mc(r, {
      q: `Which one belongs in the **${g}** group?`, correct: item, wrongs: wr, n: k,
      hints: [`Think about what all ${g.toLowerCase()} have in common.`],
      steps: [`${item} is one of the ${g.toLowerCase()}.`, `**${item}**`], data: { g, names },
    });
  },
};

/* ================================================================ lights */
const LIGHT_UNITS = [["10", "01"], ["10", "110", "100", "011"], ["1100", "110", "1000", "0110"], ["1110", "1000", "1101", "1001"], ["11010", "10010", "1110", "11000", "10110"]];
const isPrimitive = (u) => { for (let d = 1; d < u.length; d++) if (u.length % d === 0 && u.slice(0, d).repeat(u.length / d) === u) return false; return true; };
G["cs.lights"] = {
  lesson: (p = {}) => (p.kind === "count"
    ? "A light can be **on** or **off**: just two choices. Computers use this idea for everything they store. Each tiny switch inside a computer is either on or off.\n\nComputer scientists often write **1** for on and **0** for off.\n\nTo count the lights that are on, point at each light in turn and count only the bright ones."
    : "Lights that flash in a **pattern** repeat the same group again and again: on, off, on, off... A computer can flash a pattern forever with a loop.\n\nTo find what comes next, look for the group that repeats. Say it out loud: *on, on, off, on, on, off*.\n\nThen keep the pattern going from where it stops."),
  gen(r, level, p = {}) {
    if (p.kind === "count") {
      const n = L(level, [3, 4, 5, 6, 8]);
      let bulbs; do { bulbs = Array.from({ length: n }, () => (r.chance(0.5) ? 1 : 0)); } while (!bulbs.includes(1) || !bulbs.includes(0));
      const askOn = level <= 3 || r.chance(0.5);
      const c = bulbs.filter((b) => b === (askOn ? 1 : 0)).length;
      return { q: `How many lights are **${askOn ? "ON" : "OFF"}**?`, a: num(c), visual: bulbsVis(bulbs), hints: [askOn ? "The ON lights are bright yellow." : "The OFF lights are dark grey."], steps: [`Count them: **${c}**.`], data: { bulbs, askOn } };
    }
    const unit = r.pick(L(level, LIGHT_UNITS)).split("").map(Number);
    const len = unit.length * 2 + r.int(0, unit.length - 1);
    const seq = Array.from({ length: len }, (_, i) => unit[i % unit.length]);
    const next = unit[len % unit.length];
    return mc(r, {
      q: "These lights flash in a repeating pattern. Is the **next** light on or off?", correct: next ? "On" : "Off", wrongs: [next ? "Off" : "On"], n: 2,
      visual: bulbsVis([...seq, -1]),
      hints: [`The pattern that repeats is: ${unit.map((b) => (b ? "on" : "off")).join(", ")}.`],
      steps: [`The group ${unit.map((b) => (b ? "on" : "off")).join(", ")} repeats, so the next light is **${next ? "on" : "off"}**.`],
      data: { seq, unit },
    });
  },
};

/* ============================================================== find loop */
const ACT = ["👏 clap", "🦶 stomp", "🐸 jump", "🌀 spin", "👋 wave"];
G["cs.findLoop"] = {
  lesson: "When a list of actions repeats the same group over and over, we can write it as a **loop**. *Clap, stomp, clap, stomp, clap, stomp* is the group **clap, stomp** repeated **3 times**.\n\nTo find the loop, look for the shortest group of actions that keeps coming back. Then count how many times it appears.\n\nLoops make programs shorter and easier to change: to dance for longer, just change the number of repeats.",
  gen(r, level, p = {}) {
    const eff = clamp(level + (p.shift || 0), 1, 5);
    const ulen = L(eff, [2, 2, 3, 3, 4]), reps = r.int(L(eff, [2, 3, 3, 3, 3]), L(eff, [3, 3, 4, 5, 5]));
    let unit;
    for (let t = 0; t < 100; t++) { unit = Array.from({ length: ulen }, () => r.int(0, ACT.length - 1)); if (isPrimitiveArr(unit)) break; }
    const seq = Array.from({ length: ulen * reps }, (_, i) => unit[i % ulen]);
    const show = seq.map((a) => ACT[a].split(" ")[0]).join(" ");
    const key = ACT.filter((_, i) => seq.includes(i)).join(", ");
    const lbl = (o) => `repeat ${o.rep} times: ${o.unit.map((a) => ACT[a].split(" ")[1]).join(", ")}`;
    if (eff >= 3 && r.chance(0.5)) {
      const rot = [...unit.slice(1), unit[0]];
      const wr = [{ rep: reps + 1, unit }, { rep: reps - 1, unit }, { rep: reps, unit: rot }, { rep: reps, unit: unit.slice(0, -1) }, { rep: reps * ulen, unit: [unit[0]] }].filter((o) => o.rep >= 1 && o.unit.length >= 1);
      return mc(r, {
        q: `Here is a dance:\n\n**${show}**\n\n(${key})\n\nWhich loop makes exactly this dance?`, correct: { rep: reps, unit }, wrongs: wr, n: 4, label: lbl,
        hints: ["Find the group of moves that keeps coming back.", `The dance has ${seq.length} moves in all.`],
        steps: [`The group ${unit.map((a) => ACT[a].split(" ")[1]).join(", ")} appears ${reps} times.`, `**${lbl({ rep: reps, unit })}**`],
        data: { seq, mode: "pick" },
      });
    }
    return {
      q: `Here is a dance:\n\n**${show}**\n\n(${key})\n\nIt is one group of moves repeated. How many times does the group repeat?`, a: num(reps),
      hints: ["Find the shortest group of moves that keeps coming back.", `The group is ${unit.map((a) => ACT[a].split(" ")[1]).join(", ")}.`],
      steps: [`The group has ${ulen} moves and the dance has ${seq.length} moves.`, `${seq.length} ÷ ${ulen} = **${reps}** repeats.`],
      data: { seq, mode: "count" },
    };
  },
};
function isPrimitiveArr(u) { for (let d = 1; d < u.length; d++) if (u.length % d === 0 && u.every((x, i) => x === u[i % d])) return false; return true; }

/* ========================================================= compress loop */
const ARR = { R: "→", L: "←", U: "↑", D: "↓" };
export function expandProg(prog) { const out = []; for (const t of prog) { if (typeof t === "string") out.push(t); else for (let i = 0; i < t.rep; i++) out.push(...expandProg(t.body)); } return out; }
const progLabel = (prog) => prog.map((t) => (typeof t === "string" ? ARR[t] : `repeat ${t.rep} × (${progLabel(t.body)})`)).join(" ");
G["cs.compressLoop"] = {
  lesson: "Long programs full of the same moves are hard to read and easy to get wrong. A **loop** packs them up: *repeat 3 × (→ ↑)* means → ↑ → ↑ → ↑.\n\nTo check a loop program, **unpack** it: write out the moves inside the brackets as many times as the number says, then compare with the long program move by move.\n\nA loop can even go inside another loop. Unpack the inside loop first, then the outside one.",
  gen(r, level, p = {}) {
    const eff = clamp(level + (p.shift || 0), 1, 5);
    const dirs = r.sample(["R", "U", "L", "D"], 3);
    for (let t = 0; t < 60; t++) {
      let correct;
      const rep = r.int(2, eff >= 3 ? 4 : 3);
      if (eff <= 2) correct = [{ rep, body: [dirs[0], ...(eff === 2 ? [dirs[1], dirs[1]] : [dirs[1]])] }];
      else if (eff === 3) correct = [{ rep, body: [...Array(r.int(1, 3)).fill(dirs[0]), ...Array(r.int(1, 2)).fill(dirs[1])] }];
      else if (eff === 4) correct = [dirs[2], { rep, body: [...Array(r.int(1, 2)).fill(dirs[0]), dirs[1]] }];
      else correct = [{ rep: r.int(2, 3), body: [{ rep: r.int(2, 3), body: [dirs[0]] }, dirs[1]] }];
      const seq = expandProg(correct);
      if (seq.length > 16) continue;
      const bump = (pr, f) => JSON.parse(JSON.stringify(pr), (k, v) => v);
      const loopAt = correct.findIndex((x) => typeof x !== "string");
      const L0 = correct[loopAt];
      const variants = [];
      const mk = (fn) => { const c = bump(correct); fn(c[loopAt], c); variants.push(c); };
      mk((lp) => { lp.rep += 1; });
      mk((lp) => { if (lp.rep > 2) lp.rep -= 1; else lp.rep += 2; });
      mk((lp) => { lp.body.reverse(); });
      mk((lp) => { const i = lp.body.findIndex((x) => typeof x === "string"); lp.body[i] = dirs[2] === lp.body[i] ? dirs[0] : dirs[2]; });
      mk((lp) => { if (typeof lp.body[0] === "string") lp.body.push(lp.body[0]); else lp.body[0].rep += 1; });
      if (eff === 4) mk((lp, c) => { c.shift(); c.push(dirs[2]); });
      const wr = variants.filter((v) => expandProg(v).join("") !== seq.join(""));
      const labels = new Set([progLabel(correct)]);
      const wr2 = wr.filter((v) => { const l = progLabel(v); if (labels.has(l)) return false; labels.add(l); return true; });
      if (wr2.length < 2) continue;
      return mc(r, {
        q: `A robot needs to make these moves:\n\n**${seq.map((d) => ARR[d]).join(" ")}**\n\nWhich shorter program makes exactly the same moves?`, correct, wrongs: wr2, n: p.max || 4, label: progLabel,
        hints: ["Unpack each choice: write out the moves in the brackets as many times as the number says.", `The long program has ${seq.length} moves. Check the count first.`],
        steps: [`${progLabel(correct)} unpacks to ${seq.map((d) => ARR[d]).join(" ")}.`, `**${progLabel(correct)}**`],
        data: { seq },
      });
    }
    throw new Error("compressLoop");
  },
};

/* ============================================================== sort cards */
const SWORDS = [["ant", "bee", "cat", "dog", "egg", "fox", "goat", "hat", "ink", "jam", "kite", "lion", "moon", "nest", "owl", "pig", "queen", "rain", "sun", "tree", "van", "web", "yak", "zoo"],
  ["cap", "car", "cat", "cab", "can", "cup", "cow", "cot", "bat", "bag", "bed", "bun", "box", "pan", "pen", "pin", "pot", "pup"]];
G["cs.sortCards"] = {
  lesson: (p = {}) => (p.words
    ? "**Alphabetical order** (ABC order) is a sorting rule computers use for names, words and files. Compare the **first letters**: the one that comes earlier in the alphabet goes first.\n\nIf two words start with the same letter, compare their **second** letters, then the third, and so on.\n\nDictionaries, contact lists and file folders are all sorted this way so that things are quick to find."
    : "**Sorting** means putting things in order. Computers sort numbers all the time: high scores, prices, dates.\n\nA simple way to sort: find the smallest card and put it first. Then find the smallest of the cards that are left, and so on, until all the cards are placed.\n\nRead the question carefully: sometimes it asks for **biggest first** instead."),
  gen(r, level, p = {}) {
    const n = clamp(L(level, [3, 4, 5, 5, 6]), 3, p.max || 6);
    let items, rule;
    if (p.words) {
      const pool = level >= 4 ? SWORDS[1] : SWORDS[0];
      if (level >= 4) { const first = r.pick(["c", "b", "p"]); const f = pool.filter((w) => w[0] === first); items = r.sample(f.length >= n ? f : pool, n); }
      else { const byL = new Map(); for (const w of r.shuffle(pool.slice())) if (!byL.has(w[0])) byL.set(w[0], w); items = r.sample([...byL.values()], n); }
      items.sort(); rule = "in ABC order";
    } else {
      const hi = L(level, [10, 20, 50, 99, 200]);
      const s = new Set(); while (s.size < n) s.add(r.int(1, hi));
      items = [...s].sort((a, b) => a - b);
      rule = "from smallest to biggest";
      if (level >= 4 && r.chance(0.5)) { items.reverse(); rule = "from biggest to smallest"; }
    }
    return orderQ(r, {
      q: `Sort these cards **${rule}**. Tap them in order.`, items: items.map(String),
      hints: [p.words ? "Look at the first letter of each word." : `Find the ${rule.includes("biggest to") ? "biggest" : "smallest"} card first.`, `The first card is **${items[0]}**.`],
      steps: [`Sorted ${rule}: **${items.join(", ")}**`], data: { words: !!p.words, rule },
    });
  },
};

/* ============================================================ data chart */
const CHARTS = [
  ["Favourite fruit", "children chose", ["Apple", "Banana", "Grapes", "Orange", "Mango"]],
  ["Pets in our class", "children have a", ["Cat", "Dog", "Fish", "Rabbit", "Hamster"]],
  ["How we get to school", "children come by", ["Walk", "Bus", "Car", "Bike", "Scooter"]],
  ["Favourite app type", "children chose", ["Drawing", "Music", "Games", "Reading", "Puzzles"]],
];
G["cs.dataChart"] = {
  lesson: "Computers help us collect **data** (facts and numbers) and show it in pictures such as **bar charts**. The taller the bar, the bigger the number.\n\nTo read a bar chart, find the bar you want, follow the top of the bar across to the numbers on the side, and read the value.\n\nCharts help us answer questions quickly: which is the most popular? How many more chose one thing than another? How many were asked altogether?",
  gen(r, level) {
    const [title, verb, cats] = r.pick(CHARTS);
    const k = L(level, [3, 3, 4, 4, 5]);
    const labels = r.sample(cats, k);
    const hi = L(level, [6, 8, 10, 12, 15]);
    const s = new Set(); while (s.size < k) s.add(r.int(1, hi));
    const values = r.shuffle([...s]);
    const visual = { type: "bars", labels, values, title };
    const i = r.int(0, k - 1);
    const kind = L(level, ["read", "most", "diff", "total", r.pick(["not", "pair"])]);
    const tot = values.reduce((a, b) => a + b, 0);
    if (kind === "most") {
      const most = r.chance(0.5); const v = most ? Math.max(...values) : Math.min(...values); const j = values.indexOf(v);
      return mc(r, { q: `Look at the chart **${title}**. Which got the **${most ? "most" : "fewest"}** votes?`, correct: labels[j], wrongs: labels.filter((_, x) => x !== j), n: k, visual, hints: [`Look for the ${most ? "tallest" : "shortest"} bar.`], steps: [`${labels[j]} has ${v}.`, `**${labels[j]}**`], data: { labels, values, kind, most } });
    }
    let a, q, st;
    if (kind === "read") { a = values[i]; q = `How many ${verb} **${labels[i]}**?`; st = [`The ${labels[i]} bar reaches ${a}.`]; }
    else if (kind === "diff") { let j; do { j = r.int(0, k - 1); } while (j === i); const [x, y] = values[i] > values[j] ? [i, j] : [j, i]; a = values[x] - values[y]; q = `How many **more** chose ${labels[x]} than ${labels[y]}?`; st = [`${labels[x]}: ${values[x]}, ${labels[y]}: ${values[y]}.`, `${values[x]} − ${values[y]} = ${a}`]; return { q: `Look at the chart **${title}**. ${q}`, a: num(a), visual, hints: ["Read both bars first.", "Then subtract the smaller from the bigger."], steps: [...st, `**${a}** more.`], data: { labels, values, kind, x, y } }; }
    else if (kind === "total") { a = tot; q = "How many votes are there **altogether**?"; st = [`${values.join(" + ")} = ${tot}`]; }
    else if (kind === "not") { a = tot - values[i]; q = `How many did **not** choose ${labels[i]}?`; st = [`Total: ${tot}. ${labels[i]}: ${values[i]}.`, `${tot} − ${values[i]} = ${a}`]; }
    else { let j; do { j = r.int(0, k - 1); } while (j === i); a = values[i] + values[j]; q = `How many chose ${labels[i]} **or** ${labels[j]} altogether?`; st = [`${values[i]} + ${values[j]} = ${a}`]; return { q: `Look at the chart **${title}**. ${q}`, a: num(a), visual, hints: ["Read both bars, then add."], steps: [...st, `**${a}**`], data: { labels, values, kind: "pair", i, j } }; }
    return { q: `Look at the chart **${title}**. ${q}`, a: num(a), visual, hints: ["Find the bar, then read across to the numbers.", ...(kind === "read" ? [] : ["Read every bar you need first."])], steps: [...st, `**${a}**`], data: { labels, values, kind, i } };
  },
};

/* ========================================================== binary count */
const pad = (x, w) => x.toString(2).padStart(w, "0");
const binTxt = (x, w) => txt([...new Set([pad(x, w), x.toString(2)])], { display: pad(x, w) });
G["cs.binaryCount"] = {
  lesson: "**Binary** is counting with only two digits, **0** and **1**. Computers count this way because each switch inside them is off (0) or on (1).\n\nCounting in binary works like a car's mileage counter that only has 0 and 1 on each wheel: 000, 001, 010, 011, 100, 101, 110, 111. When the rightmost digit is already 1 and you add one more, it rolls back to 0 and **carries** 1 to the left.\n\nTrick: to add 1, find the rightmost 0, change it to 1, and change every 1 to its right into 0.",
  gen(r, level, p = {}) {
    const w = p.bits || 4, top = 2 ** w - 1;
    const kind = L(level, ["next", "next", "gap", "before", "plus"]);
    if (kind === "next") { const x = level === 1 ? r.int(0, Math.min(top - 1, 2 ** (w - 1))) : r.int(1, top - 1); return { q: `Counting up in binary, what comes **right after** **${pad(x, w)}**?`, a: binTxt(x + 1, w), keypad: "text", hints: ["Add 1 to the rightmost digit.", "Find the rightmost 0: it becomes 1, and the 1s to its right become 0s."], steps: [`${pad(x, w)} + 1 = **${pad(x + 1, w)}** (that is ${x} + 1 = ${x + 1}).`], data: { kind, w, x } }; }
    if (kind === "gap") { const x = r.int(0, top - 2); return { q: `Fill the gap in this binary count:\n\n**${pad(x, w)}, ${"\\_\\_\\_"}, ${pad(x + 2, w)}**`, a: binTxt(x + 1, w), keypad: "text", hints: ["The missing number is one more than the first number."], steps: [`${pad(x, w)} is ${x}, so the next is ${x + 1} = **${pad(x + 1, w)}**.`], data: { kind, w, x } }; }
    if (kind === "before") { const x = r.int(1, top); return { q: `Counting up in binary, what comes **just before** **${pad(x, w)}**?`, a: binTxt(x - 1, w), keypad: "text", hints: ["Subtract 1.", "Find the rightmost 1: it becomes 0, and the 0s to its right become 1s."], steps: [`${pad(x, w)} − 1 = **${pad(x - 1, w)}** (that is ${x} − 1 = ${x - 1}).`], data: { kind, w, x } }; }
    const k = r.int(2, 3), x = r.int(0, top - k);
    return { q: `Start at **${pad(x, w)}** and count up **${k}** more in binary. Where do you stop?`, a: binTxt(x + k, w), keypad: "text", hints: ["Count up one step at a time.", `${pad(x, w)} → ${pad(x + 1, w)} → ...`], steps: [Array.from({ length: k + 1 }, (_, i) => pad(x + i, w)).join(" → "), `You stop at **${pad(x + k, w)}**.`], data: { kind, w, x, k } };
  },
};

/* =========================================================== table query */
const PNAMES = ["Ada", "Ben", "Cleo", "Dev", "Eli", "Fay", "Gus", "Hana", "Ivo", "Juno", "Kai", "Lola", "Milo", "Nia", "Otis", "Pip"];
const PANIM = ["cat", "dog", "rabbit", "hamster", "parrot"], PCOL = ["black", "white", "brown", "ginger", "grey"];
const condText = (c) => (c.col === "animal" ? `${c.val === "parrot" ? "parrots" : c.val + "s"}` : c.col === "colour" ? `${c.val}` : c.op === ">" ? `older than ${c.val}` : `younger than ${c.val}`);
export const condTest = (row, c) => (c.col === "age" ? (c.op === ">" ? row.age > c.val : row.age < c.val) : row[c.col] === c.val);
G["cs.tableQuery"] = {
  lesson: "A **database** stores information in **tables**. Each row is one record (one pet), and each column is one kind of information (name, animal, colour, age).\n\nA **query** asks the database a question, like *how many pets are cats?* The computer checks every row and counts the ones that match.\n\n**AND** means a row must match **both** rules. **OR** means a row can match **either** rule (or both). *Older than 4* means the age is more than 4, so a pet aged exactly 4 does not count.",
  gen(r, level, p = {}) {
    const mode = p.mode || "and";
    const n = L(level, [5, 6, 6, 7, 8]);
    for (let t = 0; t < 200; t++) {
      const names = r.sample(PNAMES, n);
      const rows = names.map((name) => ({ name, animal: r.pick(PANIM.slice(0, 3 + Math.min(2, level - 1))), colour: r.pick(PCOL), age: r.int(1, 12) }));
      const mk = (col) => (col === "age" ? { col, op: r.pick([">", "<"]), val: r.int(3, 9) } : { col, val: r.pick(rows)[col] });
      let conds, join = "and";
      const kinds = mode === "one" ? ["animal", "age", "colour"] : null;
      if (mode === "one") conds = [mk(level <= 2 ? "animal" : r.pick(kinds))];
      else if (mode === "and") conds = level <= 2 ? [mk(r.pick(["animal", "age"]))] : [mk(r.pick(["animal", "colour"])), mk("age")];
      else { join = level >= 3 ? "or" : "and"; conds = level <= 1 ? [mk("age")] : [mk("animal"), level >= 4 ? mk("colour") : mk("age")]; }
      if (conds.length === 2 && conds[0].col === conds[1].col) continue;
      const hit = rows.filter((row) => (join === "and" ? conds.every((c) => condTest(row, c)) : conds.some((c) => condTest(row, c))));
      if (hit.length === 0 || hit.length === n) continue;
      const q = `How many pets are ${conds.map((c) => `**${condText(c)}**`).join(join === "and" ? " and " : " or ")}?`;
      return {
        q: `Here is a table of pets.\n\n${q}${join === "or" ? " (A pet that matches both still counts once.)" : ""}`, a: num(hit.length),
        visual: { type: "table", head: ["Name", "Animal", "Colour", "Age"], rows: rows.map((x) => [x.name, x.animal, x.colour, x.age]) },
        hints: ["Go down the table one row at a time.", join === "and" && conds.length > 1 ? "A pet must match both rules to count." : join === "or" ? "A pet counts if it matches at least one rule." : "Tick each row that matches, then count the ticks."],
        steps: [`Matching pets: ${hit.map((x) => x.name).join(", ")}.`, `That is **${hit.length}**.`],
        data: { rows, conds, join },
      };
    }
    throw new Error("tableQuery");
  },
};

/* ========================================================= caesar letter */
const AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const shiftC = (c, k) => AZ[((AZ.indexOf(c) + k) % 26 + 26) % 26];
G["cs.caesarLetter"] = {
  lesson: "A **cipher** turns a message into a secret code. One of the oldest is the **shift cipher**: move every letter a fixed number of places along the alphabet.\n\nWith a shift of 3, A becomes D, B becomes E, and so on. When you run off the end, go back round to the start: X becomes A, Y becomes B and Z becomes C. Think of the alphabet written in a circle.\n\nTo **decode**, shift the same number of places **backwards**.",
  gen(r, level) {
    let k, ch, dir = 1, word = null;
    if (level === 1) { k = r.int(1, 2); ch = AZ[r.int(0, 23)]; }
    else if (level === 2) { k = r.int(3, 5); ch = AZ[r.int(0, 25 - k)]; }
    else if (level === 3) { k = r.int(2, 5); ch = AZ[r.int(26 - k, 25)]; }
    else if (level === 4) { k = r.int(1, 5); ch = AZ[r.int(0, 25)]; dir = -1; }
    else { k = r.int(1, 5); word = r.pick(["CAT", "DOG", "SUN", "BOX", "ZIP", "YES", "MAP", "FUN", "WAX", "TOY", "BUG", "JAM"]); }
    if (word) { const out = word.split("").map((c) => shiftC(c, k)).join(""); return { q: `Use a shift of **${k}** (forward, Z goes back round to A). What is the secret code for **${word}**?`, a: txt([out], { display: out }), keypad: "text", hints: ["Shift each letter on its own.", `${word[0]} → ${shiftC(word[0], k)}`], steps: [...word.split("").map((c) => `${c} → ${shiftC(c, k)}`), `Code: **${out}**`], data: { k, word } }; }
    const out = shiftC(ch, dir * k);
    return {
      q: dir > 0 ? `In a shift cipher, every letter moves **${k}** place${k > 1 ? "s" : ""} forward (after Z comes A). What does **${ch}** become?` : `A message was coded by shifting every letter **${k}** place${k > 1 ? "s" : ""} forward. The code letter is **${ch}**. What was the real letter? (Before A comes Z.)`,
      a: txt([out], { display: out }), keypad: "text",
      hints: [dir > 0 ? `Count ${k} letters on from ${ch}.` : `Count ${k} letters back from ${ch}.`, "Picture the alphabet in a circle."],
      steps: [`${ch} ${dir > 0 ? "+" : "−"} ${k} → **${out}**`], data: { k, ch, dir },
    };
  },
};

/* ============================================================ swap trace */
const nv = E.n, vv = E.v;
G["cs.swapTrace"] = {
  lesson: "A **variable** is a named box that holds one value. *set a to 5* puts 5 in box a. *set b to a* **copies** the value from a into b; after that, a and b are separate boxes, so changing a later does not change b.\n\nPutting a new value in a box throws the old value away. That is why swapping two variables needs a **third** box (often called temp): copy a into temp, copy b into a, then copy temp into b.\n\n*change x by 3* means add 3 to x. Trace the program line by line in a little table with one column per variable.",
  gen(r, level, p = {}) {
    const eff = clamp(level + (p.shift || 0), 1, 5);
    const x = r.int(1, 9); let y; do { y = r.int(1, 9); } while (y === x);
    let prog, vars;
    if (eff === 1) { const k = r.int(1, 5); prog = [S.set("a", nv(x)), S.set("b", vv("a")), S.set("a", E.op("+", vv("a"), nv(k)))]; vars = ["a", "b"]; }
    else if (eff === 2) { prog = [S.set("a", nv(x)), S.set("b", nv(y)), S.set("a", vv("b")), S.set("b", vv("a"))]; vars = ["a", "b"]; }
    else if (eff === 3) { prog = [S.set("a", nv(x)), S.set("b", nv(y)), S.set("temp", vv("a")), S.set("a", vv("b")), S.set("b", vv("temp"))]; vars = ["a", "b"]; }
    else if (eff === 4) { let z; do { z = r.int(1, 9); } while (z === x || z === y); prog = [S.set("a", nv(x)), S.set("b", nv(y)), S.set("c", nv(z)), S.set("temp", vv("a")), S.set("a", vv("b")), S.set("b", vv("c")), S.set("c", vv("temp"))]; vars = ["a", "b", "c"]; }
    else {
      prog = [S.set("a", nv(x)), S.set("b", nv(y)), S.set("c", nv(r.int(1, 9)))]; vars = ["a", "b", "c"];
      for (let i = 0; i < 4; i++) { const t = r.pick(vars), s = r.pick(vars.filter((q) => q !== t)); const kind = r.int(0, 2); prog.push(kind === 0 ? S.set(t, vv(s)) : kind === 1 ? S.set(t, E.op("+", vv(t), nv(r.int(1, 5)))) : S.set(t, E.op("+", vv(t), vv(s)))); }
    }
    const ask = r.pick(vars);
    const { env } = run(prog);
    const lines = render(prog, "blocks");
    return {
      q: `Trace this program:\n\n${code(lines)}\n\nWhat is the value of **${ask}** at the end?`, a: num(env[ask]),
      hints: ["Make a table with a column for each variable and update it after every line.", "Copying a value does not link the boxes together."],
      steps: [...prog.map((s, i) => `${lines[i]} → ${vars.filter((q) => q in runTo(prog, i + 1)).map((q) => `${q} = ${runTo(prog, i + 1)[q]}`).join(", ")}`), `${ask} = **${env[ask]}**`],
      data: { prog, ask },
    };
  },
};
const runTo = (prog, k) => run(prog.slice(0, k)).env;

/* ============================================================== flowchart */
const OPN = { "+": (n, k) => n + k, "-": (n, k) => n - k, "*": (n, k) => n * k, "//": (n, k) => Math.floor(n / k) };
const opWords = (o) => (o.op === "+" ? `add ${o.k}` : o.op === "-" ? `subtract ${o.k}` : o.op === "*" ? (o.k === 2 ? "double n" : `multiply by ${o.k}`) : o.k === 2 ? "halve n" : `divide by ${o.k}`);
const condWords = (c) => (c.op === "even" ? "Is n even?" : `Is n ${c.op === ">" ? ">" : "<"} ${c.t}?`);
const condOk = (c, n) => (c.op === "even" ? n % 2 === 0 : c.op === ">" ? n > c.t : n < c.t);
G["cs.flowchart"] = {
  lesson: "A **flowchart** shows an algorithm as boxes joined by arrows. A **decision** box asks a yes/no question, and the arrow you follow depends on the answer.\n\nA flowchart can loop: an arrow that goes **back** to an earlier box makes the steps repeat until something becomes true.\n\nTo follow one, keep track of the value of **n** on paper. Do one box at a time, and write the new n every time it changes. *Halve n* here gives a whole number (so 7 halved is 3); *even* means it divides by 2 with nothing left over.",
  gen(r, level, p = {}) {
    const eff = clamp(level + (p.shift || 0), 1, 5);
    for (let t = 0; t < 200; t++) {
      const start = r.int(2, 20);
      let cond, yes, no, mode, R = 1, goal = 0;
      if (eff <= 3) {
        mode = "times"; R = eff;
        if (r.chance(0.5)) { cond = { op: "even" }; yes = { op: "//", k: 2 }; no = { op: "+", k: r.int(1, 5) }; }
        else { cond = { op: ">", t: r.int(6, 15) }; yes = { op: "-", k: r.int(2, 6) }; no = { op: r.pick(["*", "+"]), k: r.int(2, 4) }; }
      } else {
        mode = "until"; goal = r.int(30, 80);
        cond = r.chance(0.5) ? { op: "even" } : { op: "<", t: r.int(5, 12) };
        yes = { op: r.pick(["*", "+"]), k: r.int(2, 3) }; no = { op: "+", k: r.int(3, 9) };
      }
      let n = start, passes = 0; const trail = [n];
      while (passes < 30) { n = OPN[condOk(cond, n) ? yes.op : no.op](n, condOk(cond, n) ? yes.k : no.k); passes++; trail.push(n); if (mode === "times" ? passes >= R : n > goal) break; }
      if (mode === "until" && (n <= goal || passes < 2 || passes > 10)) continue;
      if (n < 0 || n > 999) continue;
      const askPasses = mode === "until" && eff === 5 && r.chance(0.5);
      const lines = [
        `① start with n = ${start}`, `② ${condWords(cond)}`, `     yes → ${opWords(yes)}`, `     no  → ${opWords(no)}`,
        mode === "times" ? (R === 1 ? "③ say n and stop" : `③ done ② ${R} times? no → back to ②`) : `③ is n > ${goal}? no → back to ②`,
        ...(mode === "times" && R === 1 ? [] : ["④ say n and stop"]),
      ];
      return {
        q: `Follow this flowchart:\n\n${code(lines)}\n\n${askPasses ? "How many times is box ② carried out?" : "What number is said at the end?"}`,
        a: num(askPasses ? passes : n),
        hints: ["Write down n, then work through the boxes one at a time.", `After the first time through ②, n = ${trail[1]}.`],
        steps: [`n goes: ${trail.join(" → ")}.`, askPasses ? `Box ② was carried out **${passes}** times.` : `The number said is **${n}**.`],
        data: { start, cond, yes, no, mode, R, goal, askPasses },
      };
    }
    throw new Error("flowchart");
  },
};

/* ============================================================ image pixels */
G["cs.imgPixels"] = {
  lesson: "A digital picture is a grid of tiny squares called **pixels**. The number of pixels is the width times the height: a picture 8 pixels wide and 6 pixels tall has 8 × 6 = 48 pixels.\n\nIn a black-and-white picture each pixel needs just **1 bit** (0 or 1). More colours need more bits per pixel: 2 bits give 4 colours, 3 bits give 8, 4 bits give 16 and 8 bits give 256. Each extra bit doubles the number of colours.\n\nTotal bits = number of pixels × bits per pixel, and **8 bits make 1 byte**.",
  gen(r, level, p = {}) {
    const eff = clamp(level + (p.shift || 0), 1, 5);
    if (eff === 1) {
      const w = r.int(2, 6), h = r.int(2, 5);
      const rows = Array.from({ length: h }, () => Array.from({ length: w }, () => (r.chance(0.5) ? "1" : "0")).join(""));
      return { q: "How many pixels make up this picture?", a: num(w * h), visual: { type: "cs-pixels", rows }, hints: ["Count the squares in one row, then count the rows.", `${w} in each row.`], steps: [`${w} × ${h} = **${w * h}** pixels`], data: { w, h, ask: "pixels" } };
    }
    if (eff === 2) { const w = r.int(5, 20), h = r.int(4, 15); return { q: `A tiny picture is **${w}** pixels wide and **${h}** pixels tall. How many pixels does it have?`, a: num(w * h), hints: ["Pixels = width × height."], steps: [`${w} × ${h} = **${w * h}**`], data: { w, h, ask: "pixels" } }; }
    if (eff === 3) { const w = r.int(4, 16), h = r.int(4, 12); return { q: `A **black-and-white** picture (1 bit per pixel) is ${w} pixels wide and ${h} pixels tall. How many **bits** are needed to store it?`, a: num(w * h), unit: "bits", hints: ["Each pixel needs 1 bit.", "So bits = number of pixels."], steps: [`${w} × ${h} = ${w * h} pixels × 1 bit = **${w * h}** bits`], data: { w, h, ask: "bits", bpp: 1 } }; }
    if (eff === 4) { const w = 8 * r.int(1, 4), h = r.int(4, 16); return { q: `A **black-and-white** picture (1 bit per pixel) is ${w} pixels wide and ${h} pixels tall. How many **bytes** are needed? (8 bits = 1 byte)`, a: num(w * h / 8), unit: "bytes", hints: ["First find the number of bits.", "Then divide by 8."], steps: [`${w} × ${h} = ${w * h} bits`, `${w * h} ÷ 8 = **${w * h / 8}** bytes`], data: { w, h, ask: "bytes", bpp: 1 } }; }
    const bpp = r.int(2, 4), cols = 2 ** bpp, w = r.int(3, 12), h = r.int(3, 10);
    return { q: `A picture uses **${cols} colours**, and each pixel stores its colour using as few bits as possible. It is ${w} pixels wide and ${h} pixels tall. How many **bits** are needed to store it?`, a: num(w * h * bpp), unit: "bits", hints: [`How many bits make ${cols} different patterns? (1 bit → 2, 2 bits → 4, 3 bits → 8 ...)`, `${cols} colours need ${bpp} bits per pixel.`], steps: [`${cols} = 2^${bpp}, so ${bpp} bits per pixel.`, `${w} × ${h} = ${w * h} pixels`, `${w * h} × ${bpp} = **${w * h * bpp}** bits`], data: { w, h, ask: "bits", cols } };
  },
};

/* ================================================================= parity */
const ones = (s) => s.split("").filter((c) => c === "1").length;
const rbits = (r, n) => Array.from({ length: n }, () => (r.chance(0.5) ? "1" : "0")).join("");
G["cs.parity"] = {
  lesson: (p = {}) => "When data travels along a wire or through the air, a bit can get flipped by accident (a 0 becomes a 1). A **parity bit** is an extra bit that helps spot this.\n\nWith **even parity**, the parity bit is chosen so that the total number of 1s (including the parity bit) is **even**. With **odd parity**, the total number of 1s is made **odd**.\n\nThe receiver counts the 1s. If the count has the wrong parity, at least one bit was flipped." + (p.kind === "check" ? "\n\nIn a **grid** of bits, each row and each column gets its own parity bit. A single flipped bit makes exactly one row and one column wrong, and where they cross is the broken bit, so it can even be fixed!" : ""),
  gen(r, level, p = {}) {
    if (p.kind !== "check") {
      const n = L(level, [4, 5, 6, 7, 8]), odd = level >= 4 && r.chance(0.6);
      const b = rbits(r, n), c = ones(b);
      const bit = odd ? (c % 2 === 0 ? 1 : 0) : c % 2;
      return { q: `Add a **${odd ? "odd" : "even"} parity** bit to the data **${b}**. Should the parity bit be 0 or 1?`, a: num(bit), hints: [`Count the 1s in ${b}.`, `There are ${c} ones. The total must be ${odd ? "odd" : "even"}.`], steps: [`${c} ones is ${c % 2 ? "odd" : "even"}.`, `To make the total ${odd ? "odd" : "even"}, the parity bit is **${bit}**.`], data: { b, odd } };
    }
    if (level <= 4) {
      const n = L(level, [5, 6, 7, 8]);
      for (let t = 0; t < 50; t++) {
        const good = []; const seen = new Set();
        while (good.length < 3) { const d = rbits(r, n - 1), s = d + (ones(d) % 2); if (!seen.has(s)) { seen.add(s); good.push(s); } }
        const d = rbits(r, n - 1), bad = d + ((ones(d) + 1) % 2);
        if (seen.has(bad)) continue;
        return mc(r, { q: `Each of these ${n}-bit messages was sent with **even parity** (the last bit is the parity bit). One arrived with a flipped bit. Which one?`, correct: bad, wrongs: good, n: 4, hints: ["Count the 1s in each message.", "With even parity, every correct message has an even number of 1s."], steps: [`${bad} has ${ones(bad)} ones, which is odd.`, `**${bad}** has an error.`], data: { kind: "bytes" } });
      }
    }
    const grid = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => (r.chance(0.5) ? 1 : 0)));
    const rowP = grid.map((row) => row.reduce((a, b) => a + b, 0) % 2);
    const colP = [0, 1, 2, 3].map((c) => grid.reduce((a, row) => a + row[c], 0) % 2);
    const fr = r.int(0, 3), fc = r.int(0, 3);
    grid[fr][fc] ^= 1;
    const rows = grid.map((row, i) => [String(i + 1), ...row.map(String), `**${rowP[i]}**`]);
    rows.push(["P", ...colP.map((x) => `**${x}**`), ""]);
    return {
      q: "This 4 × 4 grid of bits was sent with an **even parity** bit at the end of every row and the bottom of every column (in bold). One data bit was flipped on the way. Which **row** and **column** is it in? Answer as (row, column).",
      a: { kind: "tuple", items: [num(fr + 1), num(fc + 1)] }, prompt: "(row, column) =",
      visual: { type: "table", head: ["", "1", "2", "3", "4", "P"], rows },
      hints: ["Count the 1s in each row, including its parity bit. Which row has an odd total?", "Now do the same for each column."],
      steps: [`Row ${fr + 1} has an odd number of 1s.`, `Column ${fc + 1} has an odd number of 1s.`, `The flipped bit is at **(${fr + 1}, ${fc + 1})**.`],
      data: { kind: "grid", grid, rowP, colP },
    };
  },
};

/* ========================================================== decision tree */
const LEAVES = ["🚲 bike", "🛵 scooter", "🚐 van", "🚚 lorry", "🚂 train"];
const FEAT = { weight: ["weight", "kg"], distance: ["distance", "km"], fragile: ["fragile", ""] };
export function walkTree(node, item) { while (node.q) { const yes = node.q.f === "fragile" ? item.fragile : item[node.q.f] > node.q.t; node = yes ? node.yes : node.no; } return node.leaf; }
G["cs.decisionTree"] = {
  lesson: "A **decision tree** makes a choice by asking a series of yes/no questions. Each answer sends you down one branch until you reach an answer at the end, called a **leaf**.\n\nMany **machine learning** programs build decision trees from examples. Once the tree is built, it can sort new things quickly, like deciding which vehicle should deliver a parcel.\n\nTo use one, start at the top question, answer it for your item, follow the yes or no branch, and repeat until you reach a leaf.",
  gen(r, level) {
    for (let t = 0; t < 100; t++) {
      const labels = r.shuffle(LEAVES.slice());
      let li = 0; const leaf = () => ({ leaf: labels[li++] });
      const q = (f) => ({ f, t: f === "weight" ? r.int(3, 20) : f === "distance" ? r.int(5, 50) : null });
      const fs = r.shuffle(["weight", "distance", "fragile"]);
      let tree;
      if (level === 1) tree = { q: q(fs[0]), yes: leaf(), no: leaf() };
      else if (level <= 3) tree = r.chance(0.5) ? { q: q(fs[0]), yes: { q: q(fs[1]), yes: leaf(), no: leaf() }, no: leaf() } : { q: q(fs[0]), yes: leaf(), no: { q: q(fs[1]), yes: leaf(), no: leaf() } };
      else if (level === 4) tree = { q: q(fs[0]), yes: { q: q(fs[1]), yes: leaf(), no: leaf() }, no: { q: q(fs[2]), yes: leaf(), no: leaf() } };
      else tree = { q: q(fs[0]), yes: { q: q(fs[1]), yes: { q: q(fs[2]), yes: leaf(), no: leaf() }, no: leaf() }, no: { q: q(fs[2]), yes: leaf(), no: leaf() } };
      const item = { weight: r.int(1, 25), distance: r.int(1, 60), fragile: r.chance(0.5) };
      const bad = (node) => node.q && ((node.q.f !== "fragile" && item[node.q.f] === node.q.t) || bad(node.yes) || bad(node.no));
      if (bad(tree)) continue;
      const ans = walkTree(tree, item);
      const lines = [];
      (function draw(node, d) {
        const pre = " ".repeat((d + 1) * 2);
        if (!node.q) return;
        const qs = node.q.f === "fragile" ? "fragile?" : `${FEAT[node.q.f][0]} > ${node.q.t} ${FEAT[node.q.f][1]}?`;
        if (d === 0) lines.push(qs);
        for (const br of ["yes", "no"]) {
          const ch = node[br];
          if (ch.q) { const s2 = ch.q.f === "fragile" ? "fragile?" : `${FEAT[ch.q.f][0]} > ${ch.q.t} ${FEAT[ch.q.f][1]}?`; lines.push(`${pre}${br}: ${s2}`); draw(ch, d + 1); }
          else lines.push(`${pre}${br}: ${ch.leaf}`);
        }
      })(tree, 0);
      const used = labels.slice(0, li);
      return mc(r, {
        q: `This decision tree picks how to deliver a parcel:\n\n${code(lines)}\n\nA parcel weighs **${item.weight} kg**, is going **${item.distance} km**, and **is ${item.fragile ? "" : "not "}fragile**. How is it delivered?`,
        correct: ans, wrongs: used.filter((x) => x !== ans), n: Math.min(4, used.length),
        hints: ["Start with the question at the top.", "Answer each question for this parcel and follow that branch."],
        steps: [`Following the branches for this parcel leads to **${ans}**.`],
        data: { tree, item },
      });
    }
    throw new Error("decisionTree");
  },
};

/* ============================================================ loop count */
const HI = E.s("hi");
G["cs.loopRuns"] = {
  lesson: (p = {}) => (p.lang === "blocks"
    ? "A **for loop** repeats its body once for each value of its counter. In this pseudocode, **for i from 1 to 5** counts 1, 2, 3, 4, 5: it **includes both ends**, so it runs 5 times.\n\nWith a **step**, the counter jumps: *for i from 2 to 10 step 3* gives 2, 5, 8 (11 would be past 10, so it stops). List the values to count the passes.\n\nA negative step counts **down**: *for i from 9 to 3 step -2* gives 9, 7, 5, 3.\n\nA common bug is the **off-by-one error**: a loop that runs one time too many or too few. Counting carefully avoids it."
    : "A Python-style **for loop** with **range(a, b)** counts from a up to **but not including** b, so it runs b − a times. range(5) means 0, 1, 2, 3, 4: five times.\n\n**range(a, b, s)** jumps by s each time and still stops before reaching b. A negative step counts down: range(10, 0, -3) gives 10, 7, 4, 1.\n\nA **while loop** checks its condition before every pass and stops as soon as it is false. Watch the difference between **<** and **<=**: that one character is the classic **off-by-one** bug."),
  gen(r, level, p = {}) {
    const lang = p.lang === "blocks" ? "blocks" : "py";
    const useWhile = p.while && level >= 2;
    let prog;
    if (useWhile) {
      const a = r.int(0, 5), s = r.int(1, level >= 4 ? 4 : 2), N = a + r.int(4, 15), op = r.pick(["<", "<="]);
      prog = [S.set("i", E.n(a)), S.while(E.op(op, E.v("i"), E.n(N)), [S.print(HI), S.set("i", E.op("+", E.v("i"), E.n(s)))])];
      if (level === 5) { const m = r.int(2, 3); prog = [S.set("i", E.n(a)), S.while(E.op(op, E.v("i"), E.n(N)), [S.print(HI), S.set("i", E.op("*", E.op("+", E.v("i"), E.n(1)), E.n(m)))])]; }
    } else if (level === 1) { const k = r.int(3, 9); prog = [S.for("i", lang === "blocks" ? 1 : 0, lang === "blocks" ? k + 1 : k, 1, [S.print(HI)])]; }
    else if (level === 2) { const a = r.int(2, 8), b = a + r.int(2, 9); prog = [S.for("i", a, b, 1, [S.print(HI)])]; }
    else if (level === 3) { const a = r.int(0, 6), s = r.int(2, 4), b = a + r.int(6, 20); prog = [S.for("i", a, b, s, [S.print(HI)])]; }
    else if (level === 4) { const a = r.int(10, 20), s = -r.int(1, 3), b = r.int(0, 5); prog = [S.for("i", a, lang === "blocks" ? b - 1 : b, s, [S.print(HI)])]; }
    else { const x = r.int(2, 4), y = r.int(2, 5); prog = [S.for("i", 0, x, 1, [S.for("j", 1, y + 1, 1, [S.print(HI)])])]; if (lang === "blocks") prog = [S.for("i", 1, x + 1, 1, [S.for("j", 1, y + 1, 1, [S.print(HI)])])]; }
    const out = run(prog).out;
    const lines = render(prog, lang);
    return {
      q: `How many times does this ${lang === "blocks" ? "pseudocode" : "Python-style code"} ${lang === "blocks" ? "say" : "print"} **hi**?\n\n${code(lines)}`, a: num(out.length),
      hints: [lang === "blocks" ? "“from … to …” includes both ends." : "range stops **before** its end value.", "List the values the counter takes, then count them."],
      steps: [`It ${lang === "blocks" ? "says" : "prints"} hi **${out.length}** times.`],
      data: { prog, lang },
    };
  },
};

/* ============================================================ list index */
const FRUITW = ["apple", "pear", "plum", "fig", "kiwi", "lime", "mango", "grape", "peach", "melon", "lemon", "date"];
export function applyListOps(list, ops) { const a = list.slice(); for (const o of ops) { if (o.op === "add") a.push(o.x); else if (o.op === "remove") a.splice(o.i, 1); else if (o.op === "insert") a.splice(o.i, 0, o.x); } return a; }
G["cs.listIndex"] = {
  lesson: (p = {}) => (p.base === 1
    ? "A **list** keeps several values in order. In this pseudocode, positions start at **1**: in [apple, pear, plum], item 1 is apple and item 3 is plum. (Many real languages start at 0, so always check!)\n\n**length of** a list is how many items it has, so the last item is at position *length*. **add x to list** puts x on the end.\n\n**remove item i** takes that item out, and everything after it moves up one place. **insert x at i** pushes the item at position i and everything after it one place along."
    : "In Python (and most languages), list positions start at **0**: in fruits = [\"apple\", \"pear\", \"plum\"], fruits[0] is \"apple\" and fruits[2] is \"plum\".\n\nlen(fruits) is the number of items, so the last position is **len − 1**. A negative index counts from the end: fruits[-1] is the last item, fruits[-2] the one before it.\n\nappend(x) adds to the end. pop(i) removes the item at position i, and the later items move down one place. insert(i, x) puts x at position i and shifts the rest along."),
  gen(r, level, p = {}) {
    const base = p.base === 1 ? 1 : 0;
    const n = L(level, [4, 5, 5, 6, 6]);
    const list = r.sample(FRUITW, n);
    const extra = r.pick(FRUITW.filter((w) => !list.includes(w)));
    const items = base ? list : list.map((w) => `"${w}"`);
    const one = `fruits = [${items.join(", ")}]`;
    // Long lists wrap after the opening bracket line (valid Python) so code stays phone-sized.
    const show = one.length <= 40 ? one : `fruits = [${items.slice(0, 3).join(", ")},
          ${items.slice(3).join(", ")}]`;
    let ops = [], ask, lines = [show];
    if (level === 1) ask = { k: "item", i: r.int(0, n - 1) };
    else if (level === 2) ask = r.chance(0.5) ? { k: "len" } : { k: "last" };
    else if (level === 3) { ops = [{ op: "add", x: extra }]; ask = r.chance(0.5) ? { k: "item", i: n } : { k: "len" }; }
    else if (level === 4) { const i = r.int(0, n - 2); ops = [{ op: "remove", i }]; ask = { k: "item", i: r.int(i, n - 2) }; }
    else if (base === 0) { ask = { k: "neg", i: -r.int(1, 3) }; if (r.chance(0.5)) { ops = [{ op: "insert", i: r.int(0, n - 1), x: extra }]; } }
    else { const i = r.int(0, n - 1); ops = [{ op: "insert", i, x: extra }]; ask = { k: "item", i: r.int(Math.max(0, i - 1), Math.min(n, i + 1)) }; }
    for (const o of ops) lines.push(base ? (o.op === "add" ? `add ${o.x} to fruits` : o.op === "remove" ? `remove item ${o.i + 1} of fruits` : `insert ${o.x} at position ${o.i + 1} of fruits`) : (o.op === "add" ? `fruits.append("${o.x}")` : o.op === "remove" ? `fruits.pop(${o.i})` : `fruits.insert(${o.i}, "${o.x}")`));
    const fin = applyListOps(list, ops);
    let a, qq;
    if (ask.k === "item") { a = txt([fin[ask.i]], { display: fin[ask.i] }); qq = base ? `What is **item ${ask.i + 1} of fruits**${ops.length ? " now" : ""}?` : `What is **fruits[${ask.i}]**${ops.length ? " now" : ""}? (Type the word without quotes.)`; }
    else if (ask.k === "neg") { const v = fin[fin.length + ask.i]; a = txt([v], { display: v }); qq = `What is **fruits[${ask.i}]**${ops.length ? " now" : ""}? (Type the word without quotes.)`; }
    else if (ask.k === "len") { a = num(fin.length); qq = base ? "What is **length of fruits** now?" : "What is **len(fruits)** now?"; if (!ops.length) qq = qq.replace(" now", ""); }
    else { a = num(fin.length - 1 + base); qq = "What is the **position number** of the last item?"; }
    return {
      q: `${base ? "In this pseudocode, list positions start at **1**." : "In Python, list positions start at **0**."}\n\n${code(lines)}\n\n${qq}`, a,
      keypad: a.kind === "num" ? "num" : "text",
      hints: [base ? "Count from 1: the first item is item 1." : "Count from 0: the first item is fruits[0].", ops.length ? `After the change the list is [${fin.join(", ")}].` : `The list has ${fin.length} items.`],
      steps: [`List: [${fin.join(", ")}]`, `Answer: **${a.kind === "num" ? a.value : a.display}**`],
      data: { base, list, ops, ask },
    };
  },
};

export const GENERATORS = G;
