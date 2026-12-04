// Social studies fact banks: Grades 2-4. Original text.
import { F } from "./bankfmt.js";

export const FACTS_ELEM = {};
const add = (b) => { FACTS_ELEM[b.key] = b; };

add(F("landforms", "Landforms",
  "A **landform** is a natural shape of Earth's surface.\n\n**Mountains** are very high with steep sides. **Hills** are lower and rounder. **Plains** are wide, flat lands. A **valley** is low land between hills or mountains. A **plateau** is high and flat on top.\n\nLand surrounded by water is an **island**; land with water on three sides is a **peninsula**. Rivers carve **canyons**, and mud dropped at a river's mouth builds a **delta**.",
  "Picture the shape: high or low? flat or steep? water around it?",
  `A very high, steep landform with a peak is a... || mountain || plain|valley|island|plateau || Mountains are the highest landforms.
Land with water all around it is an... || island || peninsula|valley|plain|mountain || An island is surrounded by water.
A large area of flat land is a... || plain || mountain|canyon|hill|volcano || Plains are wide and flat.
Land with water on three sides is a... || peninsula || island|plateau|valley|hill || Florida is a peninsula.
A low area of land between hills or mountains is a... || valley || plateau|peak|island|mesa || Valleys lie between higher land.
A raised landform, lower and rounder than a mountain, is a... || hill || canyon|valley|plain|delta || Hills are smaller than mountains.
A mountain that can erupt with lava is a... || volcano || plain|canyon|hill|plateau || Volcanoes release lava and ash.
A very dry area that gets little rain is a... || desert || rainforest|lake|swamp|glacier || Deserts get very little rain.
A high, wide area of land with a flat top is a... || plateau || valley|canyon|peninsula|delta || A plateau is high and flat.
A deep valley with steep rock walls, often carved by a river, is a... || canyon || plain|hill|island|peninsula || The Grand Canyon was carved by the Colorado River.
Land built up at a river's mouth from mud and sand is a... || delta || canyon|plateau|mountain|mesa || Rivers drop sediment where they slow down.
A narrow strip of land joining two larger land areas is an... || isthmus || island|plateau|valley|delta || The Isthmus of Panama joins North and South America.`));

add(F("waterBodies", "Bodies of water",
  "Earth has many kinds of **bodies of water**.\n\n**Oceans** are the biggest and are salty. **Lakes** have land all around them. **Rivers** flow across land toward a lake or the sea. A **bay** or **gulf** is part of an ocean or lake that curves into the land.\n\nA river starts at its **source** and ends at its **mouth**. A smaller river that joins a bigger one is a **tributary**. People dig **canals** for ships and farms.",
  "Think about size, salt, and whether land surrounds the water.",
  `The largest bodies of salt water on Earth are... || oceans || ponds|lakes|rivers|streams || Oceans cover most of Earth.
A body of water with land all around it is a... || lake || ocean|river|bay|strait || Lakes are surrounded by land.
A long stream of water that flows across land to a lake or sea is a... || river || ocean|pond|bay|glacier || Rivers flow downhill.
Part of an ocean or lake that curves into the land is a... || bay || river|pond|waterfall|canal || A bay is partly surrounded by land.
A very large bay, like the one south of Texas and Florida, is called a... || gulf || river|stream|pond|spring || That one is the Gulf of Mexico.
A waterway dug by people for ships or for watering crops is a... || canal || strait|bay|gulf|ocean || Canals are human-made.
Where a river begins is called its... || source || mouth|delta|bay|gulf || The source is the start of a river.
Where a river empties into a larger body of water is its... || mouth || source|spring|peak|valley || The mouth is the end of a river.
A smaller river that flows into a bigger river is a... || tributary || gulf|ocean|canal|bay || The Missouri is a tributary of the Mississippi.
A narrow channel that connects two larger bodies of water is a... || strait || lake|pond|island|glacier || The Strait of Gibraltar links the Atlantic and the Mediterranean.
A large, slow-moving mass of ice is a... || glacier || lake|bay|canal|delta || Glaciers form where snow piles up year after year.`));

add(F("nativeNations1", "Native nations",
  "**Native Americans** (also called American Indians or Indigenous peoples) were the first people to live in North America, thousands of years before Europeans arrived. There were, and still are, hundreds of different **nations**, each with its own language, government and traditions.\n\nNations adapted to their environments. Many Plains nations followed the **bison**. Pueblo peoples in the dry Southwest built homes of **adobe**. Pacific Northwest nations fished for salmon and carved cedar.\n\nNative nations are not only part of the past. Today they have their own governments, languages and communities across the United States.",
  "Think about the region and what the land provided: bison, cedar, clay, salmon, corn.",
  `Who were the first people to live in North America? || Native Americans || settlers from England|explorers from Spain|the Pilgrims|traders from France || Native peoples lived here for thousands of years first.
Which is true about Native nations today? || they still exist, with their own governments, languages and cultures || they all disappeared long ago|they have no languages|they live only in museums || Hundreds of Native nations are active today.
Many Plains nations, such as the Lakota, relied on which animal for food, clothing and shelter? || bison || salmon|camel|kangaroo|penguin || Bison (buffalo) provided meat, hides and tools.
Pueblo peoples of the Southwest built multi-storey homes from... || adobe (sun-dried clay brick) || ice blocks|bamboo|steel|cedar planks || Adobe stays cool in desert heat.
Many Haudenosaunee families traditionally lived in long, shared homes called... || longhouses || pueblos|igloos|castles|skyscrapers || Several related families shared one longhouse.
Corn, beans and squash, often grown together by Native farmers, are called the... || Three Sisters || Three Brothers|Big Three|Golden Seeds|Corn Trio || The three crops help each other grow.
Tall carved cedar poles that tell family and clan histories are common among nations of the... || Pacific Northwest || Southwest desert|Great Plains|Florida Everglades|Great Lakes || Nations like the Tlingit and Haida carve these poles.
Sequoyah created a writing system (syllabary) for which language? || Cherokee || Navajo|Lakota|Ojibwe|Hopi || Sequoyah's syllabary was completed around 1821.
The Haudenosaunee (Iroquois) Confederacy was made up of nations in what is now... || New York and the Northeast || the Southwest desert|Hawaii|Alaska's far north|Florida || The confederacy's homelands are around present-day New York.
Which Native nation has the largest reservation, spreading across Arizona, New Mexico and Utah? || the Navajo (Diné) Nation || the Seminole Nation|the Haudenosaunee|the Lakota|the Tlingit || The Navajo Nation is the largest reservation by area.
Wampum belts, made from shell beads, were used by Eastern Woodlands nations to... || record agreements and important events || build houses|catch fish|make paint || Wampum belts helped record treaties and history.`));

add(F("famousAmericans", "Famous Americans",
  "Many people have shaped American history. Learning about them helps us understand how the country changed.\n\n**George Washington** was the first President. **Abraham Lincoln** led the country during the Civil War. **Harriet Tubman** escaped slavery and led others to freedom. **Rosa Parks** and **Martin Luther King Jr.** worked for civil rights.\n\nOthers were explorers, inventors, nurses and organisers. Each person made a difference in their own way.",
  "Remember what each person is best known for.",
  `Who was the first President of the United States? || George Washington || Abraham Lincoln|Thomas Jefferson|John Adams|Benjamin Franklin || Washington took office in 1789.
Which President led the country during the Civil War? || Abraham Lincoln || George Washington|Theodore Roosevelt|John Adams|Thomas Jefferson || Lincoln was President from 1861 to 1865.
Who refused to give up her bus seat in Montgomery, Alabama, in December 1955? || Rosa Parks || Harriet Tubman|Susan B. Anthony|Amelia Earhart|Sally Ride || Her arrest sparked the Montgomery bus boycott.
Which civil rights leader gave the famous "I Have a Dream" speech? || Martin Luther King Jr. || Abraham Lincoln|Frederick Douglass|Cesar Chavez|John F. Kennedy || He gave it at the 1963 March on Washington.
Who escaped slavery and then led many others to freedom on the Underground Railroad? || Harriet Tubman || Rosa Parks|Susan B. Anthony|Amelia Earhart|Sacagawea || Tubman made many dangerous trips to free others.
Who was the main writer of the Declaration of Independence? || Thomas Jefferson || George Washington|Abraham Lincoln|Paul Revere|John Hancock || Jefferson wrote the first draft in 1776.
Which Lemhi Shoshone woman helped guide and translate for the Lewis and Clark expedition? || Sacagawea || Pocahontas|Harriet Tubman|Rosa Parks|Clara Barton || Sacagawea travelled with the expedition from 1805.
Who worked for women's right to vote in the 1800s? || Susan B. Anthony || Betsy Ross|Amelia Earhart|Rosa Parks|Sacagawea || Anthony was a leader of the suffrage movement.
Who escaped slavery and became a famous speaker and writer against slavery? || Frederick Douglass || George Washington|Thomas Edison|Andrew Jackson|Paul Revere || Douglass wrote about his own life in slavery.
Who was the first woman to fly solo across the Atlantic Ocean? || Amelia Earhart || Sally Ride|Susan B. Anthony|Clara Barton|Harriet Tubman || Earhart made the flight in 1932.
Who founded the American Red Cross? || Clara Barton || Betsy Ross|Amelia Earhart|Susan B. Anthony|Rosa Parks || Barton founded it in 1881.
Who organised farm workers and co-founded a union with Dolores Huerta? || Cesar Chavez || Martin Luther King Jr.|Thomas Edison|George Washington|Abraham Lincoln || Chavez and Huerta led the United Farm Workers.
Who was the first American woman in space? || Sally Ride || Amelia Earhart|Clara Barton|Rosa Parks|Susan B. Anthony || Ride flew on the space shuttle in 1983.`));

add(F("communityTypes", "Urban, suburban and rural communities",
  "Communities come in three main types.\n\nAn **urban** community is a city: tall buildings, busy streets and many people close together. A **suburban** community is near a city, with many houses, yards and shopping centres; many people **commute** from the suburbs to city jobs. A **rural** community is in the countryside, with farms, open land and fewer people spread far apart.\n\nAll communities have people who live, work and share services such as schools and roads.",
  "Urban = city, suburban = near the city, rural = countryside.",
  `A community in a big city with tall buildings and many people is... || urban || rural|suburban || Urban means city.
A community in the countryside with farms and open land is... || rural || urban|suburban || Rural means countryside.
A community near a big city, with many houses and yards, is... || suburban || urban|rural || Suburbs surround cities.
Where would you most likely find skyscrapers and subways? || an urban community || a rural community|a suburban community || Cities have tall buildings and subways.
Where would you most likely find large farms and few neighbours? || a rural community || an urban community|a suburban community || Farms need open land.
Which type of community is usually the most crowded? || urban || rural|suburban || Cities have the most people in a small area.
Which describes a rural community? || few people spread over a large area || many people in a small area|rows of apartment towers|busy subway stations || Rural areas have lots of space.
The daily trip many people make from home to work and back is a... || commute || harvest|migration|vacation|parade || Many suburban workers commute to the city.
What do all communities have? || people who live, work and share services || skyscrapers|farms|oceans|subways || Every community has people and services.
Which is an example of a community changing over time? || a new school is built as more families move in || winter follows autumn|birds have feathers|the sun rises in the east || Communities grow and change.`));

add(F("moneyTrade", "Money, trade and saving",
  "Long ago, many people **bartered**: they traded goods or services directly, like trading eggs for cloth. Barter only works if each person wants what the other has.\n\n**Money** makes trading easier because everyone accepts it. People earn **income** from work, spend money on **expenses**, and keep some as **savings**. A **budget** is a plan for spending and saving.\n\nBanks keep money safe and may pay **interest** on savings. Governments collect **taxes** to pay for roads, schools and other services.",
  "Think about earning, spending, saving and trading.",
  `Trading goods or services without using money is called... || barter || saving|taxes|borrowing|interest || Barter is a direct trade.
Money people earn from working is called... || income || an expense|a gift|a loan|a price || Income is money earned.
Money you keep to use later is called... || savings || an expense|income|a tax|a trade || Saving means keeping money for later.
Something you spend money on is an... || expense || income|interest|profit|savings || Expenses are costs.
A plan for how to spend and save money is a... || budget || barter|tax|market|loan || A budget helps you plan.
Money the government collects to pay for roads and schools is... || taxes || profit|interest|wages|allowance || Taxes pay for public services.
A place where buyers and sellers trade is a... || market || factory|mine|warehouse|forest || Markets bring buyers and sellers together.
Paper bills and metal coins are called... || currency || barter|interest|budget|income || Currency is money in use.
Why is money easier to use than barter? || everyone accepts it, so you don't need someone who wants your goods || money never runs out|money is heavier|barter is against the law || Money solves the problem of matching wants.
Extra money a bank pays you for keeping savings there is... || interest || taxes|barter|expenses|a fine || Banks pay interest on savings.`));

add(F("celebrations", "Celebrations around the world",
  "People around the world celebrate holidays and festivals that are important to their cultures and faiths. Learning about them helps us understand and respect our neighbours.\n\n**Diwali** is a festival of lights. **Hanukkah** lasts eight nights. **Eid al-Fitr** marks the end of the fasting month of **Ramadan**. **Lunar New Year** follows a calendar based on the Moon. **Día de los Muertos** honours family members who have died. **Christmas** celebrates the birth of Jesus.\n\nMany celebrations share things like special foods, music, lights and time with family.",
  "Match each celebration to the culture or faith and its main tradition.",
  `Hanukkah is a Jewish festival that lasts how many nights? || eight || three|twelve|forty|one || Hanukkah candles are lit for eight nights.
Diwali, celebrated by many Hindus, Sikhs and Jains, is known as a festival of... || lights || harvest pumpkins|snow|kites only|masks || Families light oil lamps and share sweets.
Eid al-Fitr is a Muslim celebration that marks the end of... || Ramadan || Lent|Diwali|Hanukkah|Passover || Ramadan is a month of fasting.
Christmas, celebrated by most Christians on December 25, honours the birth of... || Jesus || Moses|Muhammad|the Buddha|Confucius || Christmas celebrates Jesus's birth.
Lunar New Year, celebrated in China, Korea, Vietnam and elsewhere, follows a calendar based on the... || Moon || planet Mars|tides|stars of Orion|rainy season || The date changes each year with the Moon.
Día de los Muertos, celebrated in Mexico, is a time to... || remember and honour family members who have died || celebrate the wheat harvest|mark the first day of school|celebrate independence || Families build altars called ofrendas.
Kwanzaa, which celebrates African American culture and heritage, lasts... || seven days || one day|two weeks|a month|three days || Kwanzaa runs from December 26 to January 1.
During Ramadan, many Muslims fast from... || dawn until sunset || sunset until dawn|noon to midnight|one week only || The fast is broken each evening.
Holi, a Hindu spring festival, is known for... || throwing coloured powder || lighting eight candles|fasting from dawn to sunset|building snow forts || Holi celebrates spring and colour.
Passover is a Jewish holiday that remembers... || the Israelites' freedom from slavery in Egypt || the birth of Jesus|the end of Ramadan|the first harvest in America || Families share a meal called a seder.
Vesak honours the birth, enlightenment and passing of... || the Buddha || Confucius|Moses|Jesus|Muhammad || Vesak is an important Buddhist festival.
Easter, celebrated by Christians in spring, remembers the belief in Jesus's... || resurrection || birth|wedding|coronation || Easter is the central Christian feast.`));

add(F("continentFacts", "Continents and oceans",
  "Earth's land is divided into seven **continents**: Asia, Africa, North America, South America, Antarctica, Europe and Australia. Earth's water is divided into five **oceans**: Pacific, Atlantic, Indian, Southern and Arctic.\n\n**Asia** is the largest continent and has the most people. **Australia** is the smallest. **Antarctica** is almost all ice. The **Pacific** is the largest ocean; the **Arctic** is the smallest.\n\nThe Atlantic lies between the Americas and Europe and Africa. The Indian Ocean lies between Africa, Asia and Australia.",
  "Picture a world map: where is each continent and ocean?",
  `Which is the largest continent? || Asia || Africa|North America|Europe|Antarctica || Asia is the largest by area.
Which is the smallest continent? || Australia || Europe|Antarctica|South America|Africa || Australia is the smallest continent.
Which continent is covered almost completely by ice? || Antarctica || Asia|Europe|Australia|Africa || Antarctica is at the South Pole.
Which is the largest ocean? || Pacific || Atlantic|Indian|Arctic|Southern || The Pacific is the biggest and deepest.
How many continents are in the model most U.S. schools teach? || 7 || 5|6|9|12 || Seven continents.
Which continent is the United States on? || North America || South America|Europe|Asia|Australia || The U.S. is in North America.
Which is the smallest ocean? || Arctic || Pacific|Atlantic|Indian|Southern || The Arctic Ocean surrounds the North Pole.
Which ocean lies between the east coast of North America and western Europe? || Atlantic || Pacific|Indian|Arctic|Southern || The Atlantic separates the Americas from Europe and Africa.
Which ocean lies between Africa and Australia? || Indian || Pacific|Atlantic|Arctic|Southern || The Indian Ocean is south of Asia.
Which continent has the most people? || Asia || Africa|Europe|North America|South America || Asia has about six out of every ten people.
On which continent is most of the Amazon rainforest? || South America || Africa|Asia|Australia|Europe || The Amazon is mostly in Brazil.
On which continent is the Sahara, the largest hot desert? || Africa || Asia|Australia|South America|North America || The Sahara covers much of northern Africa.`));

add(F("nativeNations2", "Native nations of North America",
  "Before European colonisation, North America was home to many Native nations organised into diverse societies. Historians often group them by **culture region**: Northeast Woodlands, Southeast, Plains, Southwest, Great Basin, California, Plateau, Pacific Northwest and Arctic.\n\nThe **Haudenosaunee Confederacy** united several nations under the Great Law of Peace. **Cahokia**, near present-day St. Louis, was a large city with earthen mounds. The **Ancestral Puebloans** built cliff dwellings at Mesa Verde.\n\nIn the 1800s the U.S. government forced many nations from their homelands, including the Cherokee on the **Trail of Tears** and the Navajo on the **Long Walk**. Native nations survived and today govern themselves as sovereign nations within the United States.",
  "Think about the culture region and the time period.",
  `The forced removal of the Cherokee from their homelands in the 1830s is known as the... || Trail of Tears || Oregon Trail|Long Walk|Santa Fe Trail|Underground Railroad || Thousands died on the forced march west.
The Haudenosaunee Confederacy's founding agreement is known as the... || Great Law of Peace || Magna Carta|Mayflower Compact|Treaty of Paris|Bill of Rights || It set up a council of nations.
The Seminole people made their homes in what is now... || Florida || Alaska|Oregon|Montana|Maine || The Seminole live in Florida and Oklahoma today.
Salmon was a key food for nations of the... || Pacific Northwest || Southwest desert|Great Plains|Great Basin|Southeast || Rivers there have huge salmon runs.
Many Pacific Northwest nations held gift-giving ceremonies called... || potlatches || harvests|treaties|longhouses|councils || Potlatches marked important events and status.
Which five nations first formed the Haudenosaunee Confederacy? || Mohawk, Oneida, Onondaga, Cayuga and Seneca || Cherokee, Creek, Choctaw, Chickasaw and Seminole|Lakota, Dakota, Cheyenne, Crow and Pawnee|Hopi, Zuni, Navajo, Apache and Ute || The Tuscarora later joined as the sixth nation.
In 1864 the U.S. Army forced thousands of Navajo (Diné) people to march to Bosque Redondo. This is called the... || Long Walk || Trail of Tears|Great Migration|Gold Rush|Oregon Trail || The Navajo returned to part of their homeland in 1868.
The Ancestral Puebloans built cliff dwellings at a site now called... || Mesa Verde || Cahokia|Jamestown|Plymouth|Yellowstone || Mesa Verde is in Colorado.
A large Mississippian city with huge earthen mounds near present-day St. Louis was... || Cahokia || Mesa Verde|Tenochtitlan|Machu Picchu|Jamestown || Cahokia was largest around 1050-1150 CE.
A treaty between a Native nation and the U.S. government is... || a formal agreement between nations || a type of house|a hunting tool|a festival || Treaties recognised Native nations as sovereign.
The largest group of U.S. Marine code talkers in World War II spoke which language? || Navajo || Inuktitut|Hawaiian|Latin|Spanish || Their code was never broken.`));

add(F("explorers", "Explorers",
  "From about 1400 to 1600, European explorers sailed into unfamiliar waters, mostly searching for new **trade routes** to the spices and silks of Asia. Portugal sailed around Africa; Spain sailed west across the Atlantic.\n\nIn 1492 **Christopher Columbus**, sailing for Spain, reached the Caribbean. **Vasco da Gama** reached India by sea in 1498. **Ferdinand Magellan's** expedition completed the first trip around the world in 1522. France, England and the Netherlands later sent explorers such as **Cartier**, **Champlain** and **Hudson** to North America.\n\nExploration brought trade and new knowledge, but also conquest, disease and great suffering for Indigenous peoples.",
  "Remember which country each explorer sailed for and where they went.",
  `In 1492, Christopher Columbus sailed for which country? || Spain || England|France|Portugal|the Netherlands || Queen Isabella and King Ferdinand paid for the voyage.
Why did many European explorers sail in the 1400s and 1500s? || to find new trade routes to Asia's spices and silk || to build railroads|to fight in World War I|to study volcanoes || Sea routes avoided long land journeys.
Whose expedition was the first to sail all the way around the world, finishing in 1522? || Ferdinand Magellan's || Christopher Columbus's|Henry Hudson's|Jacques Cartier's|Vasco da Gama's || Magellan died on the way; Juan Sebastián Elcano finished the trip.
Vasco da Gama was the first European to sail from Europe around Africa to... || India || China|Brazil|Canada|Australia || He reached India in 1498.
Jacques Cartier explored the St. Lawrence River and claimed land for... || France || Spain|England|Portugal|Sweden || His voyages began in 1534.
Lewis and Clark set out in 1804 to explore land bought in the... || Louisiana Purchase || Gadsden Purchase|Alaska Purchase|Oregon Treaty|Treaty of Paris || The U.S. bought Louisiana from France in 1803.
Around the year 1000, Norse explorer Leif Erikson reached a place now in... || Canada || Mexico|Florida|Brazil|Cuba || Remains of a Norse site were found in Newfoundland.
Henry Hudson, sailing for the Dutch in 1609, explored a river in present-day... || New York || Florida|Texas|California|Virginia || The Hudson River is named for him.
Juan Ponce de León led the first known European expedition to... || Florida || Canada|Alaska|Peru|Oregon || He landed in 1513.
Samuel de Champlain founded which city in 1608? || Quebec || Boston|Jamestown|New Orleans|St. Augustine || Quebec became the centre of New France.
Zheng He led huge Chinese fleets in the early 1400s to... || Southeast Asia, India, Arabia and East Africa || the Americas|Antarctica|Australia only|northern Europe || His voyages took place between 1405 and 1433.
Spanish explorer Hernando de Soto was among the first Europeans to see the... || Mississippi River || Hudson River|Amazon River|St. Lawrence River|Columbia River || He reached it in 1541.`));

add(F("stateGov", "State and local government",
  "The United States has three **levels of government**: national (federal), state and local. Each state has its own **constitution** and three branches, just like the national government.\n\nA state's **governor** leads the executive branch. The **state legislature** makes state laws and usually has two houses. **State courts** decide cases about state laws. The legislature meets in the state **capitol** building in the capital city.\n\nCounties, cities and towns have local governments too, led by officials such as county commissioners, mayors and city councils.",
  "Match the job to the branch: governor (carries out), legislature (makes), courts (decide).",
  `In the US, who is the head of a state's executive branch? || the governor || the mayor|the President|the chief justice|a senator || Governors lead states.
In the US, what is the name of a state's lawmaking body? || the state legislature || the Supreme Court|the cabinet|the city council|the governor's office || State legislatures pass state laws.
Which part of state government decides cases about state laws? || state courts || the governor|the legislature|the city council|the post office || Courts interpret laws.
In the US, the building where a state legislature meets is the state... || capitol || museum|library|zoo|stadium || Each state capital has a capitol building.
How do people in a U.S. state choose their governor? || by voting in a state election || the President picks|Congress picks|the oldest person is chosen || Governors are elected.
A U.S. governor can reject a bill passed by the state legislature by using a... || veto || petition|budget|tax|parade || Governors, like presidents, can veto bills.
A state's highest law, which sets up its government, is its... || state constitution || U.S. Bill of Rights|state map|state motto|state budget || Every state has its own constitution.
Which official takes over in many U.S. states if the governor cannot serve? || the lieutenant governor || the mayor|the chief justice|the sheriff|the treasurer || The lieutenant governor is next in line.
In the US, which levels of government run most public schools and local roads? || local and state governments || the federal government only|other countries|the United Nations || Schools and local roads are mostly run locally.
Most U.S. state legislatures have two houses. Which state has only one? || Nebraska || Texas|Ohio|Florida|California || Nebraska has a one-house (unicameral) legislature.`));
