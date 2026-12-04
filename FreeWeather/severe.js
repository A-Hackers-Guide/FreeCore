// Severe-weather explainers: what each hazard is, how it forms, the signs,
// what to do and what not to do, and the thresholds FreeWeather's own
// computed alerts use. Plain data + matching (pure, unit-tested). Thresholds
// are in base units (°C, km/h, mm, cm) and formatted by the caller's `f`
// ({ T, W, P, S }) so they follow the user's units.

import { family } from "./dedupe.js";

const id = (x) => String(x);
const F0 = { T: (c) => Math.round(c) + "°C", W: (k) => Math.round(k) + " km/h", P: (m) => m + " mm", S: (c) => c + " cm" };

export const EXPLAINERS = [
  { id: "storm", title: "Thunderstorms", icon: "warning",
    what: "Tall shower clouds that build until they make lightning. They bring sudden downpours, gusts, sometimes hail, and can grow within an hour on a warm, humid afternoon.",
    how: "Warm, moist air near the ground rises through cooler air above. The more fuel (CAPE, the convective energy shown on the home screen), the stronger the updraft and the taller the cloud.",
    signs: ["Towering cauliflower clouds, then a dark flat base", "A sudden cool gust and a drop in temperature", "Thunder: if you can hear it, you're close enough to be struck"],
    do: ["Go indoors or into a hard-topped car when you hear thunder", "Wait 30 minutes after the last thunder before going back out", "Unplug sensitive electronics before the storm arrives"],
    dont: ["Shelter under a lone tree, on a hilltop or in open water", "Use a corded phone or take a shower during the storm"],
    rule: (f) => "FreeWeather flags thunderstorms when the forecast shows a thunderstorm code in the next 48 hours, and rates the risk from CAPE paired with the rain chance." },
  { id: "hail", title: "Hail", icon: "warning",
    what: "Balls of ice from strong thunderstorms. Large hail dents cars, breaks windows and shreds plants in minutes.",
    how: "A strong updraft carries raindrops high above the freezing level again and again; each trip adds a layer of ice until the stone is too heavy to hold up.",
    signs: ["A green-tinged storm cloud", "A roar like a train before it starts", "Thunderstorms with a very high CAPE value"],
    do: ["Move the car under cover if you can do it before the storm", "Stay indoors away from windows and skylights", "Bring pots and seedlings in, or cover them"],
    dont: ["Drive into a hail core: pull over under a bridge or a petrol-station canopy instead"],
    rule: () => "FreeWeather says \"Thunderstorms with hail\" when the forecast code is a thunderstorm with hail." },
  { id: "heat", title: "Heat", icon: "sun",
    what: "Spells of high temperature (and humidity) that strain the body. Older people, babies, outdoor workers and people with heart conditions are most at risk.",
    how: "High pressure sits still, skies clear and the ground and buildings warm up day after day; humid air stops sweat from cooling you.",
    signs: ["Headache, dizziness, nausea, cramps: heat exhaustion", "Hot dry skin, confusion, fainting: heat stroke, an emergency"],
    do: ["Drink water regularly, before you're thirsty", "Keep blinds shut in the day and windows open at night if it's cooler outside", "Check on neighbours who live alone"],
    dont: ["Leave anyone, or any pet, in a parked car", "Do hard exercise in the middle of the day"],
    rule: (f) => `Computed alerts use the feels-like maximum: Hot at ${f.T(32)}, a heat warning at ${f.T(35)}, extreme heat at ${f.T(40)}.` },
  { id: "cold", title: "Extreme cold & wind chill", icon: "cloud",
    what: "Air cold enough, or windy enough, to injure exposed skin. Wind strips away the thin layer of warm air around you, so it feels much colder than the thermometer.",
    how: "Clear long nights and cold air spreading from polar regions; wind chill comes from wind speed and air temperature together.",
    signs: ["Numb, white or waxy skin: frostbite", "Shivering, slurred speech, clumsiness: hypothermia"],
    do: ["Cover every bit of skin, especially ears, nose and fingers", "Wear layers, a windproof outer layer and dry socks", "Keep a blanket, water and a charged phone in the car"],
    dont: ["Rub frostbitten skin or warm it with direct heat", "Drink alcohol to 'warm up': it makes you lose heat faster"],
    rule: (f) => `Computed alerts use the feels-like minimum: extreme cold at ${f.T(-15)}, dangerous cold at ${f.T(-25)}.` },
  { id: "frost", title: "Frost", icon: "star",
    what: "Ice crystals on surfaces when the ground, a car or a leaf cools below freezing. It kills tender plants and makes paths and roads slippery.",
    how: "On clear, calm nights the ground loses heat to the sky and can be several degrees colder than the air two metres up, so frost forms even at an air temperature of 2–3 °C.",
    signs: ["Clear sky, little wind, falling temperature after sunset", "Dew already forming in the evening"],
    do: ["Cover tender plants with fleece, or bring pots in", "Allow extra time to clear the windscreen", "Water plants in the morning, not the evening"],
    dont: ["Pour boiling water on a frozen windscreen: the glass can crack"],
    rule: (f) => `Computed alerts flag frost for a low of ${f.T(0)} or below today or tomorrow; the Frost tonight tile also warns of ground frost at ${f.T(3)} under clear, calm skies.` },
  { id: "wind", title: "Strong winds & gusts", icon: "navigation",
    what: "Gusts are the short bursts above the average wind. They bring down branches, fences and power lines and make driving high-sided vehicles dangerous.",
    how: "Deep areas of low pressure pull air in fast; hills, coasts and gaps between tall buildings speed it up further.",
    signs: ["Whole trees in motion, whistling wires", "Debris moving along the ground"],
    do: ["Tie down or bring in garden furniture, bins and trampolines", "Park away from trees", "Allow for crosswinds on bridges and open roads"],
    dont: ["Walk in woods or along exposed coasts at the height of the storm", "Use an umbrella: a hooded coat is safer"],
    rule: (f) => `Computed alerts: strong winds for gusts of ${f.W(62)} or more, damaging winds from ${f.W(90)}.` },
  { id: "rain", title: "Heavy rain & flash floods", icon: "cloud",
    what: "Rain falling faster than the ground and drains can take it. Flash floods rise within minutes in streets, underpasses and small valleys.",
    how: "Slow-moving storms, or bands of rain that train over the same place, can drop a month's rain in hours.",
    signs: ["Water rising quickly in gutters and streams", "Manhole covers lifting, drains backing up"],
    do: ["Move valuables and electrics upstairs if your home floods", "Check your national flood warnings", "Turn around if a road is flooded"],
    dont: ["Walk or drive through flood water: 30 cm of moving water can float a car", "Let children play near swollen streams"],
    rule: (f) => `Computed alerts: heavy rain at ${f.P(25)} in a day (a warning at ${f.P(50)}), a downpour for ${f.P(10)} in one hour.` },
  { id: "snow", title: "Heavy snow", icon: "cloud",
    what: "Snow that settles fast enough to block roads, bring down branches and strand travellers.",
    how: "Moist air meets air below freezing; wet snow near 0 °C is heavy and clings to trees and power lines.",
    signs: ["Large flakes settling within minutes", "Visibility dropping sharply"],
    do: ["Travel only if you must; carry a shovel, blanket, food and water", "Clear paths early before snow is packed into ice", "Clear snow from car lights and roof before driving"],
    dont: ["Overexert yourself shovelling, especially with a heart condition"],
    rule: (f) => `Computed alerts: snow for ${f.S(5)} in a day, heavy snow from ${f.S(15)}.` },
  { id: "ice", title: "Freezing rain & black ice", icon: "warning",
    what: "Rain that freezes the moment it lands, glazing roads, paths and power lines in clear, invisible ice.",
    how: "A layer of warm air aloft melts snow into rain; it falls through a thin freezing layer near the ground and freezes on contact. Black ice also forms when wet roads freeze after dark.",
    signs: ["Rain falling while the air is at or below 0 °C", "Roads that look wet but feel slick; ice on car mirrors"],
    do: ["Stay off the roads if you can", "Walk like a penguin: short steps, weight over your front foot", "Grit or salt steps and paths"],
    dont: ["Brake hard on ice: gentle and early is safer"],
    rule: () => "Computed alerts flag freezing rain codes in the next 24 hours; the Icy roads tile warns when wet roads are forecast to freeze." },
  { id: "fog", title: "Dense fog", icon: "cloud",
    what: "A cloud at ground level. Below 200 metres of visibility, driving becomes dangerous and flights are delayed.",
    how: "Air cools to its dew point on clear, calm nights (radiation fog) or when moist air moves over a cold surface (advection fog).",
    signs: ["Air temperature close to the dew point with light winds", "Mist thickening around dawn"],
    do: ["Drive slowly with dipped headlights and fog lights", "Leave a much bigger gap to the car in front"],
    dont: ["Use full beam: the fog reflects it back at you"],
    rule: (f) => "Computed alerts flag visibility under 500 metres in the next 18 hours." },
  { id: "uv", title: "High UV", icon: "sun",
    what: "Ultraviolet light strong enough to burn skin in minutes, even on cool or cloudy days.",
    how: "UV is strongest near midday, in summer, at high altitude, near the equator and when snow, water or sand reflects it.",
    signs: ["UV index of 8 or higher", "Short shadows (shorter than you are)"],
    do: ["Use SPF 30+ and reapply every two hours", "Wear a hat and sunglasses; seek shade from late morning to mid-afternoon"],
    dont: ["Trust a cool breeze or thin cloud to protect you"],
    rule: () => "Computed alerts flag a UV index of 8 or more today or tomorrow (a warning at 11)." },
  { id: "air", title: "Poor air quality", icon: "globe",
    what: "Fine particles, ozone and other pollutants at levels that irritate lungs and hearts.",
    how: "Still weather traps traffic and heating fumes; sunshine makes ozone; wildfire smoke and desert dust travel thousands of kilometres.",
    signs: ["Haze, smell of smoke", "Coughing, tight chest, stinging eyes"],
    do: ["Keep windows shut when the index is high", "Move exercise indoors or to the cleanest time of day", "Keep reliever inhalers to hand"],
    dont: ["Run along busy roads at rush hour"],
    rule: () => "Computed alerts flag a US AQI above 100 (a warning above 150)." },
  { id: "tornado", title: "Tornadoes", icon: "warning",
    what: "A violently rotating column of air reaching from a thunderstorm to the ground. Only official services warn of tornadoes; FreeWeather shows them where the National Weather Service issues them.",
    how: "Strong storms in air with winds that change direction and speed with height can start to rotate.",
    signs: ["A rotating wall cloud or funnel", "A loud, continuous roar", "Debris swirling at ground level"],
    do: ["Go to a basement or an inside room without windows on the lowest floor", "Cover your head and neck"],
    dont: ["Shelter under a road bridge", "Try to outrun one in a car in traffic"],
    rule: () => "FreeWeather doesn't compute tornado alerts; only official warnings are shown." },
  { id: "cyclone", title: "Tropical storms & hurricanes", icon: "warning",
    what: "Huge rotating storms over warm seas with destructive winds, storm surge and flooding rain. Called hurricanes, typhoons or cyclones depending on the ocean.",
    how: "Sea water above about 26 °C feeds thunderstorms that organise around a low; the warmer the sea, the stronger it can grow.",
    signs: ["Official watches and warnings days ahead", "Swell and rising seas before the wind arrives"],
    do: ["Follow evacuation orders", "Prepare water, food, medicines, torches and batteries for several days", "Move away from the coast if told to: storm surge is the biggest killer"],
    dont: ["Go outside in the calm eye: the other side of the storm follows"],
    rule: () => "Tropical storms on the Tropical storms screen come from GDACS; FreeWeather doesn't compute its own." },
];
const BY_ID = new Map(EXPLAINERS.map((e) => [e.id, e]));
export const explainer = (k) => BY_ID.get(id(k)) || null;

// The explainer for an alert card (computed, official or one of yours).
export function explainerFor(a) {
  const t = `${a?.title || ""}`;
  if (/tornado/i.test(t)) return BY_ID.get("tornado");
  if (/hurricane|typhoon|cyclone|tropical/i.test(t)) return BY_ID.get("cyclone");
  if (/hail/i.test(t)) return BY_ID.get("hail");
  if (/flood|downpour/i.test(t)) return BY_ID.get("rain");
  const fam = family(a);
  return fam ? BY_ID.get(fam) || null : null;
}
// Explainers that matter for the alerts showing now, most severe first, no repeats.
export function relevant(alerts) {
  const out = [];
  for (const a of alerts || []) { const e = explainerFor(a); if (e && !out.includes(e)) out.push(e); }
  return out;
}
export const ruleText = (e, f = F0) => (e?.rule ? e.rule({ ...F0, ...f }) : "");
