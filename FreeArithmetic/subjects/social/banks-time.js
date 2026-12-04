// Social studies: timeline events, sequences, amendments, bill steps, market events. Pure data.
// Years: negative = BCE. "about" marks dates that are approximate (traditional or estimated).

// id | year | era tags (space separated) | event text | about?
const RAW_EVENTS = `
jamestown|1607|colonial explore|Jamestown, Virginia, is founded|
mayflower|1620|colonial|The Mayflower arrives at Plymouth|
staug|1565|colonial|Spanish settlers found St. Augustine in Florida|
burgesses|1619|colonial|Virginia's House of Burgesses meets for the first time|
boston|1630|colonial|Puritan settlers found Boston|
harvard|1636|colonial|Harvard College is founded|
newyork|1664|colonial|The English take New Amsterdam and rename it New York|
penn|1681|colonial|William Penn receives the charter for Pennsylvania|
salem|1692|colonial|The Salem witch trials take place|
georgia|1732|colonial|Georgia, the last of the thirteen colonies, is founded|
fiwbegin|1754|colonial|The French and Indian War begins|
fiwend|1763|colonial rev|The French and Indian War ends|
stampact|1765|rev|Parliament passes the Stamp Act|
massacre|1770|rev|The Boston Massacre|
teaparty|1773|rev|The Boston Tea Party|
lexington|1775|rev|The Battles of Lexington and Concord|
declaration|1776|rev us19|The Declaration of Independence is adopted|
saratoga|1777|rev|The Battle of Saratoga|
yorktown|1781|rev|The British surrender at Yorktown|
treatyparis|1783|rev|The Treaty of Paris ends the Revolutionary War|
convention|1787|rev|The Constitutional Convention meets in Philadelphia|
washington|1789|rev us19|George Washington becomes the first President|
billrights|1791|rev us19|The Bill of Rights is ratified|
louisiana|1803|us19|The Louisiana Purchase|
war1812|1812|us19|The War of 1812 begins|
missouri|1820|us19|The Missouri Compromise|
removal|1830|us19|The Indian Removal Act is signed|
texasindep|1836|us19|Texas declares independence from Mexico|
mexwar|1846|us19|The Mexican-American War begins|
goldrush|1848|us19|Gold is discovered at Sutter's Mill, California|
comp1850|1850|us19|The Compromise of 1850|
kansasneb|1854|us19|The Kansas-Nebraska Act|
dredscott|1857|us19|The Dred Scott decision|
lincolnelect|1860|us19|Abraham Lincoln is elected President|
sumter|1861|us19|The Civil War begins at Fort Sumter|
homestead|1862|us19|The Homestead Act is signed|
gettysburg|1863|us19|The Battle of Gettysburg|
appomattox|1865|us19|Lee surrenders at Appomattox Court House|
amend14|1868|us19|The 14th Amendment is ratified|
railroad|1869|us19|The transcontinental railroad is completed|
amend15|1870|us19|The 15th Amendment is ratified|
reconend|1877|us19|Reconstruction ends|
exclusion|1882|us19|The Chinese Exclusion Act is passed|
ellis|1892|us19 us20|Ellis Island opens|
wright|1903|us20|The Wright brothers make the first powered airplane flight|
usww1|1917|us20|The U.S. enters World War I|
amend19|1920|us20|The 19th Amendment gives women the vote|
crash|1929|us20|The stock market crashes|
newdeal|1933|us20|The New Deal begins|
socsec|1935|us20|The Social Security Act is signed|
pearl|1941|us20|Japan attacks Pearl Harbor|
ww2end|1945|us20 cw modern|World War II ends|
warsaw|1955|cw|The Warsaw Pact is formed|
salt|1972|cw|The U.S. and the Soviet Union sign the SALT I arms treaty|
marshall|1948|cw|The Marshall Plan begins|
nato|1949|cw|NATO is formed|
korea|1950|cw|The Korean War begins|
brown|1954|us20 cr|Brown v. Board of Education is decided|
boycott|1955|cr|The Montgomery bus boycott begins|
sputnik|1957|cw|The Soviet Union launches Sputnik|
littlerock|1957|cr|The Little Rock Nine integrate Central High School|
sitin|1960|cr|The Greensboro lunch-counter sit-ins begin|
riders|1961|cr|The Freedom Rides begin|
berlinwallup|1961|cw modern|The Berlin Wall is built|
cuba|1962|cw|The Cuban Missile Crisis|
mow|1963|cr|The March on Washington|
cra|1964|us20 cr|The Civil Rights Act is signed|
vra|1965|cr|The Voting Rights Act is signed|
moon|1969|us20 cw|Apollo 11 lands on the Moon|
nixon|1974|us20|President Nixon resigns|
saigon|1975|cw|Saigon falls, ending the Vietnam War|
wallfalls|1989|us20 cw modern|The Berlin Wall falls|
ussrend|1991|us20 cw modern|The Soviet Union breaks apart|
sept11|2001|us20|The September 11 attacks|
obama|2008|us20|Barack Obama is elected President|
writing|-3200|ancient|Sumerians begin writing in cuneiform|about
pyramid|-2560|ancient|The Great Pyramid of Giza is built|about
hammurabi|-1754|ancient|Hammurabi's law code is carved|about
shang|-1600|ancient|The Shang dynasty begins in China|about
olympics|-776|ancient|The first recorded Olympic Games are held|
romefound|-753|ancient|Rome is traditionally founded|about
republic|-509|ancient|The Roman Republic is founded|about
marathon|-490|ancient|The Battle of Marathon is fought|
alexander|-323|ancient|Alexander the Great dies|
qin|-221|ancient|Qin Shi Huang unifies China|
caesar|-44|ancient|Julius Caesar is assassinated|
augustus|-27|ancient|Augustus becomes the first Roman emperor|
pompeii|79|ancient|Mount Vesuvius buries Pompeii|
milan|313|ancient medieval|The Edict of Milan legalises Christianity|
romefall|476|ancient medieval|The Western Roman Empire falls|
hijra|622|medieval|Muhammad's migration to Medina (the Hijra)|
charlemagne|800|medieval|Charlemagne is crowned emperor|
hastings|1066|medieval|The Norman conquest of England|
crusade|1096|medieval|The First Crusade begins|
mongol|1206|medieval|Genghis Khan founds the Mongol Empire|
magna|1215|medieval|King John accepts the Magna Carta|
mansamusa|1324|medieval|Mansa Musa makes his pilgrimage to Mecca|
tenochtitlan|1325|medieval|Tenochtitlan is founded|about
blackdeath|1347|medieval|The Black Death reaches Europe|
ming|1368|medieval|The Ming dynasty begins in China|
printing|1450|medieval|Gutenberg develops his printing press|about
constantinople|1453|medieval|Constantinople falls to the Ottomans|
columbus|1492|medieval explore|Columbus reaches the Americas|
dias|1488|explore|Bartolomeu Dias sails around the southern tip of Africa|
cabot|1497|explore|John Cabot reaches the coast of North America|
balboa|1513|explore|Balboa crosses Panama and sees the Pacific Ocean|
pizarro|1533|explore|Pizarro and his forces capture the Inca capital, Cusco|
cartier|1534|explore|Jacques Cartier begins exploring the Gulf of St. Lawrence|
quebec|1608|explore|Samuel de Champlain founds Quebec|
hudson|1609|explore|Henry Hudson sails up the river later named for him|
dagama|1498|explore|Vasco da Gama reaches India by sea|
luther|1517|medieval explore|Martin Luther posts his 95 Theses|
cortes|1521|explore|Tenochtitlan falls to Cortés and his allies|
magellan|1522|explore|Magellan's expedition completes the first voyage around the world|
copernicus|1543|explore|Copernicus publishes his Sun-centred model|
engbill|1689|modern|The English Bill of Rights|
amrev|1776|modern|The American Declaration of Independence|
bastille|1789|modern|The French Revolution begins|
haiti|1804|modern|Haiti declares independence|
hidalgo|1810|modern|Mexico's war of independence begins|
waterloo|1815|modern|Napoleon is defeated at Waterloo|
berlinconf|1884|modern|The Berlin Conference on Africa opens|
ww1start|1914|modern|World War I begins|
russianrev|1917|modern|The Russian Revolution|
ww1end|1918|modern|World War I ends|
ww2start|1939|modern|World War II begins in Europe|
un|1945|modern cw|The United Nations is founded|
india|1947|modern cw|India and Pakistan become independent|
prc|1949|modern cw|The People's Republic of China is founded|
ghana|1957|modern|Ghana becomes independent|
yearafrica|1960|modern|Seventeen African countries become independent|
maastricht|1992|modern|The Maastricht Treaty, which created the European Union, is signed|
mandela|1994|modern|Nelson Mandela is elected president of South Africa|
wto|1995|modern|The World Trade Organization is founded|
euro|2002|modern|Euro coins and notes enter circulation|
`;
export const EVENTS = RAW_EVENTS.trim().split("\n").map((l) => {
  const [id, year, eras, text, about] = l.split("|");
  return { key: id, year: Number(year), eras: eras.split(" "), text, about: about === "about" };
});
export const eventByKey = (k) => EVENTS.find((e) => e.key === k);
export const ERA_NAMES = { colonial: "colonial America", rev: "the American Revolution era", us19: "U.S. history, 1776-1900",
  us20: "U.S. history since 1900", cw: "the Cold War era", cr: "the civil rights movement", ancient: "the ancient world",
  medieval: "the medieval world", explore: "the Age of Exploration", modern: "the modern world" };

// Everyday and community sequences, in the correct order.
export const SEQUENCES = [
  { key: "school", name: "a school day", steps: ["Wake up", "Eat breakfast", "Ride the bus to school", "Learn in class", "Ride home"] },
  { key: "bread", name: "how bread gets to your table", steps: ["A farmer grows wheat", "The wheat goes to a mill", "A baker makes bread", "A store sells the bread", "A family eats the bread"] },
  { key: "letter", name: "sending a letter", steps: ["Write a letter", "Put it in an envelope", "Drop it in a mailbox", "A mail carrier delivers it", "Your friend reads it"] },
  { key: "day", name: "the parts of a day", steps: ["Morning", "Noon", "Afternoon", "Evening", "Night"] },
  { key: "life", name: "the stages of life", steps: ["Baby", "Toddler", "Child", "Teenager", "Adult"] },
  { key: "cake", name: "baking a cake", steps: ["Mix the batter", "Pour it in a pan", "Bake it in the oven", "Let it cool", "Eat a slice"] },
  { key: "garden", name: "growing a garden", steps: ["Dig a hole", "Plant a seed", "Water it", "A sprout grows", "Pick the vegetable"] },
  { key: "library", name: "borrowing a library book", steps: ["Go to the library", "Choose a book", "Check it out", "Read it at home", "Return it"] },
];

// Amendments: number, short protection text, scenario (optional), year ratified.
export const AMENDMENTS = [
  { n: 1, text: "freedom of speech, religion, the press, assembly and petition", scen: "A newspaper prints an article criticising the mayor, and the city tries to shut the paper down.", year: 1791 },
  { n: 2, text: "the right to keep and bear arms", scen: "A law-abiding adult wants to keep a hunting rifle at home.", year: 1791 },
  { n: 3, text: "protection from being forced to house soldiers in peacetime", scen: "The army orders a family to let soldiers live in their home during peacetime.", year: 1791 },
  { n: 4, text: "protection from unreasonable searches and seizures", scen: "Police want to search a home without a warrant or a good reason.", year: 1791 },
  { n: 5, text: "the right not to testify against yourself, protection from double jeopardy, and due process", scen: "A person on trial refuses to answer questions that could incriminate them.", year: 1791 },
  { n: 6, text: "the right to a speedy, public trial and to a lawyer in criminal cases", scen: "A person accused of a crime has waited years in jail with no trial and no lawyer.", year: 1791 },
  { n: 7, text: "the right to a jury trial in many civil (non-criminal) cases", scen: "Two neighbours sue each other over a property line and want a jury to decide.", year: 1791 },
  { n: 8, text: "protection from cruel and unusual punishment and excessive bail", scen: "A judge sets an enormous bail for a minor offence.", year: 1791 },
  { n: 9, text: "people keep rights even if they are not listed in the Constitution", scen: "Someone argues a right does not exist just because the Constitution does not name it.", year: 1791 },
  { n: 10, text: "powers not given to the federal government belong to the states or the people", scen: "A state sets its own rules for issuing driver's licences.", year: 1791 },
  { n: 13, text: "abolished slavery", year: 1865 },
  { n: 14, text: "citizenship for people born in the U.S. and equal protection of the laws", year: 1868 },
  { n: 15, text: "the right to vote cannot be denied because of race", year: 1870 },
  { n: 16, text: "Congress may collect a federal income tax", year: 1913 },
  { n: 17, text: "senators are elected directly by the people", year: 1913 },
  { n: 18, text: "banned making and selling alcohol (Prohibition)", year: 1919 },
  { n: 19, text: "the right to vote cannot be denied because of sex (women's suffrage)", year: 1920 },
  { n: 21, text: "repealed Prohibition", year: 1933 },
  { n: 22, text: "limits a President to two elected terms", year: 1951 },
  { n: 24, text: "banned poll taxes in federal elections", year: 1964 },
  { n: 25, text: "rules for presidential succession and disability", year: 1967 },
  { n: 26, text: "set the voting age at 18", year: 1971 },
];
export const amendmentByN = (n) => AMENDMENTS.find((a) => a.n === n);

// How a bill becomes a federal law (simplified path when the bill starts in the House).
export const BILL_STEPS = [
  "A member of the House introduces the bill",
  "A committee studies the bill, holds hearings and may change it",
  "The full House debates and votes, and the bill passes",
  "The Senate passes the same bill",
  "A conference committee settles any differences, and both chambers approve the final version",
  "The bill is sent to the President",
  "The President signs the bill, and it becomes law",
];

// Market events: market, event, curve (D or S), direction (+1 increase / -1 decrease), reason.
export const SD_EVENTS = [
  ["sneakers", "A famous athlete is seen everywhere wearing one brand of sneakers.", "D", 1, "Tastes shift toward the product, so buyers want more at every price."],
  ["oranges", "A hard frost destroys much of the orange crop.", "S", -1, "Less can be produced, so supply decreases."],
  ["smartphones", "A new machine makes smartphones much cheaper to produce.", "S", 1, "Lower production costs increase supply."],
  ["hot dog buns", "The price of hot dogs falls sharply.", "D", 1, "Hot dogs and buns are complements: cheaper hot dogs mean more buns wanted."],
  ["tea", "The price of coffee rises sharply.", "D", 1, "Tea is a substitute for coffee, so demand for tea increases."],
  ["a snack chip", "A widely reported study says the snack chip is unhealthy.", "D", -1, "Tastes turn against the product, so demand decreases."],
  ["bread", "Many new bakeries open in town.", "S", 1, "More sellers increase supply."],
  ["strawberries", "Wages for farm workers who pick strawberries rise sharply.", "S", -1, "Higher input costs decrease supply."],
  ["sunscreen", "Summer begins and the weather turns hot and sunny.", "D", 1, "Seasonal demand rises."],
  ["solar panels", "The government gives makers of solar panels a subsidy for each panel.", "S", 1, "A subsidy lowers producers' costs, increasing supply."],
  ["chewing gum", "A new tax is charged to producers on each pack of gum they sell.", "S", -1, "A tax on producers raises their costs, decreasing supply."],
  ["restaurant meals", "Incomes rise across the city, and restaurant meals are a normal good.", "D", 1, "Higher incomes raise demand for normal goods."],
  ["apartments", "The town's population grows quickly.", "D", 1, "More buyers (renters) increase demand."],
  ["wheat", "A long drought ruins much of the wheat harvest.", "S", -1, "Less wheat can be grown, so supply decreases."],
  ["large gas-guzzling SUVs", "The price of gasoline rises sharply.", "D", -1, "Gasoline is a complement to SUVs, so demand for SUVs falls."],
  ["electric cars", "Buyers of electric cars now get a large tax credit.", "D", 1, "The credit makes buyers more willing to purchase."],
  ["eggs", "A disease outbreak kills many egg-laying hens.", "S", -1, "Fewer hens means lower supply."],
  ["fish", "Better nets let fishing boats catch more fish at the same cost.", "S", 1, "Improved technology increases supply."],
  ["televisions", "Shoppers expect TV prices to drop sharply next month.", "D", -1, "Expected future price cuts reduce demand today."],
  ["umbrellas", "Forecasters predict a very rainy month ahead.", "D", 1, "Expected need raises demand."],
];
