// Sun and moon on the device: NOAA's solar equations (sunrise, sunset,
// twilight, golden / blue hour, solar position) and Meeus' moon phases.
// Times are returned as UTC milliseconds; longitude is east-positive.
// Accuracy: about a minute for the sun at ordinary latitudes, a few minutes for moon phases.

const rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;
const jdOf = (ms) => ms / 86400000 + 2440587.5;
const cent = (jd) => (jd - 2451545) / 36525;

function sunParams(t) {
  const L0 = (((280.46646 + t * (36000.76983 + 0.0003032 * t)) % 360) + 360) % 360;
  const M = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const C = Math.sin(rad(M)) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * t) + Math.sin(rad(3 * M)) * 0.000289;
  const omega = 125.04 - 1934.136 * t;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(rad(omega));
  const eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(rad(omega));
  const dec = deg(Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lambda))));
  const y = Math.tan(rad(eps / 2)) ** 2;
  const eq = 4 * deg(y * Math.sin(2 * rad(L0)) - 2 * e * Math.sin(rad(M)) + 4 * e * y * Math.sin(rad(M)) * Math.cos(2 * rad(L0)) - 0.5 * y * y * Math.sin(4 * rad(L0)) - 1.25 * e * e * Math.sin(2 * rad(M)));
  return { dec, eq };
}

// Sun position at instant `ms`: { altitude, azimuth } in degrees (azimuth from north, clockwise).
export function sunPosition(ms, lat, lon) {
  const { dec, eq } = sunParams(cent(jdOf(ms)));
  const d = new Date(ms), utcMin = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
  let ha = (utcMin + eq + 4 * lon) / 4 - 180;
  if (ha < -180) ha += 360;
  const cz = Math.min(1, Math.max(-1, Math.sin(rad(lat)) * Math.sin(rad(dec)) + Math.cos(rad(lat)) * Math.cos(rad(dec)) * Math.cos(rad(ha))));
  const alt = 90 - deg(Math.acos(cz));
  const az = (deg(Math.atan2(Math.sin(rad(ha)), Math.cos(rad(ha)) * Math.sin(rad(lat)) - Math.tan(rad(dec)) * Math.cos(rad(lat)))) + 180 + 360) % 360;
  // Simple refraction near the horizon.
  const refr = alt > -1 ? 1.02 / Math.tan(rad(alt + 10.3 / (alt + 5.11))) / 60 : 0;
  return { altitude: alt + refr, azimuth: az };
}

// Time (UTC ms) on the calendar day starting at `day0` (UTC ms of 00:00 UTC for the local date)
// when the sun's centre crosses `altitude` (degrees; -0.833 for sunrise/sunset), rising or setting.
// Returns null if it never reaches that altitude that day (polar day / night).
function crossing(day0, lat, lon, altitude, rising) {
  const zenith = 90 - altitude;
  let minutes = 720 - 4 * lon; // first guess: solar noon
  for (let i = 0; i < 3; i++) {
    const { dec, eq } = sunParams(cent(jdOf(day0 + minutes * 60000)));
    const arg = Math.cos(rad(zenith)) / (Math.cos(rad(lat)) * Math.cos(rad(dec))) - Math.tan(rad(lat)) * Math.tan(rad(dec));
    if (arg > 1 || arg < -1) return null;
    const ha = deg(Math.acos(arg)) * (rising ? 1 : -1);
    minutes = 720 - 4 * (lon + ha) - eq;
  }
  return day0 + minutes * 60000;
}
export function solarNoon(day0, lon) {
  let minutes = 720 - 4 * lon;
  for (let i = 0; i < 2; i++) minutes = 720 - 4 * lon - sunParams(cent(jdOf(day0 + minutes * 60000))).eq;
  return day0 + minutes * 60000;
}

// Everything for one day. `day0`: Date.UTC(y, m, d) of the location's local date.
export function sunTimes(day0, lat, lon) {
  const c = (alt, r) => crossing(day0, lat, lon, alt, r);
  const noon = solarNoon(day0, lon);
  const sunrise = c(-0.833, true), sunset = c(-0.833, false);
  const noonAlt = sunPosition(noon, lat, lon).altitude;
  const r = {
    noon, noonAlt, sunrise, sunset,
    civilDawn: c(-6, true), civilDusk: c(-6, false),
    nauticalDawn: c(-12, true), nauticalDusk: c(-12, false),
    astroDawn: c(-18, true), astroDusk: c(-18, false),
    goldenMorningEnd: c(6, true), goldenEveningStart: c(6, false),
    blueMorningStart: c(-6, true), blueMorningEnd: c(-4, true), blueEveningStart: c(-4, false), blueEveningEnd: c(-6, false),
  };
  r.polar = sunrise == null ? (noonAlt > 0 ? "day" : "night") : null;
  r.dayLength = sunrise != null && sunset != null ? sunset - sunrise : r.polar === "day" ? 86400000 : 0;
  return r;
}

/* ------------------------------------------------------------------ moon */
const SYNODIC = 29.530588861;
// Meeus ch. 49: phase 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter, for lunation k (integer).
export function moonPhaseJDE(k, phase = 0) {
  k = k + phase;
  const T = k / 1236.85;
  let jde = 2451550.09766 + SYNODIC * k + 0.00015437 * T * T - 0.00000015 * T ** 3 + 0.00000000073 * T ** 4;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = rad(2.5534 + 29.1053567 * k - 0.0000014 * T * T);
  const Mp = rad(201.5643 + 385.81693528 * k + 0.0107582 * T * T);
  const F = rad(160.7108 + 390.67050284 * k - 0.0016118 * T * T);
  const O = rad(124.7746 - 1.56375588 * k + 0.0020672 * T * T);
  const s = Math.sin;
  if (phase === 0 || phase === 0.5) {
    const a = phase === 0 ? [-0.4072, 0.17241, 0.01608, 0.01039, 0.00739, -0.00514, 0.00208] : [-0.40614, 0.17302, 0.01614, 0.01043, 0.00734, -0.00515, 0.00209];
    jde += a[0] * s(Mp) + a[1] * E * s(M) + a[2] * s(2 * Mp) + a[3] * s(2 * F) + a[4] * E * s(Mp - M) + a[5] * E * s(Mp + M) + a[6] * E * E * s(2 * M)
      - 0.00111 * s(Mp - 2 * F) - 0.00057 * s(Mp + 2 * F) + 0.00056 * E * s(2 * Mp + M) - 0.00042 * s(3 * Mp) + 0.00042 * E * s(M + 2 * F)
      + 0.00038 * E * s(M - 2 * F) - 0.00024 * E * s(2 * Mp - M) - 0.00017 * s(O);
  } else {
    jde += -0.62801 * s(Mp) + 0.17172 * E * s(M) - 0.01183 * E * s(Mp + M) + 0.00862 * s(2 * Mp) + 0.00804 * s(2 * F) + 0.00454 * E * s(Mp - M)
      + 0.00204 * E * E * s(2 * M) - 0.0018 * s(Mp - 2 * F) - 0.0007 * s(Mp + 2 * F) - 0.0004 * s(3 * Mp) - 0.00034 * E * s(2 * Mp - M)
      + 0.00032 * E * s(M + 2 * F) + 0.00032 * E * s(M - 2 * F) - 0.00028 * E * E * s(Mp + 2 * M) - 0.00017 * s(O);
    const W = 0.00306 - 0.00038 * E * Math.cos(M) + 0.00026 * Math.cos(Mp) - 0.00002 * Math.cos(Mp - M) + 0.00002 * Math.cos(Mp + M) + 0.00002 * Math.cos(2 * F);
    jde += phase === 0.25 ? W : -W;
  }
  return jde;
}
const jdeToMs = (jde) => (jde - 2440587.5) * 86400000 - 69000; // TT → UTC (ΔT ≈ 69 s)
export const moonPhaseTime = (k, phase) => jdeToMs(moonPhaseJDE(k, phase));

export const PHASE_NAMES = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
export const PHASE_EMOJI = ["🌑", "🌒", "🌓", "🌔", "🌕", "🌖", "🌗", "🌘"];
// Moon at instant ms: age in days, fraction of the cycle, illuminated fraction, phase name, and next new / full moons.
export function moonInfo(ms) {
  let k = Math.floor((jdOf(ms) - 2451550.09766) / SYNODIC);
  let prev = moonPhaseTime(k, 0);
  if (prev > ms) { k--; prev = moonPhaseTime(k, 0); }
  let next = moonPhaseTime(k + 1, 0);
  if (next <= ms) { k++; prev = next; next = moonPhaseTime(k + 1, 0); }
  const frac = (ms - prev) / (next - prev);
  const illum = (1 - Math.cos(2 * Math.PI * frac)) / 2;
  const full = moonPhaseTime(k, 0.5) > ms ? moonPhaseTime(k, 0.5) : moonPhaseTime(k + 1, 0.5);
  // Name: principal phases get a ±~1 day window.
  const days = (ms - prev) / 86400000, len = (next - prev) / 86400000;
  const near = (target) => Math.abs(days - target * len) < 1;
  let idx;
  if (days < 1 || len - days < 1) idx = 0;
  else if (near(0.25)) idx = 2; else if (near(0.5)) idx = 4; else if (near(0.75)) idx = 6;
  else idx = frac < 0.25 ? 1 : frac < 0.5 ? 3 : frac < 0.75 ? 5 : 7;
  return { age: days, frac, illum, name: PHASE_NAMES[idx], emoji: PHASE_EMOJI[idx], nextNew: next, nextFull: full };
}

/* --------------------------------------------------------------- cities */
// name|country|lat|lon|zone
const CITY_DATA = `London|United Kingdom|51.5074|-0.1278|Europe/London
Manchester|United Kingdom|53.4808|-2.2426|Europe/London
Edinburgh|United Kingdom|55.9533|-3.1883|Europe/London
Dublin|Ireland|53.3498|-6.2603|Europe/Dublin
Paris|France|48.8566|2.3522|Europe/Paris
Marseille|France|43.2965|5.3698|Europe/Paris
Berlin|Germany|52.52|13.405|Europe/Berlin
Munich|Germany|48.1351|11.582|Europe/Berlin
Hamburg|Germany|53.5511|9.9937|Europe/Berlin
Frankfurt|Germany|50.1109|8.6821|Europe/Berlin
Madrid|Spain|40.4168|-3.7038|Europe/Madrid
Barcelona|Spain|41.3874|2.1686|Europe/Madrid
Seville|Spain|37.3891|-5.9845|Europe/Madrid
Lisbon|Portugal|38.7223|-9.1393|Europe/Lisbon
Porto|Portugal|41.1579|-8.6291|Europe/Lisbon
Rome|Italy|41.9028|12.4964|Europe/Rome
Milan|Italy|45.4642|9.19|Europe/Rome
Naples|Italy|40.8518|14.2681|Europe/Rome
Amsterdam|Netherlands|52.3676|4.9041|Europe/Amsterdam
Brussels|Belgium|50.8503|4.3517|Europe/Brussels
Zurich|Switzerland|47.3769|8.5417|Europe/Zurich
Geneva|Switzerland|46.2044|6.1432|Europe/Zurich
Vienna|Austria|48.2082|16.3738|Europe/Vienna
Prague|Czechia|50.0755|14.4378|Europe/Prague
Warsaw|Poland|52.2297|21.0122|Europe/Warsaw
Krakow|Poland|50.0647|19.945|Europe/Warsaw
Budapest|Hungary|47.4979|19.0402|Europe/Budapest
Bucharest|Romania|44.4268|26.1025|Europe/Bucharest
Sofia|Bulgaria|42.6977|23.3219|Europe/Sofia
Athens|Greece|37.9838|23.7275|Europe/Athens
Belgrade|Serbia|44.7866|20.4489|Europe/Belgrade
Zagreb|Croatia|45.815|15.9819|Europe/Zagreb
Copenhagen|Denmark|55.6761|12.5683|Europe/Copenhagen
Oslo|Norway|59.9139|10.7522|Europe/Oslo
Bergen|Norway|60.3913|5.3221|Europe/Oslo
Tromsø|Norway|69.6492|18.9553|Europe/Oslo
Stockholm|Sweden|59.3293|18.0686|Europe/Stockholm
Helsinki|Finland|60.1699|24.9384|Europe/Helsinki
Reykjavik|Iceland|64.1466|-21.9426|Atlantic/Reykjavik
Tallinn|Estonia|59.437|24.7536|Europe/Tallinn
Riga|Latvia|56.9496|24.1052|Europe/Riga
Vilnius|Lithuania|54.6872|25.2797|Europe/Vilnius
Kyiv|Ukraine|50.4501|30.5234|Europe/Kyiv
Moscow|Russia|55.7558|37.6173|Europe/Moscow
Saint Petersburg|Russia|59.9311|30.3609|Europe/Moscow
Novosibirsk|Russia|55.0084|82.9357|Asia/Novosibirsk
Vladivostok|Russia|43.1155|131.8855|Asia/Vladivostok
Murmansk|Russia|68.9585|33.0827|Europe/Moscow
Istanbul|Türkiye|41.0082|28.9784|Europe/Istanbul
Ankara|Türkiye|39.9334|32.8597|Europe/Istanbul
Tel Aviv|Israel|32.0853|34.7818|Asia/Jerusalem
Jerusalem|Israel|31.7683|35.2137|Asia/Jerusalem
Beirut|Lebanon|33.8938|35.5018|Asia/Beirut
Amman|Jordan|31.9454|35.9284|Asia/Amman
Cairo|Egypt|30.0444|31.2357|Africa/Cairo
Riyadh|Saudi Arabia|24.7136|46.6753|Asia/Riyadh
Jeddah|Saudi Arabia|21.4858|39.1925|Asia/Riyadh
Mecca|Saudi Arabia|21.3891|39.8579|Asia/Riyadh
Dubai|United Arab Emirates|25.2048|55.2708|Asia/Dubai
Abu Dhabi|United Arab Emirates|24.4539|54.3773|Asia/Dubai
Doha|Qatar|25.2854|51.531|Asia/Qatar
Kuwait City|Kuwait|29.3759|47.9774|Asia/Kuwait
Muscat|Oman|23.588|58.3829|Asia/Muscat
Tehran|Iran|35.6892|51.389|Asia/Tehran
Baghdad|Iraq|33.3152|44.3661|Asia/Baghdad
Karachi|Pakistan|24.8607|67.0011|Asia/Karachi
Lahore|Pakistan|31.5204|74.3587|Asia/Karachi
Islamabad|Pakistan|33.6844|73.0479|Asia/Karachi
Kabul|Afghanistan|34.5553|69.2075|Asia/Kabul
Tashkent|Uzbekistan|41.2995|69.2401|Asia/Tashkent
Almaty|Kazakhstan|43.222|76.8512|Asia/Almaty
Delhi|India|28.6139|77.209|Asia/Kolkata
Mumbai|India|19.076|72.8777|Asia/Kolkata
Bengaluru|India|12.9716|77.5946|Asia/Kolkata
Chennai|India|13.0827|80.2707|Asia/Kolkata
Kolkata|India|22.5726|88.3639|Asia/Kolkata
Hyderabad|India|17.385|78.4867|Asia/Kolkata
Colombo|Sri Lanka|6.9271|79.8612|Asia/Colombo
Kathmandu|Nepal|27.7172|85.324|Asia/Kathmandu
Dhaka|Bangladesh|23.8103|90.4125|Asia/Dhaka
Yangon|Myanmar|16.8409|96.1735|Asia/Yangon
Bangkok|Thailand|13.7563|100.5018|Asia/Bangkok
Hanoi|Vietnam|21.0278|105.8342|Asia/Bangkok
Ho Chi Minh City|Vietnam|10.8231|106.6297|Asia/Ho_Chi_Minh
Phnom Penh|Cambodia|11.5564|104.9282|Asia/Phnom_Penh
Kuala Lumpur|Malaysia|3.139|101.6869|Asia/Kuala_Lumpur
Singapore|Singapore|1.3521|103.8198|Asia/Singapore
Jakarta|Indonesia|-6.2088|106.8456|Asia/Jakarta
Bali (Denpasar)|Indonesia|-8.6705|115.2126|Asia/Makassar
Manila|Philippines|14.5995|120.9842|Asia/Manila
Hong Kong|China|22.3193|114.1694|Asia/Hong_Kong
Taipei|Taiwan|25.033|121.5654|Asia/Taipei
Beijing|China|39.9042|116.4074|Asia/Shanghai
Shanghai|China|31.2304|121.4737|Asia/Shanghai
Guangzhou|China|23.1291|113.2644|Asia/Shanghai
Shenzhen|China|22.5431|114.0579|Asia/Shanghai
Chengdu|China|30.5728|104.0668|Asia/Shanghai
Ulaanbaatar|Mongolia|47.8864|106.9057|Asia/Ulaanbaatar
Seoul|South Korea|37.5665|126.978|Asia/Seoul
Busan|South Korea|35.1796|129.0756|Asia/Seoul
Tokyo|Japan|35.6762|139.6503|Asia/Tokyo
Osaka|Japan|34.6937|135.5023|Asia/Tokyo
Sapporo|Japan|43.0618|141.3545|Asia/Tokyo
Sydney|Australia|-33.8688|151.2093|Australia/Sydney
Melbourne|Australia|-37.8136|144.9631|Australia/Melbourne
Brisbane|Australia|-27.4698|153.0251|Australia/Brisbane
Perth|Australia|-31.9505|115.8605|Australia/Perth
Adelaide|Australia|-34.9285|138.6007|Australia/Adelaide
Darwin|Australia|-12.4634|130.8456|Australia/Darwin
Hobart|Australia|-42.8821|147.3272|Australia/Hobart
Auckland|New Zealand|-36.8485|174.7633|Pacific/Auckland
Wellington|New Zealand|-41.2865|174.7762|Pacific/Auckland
Christchurch|New Zealand|-43.532|172.6306|Pacific/Auckland
Suva|Fiji|-18.1248|178.4501|Pacific/Fiji
Honolulu|United States|21.3069|-157.8583|Pacific/Honolulu
Anchorage|United States|61.2181|-149.9003|America/Anchorage
Fairbanks|United States|64.8378|-147.7164|America/Anchorage
Seattle|United States|47.6062|-122.3321|America/Los_Angeles
Portland|United States|45.5152|-122.6784|America/Los_Angeles
San Francisco|United States|37.7749|-122.4194|America/Los_Angeles
Los Angeles|United States|34.0522|-118.2437|America/Los_Angeles
San Diego|United States|32.7157|-117.1611|America/Los_Angeles
Las Vegas|United States|36.1699|-115.1398|America/Los_Angeles
Phoenix|United States|33.4484|-112.074|America/Phoenix
Denver|United States|39.7392|-104.9903|America/Denver
Salt Lake City|United States|40.7608|-111.891|America/Denver
Dallas|United States|32.7767|-96.797|America/Chicago
Houston|United States|29.7604|-95.3698|America/Chicago
Austin|United States|30.2672|-97.7431|America/Chicago
Chicago|United States|41.8781|-87.6298|America/Chicago
Minneapolis|United States|44.9778|-93.265|America/Chicago
New Orleans|United States|29.9511|-90.0715|America/Chicago
Atlanta|United States|33.749|-84.388|America/New_York
Miami|United States|25.7617|-80.1918|America/New_York
Washington, D.C.|United States|38.9072|-77.0369|America/New_York
Philadelphia|United States|39.9526|-75.1652|America/New_York
New York|United States|40.7128|-74.006|America/New_York
Boston|United States|42.3601|-71.0589|America/New_York
Detroit|United States|42.3314|-83.0458|America/Detroit
Toronto|Canada|43.6532|-79.3832|America/Toronto
Montreal|Canada|45.5017|-73.5673|America/Toronto
Ottawa|Canada|45.4215|-75.6972|America/Toronto
Vancouver|Canada|49.2827|-123.1207|America/Vancouver
Calgary|Canada|51.0447|-114.0719|America/Edmonton
Winnipeg|Canada|49.8951|-97.1384|America/Winnipeg
Halifax|Canada|44.6488|-63.5752|America/Halifax
St. John's|Canada|47.5615|-52.7126|America/St_Johns
Mexico City|Mexico|19.4326|-99.1332|America/Mexico_City
Guadalajara|Mexico|20.6597|-103.3496|America/Mexico_City
Cancún|Mexico|21.1619|-86.8515|America/Cancun
Guatemala City|Guatemala|14.6349|-90.5069|America/Guatemala
San José|Costa Rica|9.9281|-84.0907|America/Costa_Rica
Panama City|Panama|8.9824|-79.5199|America/Panama
Havana|Cuba|23.1136|-82.3666|America/Havana
Santo Domingo|Dominican Republic|18.4861|-69.9312|America/Santo_Domingo
San Juan|Puerto Rico|18.4655|-66.1057|America/Puerto_Rico
Kingston|Jamaica|17.9712|-76.7936|America/Jamaica
Bogotá|Colombia|4.711|-74.0721|America/Bogota
Medellín|Colombia|6.2442|-75.5812|America/Bogota
Caracas|Venezuela|10.4806|-66.9036|America/Caracas
Quito|Ecuador|-0.1807|-78.4678|America/Guayaquil
Lima|Peru|-12.0464|-77.0428|America/Lima
La Paz|Bolivia|-16.4897|-68.1193|America/La_Paz
Santiago|Chile|-33.4489|-70.6693|America/Santiago
Buenos Aires|Argentina|-34.6037|-58.3816|America/Argentina/Buenos_Aires
Ushuaia|Argentina|-54.8019|-68.303|America/Argentina/Ushuaia
Montevideo|Uruguay|-34.9011|-56.1645|America/Montevideo
Asunción|Paraguay|-25.2637|-57.5759|America/Asuncion
São Paulo|Brazil|-23.5505|-46.6333|America/Sao_Paulo
Rio de Janeiro|Brazil|-22.9068|-43.1729|America/Sao_Paulo
Brasília|Brazil|-15.7975|-47.8919|America/Sao_Paulo
Manaus|Brazil|-3.119|-60.0217|America/Manaus
Lagos|Nigeria|6.5244|3.3792|Africa/Lagos
Abuja|Nigeria|9.0765|7.3986|Africa/Lagos
Accra|Ghana|5.6037|-0.187|Africa/Accra
Dakar|Senegal|14.7167|-17.4677|Africa/Dakar
Casablanca|Morocco|33.5731|-7.5898|Africa/Casablanca
Marrakesh|Morocco|31.6295|-7.9811|Africa/Casablanca
Algiers|Algeria|36.7538|3.0588|Africa/Algiers
Tunis|Tunisia|36.8065|10.1815|Africa/Tunis
Addis Ababa|Ethiopia|8.9806|38.7578|Africa/Addis_Ababa
Nairobi|Kenya|-1.2921|36.8219|Africa/Nairobi
Kampala|Uganda|0.3476|32.5825|Africa/Kampala
Dar es Salaam|Tanzania|-6.7924|39.2083|Africa/Dar_es_Salaam
Kinshasa|DR Congo|-4.4419|15.2663|Africa/Kinshasa
Luanda|Angola|-8.839|13.2894|Africa/Luanda
Johannesburg|South Africa|-26.2041|28.0473|Africa/Johannesburg
Cape Town|South Africa|-33.9249|18.4241|Africa/Johannesburg
Durban|South Africa|-29.8587|31.0218|Africa/Johannesburg
Harare|Zimbabwe|-17.8252|31.0335|Africa/Harare
Antananarivo|Madagascar|-18.8792|47.5079|Indian/Antananarivo
Port Louis|Mauritius|-20.1609|57.5012|Indian/Mauritius
Malé|Maldives|4.1755|73.5093|Indian/Maldives
Nuuk|Greenland|64.1814|-51.6941|America/Nuuk
Longyearbyen|Svalbard|78.2232|15.6267|Arctic/Longyearbyen
McMurdo Station|Antarctica|-77.8419|166.6863|Antarctica/McMurdo`;
export const CITIES = CITY_DATA.split("\n").map((l) => { const [name, country, lat, lon, tz] = l.split("|"); return { name, country, lat: +lat, lon: +lon, tz }; });
