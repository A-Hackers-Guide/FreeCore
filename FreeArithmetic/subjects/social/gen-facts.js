// Social studies generators driven by fact banks: soc.fact, soc.classify, soc.routineOrder.
import { L, mcq, multiQ, orderQ, elimHint, cap } from "./util.js";
import { FACTS_EARLY } from "./facts-early.js";
import { FACTS_ELEM } from "./facts-elem.js";
import { FACTS_MID } from "./facts-mid.js";
import { FACTS_G7 } from "./facts-g7.js";
import { FACTS_G8 } from "./facts-g8.js";
import { FACTS_MODERN } from "./facts-modern.js";
import { FACTS_G11 } from "./facts-g11.js";
import { FACTS_CIVICS } from "./facts-civics.js";
import { CLASSIFY } from "./classify.js";
import { SEQUENCES } from "./banks-time.js";

export const FACTS = { ...FACTS_EARLY, ...FACTS_ELEM, ...FACTS_MID, ...FACTS_G7, ...FACTS_G8, ...FACTS_MODERN, ...FACTS_G11, ...FACTS_CIVICS };
export { CLASSIFY };

// How much of a bank (from the start of the list) each level may draw from.
export const factPool = (n, level) => Math.min(n, Math.max(3, Math.ceil(n * L(level, [0.5, 0.65, 0.8, 1, 1]))));
export const factChoices = (level, max = 5) => Math.min(max, L(level, [3, 3, 4, 4, 5]));

const G = {};

G["soc.fact"] = {
  lesson: (p = {}) => (FACTS[p.bank] ? FACTS[p.bank].lesson : "Read each question carefully and choose the best answer."),
  gen(r, level, p = {}) {
    const bank = FACTS[p.bank];
    const idx = r.int(0, factPool(bank.items.length, level) - 1);
    const it = bank.items[idx];
    const { choices, a } = mcq(r, it.a, it.w, factChoices(level, p.maxChoices || 5));
    return {
      q: it.q, a, choices, keypad: "choice",
      hints: [bank.hint, elimHint(choices, a.index, r, Math.max(1, choices.length - 2))],
      steps: [`The answer is **${it.a}**.`, it.why || `${cap(it.a)} is the best match for the question.`],
      data: { bank: p.bank, idx, n: choices.length },
    };
  },
};

G["soc.classify"] = {
  lesson: (p = {}) => (CLASSIFY[p.bank] ? CLASSIFY[p.bank].lesson : "Sort each item into the right group."),
  gen(r, level, p = {}) {
    const bank = CLASSIFY[p.bank];
    const items = bank.items;
    const catList = bank.cats.map((c) => `**${c}**`).join(bank.cats.length > 2 ? ", " : " or ").replace(/, ([^,]*)$/, " or $1");
    if (level <= 3) {
      // One item: which category? Lower levels use the clearer items near the top of each group.
      const per = {};
      items.forEach((it, i) => { (per[it.c] = per[it.c] || []).push(i); });
      const frac = L(level, [0.6, 0.8, 1]);
      const pool = [];
      for (const c of bank.cats) { const list = per[c]; pool.push(...list.slice(0, Math.max(2, Math.ceil(list.length * frac)))); }
      const idx = r.pick(pool);
      const it = items[idx];
      const choices = bank.cats.slice();
      return {
        q: `Which group does this belong in: ${catList}?

**${cap(it.t)}**`,
        a: { kind: "choice", index: choices.indexOf(it.c) }, choices, keypad: "choice",
        hints: [bank.hint, `Read the lesson's description of each group and see which one fits "${it.t}".`],
        steps: [`**${cap(it.t)}** belongs in the **${it.c}** group.`, it.why || `It matches the description of ${it.c}.`],
        data: { bank: p.bank, mode: "one", idx },
      };
    }
    const target = r.pick(bank.cats);
    const k = level === 4 ? 4 : 5;
    const yes = items.map((it, i) => i).filter((i) => items[i].c === target);
    const no = items.map((it, i) => i).filter((i) => items[i].c !== target);
    const nYes = r.int(1, Math.min(yes.length, k - 1));
    const pick = [...r.sample(yes, nYes), ...r.sample(no, k - nYes)];
    const { choices, a } = multiQ(r, pick.map((i) => ({ label: items[i].t, ok: items[i].c === target })));
    const order = choices.map((lab) => pick.find((i) => items[i].t === lab));
    return {
      q: bank.ask(target), a, choices, keypad: "choice",
      hints: [bank.hint, `There ${nYes === 1 ? "is" : "may be more than"} one correct choice. Check every item against the meaning of "${target}".`],
      steps: [...order.map((i) => `**${cap(items[i].t)}**: ${items[i].c}${items[i].why ? ". " + items[i].why : "."}`),
        `So the ${target} items are: ${order.filter((i) => items[i].c === target).map((i) => items[i].t).join("; ")}.`],
      data: { bank: p.bank, mode: "multi", target, items: order },
    };
  },
};

G["soc.routineOrder"] = {
  lesson: "Many things happen in an **order**, or sequence. Some steps must come **first**, some come **next**, and some come **last**.\n\nTo put steps in order, ask: *What has to happen before this can happen?* You cannot eat bread before someone bakes it, and you cannot read a letter before it is written.\n\nWords like **first**, **next**, **then** and **last** help us tell the order.",
  gen(r, level, p = {}) {
    const seq = r.pick(SEQUENCES);
    const k = Math.min(seq.steps.length, p.maxSteps || 5, L(level, [3, 3, 4, 4, 5]));
    const idx = r.sample(seq.steps.map((_, i) => i), k).sort((x, y) => x - y);
    const items = idx.map((i) => seq.steps[i]);
    const { choices, a } = orderQ(r, items);
    return {
      q: `Put these steps of **${seq.name}** in order, from first to last.`, a, choices, keypad: "choice",
      hints: ["What has to happen first, before anything else can?", `The first step is "${items[0]}".`],
      steps: [...items.map((t, i) => `${i === 0 ? "First" : i === items.length - 1 ? "Last" : "Next"}: ${t}.`)],
      data: { key: seq.key, idx },
    };
  },
};

export const GENERATORS = G;
