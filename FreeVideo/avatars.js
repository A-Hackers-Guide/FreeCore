// Profile avatars: small original SVG drawings (made for FreeVideo, no
// third-party art). Each draws on a 64×64 canvas over the profile colour.
const W = "#fff", D = "#1b1b24", S = "rgba(0,0,0,.18)";
const A = {
  letter: null, // the profile's initial (default)
  cat: `<path d="M16 22 20 8l9 9h6l9-9 4 14v14c0 10-7 18-16 18s-16-8-16-18z" fill="${W}"/><circle cx="25" cy="33" r="3" fill="${D}"/><circle cx="39" cy="33" r="3" fill="${D}"/><path d="M29 40h6l-3 3z" fill="#f472b6"/><path d="M12 40h10M12 44h10M42 40h10M42 44h10" stroke="${W}" stroke-width="1.6" stroke-linecap="round"/>`,
  fox: `<path d="M10 14 26 24h12l16-10-4 22-18 18-18-18z" fill="#fb923c"/><path d="M14 36l18 18 18-18-10 2-8 6-8-6z" fill="${W}"/><circle cx="25" cy="33" r="2.6" fill="${D}"/><circle cx="39" cy="33" r="2.6" fill="${D}"/><circle cx="32" cy="50" r="2.4" fill="${D}"/>`,
  owl: `<ellipse cx="32" cy="36" rx="17" ry="20" fill="#a16207"/><circle cx="25" cy="30" r="7" fill="${W}"/><circle cx="39" cy="30" r="7" fill="${W}"/><circle cx="25" cy="30" r="3" fill="${D}"/><circle cx="39" cy="30" r="3" fill="${D}"/><path d="M29 37h6l-3 5z" fill="#facc15"/><path d="M15 18l6 6M49 18l-6 6" stroke="#a16207" stroke-width="5" stroke-linecap="round"/>`,
  robot: `<rect x="16" y="20" width="32" height="28" rx="6" fill="#cbd5e1"/><rect x="21" y="27" width="22" height="10" rx="5" fill="${D}"/><circle cx="27" cy="32" r="2.6" fill="#22d3ee"/><circle cx="37" cy="32" r="2.6" fill="#22d3ee"/><path d="M26 42h12" stroke="${D}" stroke-width="2.4" stroke-linecap="round"/><path d="M32 20v-7" stroke="#cbd5e1" stroke-width="3"/><circle cx="32" cy="11" r="3.5" fill="#f43f5e"/><rect x="11" y="28" width="5" height="10" rx="2" fill="#94a3b8"/><rect x="48" y="28" width="5" height="10" rx="2" fill="#94a3b8"/>`,
  alien: `<ellipse cx="32" cy="34" rx="16" ry="19" fill="#86efac"/><ellipse cx="25" cy="33" rx="5" ry="7" transform="rotate(-20 25 33)" fill="${D}"/><ellipse cx="39" cy="33" rx="5" ry="7" transform="rotate(20 39 33)" fill="${D}"/><path d="M28 45q4 3 8 0" stroke="${D}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M24 17 20 8M40 17l4-9" stroke="#86efac" stroke-width="2.4"/><circle cx="20" cy="8" r="2.6" fill="#86efac"/><circle cx="44" cy="8" r="2.6" fill="#86efac"/>`,
  rocket: `<path d="M32 8c9 7 12 18 10 30H22C20 26 23 15 32 8z" fill="${W}"/><circle cx="32" cy="25" r="5" fill="#38bdf8" stroke="${D}" stroke-width="2"/><path d="M22 32l-8 10 9-2zM42 32l8 10-9-2z" fill="#f43f5e"/><path d="M26 38h12l-2 6h-8z" fill="#94a3b8"/><path d="M28 45q4 10 8 0" fill="#fb923c"/>`,
  planet: `<circle cx="32" cy="32" r="14" fill="#fbbf24"/><path d="M20 26q12 4 26-2" stroke="#d97706" stroke-width="3" fill="none"/><path d="M19 37q12 3 26-1" stroke="#d97706" stroke-width="2" fill="none"/><ellipse cx="32" cy="33" rx="25" ry="7" transform="rotate(-14 32 33)" fill="none" stroke="${W}" stroke-width="3"/><circle cx="51" cy="13" r="2" fill="${W}"/><circle cx="12" cy="50" r="1.6" fill="${W}"/>`,
  bear: `<circle cx="18" cy="18" r="7" fill="#92400e"/><circle cx="46" cy="18" r="7" fill="#92400e"/><circle cx="32" cy="35" r="19" fill="#b45309"/><ellipse cx="32" cy="42" rx="9" ry="7" fill="#fde68a"/><circle cx="25" cy="31" r="2.6" fill="${D}"/><circle cx="39" cy="31" r="2.6" fill="${D}"/><ellipse cx="32" cy="39" rx="3.4" ry="2.4" fill="${D}"/>`,
  ghost: `<path d="M16 50V30c0-10 7-17 16-17s16 7 16 17v20l-5-4-5 4-6-4-6 4-5-4z" fill="${W}"/><ellipse cx="26" cy="30" rx="3" ry="4" fill="${D}"/><ellipse cx="38" cy="30" rx="3" ry="4" fill="${D}"/><ellipse cx="32" cy="39" rx="3" ry="2.4" fill="${D}"/>`,
  whale: `<path d="M8 36c0-10 10-16 22-16 14 0 22 8 22 16 0 8-9 12-22 12S8 44 8 36z" fill="#38bdf8"/><path d="M52 34l6-8v16z" fill="#38bdf8"/><path d="M12 40c6 6 30 6 36 0" fill="#e0f2fe"/><circle cx="20" cy="32" r="2.4" fill="${D}"/><path d="M28 16q2-6 0-9M28 16q-4-5-8-5M28 16q4-5 8-5" stroke="${W}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  film: `<circle cx="32" cy="32" r="20" fill="${D}"/><circle cx="32" cy="32" r="4" fill="${W}"/>${[0, 72, 144, 216, 288].map((a) => { const r = (a * Math.PI) / 180; return `<circle cx="${(32 + 11 * Math.sin(r)).toFixed(1)}" cy="${(32 - 11 * Math.cos(r)).toFixed(1)}" r="5" fill="${W}"/>`; }).join("")}`,
  popcorn: `<path d="M18 28h28l-4 26H22z" fill="${W}"/><path d="M22 28l2 26M32 28v26M42 28l-2 26" stroke="#ef4444" stroke-width="3.4"/><circle cx="22" cy="24" r="6" fill="#fef3c7"/><circle cx="32" cy="20" r="7" fill="#fef3c7"/><circle cx="42" cy="24" r="6" fill="#fef3c7"/><circle cx="27" cy="16" r="5" fill="#fde68a"/><circle cx="37" cy="15" r="5" fill="#fde68a"/>`,
  star: `<path d="M32 9l6.8 14.6 15.9 1.9-11.8 10.9 3.1 15.8L32 44.4l-14 7.8 3.1-15.8L9.3 25.5l15.9-1.9z" fill="#facc15" stroke="${S}" stroke-width="1"/><circle cx="27" cy="31" r="2" fill="${D}"/><circle cx="37" cy="31" r="2" fill="${D}"/><path d="M28 37q4 3 8 0" stroke="${D}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
};
export const AVATARS = Object.keys(A);
export const AVATAR_LABELS = { letter: "Initial", cat: "Cat", fox: "Fox", owl: "Owl", robot: "Robot", alien: "Alien", rocket: "Rocket", planet: "Planet", bear: "Bear", ghost: "Ghost", whale: "Whale", film: "Film reel", popcorn: "Popcorn", star: "Star" };

const escText = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// The avatar as an SVG string (fills its box; the colour circle is the background).
export function avatarSVG(p = {}) {
  const color = p.color || "#7a4dff";
  const id = A[p.avatar] ? p.avatar : null;
  const inner = id ? A[id] : `<text x="32" y="43" text-anchor="middle" font-size="30" font-weight="700" font-family="system-ui,sans-serif" fill="#fff">${escText(p.kids ? "☺" : (String(p.name || "?")[0] || "?").toUpperCase())}</text>`;
  return `<svg viewBox="0 0 64 64" aria-hidden="true" class="av-svg"><circle cx="32" cy="32" r="32" fill="${escText(color)}"/>${inner}</svg>`;
}
