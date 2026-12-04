// Note templates: built-ins plus your own ("Save as template").
// Placeholders: {{date}} {{time}} {{weekday}} {{title}} {{cursor}} (where the caret lands),
// plus formats, offsets, prompts and journal links — see tplvars.js.
import { h, dialog, toast, uid, confirmDialog } from "../core/core.js";
import { fillVars, promptsIn } from "./tplvars.js";
import { state, saveMeta } from "./store.js";
import { ico } from "./ui.js";

export const BUILTIN = [
  { id: "b:blank", name: "Blank note", icon: "note", title: "", body: "{{cursor}}" },
  { id: "b:meeting", cat: "Work", name: "Meeting notes", icon: "person", title: "Meeting — {{date}}", body:
`**Date:** {{date}} {{time}}
**Attendees:** {{cursor}}

## Agenda
1.

## Notes


## Decisions
-

## Action items
- [ ]
` },
  { id: "b:journal", cat: "Life", name: "Journal", icon: "book", title: "Journal — {{weekday}}, {{date}}", body:
`## Today I'm grateful for
1. {{cursor}}
2.
3.

## What happened


## How I feel


## Tomorrow I want to
- [ ]
` },
  { id: "b:recipe", cat: "Life", name: "Recipe", icon: "star", title: "Recipe: {{cursor}}", body:
`**Serves:**
**Prep:**  min · **Cook:**  min

## Ingredients
- [ ]
- [ ]

## Steps
1.
2.

## Notes
` },
  { id: "b:packing", cat: "Life", name: "Packing list", icon: "check", title: "Packing list — {{cursor}}", body:
`## Clothes
- [ ] T-shirts
- [ ] Trousers / shorts
- [ ] Underwear & socks
- [ ] Sleepwear
- [ ] Jacket

## Toiletries
- [ ] Toothbrush & toothpaste
- [ ] Deodorant
- [ ] Medication

## Tech
- [ ] Phone charger
- [ ] Headphones
- [ ] Power bank

## Documents
- [ ] ID / passport
- [ ] Tickets
- [ ] Wallet & cards
` },
  { id: "b:project", cat: "Work", name: "Project plan", icon: "flag", title: "Project: {{cursor}}", body:
`## Goal


## Why it matters


## Milestones
| Milestone | Due | Status |
|---|---|---|
|  |  |  |

## Tasks
- [ ]

## Risks
-

## Links
-
` },
  { id: "b:weekly", cat: "Work", name: "Weekly review", icon: "history", title: "Weekly review — {{date}}", body:
`## Wins this week
- {{cursor}}

## What didn't go well
-

## Lessons


## Next week's top 3
1.
2.
3.
` },
  { id: "b:book", cat: "Learning", name: "Book notes", icon: "book", title: "Book: {{cursor}}", body:
`**Author:**
**Started:** {{date}} · **Finished:**
**Rating:** ☆☆☆☆☆

## Summary


## Key ideas
-

## Quotes
>

## What I'll do differently
- [ ]
` },
  { id: "b:todo", name: "To-do list", icon: "check", title: "To do", body: "- [ ] {{cursor}}\n- [ ] \n- [ ] \n" },
  { id: "b:cornell", cat: "Learning", name: "Lecture (Cornell)", icon: "note", title: "Lecture — {{date}}", body:
`**Course:** {{cursor}}  ·  **Topic:**

| Cues / questions | Notes |
|---|---|
|  |  |

## Summary
` },
  { id: "b:trip", name: "Trip planner", icon: "map", cat: "Life", title: "Trip: {{prompt:Where to?}}", body:
`**Dates:** {{date:D MMM}} → 
**Travellers:** 
**Budget:** 

## Getting there
| Leg | When | Booking ref |
|---|---|---|
|  |  |  |

## Where we stay
- 

## Day by day
### Day 1 — {{date:dddd D MMM}}
- {{cursor}}

### Day 2 — {{date+1d:dddd D MMM}}
- 

## To book
- [ ] Transport
- [ ] Accommodation
- [ ] Travel insurance

## Packing
- [ ] Passport / ID
- [ ] Chargers
- [ ] Medication

#travel
` },
  { id: "b:reading", name: "Reading list", icon: "book", cat: "Life", title: "Reading list", body:
`## Reading now
- [ ] {{cursor}}

## Up next
- [ ] 

## Finished in {{year}}
| Title | Author | Rating | Finished |
|---|---|---|---|
|  |  | ☆☆☆☆☆ |  |

#reading
` },
  { id: "b:dayplan", name: "Daily plan", icon: "today", cat: "Work", title: "Plan — {{date:dddd D MMMM}}", body:
`Yesterday: {{yesterday}} · Tomorrow: {{tomorrow}}

## Top 3
1. {{cursor}}
2. 
3. 

## Time blocks
| Time | Block |
|---|---|
| 09:00 | Deep work |
| 12:00 | Lunch |
| 13:00 | Meetings / admin |
| 16:00 | Wrap up, plan tomorrow |

## Notes

` },
  { id: "b:oneonone", name: "1:1 meeting", icon: "person", cat: "Work", title: "1:1 with {{prompt:With whom?}} — {{date}}", body:
`## How are things?
{{cursor}}

## Updates since last time
- 

## Blockers
- 

## Feedback (both ways)
- 

## Action items
- [ ] 
` },
  { id: "b:decision", name: "Decision record", icon: "flag", cat: "Work", title: "Decision: {{prompt:What are we deciding?}}", body:
`**Date:** {{date:YYYY-MM-DD}} · **Status:** Proposed

## Context
{{cursor}}

## Options
| Option | Pros | Cons |
|---|---|---|
| A |  |  |
| B |  |  |

## Decision


## Consequences
- 
` },
  { id: "b:workout", name: "Workout log", icon: "fire", cat: "Life", title: "Workout — {{date:ddd D MMM}}", body:
`**Type:** {{cursor}} · **Duration:**  min · **Energy:** /5

| Exercise | Sets × reps | Weight |
|---|---|---|
|  |  |  |

## Notes

#workout
` },
  { id: "b:study", name: "Study cards", icon: "book", cat: "Learning", title: "Cards: {{prompt:Topic?}}", body:
`Write one card per line as **question :: answer** (or **a ::: b** for both directions). Review them in Flashcards.

{{cursor}} :: 
 :: 
 :: 

#flashcards
` },
];

export const allTemplates = () => [...BUILTIN, ...state.templates.map((t) => ({ ...t, icon: "template", mine: true }))];

// → { title, body, cursor } with placeholders filled (answers: { question: text } for {{prompt:…}}).
export function fill(tpl, { title = "", date = new Date(), answers = {}, clipboard = "" } = {}) {
  const o = { title, date, answers, clipboard };
  const t = fillVars(tpl.title, o).replace("{{cursor}}", "").trim();
  let body = fillVars(tpl.body, o);
  const cursor = body.indexOf("{{cursor}}");
  body = body.replace(/{{cursor}}/g, "");
  return { title: t, body, cursor: cursor < 0 ? body.length : cursor };
}
// Like fill(), but first asks the template's {{prompt:…}} questions (and reads
// the clipboard only if the template uses {{clipboard}}). null = cancelled.
export async function fillAsync(tpl, opts = {}) {
  const qs = promptsIn(tpl.title, tpl.body);
  const answers = {};
  if (qs.length) {
    const inputs = qs.map((q) => h("input.input", { "aria-label": q, placeholder: q }));
    const ok = await dialog({ title: tpl.name || "New note", body: h("form.stack", { onsubmit: (e) => { e.preventDefault(); e.target.closest(".dialog, .sheet, [role=dialog]")?.querySelector("button.primary")?.click(); } },
      qs.map((q, i) => h("label.field", h("span", q), inputs[i])), h("button", { type: "submit", hidden: true })),
      actions: [{ label: "Cancel", value: false }, { label: "Create", value: true, primary: true }], onOpen: () => setTimeout(() => inputs[0].focus(), 50) });
    if (!ok) return null;
    qs.forEach((q, i) => { answers[q] = inputs[i].value.trim(); });
  }
  let clipboard = "";
  if (/{{clipboard}}/.test(String(tpl.title) + String(tpl.body))) { try { clipboard = await navigator.clipboard.readText(); } catch { clipboard = ""; } }
  return fill(tpl, { ...opts, answers, clipboard });
}

// Template gallery: search, categories and a preview of the selected template.
export function pickTemplate() {
  return new Promise((resolve) => {
    let closeFn, cat = "All";
    const all = allTemplates();
    const cats = ["All", ...new Set(all.map((t) => (t.mine ? "Mine" : t.cat || "General")))];
    const q = h("input.input", { type: "search", placeholder: "Search templates", "aria-label": "Search templates" });
    const chips = h("div.chips.tpl-cats", { role: "tablist" });
    const preview = h("div.tpl-preview.small", { "aria-live": "polite" });
    const grid = h("div.tpl-grid");
    const show = (t) => { const x = fill(t, {}); preview.replaceChildren(h("b", x.title || t.name), h("pre", (x.body || "").slice(0, 600) + ((x.body || "").length > 600 ? "\n…" : ""))); };
    const draw = () => {
      chips.replaceChildren(...cats.map((c) => h("button.chip", { type: "button", class: c === cat ? "on" : "", role: "tab", "aria-selected": String(c === cat), onclick: () => { cat = c; draw(); } }, c)));
      const f = q.value.trim().toLowerCase();
      const list = all.filter((t) => (cat === "All" || (t.mine ? "Mine" : t.cat || "General") === cat) && (!f || (t.name + " " + t.body).toLowerCase().includes(f)));
      grid.replaceChildren(...list.map((t) =>
        h("button.tpl", { type: "button", onclick: () => { resolve(t); closeFn(); }, onfocus: () => show(t), onmouseenter: () => show(t) },
          h("span.tpl-icon", { html: ico(t.icon) }), h("span.tpl-name", t.name),
          t.mine ? h("span.tpl-del", { role: "button", tabindex: "0", title: "Delete template", "aria-label": "Delete template " + t.name, html: ico("delete"),
            onclick: async (e) => { e.stopPropagation(); if (await confirmDialog("Delete template?", `"${t.name}" will be removed.`, "Delete", true)) { state.templates = state.templates.filter((x) => x.id !== t.id); saveMeta("templates"); e.target.closest(".tpl").remove(); } } }) : null)));
      if (!list.length) grid.append(h("p.muted", "No templates match."));
    };
    q.addEventListener("input", draw);
    q.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); grid.querySelector(".tpl")?.click(); } });
    draw();
    dialog({ title: "New from template", body: h("div.stack", q, chips, h("div.tpl-pick", grid, preview), h("p.small.muted", "Tip: open any note and choose ⋯ → Save as template to add your own. Templates can use {{date:YYYY-MM-DD}}, {{date+1d}}, {{week}}, {{yesterday}}, {{prompt:Question}} and {{cursor}}.")), wide: true,
      actions: [{ label: "Cancel", value: null }], onOpen: (box, close) => { closeFn = close; } }).then(() => resolve(null));
  });
}

export async function saveAsTemplate(note, name) {
  state.templates.push({ id: "u:" + uid(), name: name || note.title || "My template", title: note.title || "", body: note.body || "" });
  await saveMeta("templates");
  toast(`Saved template "${name || note.title}".`);
}
