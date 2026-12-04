// Social studies map and geography skill generators (procedural).
import { L, mcq, multiQ, num, cap, fmt, DIR8, dirFrom, NAMES } from "./util.js";
import { CITIES, CONTINENTS, OCEANS } from "./banks-geo.js";

export const PLACES = [
  ["Library", "📚"], ["School", "🏫"], ["Park", "🌳"], ["Bakery", "🥖"], ["Fire Station", "🚒"], ["Pool", "🏊"],
  ["Zoo", "🦁"], ["Farm", "🐄"], ["Museum", "🏛️"], ["Post Office", "📮"], ["Market", "🛒"], ["Pond", "🦆"],
  ["Bank", "🏦"], ["Hospital", "🏥"], ["Playground", "🛝"], ["Stadium", "🏟️"],
];
export const KEY_SYMBOLS = [["house", "🏠"], ["tree", "🌲"], ["school", "🏫"], ["store", "🏪"], ["hospital", "🏥"], ["lake", "💧"], ["farm", "🌾"], ["bridge", "🌉"]];
const COLS = "ABCDEFGH";
export const cellName = (r, c) => `${COLS[c]}${r + 1}`;

// Place k labelled places on distinct random cells.
function scatter(r, rows, cols, k) {
  const cells = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) cells.push([i, j]);
  const chosen = r.sample(cells, k);
  const names = r.sample(PLACES, k);
  return chosen.map(([rr, cc], i) => ({ r: rr, c: cc, label: names[i][0], icon: names[i][1] }));
}
const mapVisual = (rows, cols, places, extra = {}) => ({ type: "social-gridmap", rows, cols, places, compass: true, ...extra });

const G = {};

G["soc.mapKey"] = {
  lesson: "A **map key** (also called a **legend**) is a small box on a map that shows what each **symbol** means. A tiny tree might stand for a forest, and a little house might stand for a home.\n\nTo read a map, first look at the key. Then find each symbol on the map.\n\nTo count things on a map, find the symbol in the key, then touch each matching symbol on the map once and count.",
  gen(r, level) {
    const rows = L(level, [4, 5, 5, 6, 6]), cols = L(level, [4, 5, 6, 6, 7]);
    const kinds = r.sample(KEY_SYMBOLS, L(level, [2, 3, 3, 4, 4]));
    const cells = [];
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) cells.push([i, j]);
    const sh = r.shuffle(cells);
    const counts = kinds.map(() => r.int(1, L(level, [4, 5, 6, 7, 8])));
    const places = [];
    let t = 0;
    kinds.forEach((k, ki) => { for (let n = 0; n < counts[ki]; n++) { const [rr, cc] = sh[t++]; places.push({ r: rr, c: cc, icon: k[1] }); } });
    const legend = kinds.map((k) => ({ icon: k[1], label: k[0] }));
    const visual = mapVisual(rows, cols, places, { legend, compass: false });
    const mode = level >= 4 && r.chance(0.6) ? "two" : level === 2 || level === 4 ? r.pick(["count", "meaning"]) : "count";
    const plural = (w) => (w === "house" ? "houses" : w === "bridge" ? "bridges" : w === "store" ? "stores" : w + "s");
    if (mode === "meaning") {
      const k = r.pick(kinds);
      const { choices, a } = mcq(r, k[0], KEY_SYMBOLS.map((x) => x[0]), L(level, [3, 3, 4, 4, 4]));
      return { q: `Look at the map key. What does the symbol ${k[1]} stand for?`, a, choices, visual, keypad: "choice",
        hints: ["Find the symbol in the map key box.", `The word next to ${k[1]} in the key tells you.`],
        steps: [`In the key, ${k[1]} is labelled **${k[0]}**.`], data: { mode, places, legend, ask: [k[0]] } };
    }
    if (mode === "two") {
      const [k1, k2] = r.sample(kinds, 2);
      const n = places.filter((pl) => pl.icon === k1[1] || pl.icon === k2[1]).length;
      return { q: `Use the map key. How many ${plural(k1[0])} and ${plural(k2[0])} are on the map altogether?`, a: num(n), visual, keypad: "num",
        hints: ["Count each kind of symbol separately.", "Then add the two counts."],
        steps: [`${plural(k1[0])} (${k1[1]}): ${places.filter((pl) => pl.icon === k1[1]).length}.`, `${plural(k2[0])} (${k2[1]}): ${places.filter((pl) => pl.icon === k2[1]).length}.`, `Altogether: **${n}**.`],
        data: { mode, places, legend, ask: [k1[0], k2[0]] } };
    }
    const k = r.pick(kinds);
    const n = places.filter((pl) => pl.icon === k[1]).length;
    return { q: `Use the map key. How many ${plural(k[0])} are on the map?`, a: num(n), visual, keypad: "num",
      hints: [`The key shows that ${k[1]} means ${k[0]}.`, `Touch each ${k[1]} once as you count.`],
      steps: [`The symbol for ${k[0]} is ${k[1]}.`, `Counting every ${k[1]} gives **${n}**.`], data: { mode: "count", places, legend, ask: [k[0]] } };
  },
};

G["soc.mapDirection"] = {
  lesson: (p = {}) => (p.set === "intermediate"
    ? "Between the four **cardinal directions** are four **intermediate directions**: **northeast** (NE), **southeast** (SE), **southwest** (SW) and **northwest** (NW).\n\nNortheast is between north and east. If a place is both up (north) and to the right (east) of where you are, it is to the northeast.\n\nTo find a direction on a grid map, start at the first place. Ask two questions: is the other place up or down (north or south)? Is it right or left (east or west)? Put the two answers together, saying north or south first: north + east = northeast."
    : "The four **cardinal directions** are **north**, **south**, **east** and **west**. On most maps, north is at the top, south is at the bottom, east is to the right and west is to the left.\n\nA **compass rose** on the map shows these directions with the letters N, S, E and W.\n\nTo say which direction one place is from another, start at the first place and look toward the second. Is it up, down, right or left?"),
  gen(r, level, p = {}) {
    const inter = p.set === "intermediate";
    const rows = L(level, [4, 5, 5, 6, 6]), cols = L(level, [4, 5, 6, 6, 7]);
    const moveMode = level >= 4 && r.chance(0.4);
    for (let tries = 0; tries < 200; tries++) {
      const places = scatter(r, rows, cols, L(level, [4, 4, 5, 5, 6]));
      const A = places[0];
      if (moveMode) {
        const B = places[1 + r.int(0, places.length - 2)];
        const dx = B.c - A.c, dy = A.r - B.r;
        if (!dx || !dy) continue;
        const ew = dx > 0 ? "east" : "west", ns = dy > 0 ? "north" : "south";
        const sq = (n) => `${Math.abs(n)} square${Math.abs(n) === 1 ? "" : "s"}`;
        const { choices, a } = mcq(r, B.label, places.slice(1).map((x) => x.label), 4);
        return { q: `Start at the **${A.label}**. Go ${sq(dx)} ${ew}, then ${sq(dy)} ${ns}. Where are you?`, a, choices, keypad: "choice",
          visual: mapVisual(rows, cols, places),
          hints: ["East is right, west is left, north is up and south is down.", `First move ${sq(dx)} ${ew === "east" ? "to the right" : "to the left"}.`],
          steps: [`From the ${A.label} at ${cellName(A.r, A.c)}, ${sq(dx)} ${ew} reaches column ${COLS[B.c]}.`, `Then ${sq(dy)} ${ns} reaches row ${B.r + 1}: square ${cellName(B.r, B.c)}.`, `That is the **${B.label}**.`],
          data: { mode: "move", places, from: 0, dx, dy } };
      }
      const cands = places.slice(1).filter((B) => {
        const dx = B.c - A.c, dy = A.r - B.r;
        if (!inter) return (dx === 0) !== (dy === 0);
        if (dx === 0 || dy === 0) return level >= 3;
        const ratio = Math.abs(dx) / Math.abs(dy);
        return level <= 2 ? ratio === 1 : ratio >= 0.5 && ratio <= 2;
      });
      if (!cands.length) continue;
      const B = r.pick(cands);
      const dir = dirFrom(A.r, A.c, B.r, B.c);
      if (inter && level <= 2 && !/(north|south)(east|west)/.test(dir)) continue;
      const pool = inter ? DIR8 : ["north", "south", "east", "west"];
      const { choices, a } = mcq(r, dir, pool, inter ? L(level, [4, 4, 4, 6, 6]) : 4);
      const dx = B.c - A.c, dy = A.r - B.r;
      const ud = dy > 0 ? "up (north)" : dy < 0 ? "down (south)" : "not up or down";
      const lr = dx > 0 ? "to the right (east)" : dx < 0 ? "to the left (west)" : "not left or right";
      return { q: `Look at the map. Which direction is the **${B.label}** from the **${A.label}**?`, a, choices, keypad: "choice",
        visual: mapVisual(rows, cols, places),
        hints: ["Put your finger on the first place, the " + A.label + ".", `From there, the ${B.label} is ${ud} and ${lr}.`],
        steps: [`Start at the ${A.label} (${cellName(A.r, A.c)}) and look toward the ${B.label} (${cellName(B.r, B.c)}).`, `It is ${ud} and ${lr}.`, `So the ${B.label} is **${dir}** of the ${A.label}.`],
        data: { mode: "dir", places, from: 0, to: places.indexOf(B) } };
    }
    throw new Error("mapDirection: no layout");
  },
};

G["soc.gridCell"] = {
  lesson: "Many maps have a **grid**: lines that divide the map into squares. Letters label the columns across the top, and numbers label the rows down the side.\n\nEach square has a name made of a letter and a number, like **C2**. To find C2, go across to column C, then down to row 2. The square where they meet is C2.\n\nTo name the square a place is in, read the letter above it and the number beside it.",
  gen(r, level) {
    const rows = L(level, [3, 4, 5, 5, 6]), cols = L(level, [3, 4, 5, 6, 6]);
    const places = scatter(r, rows, cols, L(level, [3, 4, 5, 5, 6]));
    const T = r.pick(places);
    const visual = mapVisual(rows, cols, places, { coords: true, compass: false });
    if (r.chance(0.5)) {
      const { choices, a } = mcq(r, T.label, places.map((x) => x.label), L(level, [3, 3, 4, 4, 5]));
      return { q: `What is in square **${cellName(T.r, T.c)}**?`, a, choices, visual, keypad: "choice",
        hints: [`Find column ${COLS[T.c]} along the top.`, `Go down that column to row ${T.r + 1}.`],
        steps: [`Column ${COLS[T.c]}, row ${T.r + 1} holds the **${T.label}**.`], data: { mode: "what", places, target: places.indexOf(T) } };
    }
    const right = cellName(T.r, T.c);
    const wrongs = [];
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) if (i !== T.r || j !== T.c) wrongs.push(cellName(i, j));
    const near = wrongs.filter((w) => w[0] === right[0] || w.slice(1) === right.slice(1) || w === `${COLS[T.r] || ""}${T.c + 1}`);
    const { choices, a } = mcq(r, right, level >= 3 ? near.concat(wrongs) : wrongs, L(level, [3, 3, 4, 4, 5]));
    return { q: `In which square is the **${T.label}**?`, a, choices, visual, keypad: "choice",
      hints: ["Read the letter at the top of its column.", "Then read the number at the side of its row. Letter first, then number."],
      steps: [`The ${T.label} is in column ${COLS[T.c]} and row ${T.r + 1}.`, `So it is in square **${right}**.`], data: { mode: "where", places, target: places.indexOf(T) } };
  },
};

G["soc.mapScale"] = {
  lesson: "A **map scale** shows how distance on the map compares with real distance on the ground. A scale might say **1 square = 5 km**: every square on the map stands for 5 kilometres in real life.\n\nTo find a real distance: count the squares between the two places, then multiply by the distance one square stands for. For example, 4 squares × 5 km = 20 km.\n\nSometimes the scale bar covers more than one square, like 2 squares = 10 miles. Then first find what one square stands for (10 ÷ 2 = 5 miles). If you must travel along streets (east-west and then north-south), add the two parts of the trip.",
  gen(r, level) {
    const rows = 6, cols = 7;
    const unit = r.pick(level <= 2 ? ["km", "miles"] : ["km", "miles", "m"]);
    const per = L(level, [[1, 2, 5], [5, 10, 20], [10, 25, 50], [10, 20, 30], [2.5, 1.5, 12.5]]);
    const each = unit === "m" ? r.pick(per) * 100 : r.pick(per);
    const barCells = level === 4 ? r.pick([2, 3]) : 1;
    for (let t = 0; t < 200; t++) {
      const places = scatter(r, rows, cols, 4);
      const A = places[0], B = places[1];
      const dx = Math.abs(A.c - B.c), dy = Math.abs(A.r - B.r);
      const route = level === 5 ? "streets" : "straight";
      if (route === "straight" && !((dx === 0) !== (dy === 0))) continue;
      if (route === "streets" && (!dx || !dy)) continue;
      const squares = dx + dy;
      if (squares < 2) continue;
      const dist = Math.round(squares * each * 1000) / 1000;
      const scaleLabel = `${barCells} square${barCells > 1 ? "s" : ""} = ${fmt(each * barCells)} ${unit}`;
      const visual = mapVisual(rows, cols, places, { scale: { cells: barCells, label: scaleLabel } });
      const how = route === "streets" ? `Travelling only along the grid lines (east-west and north-south), how far is it` : `How far is it in a straight line`;
      return { q: `The map scale is **${scaleLabel}**. ${how} from the **${A.label}** to the **${B.label}**?`, a: num(dist, { unit }), unit, visual, keypad: "num",
        hints: [barCells > 1 ? `First find what one square stands for: ${fmt(each * barCells)} ÷ ${barCells}.` : `Count the squares between the two places.`,
          route === "streets" ? `Count the squares across (${dx}) and the squares up or down (${dy}), then add.` : `Multiply the number of squares by ${fmt(each)} ${unit}.`],
        steps: [...(barCells > 1 ? [`One square = ${fmt(each * barCells)} ÷ ${barCells} = ${fmt(each)} ${unit}.`] : []),
          route === "streets" ? `Squares travelled: ${dx} across + ${dy} up or down = ${squares}.` : `The places are ${squares} squares apart.`,
          `${squares} × ${fmt(each)} = **${fmt(dist)} ${unit}**.`],
        data: { places, each, barCells, route, unit } };
    }
    throw new Error("mapScale layout");
  },
};

const DEG = { north: 0, northeast: 45, east: 90, southeast: 135, south: 180, southwest: 225, west: 270, northwest: 315 };
const fromDeg = (d) => Object.keys(DEG).find((k) => DEG[k] === ((d % 360) + 360) % 360);
G["soc.compass"] = {
  lesson: "A **compass rose** shows directions on a map. The four main points are **N** (north), **E** (east), **S** (south) and **W** (west), going clockwise. A trick to remember the order: **N**ever **E**at **S**oggy **W**affles.\n\n**Opposite** directions point away from each other: north and south are opposites, and so are east and west.\n\nTurning **right** (clockwise) from north takes you to east; turning **left** takes you to west. Halfway between two main directions are the in-between directions: northeast, southeast, southwest and northwest.",
  gen(r, level) {
    const mode = L(level, ["point", "opposite", "turn", "point8", "turn8"]);
    if (mode === "point" || mode === "point8") {
      const dir = mode === "point" ? r.pick(["north", "south", "east", "west"]) : r.pick(["northeast", "southeast", "southwest", "northwest"]);
      const pool = mode === "point" ? ["north", "south", "east", "west"] : DIR8;
      const { choices, a } = mcq(r, dir, pool, 4);
      return { q: "Which direction does the highlighted arrow on the compass rose point?", a, choices, keypad: "choice",
        visual: { type: "social-compass", highlight: dir, hideLabels: true },
        hints: ["North is at the top of the compass rose.", mode === "point" ? "East is to the right and west is to the left." : "The arrow is between two of the main directions; say north or south first."],
        steps: [`The highlighted arrow points ${dir === "north" ? "up" : dir === "south" ? "down" : "toward " + dir}.`, `So it points **${dir}**.`], data: { mode, dir } };
    }
    if (mode === "opposite") {
      const dir = r.pick(DIR8.filter((d) => level >= 3 || !d.includes("th") || d === "north" || d === "south"));
      const ans = fromDeg(DEG[dir] + 180);
      const { choices, a } = mcq(r, ans, ["north", "south", "east", "west"].filter((d) => d !== dir), 3);
      return { q: `What direction is the **opposite** of ${dir}?`, a, choices, keypad: "choice", visual: { type: "social-compass" },
        hints: ["Opposite directions point away from each other on the compass rose.", "Look straight across the compass from " + dir + "."],
        steps: [`Straight across from ${dir} is **${ans}**.`], data: { mode, dir } };
    }
    const eight = mode === "turn8";
    const start = r.pick(eight ? DIR8 : ["north", "south", "east", "west"]);
    const side = r.pick(["right", "left"]);
    const amount = eight ? r.pick([45, 90, 135, 180]) : 90;
    const ans = fromDeg(DEG[start] + (side === "right" ? amount : -amount));
    const turnText = amount === 90 ? "a quarter turn" : amount === 180 ? "a half turn" : amount === 45 ? "an eighth of a turn" : "three eighths of a turn";
    const { choices, a } = mcq(r, ans, eight ? DIR8 : ["north", "south", "east", "west"], 4);
    return { q: `You are facing **${start}**. You make ${turnText} to the **${side}**. Which way are you facing now?`, a, choices, keypad: "choice",
      visual: { type: "social-compass" },
      hints: [`Turning right goes clockwise (N → E → S → W); turning left goes the other way.`, `${turnText} is ${amount} degrees.`],
      steps: [`Start at ${start} and turn ${amount} degrees ${side === "right" ? "clockwise" : "counter-clockwise"}.`, `You end up facing **${ans}**.`],
      data: { mode, start, side, amount } };
  },
};

export const latLabel = (v) => (v === 0 ? "0°" : `${Math.abs(v)}°${v > 0 ? "N" : "S"}`);
export const lonLabel = (v) => (v === 0 ? "0°" : `${Math.abs(v)}°${v > 0 ? "E" : "W"}`);
export const coordLabel = (lat, lon) => `${latLabel(lat)}, ${lonLabel(lon)}`;

G["soc.latLong"] = {
  lesson: "**Lines of latitude** run east-west around the globe and measure how far north or south of the **equator** (0°) a place is, up to 90°N or 90°S. **Lines of longitude** run north-south from pole to pole and measure how far east or west of the **prime meridian** (0°) a place is, up to 180°.\n\nA location is written as latitude first, then longitude: **30°N, 60°W** means 30 degrees north of the equator and 60 degrees west of the prime meridian.\n\nTo read a point, follow the horizontal line to the side to read its latitude, then follow the vertical line to the top or bottom to read its longitude.",
  gen(r, level) {
    const step = L(level, [10, 10, 10, 15, 20]);
    const latR = L(level, [[0, 40], [-40, 40], [-60, 60], [-60, 60], [-60, 60]]);
    const lonR = L(level, [[0, 50], [0, 60], [-60, 60], [-90, 90], [-100, 100]]);
    const lats = [], lons = [];
    for (let v = Math.ceil(latR[0] / step) * step; v <= latR[1]; v += step) lats.push(v);
    for (let v = Math.ceil(lonR[0] / step) * step; v <= lonR[1]; v += step) lons.push(v);
    const pts = [];
    const used = new Set();
    const k = 4;
    while (pts.length < k) {
      const la = r.pick(lats), lo = r.pick(lons);
      if (used.has(la + "," + lo)) continue;
      used.add(la + "," + lo);
      pts.push({ lat: la, lon: lo, label: "ABCD"[pts.length] });
    }
    const visual = { type: "social-latlong", lats, lons, points: pts };
    const T = r.pick(pts);
    const wrongCoords = [coordLabel(T.lon, T.lat), coordLabel(-T.lat, T.lon), coordLabel(T.lat, -T.lon), ...pts.filter((x) => x !== T).map((x) => coordLabel(x.lat, x.lon))]
      .filter((w) => !/[0-9]{3}°[NS]|9[1-9]°[NS]/.test(w));
    if (r.chance(0.5)) {
      const { choices, a } = mcq(r, coordLabel(T.lat, T.lon), wrongCoords, L(level, [3, 4, 4, 4, 5]));
      return { q: `What are the latitude and longitude of point **${T.label}**?`, a, choices, visual, keypad: "choice",
        hints: ["Latitude comes first: read the number on the side (N or S of the equator).", "Longitude comes second: read the number at the bottom (E or W of the prime meridian)."],
        steps: [`Point ${T.label} is on the ${latLabel(T.lat)} line of latitude.`, `It is on the ${lonLabel(T.lon)} line of longitude.`, `So it is at **${coordLabel(T.lat, T.lon)}**.`],
        data: { mode: "read", points: pts, target: pts.indexOf(T) } };
    }
    const { choices, a } = mcq(r, T.label, pts.map((x) => x.label), 4);
    return { q: `Which point is at **${coordLabel(T.lat, T.lon)}**?`, a, choices, visual, keypad: "choice",
      hints: [`Find the ${latLabel(T.lat)} line of latitude (side labels).`, `Follow it until it crosses the ${lonLabel(T.lon)} line of longitude.`],
      steps: [`The ${latLabel(T.lat)} and ${lonLabel(T.lon)} lines cross at point **${T.label}**.`], data: { mode: "find", points: pts, target: pts.indexOf(T) } };
  },
};

const hemiOf = (lat, lon) => [lat > 0 ? "Northern" : "Southern", lon > 0 ? "Eastern" : "Western"];
G["soc.hemisphere"] = {
  lesson: "A **hemisphere** is half of Earth. The **equator** (0° latitude) divides Earth into the **Northern** and **Southern** Hemispheres. The **prime meridian** (0° longitude) and the 180° line divide it into the **Eastern** and **Western** Hemispheres.\n\nEvery place (except those right on a dividing line) is in two hemispheres at once: one north-or-south and one east-or-west. A latitude marked **N** means the Northern Hemisphere; **S** means Southern. A longitude marked **E** means Eastern; **W** means Western.\n\nFor example, Sydney, Australia (about 34°S, 151°E) is in the Southern and Eastern Hemispheres.",
  gen(r, level) {
    let lat, lon, name = null;
    if (level <= 3) {
      do { lat = r.int(-8, 8) * 10; lon = r.int(-17, 17) * 10; } while (!lat || !lon);
    } else {
      const c = r.pick(CITIES); lat = c.lat; lon = c.lon; name = c.name;
    }
    const [ns, ew] = hemiOf(lat, lon);
    const where = name ? `**${name}** (about ${latLabel(lat)}, ${lonLabel(lon)})` : `a place at **${coordLabel(lat, lon)}**`;
    const steps = [`${latLabel(lat)} is ${lat > 0 ? "north" : "south"} of the equator, so it is in the **${ns}** Hemisphere.`,
      `${lonLabel(lon)} is ${lon > 0 ? "east" : "west"} of the prime meridian, so it is in the **${ew}** Hemisphere.`];
    const hints = ["N or S tells you Northern or Southern; E or W tells you Eastern or Western.", "Look at the letter after each number."];
    if (level === 1 || level === 2) {
      const ask = level === 1 ? "ns" : r.pick(["ns", "ew"]);
      const ans = ask === "ns" ? ns : ew;
      const choices = ask === "ns" ? ["Northern", "Southern"] : ["Eastern", "Western"];
      return { q: `Is ${where} in the ${choices.join(" or the ")} Hemisphere?`, a: { kind: "choice", index: choices.indexOf(ans) }, choices: choices.map((c) => c + " Hemisphere"), keypad: "choice",
        hints, steps: [ask === "ns" ? steps[0] : steps[1]], data: { lat, lon, ask, labels: choices } };
    }
    if (level === 5) {
      const { choices, a } = multiQ(r, ["Northern", "Southern", "Eastern", "Western"].map((h) => ({ label: h + " Hemisphere", ok: h === ns || h === ew })));
      return { q: `Select **all** the hemispheres that ${where} is in.`, a, choices, keypad: "choice", hints, steps, data: { lat, lon, ask: "multi" } };
    }
    const all = ["Northern", "Southern"].flatMap((x) => ["Eastern", "Western"].map((y) => `${x} and ${y}`));
    const { choices, a } = mcq(r, `${ns} and ${ew}`, all, 4);
    return { q: `In which two hemispheres is ${where}?`, a, choices, keypad: "choice", hints, steps, data: { lat, lon, ask: "both" } };
  },
};

export const zoneOf = (lat) => (Math.abs(lat) < 23.5 ? "tropical" : Math.abs(lat) <= 66.5 ? "temperate" : "polar");
G["soc.climateZone"] = {
  lesson: "Latitude helps explain climate. Near the equator the Sun's rays hit Earth most directly all year, so it is warm.\n\nGeographers often divide Earth into three broad zones by latitude. The **tropical** zone lies between the **Tropic of Cancer** (23.5°N) and the **Tropic of Capricorn** (23.5°S). The **temperate** zones lie between 23.5° and 66.5° north or south, with warm summers and cool or cold winters. The **polar** zones lie beyond the **Arctic Circle** (66.5°N) and **Antarctic Circle** (66.5°S), where it is cold most of the year.\n\nTo find the zone, ignore N or S and compare the number of degrees with 23.5 and 66.5. (Mountains, oceans and winds also affect real climates.)",
  gen(r, level) {
    const pickLat = () => { let v; do { v = r.int(0, 88); } while (Math.abs(v - 23.5) < 2 || Math.abs(v - 66.5) < 2); return v; };
    const sgn = () => (level >= 3 && r.chance(0.5) ? -1 : 1);
    if (level >= 4 && r.chance(0.6)) {
      const want = r.pick(["tropical", "temperate", "polar"]);
      const lats = [(want === "tropical" ? r.int(2, 20) : want === "temperate" ? r.int(27, 62) : r.int(70, 85)) * sgn()];
      for (let guard = 0; lats.length < 4 && guard < 500; guard++) {
        const v = pickLat() * sgn();
        if (zoneOf(v) !== want && !lats.includes(v)) lats.push(v);
      }
      const labels = lats.map((v) => `a place at ${latLabel(v)}`);
      const correct = labels[lats.findIndex((x) => zoneOf(x) === want)];
      const { choices, a } = mcq(r, correct, labels, 4);
      const pickIdx = choices.map((c) => labels.indexOf(c));
      return { q: `Which place is in the **${want}** zone?`, a, choices, keypad: "choice",
        hints: ["Ignore N or S and look only at the number of degrees.", "Tropical: less than 23.5°. Temperate: 23.5° to 66.5°. Polar: more than 66.5°."],
        steps: [...pickIdx.map((i) => `${latLabel(lats[i])} → ${zoneOf(lats[i])}.`), `So the answer is **${correct}**.`], data: { mode: "which", lats: pickIdx.map((i) => lats[i]), want } };
    }
    const lat = pickLat() * sgn();
    const z = zoneOf(lat);
    const choices = ["tropical", "temperate", "polar"];
    return { q: `A town is at latitude **${latLabel(lat)}**. Which climate zone is it in?`, a: { kind: "choice", index: choices.indexOf(z) }, choices, keypad: "choice",
      ...(level <= 2 ? { visual: { type: "social-latlong", lats: [-60, -30, 0, 30, 60], lons: [], points: [], zones: true, mark: lat } } : {}),
      hints: ["Compare the number of degrees with 23.5 and 66.5.", `${Math.abs(lat)}° is ${Math.abs(lat) < 23.5 ? "less than 23.5°" : Math.abs(lat) <= 66.5 ? "between 23.5° and 66.5°" : "more than 66.5°"}.`],
      steps: [`${latLabel(lat)} is ${Math.abs(lat)}° from the equator.`, `That puts it in the **${z}** zone.`], data: { mode: "zone", lat } };
  },
};

G["soc.latDistance"] = {
  lesson: "Lines of latitude are evenly spaced. One degree of latitude is about **111 kilometres** (about **69 miles**) anywhere on Earth.\n\nSo if two places are on the same line of longitude (one directly north of the other), the distance between them is about (difference in latitude) × 111 km. If one place is north of the equator and one is south, **add** their latitudes to get the difference: 20°N to 10°S is 30°.\n\nLongitude also tells time: Earth turns 360° in 24 hours, so it turns **15° every hour**. Places 45° of longitude apart have local solar times about 3 hours apart.",
  gen(r, level) {
    if (level === 5) {
      const h = r.int(1, 8), lon1 = r.int(-6, 11 - h) * 15; // keeps lon2 at or below 165°E
      const lon2 = lon1 + h * 15;
      return { q: `Earth turns 15° of longitude each hour. Place A is at ${lonLabel(lon1)} and place B is at ${lonLabel(lon2)}. About how many hours apart are their local solar times?`,
        a: num(h, { unit: "hours" }), unit: "hours", keypad: "num",
        hints: ["Find the difference in longitude (add if one is E and the other is W).", "Divide the difference by 15."],
        steps: [`Difference in longitude: ${h * 15}°.`, `${h * 15} ÷ 15 = **${h}** hours.`], data: { mode: "time", lon1, lon2 } };
    }
    const miles = level === 3;
    const per = miles ? 69 : 111;
    let a1, a2;
    if (level === 1) { a1 = r.int(1, 7) * 10; a2 = a1 + r.int(1, 3) * 10; if (r.chance(0.5)) { a1 = -a1; a2 = -a2; } }
    else { a1 = r.int(1, 6) * 5; a2 = -r.int(1, 6) * 5; if (r.chance(0.5)) [a1, a2] = [-a1, -a2]; }
    const diff = Math.abs(a1 - a2);
    if (level === 4) {
      const km = diff * 111;
      return { q: `Two cities lie on the same line of longitude, ${km.toLocaleString("en-US")} km apart. One is at ${latLabel(a1)} and the other is directly ${a2 < a1 ? "south" : "north"} of it. About how many degrees of latitude apart are they? (1° ≈ 111 km)`,
        a: num(diff, { unit: "°" }), unit: "degrees", keypad: "num",
        hints: ["Each degree of latitude is about 111 km.", `Divide ${km} by 111.`], steps: [`${km} ÷ 111 = **${diff}** degrees.`], data: { mode: "deg", a1, a2 } };
    }
    const d = diff * per;
    const u = miles ? "miles" : "km";
    return { q: `City A is at ${latLabel(a1)} and city B is at ${latLabel(a2)}, on the same line of longitude. About how far apart are they? (1° of latitude ≈ ${per} ${u})`,
      a: num(d, { unit: u }), unit: u, keypad: "num",
      hints: [(a1 > 0) === (a2 > 0) ? "Both are on the same side of the equator, so subtract the latitudes." : "One is north and one is south of the equator, so add the latitudes.", `Multiply the difference in degrees by ${per}.`],
      steps: [`Difference in latitude: ${diff}°.`, `${diff} × ${per} = **${d.toLocaleString("en-US")} ${u}**.`], data: { mode: "dist", a1, a2, per } };
  },
};

G["soc.world"] = {
  lesson: (p = {}) => (p.what === "ocean"
    ? "Earth has five **oceans**, all connected. The **Pacific** is the largest, between Asia and Australia on one side and the Americas on the other. The **Atlantic** lies between the Americas and Europe and Africa. The **Indian** Ocean is south of Asia, between Africa and Australia. The **Southern** Ocean surrounds Antarctica, and the small **Arctic** Ocean surrounds the North Pole.\n\nTo name an ocean on a map, look at which continents are on each side of it."
    : "Earth has seven **continents**: **North America**, **South America**, **Europe**, **Africa**, **Asia**, **Australia** and **Antarctica**.\n\nOn a world map, the Americas are on the left (west) side. Europe sits above Africa, and Asia, the biggest continent, stretches to the east. Australia is in the south-east, and icy Antarctica runs along the bottom.\n\nUse shapes and neighbours to recognise each continent: South America and Africa both get narrow toward the south, and Europe is joined to Asia."),
  gen(r, level, p = {}) {
    const isOcean = p.what === "ocean";
    const list = isOcean ? OCEANS : CONTINENTS;
    const target = r.pick(list);
    const n = L(level, [3, 3, 4, 5, 5]);
    if (!isOcean && level >= 4) {
      const order = r.shuffle(CONTINENTS.slice());
      const numbered = Object.fromEntries(order.map((c, i) => [c, i + 1]));
      const want = numbered[target];
      const { choices, a } = mcq(r, String(want), order.map((_, i) => String(i + 1)), n);
      return { q: `On the map, each continent has a number. Which number is **${target}**?`, a, choices, keypad: "choice",
        visual: { type: "social-world", numbers: numbered },
        hints: ["Start with continents you know well, like North America on the upper left.", PLACE_HINT[target]],
        steps: [PLACE_HINT[target], `${target} is labelled **${want}**.`], data: { mode: "number", target, numbered } };
    }
    const { choices, a } = mcq(r, target, list, n);
    const label = isOcean ? `${target} Ocean` : target;
    return { q: isOcean ? "Which ocean is marked with the star on the map?" : "Which continent is highlighted on the map?", a,
      choices: choices.map((c) => (isOcean ? `${c} Ocean` : c)), keypad: "choice",
      visual: { type: "social-world", highlight: target, kind: isOcean ? "ocean" : "continent" },
      hints: [isOcean ? "Which continents are on each side of the star?" : "Is it in the north or south, east or west?", PLACE_HINT[target]],
      steps: [PLACE_HINT[target], `It is **${label}**.`], data: { mode: "name", target, opts: choices } };
  },
};
export const PLACE_HINT = {
  Africa: "Africa is south of Europe, with the Atlantic to its west and the Indian Ocean to its east.",
  Antarctica: "Antarctica is the icy continent at the very bottom of the map.",
  Asia: "Asia is the largest continent, east of Europe.",
  Australia: "Australia is in the south-east, between the Indian and Pacific Oceans.",
  Europe: "Europe is north of Africa and joined to Asia on its east side.",
  "North America": "North America is in the upper left, north of South America.",
  "South America": "South America is in the lower left, south of North America.",
  Pacific: "The Pacific is the huge ocean between Asia and Australia and the Americas.",
  Atlantic: "The Atlantic lies between the Americas and Europe and Africa.",
  Indian: "The Indian Ocean is south of Asia, between Africa and Australia.",
  Arctic: "The Arctic Ocean is at the very top, around the North Pole.",
  Southern: "The Southern Ocean circles Antarctica at the bottom of the map.",
};

export const GENERATORS = G;
export { NAMES };
