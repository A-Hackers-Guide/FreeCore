// The sample "Welcome" notebook shown on first run (pure data, tested in Node).
import { todayYmd, addDays } from "./dates.js";

export const SAMPLE_FOLDER = "Welcome";
// The notes of the sample notebook (pure data, so tests can check the links).
export function sampleNotebookData(today = todayYmd()) {
  const tomorrow = addDays(today, 1);
  return [
    { key: "welcome", pinned: true, title: "Welcome to FreeNotes", body:
`Everything you write here stays **on this device** — no account, no ads, no tracking. It works offline.

These sample notes live in the **${SAMPLE_FOLDER}** folder. When you're done exploring, remove them all at once: notes list → **More** (⋯) → *Remove sample notes*, or press **Ctrl+K** and type "sample".

## Try it
- [ ] Check this box (click it in Read view, or Ctrl+Enter in Edit view)
- [ ] Press **N** for a new note, **T** for a template, **/** to search
- [ ] Open [[Markdown basics]] and [[Linking and the graph]]
- [ ] Add a task on the Today tab: \`call mom tomorrow 5pm !high #family\` — see [[Tasks, calendar and reminders]]
- [ ] Press **Ctrl+K** to find any action, **?** for keyboard shortcuts

> [!tip] Backups
> Settings → *Backup & move* saves every Free app's data in one file. Attachments (images, voice memos) stay on the device.

#welcome` },
    { key: "markdown", title: "Markdown basics", body:
`Type plain text with a few symbols and FreeNotes formats it. Switch to Read view (Ctrl+Shift+P) to see the result.

| Type | To get |
|---|---|
| \`**bold**\` | **bold** |
| \`*italic*\` | *italic* |
| \`~~strike~~\` | ~~strike~~ |
| \`==highlight==\` | ==highlight== |
| \`- [ ] task\` | a checkbox |
| \`> quote\` | a quote |

Type **/** at the start of a line for headings, tables, callouts, diagrams and more.

## Maths and diagrams
Inline maths like $E = mc^2$, or a block:

$$\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}$$

\`\`\`flow
graph LR
A[Idea] --> B(Note) --> C{Done?}
\`\`\`

Back to [[Welcome to FreeNotes]]. #welcome` },
    { key: "links", title: "Linking and the graph", body:
`Put a note's title in double brackets to link it: [[Markdown basics]]. A link to a note that doesn't exist yet — like [[My first idea]] — creates it when you click it.

- Every note shows its **backlinks** (who links here) on the side.
- **#tags** anywhere in the text group notes; open *Tags* to rename or merge them.
- The **Graph** screen draws all links; big collections show the most linked notes first.

Back to [[Welcome to FreeNotes]]. #welcome` },
    { key: "tasks", title: "Tasks, calendar and reminders", body:
`Type tasks in plain words on the **Today** tab:

- \`pay rent on the 1st every month\`
- \`dentist ${tomorrow} 9:30 remind 1h\`
- \`write report friday !high #work\`

A live list of tasks right inside a note:

\`\`\`tasks
due:week sort:due
\`\`\`

Reminders pop up while FreeNotes is open (turn on notifications in Settings); missed ones show the next time you open it.

Back to [[Welcome to FreeNotes]]. #welcome` },
  ];
}
