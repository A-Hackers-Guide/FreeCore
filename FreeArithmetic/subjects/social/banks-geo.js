// FreeArithmetic social studies: geography fact banks. Pure data, no DOM.
// Capitals checked against official national designations (late 2026). Where a country
// has more than one official seat, the most commonly taught one is the answer and the
// others are accepted. Equatorial Guinea is flagged nc: in 2026 it announced the move of its capital from
// Malabo to the new city of Ciudad de la Paz, so it is left out of capital questions until that settles.

export const CONTINENTS = ["Africa", "Antarctica", "Asia", "Australia", "Europe", "North America", "South America"];
export const OCEANS = ["Pacific", "Atlantic", "Indian", "Arctic", "Southern"];
// Country "continent" uses Oceania for Australia and the Pacific island nations.
export const REGIONS6 = ["Africa", "Asia", "Europe", "North America", "South America", "Oceania"];

// name | capital | continent | tier (1 = well known) | accepted alternatives (;) | flags (nc = no capital question,
// nx = no continent question because it spans two continents)
const RAW_COUNTRIES = `
Algeria|Algiers|Africa|2||
Angola|Luanda|Africa|2||
Benin|Porto-Novo|Africa|2|Porto Novo;Cotonou|
Botswana|Gaborone|Africa|2||
Burkina Faso|Ouagadougou|Africa|2||
Burundi|Gitega|Africa|2|Bujumbura|
Cabo Verde|Praia|Africa|2||
Cameroon|Yaoundé|Africa|2|Yaounde|
Central African Republic|Bangui|Africa|2||
Chad|N'Djamena|Africa|2|Ndjamena;N Djamena|
Comoros|Moroni|Africa|2||
Democratic Republic of the Congo|Kinshasa|Africa|2||
Republic of the Congo|Brazzaville|Africa|2||
Côte d'Ivoire|Yamoussoukro|Africa|2||
Djibouti|Djibouti|Africa|2|Djibouti City|
Egypt|Cairo|Africa|1||
Equatorial Guinea|Malabo|Africa|2|Ciudad de la Paz|nc
Eritrea|Asmara|Africa|2||
Eswatini|Mbabane|Africa|2|Lobamba|
Ethiopia|Addis Ababa|Africa|1||
Gabon|Libreville|Africa|2||
Gambia|Banjul|Africa|2||
Ghana|Accra|Africa|1||
Guinea|Conakry|Africa|2||
Guinea-Bissau|Bissau|Africa|2||
Kenya|Nairobi|Africa|1||
Lesotho|Maseru|Africa|2||
Liberia|Monrovia|Africa|2||
Libya|Tripoli|Africa|2||
Madagascar|Antananarivo|Africa|2||
Malawi|Lilongwe|Africa|2||
Mali|Bamako|Africa|2||
Mauritania|Nouakchott|Africa|2||
Mauritius|Port Louis|Africa|2||
Morocco|Rabat|Africa|1||
Mozambique|Maputo|Africa|2||
Namibia|Windhoek|Africa|2||
Niger|Niamey|Africa|2||
Nigeria|Abuja|Africa|1||
Rwanda|Kigali|Africa|2||
São Tomé and Príncipe|São Tomé|Africa|2|Sao Tome|
Senegal|Dakar|Africa|2||
Seychelles|Victoria|Africa|2||
Sierra Leone|Freetown|Africa|2||
Somalia|Mogadishu|Africa|2||
South Africa|Pretoria|Africa|1|Cape Town;Bloemfontein|
South Sudan|Juba|Africa|2||
Sudan|Khartoum|Africa|2||
Tanzania|Dodoma|Africa|2||
Togo|Lomé|Africa|2|Lome|
Tunisia|Tunis|Africa|2||
Uganda|Kampala|Africa|2||
Zambia|Lusaka|Africa|2||
Zimbabwe|Harare|Africa|2||
Afghanistan|Kabul|Asia|2||
Armenia|Yerevan|Asia|2||nx
Azerbaijan|Baku|Asia|2||nx
Bahrain|Manama|Asia|2||
Bangladesh|Dhaka|Asia|2||
Bhutan|Thimphu|Asia|2||
Brunei|Bandar Seri Begawan|Asia|2||
Cambodia|Phnom Penh|Asia|2||
China|Beijing|Asia|1||
Cyprus|Nicosia|Asia|2||nx
Georgia|Tbilisi|Asia|2||nx
India|New Delhi|Asia|1|Delhi|
Indonesia|Jakarta|Asia|1|Nusantara|
Iran|Tehran|Asia|1|Teheran|
Iraq|Baghdad|Asia|2||
Israel|-|Asia|2||nc
Japan|Tokyo|Asia|1||
Jordan|Amman|Asia|2||
Kazakhstan|Astana|Asia|2||nx
Kuwait|Kuwait City|Asia|2|Kuwait|
Kyrgyzstan|Bishkek|Asia|2||
Laos|Vientiane|Asia|2||
Lebanon|Beirut|Asia|2||
Malaysia|Kuala Lumpur|Asia|2||
Maldives|Malé|Asia|2|Male|
Mongolia|Ulaanbaatar|Asia|2|Ulan Bator;Ulaanbator|
Myanmar|Naypyidaw|Asia|2|Nay Pyi Taw;Naypyitaw|
Nepal|Kathmandu|Asia|2||
North Korea|Pyongyang|Asia|2||
Oman|Muscat|Asia|2||
Pakistan|Islamabad|Asia|1||
Philippines|Manila|Asia|1||
Qatar|Doha|Asia|2||
Saudi Arabia|Riyadh|Asia|1||
Singapore|Singapore|Asia|2||
South Korea|Seoul|Asia|1||
Sri Lanka|Sri Jayawardenepura Kotte|Asia|2|Kotte;Colombo|
Syria|Damascus|Asia|2||
Tajikistan|Dushanbe|Asia|2||
Thailand|Bangkok|Asia|1||
Timor-Leste|Dili|Asia|2||
Türkiye (Turkey)|Ankara|Asia|1||nx
Turkmenistan|Ashgabat|Asia|2||
United Arab Emirates|Abu Dhabi|Asia|2||
Uzbekistan|Tashkent|Asia|2||
Vietnam|Hanoi|Asia|1|Ha Noi|
Yemen|Sanaa|Asia|2|Sana'a;Sana|
Albania|Tirana|Europe|2||
Andorra|Andorra la Vella|Europe|2||
Austria|Vienna|Europe|1||
Belarus|Minsk|Europe|2||
Belgium|Brussels|Europe|1||
Bosnia and Herzegovina|Sarajevo|Europe|2||
Bulgaria|Sofia|Europe|2||
Croatia|Zagreb|Europe|2||
Czechia|Prague|Europe|2||
Denmark|Copenhagen|Europe|1||
Estonia|Tallinn|Europe|2||
Finland|Helsinki|Europe|1||
France|Paris|Europe|1||
Germany|Berlin|Europe|1||
Greece|Athens|Europe|1||
Hungary|Budapest|Europe|2||
Iceland|Reykjavík|Europe|2|Reykjavik|
Ireland|Dublin|Europe|1||
Italy|Rome|Europe|1||
Latvia|Riga|Europe|2||
Liechtenstein|Vaduz|Europe|2||
Lithuania|Vilnius|Europe|2||
Luxembourg|Luxembourg|Europe|2|Luxembourg City|
Malta|Valletta|Europe|2||
Moldova|Chișinău|Europe|2|Chisinau|
Monaco|Monaco|Europe|2||
Montenegro|Podgorica|Europe|2||
Netherlands|Amsterdam|Europe|1||
North Macedonia|Skopje|Europe|2||
Norway|Oslo|Europe|1||
Poland|Warsaw|Europe|1||
Portugal|Lisbon|Europe|1||
Romania|Bucharest|Europe|2||
Russia|Moscow|Europe|1||nx
San Marino|San Marino|Europe|2||
Serbia|Belgrade|Europe|2||
Slovakia|Bratislava|Europe|2||
Slovenia|Ljubljana|Europe|2||
Spain|Madrid|Europe|1||
Sweden|Stockholm|Europe|1||
Switzerland|Bern|Europe|1|Berne|
Ukraine|Kyiv|Europe|1|Kiev|
United Kingdom|London|Europe|1||
Antigua and Barbuda|St. John's|North America|2|Saint John's;St Johns|
Bahamas|Nassau|North America|2||
Barbados|Bridgetown|North America|2||
Belize|Belmopan|North America|2||
Canada|Ottawa|North America|1||
Costa Rica|San José|North America|2|San Jose|
Cuba|Havana|North America|1|La Habana|
Dominica|Roseau|North America|2||
Dominican Republic|Santo Domingo|North America|2||
El Salvador|San Salvador|North America|2||
Grenada|St. George's|North America|2|Saint George's;St Georges|
Guatemala|Guatemala City|North America|2||
Haiti|Port-au-Prince|North America|2|Port au Prince|
Honduras|Tegucigalpa|North America|2||
Jamaica|Kingston|North America|1||
Mexico|Mexico City|North America|1||
Nicaragua|Managua|North America|2||
Panama|Panama City|North America|2||
Saint Kitts and Nevis|Basseterre|North America|2||
Saint Lucia|Castries|North America|2||
Saint Vincent and the Grenadines|Kingstown|North America|2||
Trinidad and Tobago|Port of Spain|North America|2|Port-of-Spain|
United States|Washington, D.C.|North America|1|Washington;Washington DC;Washington D.C.|
Argentina|Buenos Aires|South America|1||
Bolivia|Sucre|South America|2|La Paz|
Brazil|Brasília|South America|1|Brasilia|
Chile|Santiago|South America|1||
Colombia|Bogotá|South America|1|Bogota|
Ecuador|Quito|South America|2||
Guyana|Georgetown|South America|2||
Paraguay|Asunción|South America|2|Asuncion|
Peru|Lima|South America|1||
Suriname|Paramaribo|South America|2||
Uruguay|Montevideo|South America|2||
Venezuela|Caracas|South America|2||
Australia|Canberra|Oceania|1||
Fiji|Suva|Oceania|2||
Kiribati|South Tarawa|Oceania|2|Tarawa|
Marshall Islands|Majuro|Oceania|2||
Micronesia|Palikir|Oceania|2||
Nauru|-|Oceania|2||nc
New Zealand|Wellington|Oceania|1||
Palau|Ngerulmud|Oceania|2||
Papua New Guinea|Port Moresby|Oceania|2||
Samoa|Apia|Oceania|2||
Solomon Islands|Honiara|Oceania|2||
Tonga|Nuku'alofa|Oceania|2|Nukualofa|
Tuvalu|Funafuti|Oceania|2||
Vanuatu|Port Vila|Oceania|2||
`;

// Notes shown in the worked steps for countries with more than one official seat.
const CAP_NOTES = {
  "South Africa": "South Africa has three capital cities: Pretoria (where the president's offices are), Cape Town (parliament) and Bloemfontein (the top appeals court). Pretoria is the one usually listed first.",
  Bolivia: "Bolivia's constitution names Sucre as the capital, while the government mostly works from La Paz. Either answer is accepted.",
  Netherlands: "Amsterdam is the capital named in the Dutch constitution, although the government and parliament meet in The Hague.",
  "Sri Lanka": "Sri Jayawardenepura Kotte is the official capital where parliament sits; Colombo, next to it, is the biggest city and home of many government offices.",
  Benin: "Porto-Novo is the official capital; many government offices are in Cotonou.",
  Burundi: "Gitega became the political capital in 2019; Bujumbura is the largest city.",
  Eswatini: "Mbabane is the seat of government; Lobamba is the royal and legislative capital.",
  Indonesia: "Jakarta has long been the capital; a new capital, Nusantara, is being built on Borneo.",
  "Côte d'Ivoire": "Yamoussoukro is the official capital, but Abidjan is the largest city and economic centre.",
  Tanzania: "Dodoma is the official capital; Dar es Salaam is the largest city.",
  Nigeria: "Abuja replaced Lagos as the capital in 1991.",
  Kazakhstan: "Astana has been the capital since 1997 (it was briefly named Nur-Sultan from 2019 to 2022).",
  Myanmar: "Naypyidaw became the capital in 2005-2006, replacing Yangon.",
  Brazil: "Brasília was built as a new capital and opened in 1960.",
  Australia: "Canberra was planned as a compromise between Sydney and Melbourne.",
  Canada: "Ottawa, not Toronto, is the capital of Canada.",
  Switzerland: "Bern is called the federal city and is where the Swiss government meets.",
  Türkiye: "Ankara has been the capital since 1923; Istanbul is the largest city.",
};

export const COUNTRIES = RAW_COUNTRIES.trim().split("\n").map((line) => {
  const [name, capital, continent, tier, alt, flags] = line.split("|");
  const short = name.replace(/ \(.*\)$/, "");
  return {
    key: name, name, capital, continent, tier: Number(tier),
    accept: [capital, ...(alt ? alt.split(";") : [])].filter((x) => x !== "-"),
    noCap: /nc/.test(flags || ""), noCont: /nx/.test(flags || ""),
    note: CAP_NOTES[short] || CAP_NOTES[name] || "",
  };
});
export const countryByKey = (k) => COUNTRIES.find((c) => c.key === k);

// U.S. states: name | abbreviation | capital | Census region | tile row | tile col | accepted alternatives
const RAW_STATES = `
Alabama|AL|Montgomery|South|6|6|
Alaska|AK|Juneau|West|0|0|
Arizona|AZ|Phoenix|West|5|1|
Arkansas|AR|Little Rock|South|5|4|
California|CA|Sacramento|West|4|0|
Colorado|CO|Denver|West|4|2|
Connecticut|CT|Hartford|Northeast|3|9|
Delaware|DE|Dover|South|4|9|
Florida|FL|Tallahassee|South|7|8|
Georgia|GA|Atlanta|South|6|7|
Hawaii|HI|Honolulu|West|7|0|
Idaho|ID|Boise|West|2|1|
Illinois|IL|Springfield|Midwest|2|5|
Indiana|IN|Indianapolis|Midwest|3|5|
Iowa|IA|Des Moines|Midwest|3|4|
Kansas|KS|Topeka|Midwest|5|3|
Kentucky|KY|Frankfort|South|4|5|
Louisiana|LA|Baton Rouge|South|6|4|
Maine|ME|Augusta|Northeast|0|10|
Maryland|MD|Annapolis|South|4|8|
Massachusetts|MA|Boston|Northeast|2|9|
Michigan|MI|Lansing|Midwest|2|6|
Minnesota|MN|Saint Paul|Midwest|2|4|St. Paul;St Paul
Mississippi|MS|Jackson|South|6|5|
Missouri|MO|Jefferson City|Midwest|4|4|
Montana|MT|Helena|West|2|2|
Nebraska|NE|Lincoln|Midwest|4|3|
Nevada|NV|Carson City|West|3|1|
New Hampshire|NH|Concord|Northeast|1|10|
New Jersey|NJ|Trenton|Northeast|3|8|
New Mexico|NM|Santa Fe|West|5|2|
New York|NY|Albany|Northeast|2|8|
North Carolina|NC|Raleigh|South|5|6|
North Dakota|ND|Bismarck|Midwest|2|3|
Ohio|OH|Columbus|Midwest|3|6|
Oklahoma|OK|Oklahoma City|South|6|3|
Oregon|OR|Salem|West|3|0|
Pennsylvania|PA|Harrisburg|Northeast|3|7|
Rhode Island|RI|Providence|Northeast|3|10|
South Carolina|SC|Columbia|South|5|7|
South Dakota|SD|Pierre|Midwest|3|3|
Tennessee|TN|Nashville|South|5|5|
Texas|TX|Austin|South|7|3|
Utah|UT|Salt Lake City|West|4|1|
Vermont|VT|Montpelier|Northeast|1|9|
Virginia|VA|Richmond|South|4|7|
Washington|WA|Olympia|West|2|0|
West Virginia|WV|Charleston|South|4|6|
Wisconsin|WI|Madison|Midwest|1|5|
Wyoming|WY|Cheyenne|West|3|2|
`;
// Commonly mixed-up capital (largest-city traps) used as tempting wrong answers.
const BIG_CITY = { Alaska: "Anchorage", Arizona: null, California: "Los Angeles", Delaware: "Wilmington", Florida: "Miami",
  Illinois: "Chicago", Kentucky: "Louisville", Louisiana: "New Orleans", Maryland: "Baltimore", Michigan: "Detroit",
  Minnesota: "Minneapolis", Missouri: "Kansas City", Nevada: "Las Vegas", "New York": "New York City", Oregon: "Portland",
  Pennsylvania: "Philadelphia", Texas: "Houston", Washington: "Seattle", Wisconsin: "Milwaukee", Vermont: "Burlington",
  "South Carolina": "Charleston", "West Virginia": null, Kansas: "Wichita", Nebraska: "Omaha", Ohio: "Cleveland",
  Tennessee: "Memphis", Georgia: null, "New Jersey": "Newark", Iowa: null, Idaho: null, Montana: "Billings",
  "North Carolina": "Charlotte", "North Dakota": "Fargo", "South Dakota": "Sioux Falls", Wyoming: null, Maine: "Portland",
  "New Hampshire": "Manchester", Alabama: "Birmingham", Mississippi: null, Virginia: "Virginia Beach", Hawaii: null, Utah: null };

export const STATES = RAW_STATES.trim().split("\n").map((line) => {
  const [name, abbr, capital, region, row, col, alt] = line.split("|");
  return { key: name, name, abbr, capital, region, row: Number(row), col: Number(col),
    accept: [capital, ...(alt ? alt.split(";") : [])], bigCity: BIG_CITY[name] || null };
});
export const stateByKey = (k) => STATES.find((s) => s.key === k);
export const US_REGIONS = ["Northeast", "Midwest", "South", "West"];

// Electoral votes for the 2024 and 2028 presidential elections (2020 census apportionment).
// Each state's number = its House seats + 2 senators; D.C. has 3 under the 23rd Amendment. Total 538.
export const ELECTORAL = { Alabama: 9, Alaska: 3, Arizona: 11, Arkansas: 6, California: 54, Colorado: 10, Connecticut: 7,
  Delaware: 3, "District of Columbia": 3, Florida: 30, Georgia: 16, Hawaii: 4, Idaho: 4, Illinois: 19, Indiana: 11, Iowa: 6,
  Kansas: 6, Kentucky: 8, Louisiana: 8, Maine: 4, Maryland: 10, Massachusetts: 11, Michigan: 15, Minnesota: 10,
  Mississippi: 6, Missouri: 10, Montana: 4, Nebraska: 5, Nevada: 6, "New Hampshire": 4, "New Jersey": 14, "New Mexico": 5,
  "New York": 28, "North Carolina": 16, "North Dakota": 3, Ohio: 17, Oklahoma: 7, Oregon: 8, Pennsylvania: 19,
  "Rhode Island": 4, "South Carolina": 9, "South Dakota": 3, Tennessee: 11, Texas: 40, Utah: 6, Vermont: 3, Virginia: 13,
  Washington: 12, "West Virginia": 4, Wisconsin: 10, Wyoming: 3 };

// Cities with approximate coordinates (degrees; + = north/east). All are well away from the
// equator and prime meridian except where noted, so hemispheres are unambiguous.
export const CITIES = [
  ["New York City", 40.7, -74.0], ["Los Angeles", 34.1, -118.2], ["Mexico City", 19.4, -99.1], ["Toronto", 43.7, -79.4],
  ["Rio de Janeiro", -22.9, -43.2], ["Buenos Aires", -34.6, -58.4], ["Lima", -12.0, -77.0], ["Santiago", -33.4, -70.7],
  ["Paris", 48.9, 2.4], ["Rome", 41.9, 12.5], ["Moscow", 55.8, 37.6], ["Cairo", 30.0, 31.2], ["Nairobi", -1.3, 36.8],
  ["Cape Town", -33.9, 18.4], ["Johannesburg", -26.2, 28.0], ["Lagos", 6.5, 3.4], ["Mumbai", 19.1, 72.9],
  ["Beijing", 39.9, 116.4], ["Tokyo", 35.7, 139.7], ["Sydney", -33.9, 151.2], ["Perth", -32.0, 115.9],
  ["Auckland", -36.8, 174.8], ["Jakarta", -6.2, 106.8], ["Honolulu", 21.3, -157.9], ["Anchorage", 61.2, -149.9],
  ["Reykjavík", 64.1, -21.9], ["Dakar", 14.7, -17.4], ["Havana", 23.1, -82.4], ["Bangkok", 13.8, 100.5],
  ["Singapore", 1.4, 103.8], ["Quito", -0.2, -78.5], ["Madrid", 40.4, -3.7],
].map(([name, lat, lon]) => ({ key: name, name, lat, lon }));

// Standard-time UTC offsets in hours (daylight saving ignored).
export const TZ_CITIES = [
  ["London", 0], ["Lisbon", 0], ["Paris", 1], ["Lagos", 1], ["Berlin", 1], ["Cairo", 2], ["Athens", 2], ["Nairobi", 3], ["Moscow", 3],
  ["Dubai", 4], ["New Delhi", 5.5], ["Dhaka", 6], ["Bangkok", 7], ["Beijing", 8], ["Singapore", 8], ["Tokyo", 9], ["Seoul", 9],
  ["Sydney", 10], ["Auckland", 12], ["Honolulu", -10], ["Anchorage", -9], ["Los Angeles", -8], ["Denver", -7], ["Chicago", -6],
  ["Mexico City", -6], ["New York City", -5], ["Lima", -5], ["Buenos Aires", -3], ["Rio de Janeiro", -3],
].map(([name, off]) => ({ key: name, name, off }));
export const US_ZONES = [
  { key: "Eastern", off: -5, cities: ["New York City", "Atlanta", "Miami", "Boston", "Detroit"] },
  { key: "Central", off: -6, cities: ["Chicago", "Dallas", "Houston", "New Orleans", "Minneapolis"] },
  { key: "Mountain", off: -7, cities: ["Denver", "Salt Lake City", "Albuquerque", "Boise", "Cheyenne"] },
  { key: "Pacific", off: -8, cities: ["Los Angeles", "Seattle", "San Francisco", "Portland, Oregon", "Las Vegas"] },
  { key: "Alaska", off: -9, cities: ["Anchorage", "Juneau", "Fairbanks"] },
  { key: "Hawaii-Aleutian", off: -10, cities: ["Honolulu", "Hilo"] },
];
