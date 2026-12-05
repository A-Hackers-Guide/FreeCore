// A short built-in study text, so Study Mix can be tried before any book is added.
// Written for FreeCore (no third-party text).
export const SAMPLE_ID = "sample-study";
export const SAMPLE_BOOK = { id: SAMPLE_ID, title: "Sample: Science basics", author: "FreeCore", scanned: false, sample: true, chapters: 2 };
const CH = [
  { title: "The water cycle", text: `The water cycle is the continuous movement of water between the land, the oceans and the air. It has no starting point, but it is easiest to begin with the oceans, which hold about ninety-seven percent of all the water on Earth.
Evaporation is the process in which liquid water turns into water vapor. The Sun heats the surface of oceans, lakes and rivers, and the warmest water molecules escape into the air. Plants add more vapor through transpiration, which is the release of water from tiny pores in their leaves.
Condensation is the process in which water vapor cools and turns back into tiny liquid droplets. As warm, moist air rises, it expands and cools. The droplets gather around specks of dust and form clouds.
Precipitation is any water that falls from clouds to the ground. It can be rain, snow, sleet or hail, depending on the temperature of the air it falls through.
Collection is the final stage. Water that reaches the ground flows into streams and rivers as runoff, or soaks into the soil as infiltration. Water stored underground is called groundwater, and it can stay there for thousands of years before returning to the sea.
To remember the four main stages, think of the phrase: every cloud precipitates collections. Evaporation, condensation, precipitation and collection.` },
  { title: "Photosynthesis", text: `Photosynthesis is the process plants use to turn light energy into chemical energy stored in sugar. It happens mainly in the leaves, inside small structures called chloroplasts.
Chlorophyll is the green pigment inside chloroplasts. It absorbs red and blue light very well and reflects green light, which is why most leaves look green.
A plant needs three ingredients for photosynthesis: carbon dioxide, water and light. Carbon dioxide enters through pores called stomata. Water travels up from the roots through tubes called xylem.
The overall reaction can be written in words: carbon dioxide plus water, with light energy, produces glucose plus oxygen. Six molecules of carbon dioxide and six molecules of water make one molecule of glucose and six molecules of oxygen.
Photosynthesis has two stages. The light-dependent reactions capture energy from sunlight and split water, releasing oxygen. The Calvin cycle then uses that captured energy to build glucose from carbon dioxide.
Nearly all the oxygen we breathe and almost all the food we eat can be traced back to photosynthesis. That makes it one of the most important chemical processes on the planet.` },
];
export const sampleChapters = () => CH.map((c, i) => ({ index: i, title: c.title, chars: c.text.length }));
export const sampleText = (i) => (CH[i] || CH[0]).text;
