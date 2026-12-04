// FreeBooks profiles: separate libraries for each person on a shared device,
// including kids' profiles that only show children's books. Everything stays on
// this device (localStorage "freebooks.profiles" / "freebooks.profile").
// Books added while a profile is active belong to it; books can also be shared
// with every profile. Leaving a kids' profile asks a simple grown-up question.
import { h, toast, dialog, promptDialog, confirmDialog, uid, icon } from "../core/core.js";
import { store, allBooks } from "./store.js";

const MAIN = { id: "main", name: "Me", kid: false, age: 0, color: "#a4652a" };
const COLORS = ["#a4652a", "#2f6fed", "#1f9d6b", "#e0405e", "#7a4dff", "#e67e22", "#00a3a3"];

export function profiles() {
  const list = store.get("profiles", null);
  return list && list.length ? list : [MAIN];
}
export const currentProfileId = () => { const id = store.get("profile", "main"); return profiles().some((p) => p.id === id) ? id : "main"; };
export const currentProfile = () => profiles().find((p) => p.id === currentProfileId()) || MAIN;
export const isKid = () => !!currentProfile().kid;
export const multiProfile = () => profiles().length > 1;

// Is this book in the current profile's library?
export function visible(book) {
  if (!book) return false;
  const me = currentProfileId();
  const owner = book.profile || "main";
  return owner === "*" || owner === me;
}

// Children's-book test for catalogue items / records (used by kids' profiles).
const KIDS_RE = /juvenile|child|picture book|fairy|nursery|young (adult|readers|people)|boys|girls|kids|fable/i;
export const kidFriendly = (item) => [...(item.subjects || []), ...(item.bookshelves || [])].some((s) => KIDS_RE.test(s));

function saveProfiles(list) { store.set("profiles", list); }

export async function switchProfile(id) {
  const cur = currentProfile();
  if (cur.kid && id !== cur.id && !(await grownUpCheck())) return false;
  store.set("profile", id);
  document.documentElement.toggleAttribute("data-kids", !!(profiles().find((p) => p.id === id) || {}).kid);
  toast("Switched to " + (profiles().find((p) => p.id === id) || MAIN).name + ".");
  location.hash = "#/";
  dispatchEvent(new HashChangeEvent("hashchange"));
  return true;
}

// A tiny "are you a grown-up?" gate: multiply two numbers.
async function grownUpCheck() {
  const a = 6 + Math.floor(Math.random() * 7), b = 3 + Math.floor(Math.random() * 7);
  const v = await promptDialog(`Grown-ups only: what is ${a} × ${b}?`, { type: "number", okLabel: "Continue" });
  if (v == null) return false;
  if (+v === a * b) return true;
  toast("That's not right.");
  return false;
}

export function applyProfileAttr() { document.documentElement.toggleAttribute("data-kids", isKid()); }

export async function profilesDialog() {
  const body = h("div.stack");
  let close;
  const render = () => {
    const list = profiles();
    const cur = currentProfileId();
    body.replaceChildren(
      h("p.small.muted", "Each profile has its own library, so everyone on this device keeps their own books. Kids' profiles only show children's books and need a grown-up to switch away."),
      h("div.list", list.map((p) => h("div.item.profile-row" + (p.id === cur ? ".on" : ""),
        h("span.avatar", { style: { background: p.color || MAIN.color } }, (p.name || "?").slice(0, 1).toUpperCase()),
        h("button.meta", { type: "button", onclick: async () => { if (p.id !== cur && (await switchProfile(p.id))) close(); } },
          h("span.title", p.name + (p.id === cur ? " (current)" : "")), h("span.sub", p.kid ? `Kids' profile${p.age ? ", age " + p.age : ""}` : "Everything")),
        p.id !== "main" ? h("button.icon-btn", { type: "button", "aria-label": "Remove " + p.name, html: icon("delete"), onclick: async () => {
          if (!(await confirmDialog("Remove profile?", `"${p.name}" is removed. Their books stay on this device and move to the main profile.`, "Remove", true))) return;
          const { allBooks, patchBook } = await import("./store.js");
          for (const b of await allBooks()) if (b.profile === p.id) await patchBook(b.id, { profile: "main" });
          saveProfiles(list.filter((x) => x.id !== p.id));
          if (cur === p.id) store.set("profile", "main");
          applyProfileAttr();
          render();
        } }) : null))),
      h("div.row.wrap",
        h("button.btn.ghost.sm", { type: "button", onclick: () => addProfile(false).then(render) }, "Add a profile"),
        h("button.btn.ghost.sm", { type: "button", onclick: () => addProfile(true).then(render) }, "Add a kids' profile")));
  };
  render();
  dialog({ title: "Profiles", body, actions: [{ label: "Done" }], onOpen: (_b, c) => { close = c; } });
}

async function addProfile(kid) {
  if (isKid() && !(await grownUpCheck())) return;
  const name = await promptDialog(kid ? "Child's name" : "Name", { placeholder: kid ? "e.g. Sam" : "e.g. Alex", okLabel: "Next" });
  if (!name || !name.trim()) return;
  let age = 0;
  if (kid) age = Math.max(0, Math.min(17, +(await promptDialog("Age (for book suggestions)", { type: "number", value: "7", okLabel: "Create" })) || 7));
  const list = profiles();
  if (!store.get("profiles", null)) list.splice(0, list.length, { ...MAIN });
  list.push({ id: uid(), name: name.trim(), kid, age, color: COLORS[list.length % COLORS.length] });
  saveProfiles(list);
  toast(`Added ${name.trim()}.`);
}

// The current profile's books.
export async function myBooks() { return (await allBooks()).filter(visible); }
