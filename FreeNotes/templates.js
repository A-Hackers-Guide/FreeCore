// Note templates: built-ins plus your own ("Save as template").
// Placeholders: {{date}} {{time}} {{weekday}} {{title}} {{cursor}} (where the caret lands).
import { h, dialog, toast, uid, confirmDialog } from "../core/core.js";
import { state, saveMeta } from "./store.js";
import { ico } from "./ui.js";

export const BUILTIN = [
  { id: "b:blank", name: "Blank note", icon: "note", title: "", body: "{{cursor}}" },
  { id: "b:meeting", name: "Meeting notes", icon: "person", title: "Meeting — {{date}}", body:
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
  { id: "b:journal", name: "Journal", icon: "book", title: "Journal — {{weekday}}, {{date}}", body:
`## Today I'm grateful for
1. {{cursor}}
2.
3.

## What happened


## How I feel


## Tomorrow I want to
- [ ]
` },
  { id: "b:recipe", name: "Recipe", icon: "star", title: "Recipe: {{cursor}}", body:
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
  { id: "b:packing", name: "Packing list", icon: "check", title: "Packing list — {{cursor}}", body:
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
  { id: "b:project", name: "Project plan", icon: "flag", title: "Project: {{cursor}}", body:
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
  { id: "b:weekly", name: "Weekly review", icon: "history", title: "Weekly review — {{date}}", body:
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
  { id: "b:book", name: "Book notes", icon: "book", title: "Book: {{cursor}}", body:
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
  { id: "b:cornell", name: "Lecture (Cornell)", icon: "note", title: "Lecture — {{date}}", body:
`**Course:** {{cursor}}  ·  **Topic:**

| Cues / questions | Notes |
|---|---|
|  |  |

## Summary
` },
];

export const allTemplates = () => [...BUILTIN, ...state.templates.map((t) => ({ ...t, icon: "template", mine: true }))];

// → { title, body, cursor } with placeholders filled.
export function fill(tpl, { title = "", date = new Date() } = {}) {
  const map = {
    date: date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }),
    time: date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }),
    weekday: date.toLocaleDateString(undefined, { weekday: "long" }),
    title,
  };
  const sub = (s) => String(s || "").replace(/\{\{(date|time|weekday|title)\}\}/g, (_, k) => map[k]);
  let t = sub(tpl.title).replace("{{cursor}}", "").trim();
  let body = sub(tpl.body);
  const cursor = body.indexOf("{{cursor}}");
  body = body.replace("{{cursor}}", "");
  return { title: t, body, cursor: cursor < 0 ? body.length : cursor };
}

export function pickTemplate() {
  return new Promise((resolve) => {
    let closeFn;
    const grid = h("div.tpl-grid", allTemplates().map((t) =>
      h("button.tpl", { type: "button", onclick: () => { resolve(t); closeFn(); } },
        h("span.tpl-icon", { html: ico(t.icon) }), h("span.tpl-name", t.name),
        t.mine ? h("span.tpl-del", { role: "button", tabindex: "0", title: "Delete template", "aria-label": "Delete template " + t.name, html: ico("delete"),
          onclick: async (e) => { e.stopPropagation(); if (await confirmDialog("Delete template?", `"${t.name}" will be removed.`, "Delete", true)) { state.templates = state.templates.filter((x) => x.id !== t.id); saveMeta("templates"); e.target.closest(".tpl").remove(); } } }) : null)));
    dialog({ title: "New from template", body: h("div.stack", grid, h("p.small.muted", "Tip: open any note and choose ⋯ → Save as template to add your own.")), wide: true,
      actions: [{ label: "Cancel", value: null }], onOpen: (box, close) => { closeFn = close; } }).then(() => resolve(null));
  });
}

export async function saveAsTemplate(note, name) {
  state.templates.push({ id: "u:" + uid(), name: name || note.title || "My template", title: note.title || "", body: note.body || "" });
  await saveMeta("templates");
  toast(`Saved template "${name || note.title}".`);
}
