// Social studies (expansion) fact and sorting banks: Grades 6 to 12. Original text.
// F(): question || answer || wrong|wrong|wrong|wrong || why     C(): item || category || why
import { F, C } from "./bankfmt.js";

export const MORE_FACTS_B = {};
export const MORE_SORT_B = {};
const add = (b) => { (b.type === "fact" ? MORE_FACTS_B : MORE_SORT_B)[b.key] = b; };

/* ------------------------------------------------------------------ Grade 6 */
add(F("worldGeo", "Rivers, deserts and mountains of the world",
  "Physical features shape where people live. Early civilisations grew along rivers because rivers provide water, fertile soil and transport.\n\nThe **Nile** flows north through northeastern Africa into the Mediterranean Sea. The **Amazon** in South America carries more water than any other river. The **Yangtze** is the longest river in Asia.\n\nThe **Sahara** in North Africa is the largest hot desert. The **Himalayas** in Asia contain **Mount Everest**, the highest mountain above sea level. The **Andes** run along the west side of South America, and the **Alps** cross central Europe.",
  "Which continent is it on?",
  `Which river flows north through Egypt into the Mediterranean Sea? || the Nile || the Amazon|the Ganges|the Mississippi || Ancient Egypt grew along the Nile.
Which river carries the most water of any river in the world? || the Amazon || the Nile|the Thames|the Danube || The Amazon drains a huge rainforest basin.
The largest hot desert in the world is the... || Sahara || Gobi|Mojave|Atacama || The Sahara covers much of North Africa.
Mount Everest is part of which mountain range? || the Himalayas || the Andes|the Alps|the Urals || It lies on the Nepal-China border.
Which mountain range runs along the western edge of South America? || the Andes || the Rockies|the Himalayas|the Alps || The Andes are the longest continental range.
The longest river in Asia is the... || Yangtze || Nile|Rhine|Volga || It flows across China to the East China Sea.
The Alps are located in... || Europe || Africa|South America|Australia || They cross France, Switzerland, Italy, Austria and more.
Why did many early civilisations begin near rivers? || rivers gave water, fertile soil and transport || rivers kept all invaders away|rivers had no floods|people disliked deserts' colours || Farming needs water.
The Ural Mountains are often used as part of the boundary between... || Europe and Asia || Africa and Asia|North and South America|Australia and Asia || They run north to south through Russia.
The Gobi Desert is in... || Asia (Mongolia and China) || Africa|South America|Australia || The Gobi is a cold desert.
The Tigris and Euphrates rivers flow through present-day... || Iraq || Brazil|India|Egypt || Mesopotamia means 'land between the rivers'.
The Ganges River is sacred to many Hindus and flows through... || India and Bangladesh || China and Mongolia|Egypt and Sudan|Peru and Chile || It empties into the Bay of Bengal.`));

add(F("earlyHumans", "Early humans and the first farmers",
  "For most of human history, people were **hunter-gatherers**: they hunted animals and gathered wild plants, moving from place to place with the seasons.\n\nThe long period when people made tools mainly from stone is called the **Stone Age**. Early people learned to control **fire**, made clothing and created **cave paintings**, such as those at Lascaux in France.\n\nAbout 12,000 years ago, some people began farming and taming animals. This change, the **Neolithic Revolution** (or Agricultural Revolution), let people stay in one place, build permanent villages and produce **surplus** food. Surpluses allowed some people to specialise in jobs like pottery and weaving, which led to the first cities and civilisations.",
  "Before farming, or after farming?",
  `People who moved around hunting animals and collecting wild plants were... || hunter-gatherers || farmers|merchants|kings || They followed food sources.
The change from hunting and gathering to farming is called the... || Neolithic (Agricultural) Revolution || Industrial Revolution|French Revolution|Renaissance || It began about 12,000 years ago.
The period when people made tools mainly from stone is called the... || Stone Age || Iron Age|Space Age|Bronze Age || The earliest tools were chipped stone.
Taming animals so they can be raised by people is called... || domestication || irrigation|migration|civilisation || Dogs, sheep and goats were early examples.
Why did farming let people build permanent villages? || they no longer had to move to follow food || farming required travelling every day|villages were required by law|wild animals disappeared || Crops kept people in one place.
Extra food beyond what people need right away is a... || surplus || shortage|tax|tool || Surpluses supported larger populations.
Food surpluses allowed some people to... || specialise in jobs like pottery or weaving || stop eating|become hunter-gatherers again|avoid all work || Specialisation grew from surpluses.
Famous ancient cave paintings of animals can be seen at Lascaux in... || France || Japan|Mexico|Canada || They are many thousands of years old.
Scientists who study human remains and artifacts to learn about the past are... || archaeologists || astronomers|geologists only|economists || Archaeologists dig carefully at sites.
An object made by people long ago, such as a tool or a pot, is called a(n)... || artifact || fossil fuel|myth|epidemic || Artifacts are clues to the past.
Which early discovery let people cook food and stay warm? || controlling fire || electricity|the printing press|the steam engine || Fire was used long before farming.
Çatalhöyük, in present-day Turkey, is famous as one of the earliest large... || farming towns || pyramids|Roman forts|space observatories || It was home to thousands of people about 9,000 years ago.`));

add(F("govTypes", "Types of government",
  "Governments differ in **who holds power** and **how leaders are chosen**.\n\nIn a **monarchy**, a king or queen inherits power. An **absolute monarch** has nearly unlimited power; a **constitutional monarch** shares power with an elected parliament and laws limit the monarch. In a **dictatorship**, one person rules with total power, often taking it by force. In an **oligarchy**, a small group rules.\n\nIn a **democracy**, the people hold power. In a **direct democracy** (as in ancient Athens), citizens vote on laws themselves. In a **representative democracy** or **republic**, citizens elect officials to make laws for them, as in the United States.\n\nA **theocracy** is ruled by religious leaders or religious law.",
  "Who holds power, and how did they get it?",
  `A government in which a king or queen inherits power is a... || monarchy || democracy|republic|oligarchy || Power passes through a royal family.
A government in which the people hold power is a... || democracy || dictatorship|monarchy|theocracy || 'Demos' means people in Greek.
Rule by a small, powerful group is called... || oligarchy || democracy|monarchy|anarchy || 'Oligarchy' means rule by a few.
A country where citizens elect representatives to make laws is a... || representative democracy (republic) || direct democracy|absolute monarchy|dictatorship || The U.S. is a representative democracy.
In a direct democracy, citizens... || vote on laws themselves || elect a king|never vote|let one ruler decide || Ancient Athens practised direct democracy.
A ruler who takes total power, often by force, and is not limited by law is a... || dictator || governor|president with term limits|constitutional monarch || Dictators rule without checks.
A monarch whose power is limited by a constitution and a parliament is a... || constitutional monarch || absolute monarch|dictator|oligarch || The United Kingdom has a constitutional monarchy.
A government ruled by religious leaders or religious law is a... || theocracy || oligarchy|republic|democracy only || 'Theo' means god.
In an absolute monarchy, the ruler's power is... || nearly unlimited || shared with elected judges|decided by citizens each year|limited by a written constitution || Louis XIV of France is a classic example.
Which ancient city is known as the birthplace of democracy? || Athens || Sparta|Rome|Babylon || Athenian citizens voted in an assembly.
A system with no government at all is called... || anarchy || monarchy|republic|federation || Anarchy means without a ruler.
The idea that government gets its power from the consent of the people is called... || popular sovereignty || divine right|feudalism|mercantilism || It is a key idea of democracy.`));

add(C("econSystems3", "Traditional, command or market economy?",
  "Every society answers three basic questions: **what** to produce, **how** to produce it and **for whom**.\n\nIn a **traditional economy**, customs and habits answer these questions: people make what their parents made, often farming, herding or hunting. In a **command economy**, the **government** decides what is made, how much and at what price.\n\nIn a **market economy**, **buyers and sellers** decide through supply and demand, and businesses are privately owned. Most real countries have **mixed economies** that combine features.",
  "Who decides: custom, the government, or buyers and sellers?",
  ["traditional", "command", "market"], (c) => `Select every feature of a **${c}** economy.`,
  `children learn the same trade their parents practised || traditional || Custom decides jobs.
goods are shared according to long-standing customs || traditional || Traditions guide distribution.
families herd animals the way their ancestors did || traditional || Methods are passed down.
people hunt, fish and farm mainly to meet their own needs || traditional || Production is for the community.
a central planning agency sets production targets for factories || command || The government plans output.
the government sets the prices of bread and fuel || command || Prices are decided by officials.
the state owns most farms and factories || command || Public ownership is typical.
the government assigns workers to jobs || command || Officials allocate labour.
businesses compete for customers || market || Competition is central to markets.
prices rise and fall with supply and demand || market || Prices send signals.
private individuals own most businesses || market || Private property is key.
consumers decide what to buy, so companies make what sells || market || Consumer choice guides production.`));

/* ------------------------------------------------------------------ Grade 7 */
add(F("africaKingdoms", "Kingdoms of West Africa and beyond",
  "Powerful African kingdoms grew rich from trade. Camel caravans crossed the Sahara in the **trans-Saharan trade**, exchanging **gold** from West Africa for **salt** from the north.\n\nThe empire of **Ghana** (not the same place as the modern country) controlled this trade first. The **Mali Empire** followed; its ruler **Mansa Musa** made a famous pilgrimage to Mecca in 1324 with so much gold that he became legendary. **Timbuktu** became a great centre of trade and Islamic learning. Later, the **Songhai Empire** became the largest.\n\nIn East Africa, **Aksum** (in present-day Ethiopia and Eritrea) was a trading power that adopted Christianity early. In southern Africa, the stone city of **Great Zimbabwe** was a trading capital.",
  "Which kingdom, which trade good, which city?",
  `In the trans-Saharan trade, West African gold was often exchanged for... || salt || ice|silk only|rubber || Salt was precious for preserving food.
Which animal made long trade journeys across the Sahara possible? || the camel || the elephant|the horse|the llama || Camels can travel far without water.
Which Mali ruler made a famous, gold-rich pilgrimage to Mecca in 1324? || Mansa Musa || Sundiata Keita|Askia Muhammad|Shaka Zulu || His journey made Mali famous in Europe and the Middle East.
Which city in Mali became a famous centre of trade and Islamic learning? || Timbuktu || Cairo|Zanzibar|Carthage || Its libraries held many manuscripts.
Which West African empire became the largest, after Mali? || Songhai || Aksum|Kush|Benin City || Songhai was centred on the Niger River.
The founder of the Mali Empire, remembered in a famous epic, was... || Sundiata Keita || Mansa Musa|Hannibal|Menelik II || The Epic of Sundiata is still told by griots.
West African storytellers who keep history alive through oral tradition are... || griots || pharaohs|samurai|knights || Griots memorise long histories.
Aksum, an early Christian trading kingdom, was located in present-day... || Ethiopia and Eritrea || Morocco and Algeria|Nigeria|South Africa || Aksum minted its own coins.
The stone ruins of a great southern African trading city are called... || Great Zimbabwe || Timbuktu|Djenne|Kilwa || The country Zimbabwe is named after it.
Which river was central to the empires of Mali and Songhai? || the Niger || the Nile|the Congo|the Zambezi || Trade moved along the Niger.
The ancient empire of Ghana got rich mainly by... || taxing and controlling the gold and salt trade || selling oil|building railways|mining coal for factories || Ghana controlled caravan routes.
Swahili city-states such as Kilwa and Mombasa traded across the... || Indian Ocean || Pacific Ocean|Arctic Ocean|Caribbean Sea || Monsoon winds carried ships to Arabia and India.`));

add(F("medievalAsia", "China and Japan in the Middle Ages",
  "During the **Tang** (618-907) and **Song** (960-1279) dynasties, China was one of the world's most advanced societies. Chinese inventions included **woodblock printing**, **gunpowder** and the **magnetic compass**, and the Song used **paper money**.\n\nGoods such as **silk** moved west along the **Silk Road**, a network of trade routes linking China with Central Asia, the Middle East and Europe. In the 1200s, the **Mongols** under **Genghis Khan** built the largest land empire in history; his grandson **Kublai Khan** founded China's **Yuan dynasty**.\n\nIn Japan, a military ruler called the **shogun** held real power while the emperor was a symbolic figure. Warriors called **samurai** followed a code of honour called **bushido**. Many Japanese people practised both **Shinto** and **Buddhism**.",
  "China, Japan or the Mongols?",
  `Which three inventions came from medieval China? || gunpowder, the compass and woodblock printing || the telephone, steam engine and radio|the telescope, the piano and glasses|the airplane, the car and the light bulb || These spread west over time.
The network of trade routes linking China with the Middle East and Europe is the... || Silk Road || Appian Way|Oregon Trail|Grand Trunk Railway || Silk was a prized export.
Who founded the Mongol Empire? || Genghis Khan || Kublai Khan|Confucius|Marco Polo || He united the Mongol tribes in 1206.
Kublai Khan founded which Chinese dynasty? || Yuan || Tang|Ming|Han || The Yuan was a Mongol-led dynasty.
In feudal Japan, the military ruler who held real power was the... || shogun || emperor|pharaoh|sultan || The emperor was mostly symbolic.
Japanese warriors who served lords were called... || samurai || knights|vikings|janissaries || Samurai followed bushido.
The samurai code of honour is called... || bushido || chivalry|feudalism|Confucianism || It stressed loyalty and courage.
Which Chinese dynasty is known for using paper money? || Song || Qin|Zhou|Shang || The Song issued paper notes.
The Venetian traveller who described Kublai Khan's court was... || Marco Polo || Christopher Columbus|Ibn Battuta|Zheng He || His book made Europeans curious about Asia.
Shinto is a religion that began in... || Japan || India|Arabia|Italy || Shinto honours spirits called kami.
The Mongol Empire was the largest ___ empire in history. || contiguous land || island|underground|ocean-only || It stretched from Korea to Eastern Europe.
Who led huge Chinese treasure-ship voyages across the Indian Ocean in the early 1400s? || Zheng He || Genghis Khan|Vasco da Gama|Marco Polo || He sailed during the Ming dynasty.`));

add(F("byzantineIslam", "The Byzantine Empire and the Islamic world",
  "After the western Roman Empire fell in 476, the eastern half survived as the **Byzantine Empire**, with its capital at **Constantinople**. Emperor **Justinian** organised Roman law into the **Justinian Code** and built the great church **Hagia Sophia**. The Byzantine Empire lasted until the **Ottoman Turks** captured Constantinople in **1453**; the city is now **Istanbul**.\n\nIslam began in Arabia in the 600s with the prophet **Muhammad**. Muslim states grew quickly, and the **Abbasid** caliphs made **Baghdad** a centre of learning, where scholars at the **House of Wisdom** translated and built on Greek, Persian and Indian works.\n\nMuslim scholars advanced **algebra** (the word comes from Arabic), medicine and astronomy, and helped spread the **Hindu-Arabic numerals** we use today.",
  "Byzantine or Islamic world? Which city? Which ruler?",
  `What was the capital of the Byzantine Empire? || Constantinople || Rome|Athens|Baghdad || Emperor Constantine rebuilt the old city of Byzantium as his capital in 330.
Which emperor organised Roman law into a famous code? || Justinian || Charlemagne|Augustus|Nero || The Justinian Code influenced later European law.
The great domed church built in Constantinople under Justinian is... || Hagia Sophia || the Parthenon|Notre-Dame|the Dome of the Rock || It was finished in 537.
In what year did the Ottoman Turks capture Constantinople? || 1453 || 1066|1492|1215 || This ended the Byzantine Empire.
Constantinople is known today as... || Istanbul || Ankara|Athens|Cairo || It is in Turkey.
Islam began in the 600s in... || Arabia || Spain|India|Greece || Muhammad lived in Mecca and Medina.
The Abbasid capital that became a great centre of learning was... || Baghdad || Constantinople|Paris|Timbuktu || Baghdad was founded in 762.
The library and research centre in Baghdad where scholars translated ancient works was the... || House of Wisdom || Library of Congress|Forbidden City|Hall of Mirrors || Greek works were translated into Arabic.
The word "algebra" comes from which language? || Arabic || Latin|Greek|Chinese || It comes from a book by al-Khwarizmi.
The numerals 0-9 we use today are called... || Hindu-Arabic numerals || Roman numerals|Greek letters|Mayan glyphs || They began in India and spread through the Islamic world.
The Byzantine Empire was the continuation of the... || eastern Roman Empire || Persian Empire|Mongol Empire|Holy Roman Empire || Byzantines called themselves Romans.
The Christian church split into Roman Catholic and Eastern Orthodox branches in... || 1054 || 1776|476|1517 || This is called the Great Schism.`));

add(C("feudalEJ", "Feudal Europe or feudal Japan?",
  "**Feudalism** was a system in which land was exchanged for loyalty and military service. Both medieval Europe and Japan developed feudal systems, with interesting similarities.\n\nIn **Europe**, kings granted land to **lords**, who were protected by **knights** following the code of **chivalry**; **serfs** worked the lord's **manor**. In **Japan**, the **shogun** ruled through powerful landholders called **daimyo**, who were served by **samurai** following **bushido**; peasants farmed the land.\n\nIn both places, loyalty to one's lord was a central value.",
  "Europe (knights, lords, manors) or Japan (shogun, daimyo, samurai)?",
  ["Europe", "Japan"], (c) => `Select every term from feudal **${c}**.`,
  `knight || Europe || Knights were mounted warriors.
chivalry || Europe || The knights' code of conduct.
manor || Europe || A lord's estate worked by serfs.
serf || Europe || Peasants bound to the land.
jousting tournament || Europe || Knights showed their skill in jousts.
Roman Catholic Church as a major landowner || Europe || The Church held great power.
shogun || Japan || The top military ruler.
daimyo || Japan || Powerful landholding lords.
samurai || Japan || Warriors serving daimyo.
bushido || Japan || The samurai code.
katana sword || Japan || The samurai's curved sword.
ninja spy || Japan || Covert agents in feudal Japan.`));

/* ------------------------------------------------------------------ Grade 8 */
add(F("jacksonReform", "The age of Jackson and reform",
  "**Andrew Jackson**, elected in **1828**, was seen as a champion of the \"common man\" as voting rights expanded to more white men. He also signed the **Indian Removal Act** of **1830**. The forced removal of the **Cherokee** and other nations to lands west of the Mississippi became known as the **Trail of Tears**, during which thousands died.\n\nThe 1800s brought reform movements. **Abolitionists** such as **Frederick Douglass**, **Harriet Tubman** and **William Lloyd Garrison** worked to end slavery. The **Underground Railroad** was a secret network helping enslaved people escape to freedom.\n\nAt the **Seneca Falls Convention** of **1848**, **Elizabeth Cady Stanton** and others issued the **Declaration of Sentiments**, demanding equal rights for women, including the right to vote.",
  "Which person, which law, which movement?",
  `Which president signed the Indian Removal Act of 1830? || Andrew Jackson || Thomas Jefferson|Abraham Lincoln|George Washington || It forced Native nations westward.
The forced removal of the Cherokee to the West is known as the... || Trail of Tears || Oregon Trail|Long Walk of China|Lewis and Clark Trail || Thousands died on the journey.
A person who worked to end slavery was called an... || abolitionist || isolationist|loyalist|imperialist || Abolition means ending slavery.
Which formerly enslaved man became a famous speaker, writer and abolitionist? || Frederick Douglass || Andrew Jackson|Henry Clay|John C. Calhoun || His autobiography appeared in 1845.
The secret network that helped enslaved people escape to freedom was the... || Underground Railroad || Transcontinental Railroad|Pony Express|Erie Canal || Harriet Tubman was a famous 'conductor'.
Which woman escaped slavery and then guided many others to freedom? || Harriet Tubman || Susan B. Anthony|Clara Barton|Sacagawea || She later served the Union in the Civil War.
The 1848 meeting that launched the women's rights movement was held at... || Seneca Falls, New York || Philadelphia|Gettysburg|Boston Harbor || It produced the Declaration of Sentiments.
Who was a main organiser of the Seneca Falls Convention? || Elizabeth Cady Stanton || Dolley Madison|Pocahontas|Betsy Ross || She wrote much of the Declaration of Sentiments.
The Declaration of Sentiments demanded... || equal rights for women, including voting || independence from Britain|an end to all taxes|a new national bank || It was modelled on the Declaration of Independence.
Andrew Jackson was elected president in... || 1828 || 1776|1860|1800 || He served two terms.
Which abolitionist published the newspaper The Liberator? || William Lloyd Garrison || Frederick Douglass|Horace Mann|John Brown || It began in 1831.
Horace Mann is best known for reforming... || public education || prisons in England|the army|banking || He pushed for free public schools.`));

add(F("principles", "Principles of the Constitution",
  "The U.S. Constitution rests on several big ideas.\n\n**Popular sovereignty**: the people are the source of the government's power. **Limited government**: the government may only do what the Constitution allows, and everyone, including leaders, must follow the law (the **rule of law**).\n\n**Separation of powers** divides power among three branches: the **legislative** branch (Congress) makes laws, the **executive** branch (the President) carries them out, and the **judicial** branch (the courts) interprets them. **Checks and balances** let each branch limit the others. **Federalism** divides power between the national and state governments.\n\nTo win support for ratification, **Alexander Hamilton**, **James Madison** and **John Jay** wrote the **Federalist Papers**.",
  "Which principle does this describe?",
  `The idea that the people are the source of government power is... || popular sovereignty || federalism|judicial review|monarchy || 'We the People' expresses it.
Dividing power between national and state governments is called... || federalism || separation of powers|anarchy|isolationism || States keep many powers.
Dividing the national government into three branches is called... || separation of powers || federalism|popular sovereignty|nullification || Montesquieu inspired the idea.
The system that lets each branch limit the power of the others is... || checks and balances || popular sovereignty|federalism|filibuster || Example: the President can veto laws.
The idea that everyone, including leaders, must obey the law is the... || rule of law || divine right|spoils system|manifest destiny || No one is above the law.
Which branch makes the laws? || the legislative branch (Congress) || the executive branch|the judicial branch|the state branch || Congress has two houses.
Which branch carries out and enforces laws? || the executive branch || the legislative branch|the judicial branch|the press || The President leads it.
Which branch interprets laws? || the judicial branch || the executive branch|the legislative branch|the Cabinet || The Supreme Court heads it.
The essays written to persuade New York to ratify the Constitution are the... || Federalist Papers || Anti-Federalist Pamphlets|Common Sense|Bill of Rights || Hamilton, Madison and Jay wrote them.
People who opposed ratifying the Constitution without a bill of rights were called... || Anti-Federalists || Federalists|Loyalists|Whigs || They feared a strong central government.
The principle that government may only do what the Constitution allows is... || limited government || unlimited government|absolute monarchy|anarchy || It protects individual rights.
The compromise that created a Senate with equal representation and a House based on population was the... || Great Compromise || Missouri Compromise|Three-Fifths Compromise|Compromise of 1850 || Roger Sherman proposed it.`));

add(F("earlyEconomy", "The growing American economy, 1790s-1850s",
  "In the early 1800s, new inventions and transportation changed how Americans lived and worked, a shift often called the **Market Revolution**.\n\n**Eli Whitney's cotton gin** (1793) separated seeds from cotton quickly. It made cotton very profitable and, tragically, greatly expanded slavery in the South. Whitney also promoted **interchangeable parts**, identical pieces that can replace one another.\n\nNew England built **textile mills**; the mills at **Lowell, Massachusetts** employed many young women. The **Erie Canal** (completed in **1825**) connected the Great Lakes to the Hudson River and New York City. **Steamboats**, developed by **Robert Fulton** and others, carried goods upriver, and **railroads** spread rapidly from the 1830s. **Samuel Morse's telegraph** sent messages by electric code.",
  "Which invention or route, and what did it change?",
  `Who invented the cotton gin in 1793? || Eli Whitney || Robert Fulton|Samuel Morse|Thomas Edison || The gin removed seeds from cotton.
What was one tragic effect of the cotton gin? || slavery expanded as cotton became more profitable || slavery ended immediately|cotton stopped being grown|the North banned all factories || Planters demanded more enslaved labour.
Identical pieces that can replace one another in a machine are called... || interchangeable parts || assembly lines|patents|tariffs || They made repairs and mass production easier.
The Erie Canal connected the Great Lakes to... || the Hudson River and New York City || the Mississippi River and New Orleans|the Pacific Ocean|the Gulf of Mexico || It opened in 1825.
Which Massachusetts town became famous for textile mills staffed by young women? || Lowell || Salem|Plymouth|Concord || They were called the 'Lowell mill girls'.
Robert Fulton is known for developing successful... || steamboats || cotton gins|telegraphs|airplanes || His Clermont sailed the Hudson in 1807.
Who developed the telegraph and a code for sending messages? || Samuel Morse || Alexander Graham Bell|Eli Whitney|Cyrus McCormick || The first long line opened in 1844.
Cyrus McCormick's invention that helped farmers harvest grain faster was the mechanical... || reaper || steel plow|cotton gin|sewing machine || It replaced cutting by hand.
John Deere is known for making a better... || steel plow || steamboat|telegraph|canal lock || It cut through tough prairie soil.
The shift to buying and selling goods in a national market in the early 1800s is called the... || Market Revolution || French Revolution|Green Revolution|Glorious Revolution || Transport and industry linked regions.
Which region of the U.S. became the centre of early factories and textile mills? || the Northeast || the Southwest|the Pacific Northwest|the Deep South || Rivers powered the mills.
A tax on imported goods, often used to protect home industries, is a... || tariff || bounty|toll|dividend || Tariffs were hotly debated in the 1800s.`));

add(C("unionConfed", "Union or Confederacy?",
  "In 1860-1861, eleven Southern states **seceded** and formed the **Confederate States of America**, mainly to protect slavery. The states that stayed loyal were the **Union**.\n\nThe Union, led by President **Abraham Lincoln**, had more people, factories and railroads; its generals included **Ulysses S. Grant** and **William T. Sherman**. The Confederacy, led by President **Jefferson Davis** with its capital at **Richmond, Virginia**, had skilled generals like **Robert E. Lee** and **Stonewall Jackson**.\n\nThe Confederacy's economy relied on cotton and enslaved labour. The war ended in 1865 when Lee surrendered to Grant at **Appomattox Court House**.",
  "North (Union) or South (Confederacy)?",
  ["Union", "Confederacy"], (c) => `Select everything that belongs to the **${c}** side.`,
  `Abraham Lincoln || Union || He was President of the United States.
Ulysses S. Grant || Union || He became the top Union general.
William T. Sherman || Union || He led the march through Georgia.
more factories and railroads || Union || The North was more industrial.
the Emancipation Proclamation || Union || Lincoln issued it in 1863.
the larger population || Union || The North had far more people.
Jefferson Davis || Confederacy || He was President of the Confederacy.
Robert E. Lee || Confederacy || He commanded the Army of Northern Virginia.
Stonewall Jackson || Confederacy || A famous Confederate general.
capital at Richmond, Virginia || Confederacy || Richmond was the Confederate capital.
economy built on cotton and enslaved labour || Confederacy || The South depended on cotton exports.
firing on Fort Sumter in 1861 || Confederacy || Confederate forces began the war there.`));

/* ------------------------------------------------------------------ Grade 9 */
add(F("geoThemes", "The five themes of geography",
  "Geographers often organise their questions with **five themes**.\n\n**Location** answers \"Where is it?\" — either **absolute location** (exact latitude and longitude or an address) or **relative location** (where it is compared with other places). **Place** describes what a location is like: its physical features (landforms, climate) and human features (languages, buildings).\n\n**Region** groups areas that share a feature, like the Corn Belt or the Spanish-speaking world. **Movement** studies how people, goods and ideas travel. **Human-environment interaction** looks at how people depend on, adapt to and change their environment, such as building dams or wearing warm clothes in cold climates.",
  "Which question is being asked: where, what is it like, what is shared, what moves, or how do people and nature affect each other?",
  `"The city is at 40°N, 74°W." This describes... || absolute location || relative location|region|movement || Coordinates give exact location.
"The store is next to the post office, two blocks from the river." This describes... || relative location || absolute location|region|place's climate || It is described compared with other places.
Describing a place's climate, landforms and languages relates to the theme of... || place || movement|location|region || Place is about characteristics.
Grouping countries that share a language, like Latin America, uses the theme of... || region || location|movement|place only || Regions share a common feature.
The spread of a song around the world on the internet is an example of... || movement || region|absolute location|place || Ideas move too.
Farmers building terraces on hillsides is an example of... || human-environment interaction || movement|absolute location|region || People change the land.
Which is an example of people adapting to their environment? || wearing heavy coats in a cold climate || trading goods with another country|drawing a map grid|counting a population || Adapting means adjusting to conditions.
Trucks carrying oranges from Florida to New York show... || movement || place|absolute location|region || Goods move between places.
The "Corn Belt" in the U.S. Midwest is an example of a... || region || absolute location|movement|landform || It is defined by a shared crop.
Which tool is best for finding a place's absolute location? || latitude and longitude || a population pyramid|a climate graph|a timeline || Coordinates pinpoint locations.
Building a dam to make a reservoir is an example of people... || modifying the environment || adapting their clothing|migrating|forming a region || People change rivers with dams.
Immigrants moving to a new country relates to the theme of... || movement || place|absolute location|climate || Migration is movement of people.`));

add(F("industrialRev", "The Industrial Revolution",
  "The **Industrial Revolution** began in **Great Britain** in the late 1700s. Britain had coal and iron, colonies that supplied raw materials and markets, capital to invest and many workers who had left farms.\n\nMachines changed **textile** making first; work moved from homes to **factories**. **James Watt** greatly improved the **steam engine** in the 1760s-1770s, providing power for factories, **railroads** and **steamships**.\n\nFactories drew people to cities (**urbanization**). Conditions were often harsh: long hours, low pay, child labour and crowded, polluted neighbourhoods. Workers formed **labour unions** to demand better pay and conditions, and governments began passing factory laws. Thinkers like **Adam Smith** defended free markets, while **Karl Marx** criticised capitalism.",
  "Cause, invention or effect of industrialisation?",
  `In which country did the Industrial Revolution begin? || Great Britain || the United States|Japan|Russia || It started there in the late 1700s.
Which industry was the first to be transformed by machines? || textiles (cloth making) || computers|automobiles|aviation || Spinning and weaving machines came first.
Who greatly improved the steam engine in the 1760s and 1770s? || James Watt || Thomas Edison|Henry Ford|Isaac Newton || His engine was far more efficient.
The movement of people from the countryside to cities is called... || urbanization || colonization|globalization|deforestation || Factory jobs drew people to cities.
Organisations of workers that bargain for better pay and conditions are... || labour unions || monopolies|guilds of kings|cartels || Unions grew in the 1800s.
Which resource fuelled most early steam engines? || coal || uranium|solar power|natural gas from wells only || Britain had large coal deposits.
A common problem in early factories was... || long hours and child labour || too much vacation|very short workdays|too few workers wanting jobs || Reformers pushed for limits.
Who wrote The Wealth of Nations (1776), arguing for free markets? || Adam Smith || Karl Marx|John Locke|Charles Dickens || He described the 'invisible hand'.
Who wrote The Communist Manifesto with Friedrich Engels in 1848? || Karl Marx || Adam Smith|Vladimir Lenin|Thomas Malthus || They criticised capitalism.
The system in which machines and workers are brought together in one building is the... || factory system || domestic system|feudal system|manor system || Before, much work was done at home.
Which invention allowed fast land transport of goods and people in the 1800s? || the railroad || the airplane|the automobile|the canal boat pulled by horses only || Steam locomotives pulled trains.
An economic system based on private ownership and profit is called... || capitalism || feudalism|communism|mercantilism only || Industrialisation spread capitalism.`));

add(F("enlightenment", "The Enlightenment",
  "The **Enlightenment** (late 1600s-1700s) was a movement of thinkers who believed **reason** could improve society and government.\n\n**John Locke** argued that people have **natural rights** to life, liberty and property, and that governments that violate these rights can be replaced. **Thomas Hobbes** argued that without strong government, life would be chaotic, so people form a **social contract** with a powerful ruler. **Jean-Jacques Rousseau** wrote that government should follow the **general will** of the people.\n\n**Montesquieu** proposed the **separation of powers** into branches. **Voltaire** defended **freedom of speech** and religion. These ideas shaped the American and French Revolutions and modern democracy.",
  "Which thinker said it?",
  `Which thinker argued that people have natural rights to life, liberty and property? || John Locke || Thomas Hobbes|Niccolò Machiavelli|Louis XIV || Locke influenced the Declaration of Independence.
Who proposed separating government power into branches? || Montesquieu || Voltaire|Rousseau|Hobbes || He wrote The Spirit of the Laws.
Which thinker was famous for defending freedom of speech and religion? || Voltaire || Hobbes|Louis XIV|Calvin || He criticised intolerance.
Who argued people need a strong ruler because life without government would be chaotic? || Thomas Hobbes || John Locke|Voltaire|Montesquieu || He wrote Leviathan.
Rousseau wrote that government should follow the... || general will of the people || wishes of the richest citizens|orders of the king alone|rules of the Church only || He wrote The Social Contract.
The agreement in which people give up some freedom to a government in exchange for order is the... || social contract || Magna Carta|feudal oath|Treaty of Paris || Hobbes, Locke and Rousseau all used the idea.
Enlightenment thinkers believed the best tool for improving society was... || reason || tradition alone|superstition|royal decree || The era is also called the Age of Reason.
Which American document was strongly influenced by Locke's ideas? || the Declaration of Independence || the Mayflower Compact|the Emancipation Proclamation|the Monroe Doctrine || Jefferson echoed Locke's natural rights.
Montesquieu's ideas most influenced which feature of the U.S. Constitution? || separation of powers || the Electoral College only|the national anthem|the flag || Three branches check one another.
Mary Wollstonecraft argued in 1792 that women deserved... || equal education and rights || no schooling|the right to rule as queens only|fewer rights || She wrote A Vindication of the Rights of Woman.
Enlightenment ideas helped inspire which two revolutions of the late 1700s? || the American and French Revolutions || the Russian and Chinese Revolutions|the Neolithic and Industrial Revolutions|the Glorious and Mexican Revolutions || Both cited natural rights.
Which philosopher wrote Two Treatises of Government (1689)? || John Locke || Thomas Hobbes|Voltaire|Adam Smith || It defended the right to overthrow tyrants.`));

add(C("pushPull", "Push or pull factors?",
  "People **migrate** for many reasons. Geographers sort them into **push factors** (problems that make people want to **leave** a place) and **pull factors** (attractions that draw people **to** a new place).\n\nPush factors include war, persecution, drought, famine and lack of jobs. Pull factors include job opportunities, safety, freedom, good schools and family already living there.\n\nExample: a family may leave a region suffering a long drought (push) and move to a city where relatives can help them find work (pull).",
  "Does it make people leave, or attract them to come?",
  ["push", "pull"], (c) => `Select every **${c}** factor.`,
  `a war in the home country || push || Conflict drives people away.
religious persecution || push || People flee unfair treatment.
a long drought ruining crops || push || Natural disasters push people out.
few jobs and high unemployment || push || Lack of work pushes people to leave.
famine || push || Hunger forces migration.
an unsafe, high-crime neighbourhood || push || Danger makes people leave.
plentiful job openings || pull || Jobs attract migrants.
religious and political freedom || pull || Freedom draws people.
family members already living there || pull || Relatives make moving easier.
good schools and universities || pull || Education attracts families and students.
a pleasant climate || pull || Many retirees move to warm places.
cheap, fertile farmland || pull || Land drew settlers westward.`));

/* ------------------------------------------------------------------ Grade 10 */
add(F("intlOrgs", "Human rights and international organisations",
  "After World War II, countries created new organisations to keep peace and protect rights. The **United Nations (UN)** was founded in **1945**. Its **General Assembly** includes all member states, and its **Security Council** has five permanent members with veto power: the **United States, United Kingdom, France, Russia and China**.\n\nIn **1948**, the UN adopted the **Universal Declaration of Human Rights**, drafted by a committee chaired by **Eleanor Roosevelt**. It lists rights that belong to every person.\n\nOther organisations include **NATO** (1949), a military alliance; the **European Union**, an economic and political union; the **World Health Organization**; and the **International Court of Justice** in The Hague.",
  "Which organisation, which year, which purpose?",
  `In what year was the United Nations founded? || 1945 || 1919|1960|1989 || It replaced the League of Nations.
The 1948 document listing rights for all people is the... || Universal Declaration of Human Rights || Magna Carta|Treaty of Versailles|Geneva Bible || It was adopted by the UN General Assembly.
Who chaired the committee that drafted the Universal Declaration of Human Rights? || Eleanor Roosevelt || Winston Churchill|Nelson Mandela|Mahatma Gandhi || She was a former U.S. First Lady.
Which UN body has five permanent members with veto power? || the Security Council || the General Assembly|the World Bank|UNICEF || The five can block resolutions.
Which of these is a permanent member of the UN Security Council? || France || Germany|Japan|Brazil || The five are the U.S., U.K., France, Russia and China.
NATO, founded in 1949, is a... || military alliance || trade union of farmers|sports league|space agency || Members pledge mutual defence.
The UN agency focused on global public health is the... || World Health Organization || World Trade Organization|IMF|NATO || The WHO is based in Geneva.
The International Court of Justice sits in... || The Hague, Netherlands || New York|Paris|Geneva || It settles disputes between states.
The European Union's shared currency, used by many members, is the... || euro || dollar|pound|yen || It entered circulation in 2002.
The organisation that preceded the UN after World War I was the... || League of Nations || Warsaw Pact|Concert of Europe|Commonwealth || The U.S. never joined it.
UNICEF focuses on helping... || children || only soldiers|banks|airlines || It provides aid for children worldwide.
Where is the UN headquarters located? || New York City || Washington, D.C.|London|Moscow || The headquarters opened in the early 1950s.`));

add(F("ideologies", "Economic and political systems",
  "Modern societies answer economic questions in different ways.\n\nIn **capitalism**, individuals and businesses own property and the means of production, and markets set prices. In **socialism**, the community or government owns or controls major industries and aims to share wealth more equally; many countries mix socialist policies (such as public health care) with markets. In **communism**, as described by **Karl Marx**, property would be owned in common in a classless society; in practice, communist states like the Soviet Union used **central planning** under one-party rule.\n\nPolitical systems also differ: **liberal democracies** protect free elections and civil liberties, while **authoritarian** and **totalitarian** regimes concentrate power and limit freedoms; totalitarian states try to control nearly every part of life.\n\n**Fascism**, as in Mussolini's Italy, was an authoritarian, extreme nationalist movement.",
  "Who owns, who decides, and how much freedom is there?",
  `An economic system based on private ownership and markets is... || capitalism || communism|feudalism|socialism || Prices are set by supply and demand.
In theory, a classless society where property is owned in common is... || communism || capitalism|monarchy|feudalism || Marx described this goal.
Who wrote The Communist Manifesto with Friedrich Engels? || Karl Marx || Adam Smith|John Locke|Benito Mussolini || It was published in 1848.
A system in which government plans production instead of markets is... || central planning || laissez-faire|free trade|barter || The Soviet Union used five-year plans.
"Laissez-faire" means the government should... || leave the economy mostly alone || control all prices|own every business|ban trade || It is French for 'let do'.
A government that tries to control nearly every part of public and private life is... || totalitarian || federal|libertarian|parliamentary || Examples include Stalin's USSR.
Mussolini's movement in Italy, built on extreme nationalism and one-party rule, was... || fascism || anarchism|liberal democracy|socialism of Marx || Mussolini took power in 1922.
A system that mixes private markets with some government ownership or regulation is a... || mixed economy || command economy|traditional economy|pure market economy || Most countries today are mixed.
In socialism, major industries are often owned or controlled by... || the government or community || one king|foreign companies only|nobody at all || Socialism aims to reduce inequality.
A political system with free elections and protected civil liberties is a... || liberal democracy || totalitarian state|absolute monarchy|military junta || 'Liberal' here means protecting liberty.
Which country was the first communist state, formed after a 1917 revolution? || Russia (later the Soviet Union) || China|Cuba|Vietnam || The Bolsheviks took power in 1917.
Rule by a military group after seizing power is called a... || military junta || parliament|federation|commonwealth || Juntas often take power in coups.`));

add(F("histThinking", "Thinking like a historian",
  "Historians do more than memorise dates. They ask questions and weigh evidence.\n\n**Causation**: what caused an event? Most events have several causes — long-term causes that build over time and an immediate trigger. **Continuity and change**: what stayed the same and what changed? **Context**: what else was happening at the time that helps explain a source?\n\n**Sourcing** means asking who made a source, when, why and for whom. **Bias** is a one-sided point of view; every source has a perspective, so historians compare several sources (**corroboration**). They also avoid **presentism**, judging the past only by today's standards without trying to understand it.\n\nA **primary source** was created at the time by people involved; a **secondary source** interprets the past later.",
  "Which historical thinking skill is involved?",
  `Asking "Who wrote this, when, and why?" is called... || sourcing || corroboration|chronology|presentism || Sourcing comes first.
Checking whether several independent sources agree is called... || corroboration || bias|sourcing|propaganda || Agreement makes a claim stronger.
A one-sided point of view that favours one side is... || bias || context|evidence|chronology || All sources have a perspective.
Judging people of the past only by today's values is called... || presentism || objectivity|corroboration|causation || Historians try to understand past contexts.
The assassination of Archduke Franz Ferdinand was the ___ of World War I. || immediate cause (trigger) || only cause|long-term cause|result || Alliances and nationalism were long-term causes.
Studying what stayed the same and what changed over time is called... || continuity and change || sourcing|bias|propaganda || It helps us see long patterns.
A letter written by a soldier during a war is a... || primary source || secondary source|tertiary source|textbook summary || It was made at the time.
A history textbook written today about the Civil War is a... || secondary source || primary source|artifact|diary || It interprets the past.
Information designed to persuade people to support a cause, often by distorting facts, is... || propaganda || a census|an almanac|a chronology || Wartime posters often used propaganda.
Understanding what else was happening at the time a source was made is... || context || bias|corroboration|presentism || Context helps explain a source's meaning.
Putting events in the order they happened is called... || chronology || bias|causation|perspective || Timelines show chronology.
When historians say an event had "multiple causes", they mean... || several factors together led to it || it happened many times|nobody knows anything about it|it had no effects || Big events rarely have just one cause.`));

add(C("sectors", "Economic sectors",
  "Economists sort jobs into **sectors**.\n\nThe **primary sector** takes raw materials directly from nature: farming, fishing, forestry and mining. The **secondary sector** turns raw materials into finished goods: manufacturing, construction and food processing. The **tertiary sector** provides **services**: teaching, health care, retail, banking and tourism.\n\nAs countries develop, workers usually shift from the primary sector to the secondary and then to the tertiary sector. In rich countries today, most people work in services.",
  "Raw materials, making things, or services?",
  ["primary", "secondary", "tertiary"], (c) => `Select every job in the **${c}** sector.`,
  `wheat farming || primary || It takes crops from the land.
coal mining || primary || It extracts raw materials.
commercial fishing || primary || It harvests fish from nature.
logging timber || primary || It cuts trees for raw wood.
assembling cars in a factory || secondary || It manufactures goods.
building houses || secondary || Construction makes structures.
turning wheat into packaged bread || secondary || Food processing makes products.
making steel from iron ore || secondary || It transforms raw materials.
teaching school || tertiary || Teaching is a service.
working as a nurse || tertiary || Health care is a service.
selling clothes in a shop || tertiary || Retail is a service.
working as a bank teller || tertiary || Banking is a service.`));

/* ------------------------------------------------------------------ Grade 11 */
add(F("progressive", "The Gilded Age and Progressive Era",
  "The late 1800s, called the **Gilded Age**, saw huge industrial growth and great fortunes, such as **John D. Rockefeller's** Standard Oil and **Andrew Carnegie's** steel company, alongside poverty, child labour and political corruption.\n\nThe **Progressive Era** (about 1890s-1920) brought reforms. **Muckrakers** were journalists who exposed problems: **Upton Sinclair's** novel *The Jungle* (1906) revealed filthy meatpacking plants, leading to the **Meat Inspection Act** and the **Pure Food and Drug Act**. **Jacob Riis** photographed slum life, and **Ida Tarbell** investigated Standard Oil. **Jane Addams** founded **Hull House**, a settlement house in Chicago.\n\nPresident **Theodore Roosevelt** was a \"trust-buster\" and conservationist. Amendments of the era included the **16th** (federal income tax), **17th** (direct election of senators), **18th** (Prohibition) and **19th** (women's suffrage, 1920).",
  "Which reformer, which law, which amendment?",
  `Journalists who exposed corruption and social problems were called... || muckrakers || carpetbaggers|scalawags|robber barons || Theodore Roosevelt coined the name.
Upton Sinclair's 1906 novel exposing the meatpacking industry was... || The Jungle || The Grapes of Wrath|Uncle Tom's Cabin|How the Other Half Lives || It led to food safety laws.
Which law passed in 1906 after The Jungle? || the Meat Inspection Act || the Homestead Act|the Indian Removal Act|the Social Security Act || So did the Pure Food and Drug Act.
Who founded Hull House, a settlement house in Chicago? || Jane Addams || Susan B. Anthony|Ida B. Wells|Clara Barton || It served immigrant families.
Which president was known as a "trust-buster" and conservationist? || Theodore Roosevelt || Calvin Coolidge|Andrew Jackson|Herbert Hoover || He protected millions of acres of land.
Which amendment gave women the right to vote in 1920? || the 19th || the 15th|the 18th|the 21st || It followed decades of activism.
Which amendment created a federal income tax? || the 16th || the 13th|the 19th|the 22nd || It was ratified in 1913.
The 17th Amendment provided for... || direct election of U.S. senators by voters || Prohibition|the income tax|presidential term limits || Before, state legislatures chose senators.
Who photographed New York slums in How the Other Half Lives (1890)? || Jacob Riis || Upton Sinclair|Andrew Carnegie|Thomas Nast || His photos shocked readers.
Which journalist investigated John D. Rockefeller's Standard Oil? || Ida Tarbell || Jane Addams|Eleanor Roosevelt|Nellie Bly only || Her series ran in 1902-1904.
The 18th Amendment (1919) banned... || the making and sale of alcohol || child labour|immigration|the income tax || Prohibition was repealed by the 21st Amendment.
Which industrialist built a giant steel company and later gave much of his fortune to libraries? || Andrew Carnegie || John D. Rockefeller|J. P. Morgan|Cornelius Vanderbilt || He funded thousands of libraries.`));

add(F("rightsMovements", "Movements for equal rights",
  "Many groups have organised to win equal rights in the United States.\n\nThe **women's suffrage** movement, led by figures such as **Susan B. Anthony** and **Elizabeth Cady Stanton**, won the vote with the **19th Amendment** (1920). Later, the women's movement of the 1960s-1970s pushed for equal pay and opportunity; the **Equal Pay Act** passed in 1963.\n\nFarm workers led by **César Chávez** and **Dolores Huerta** formed the **United Farm Workers** and used boycotts and nonviolent protest. The **Americans with Disabilities Act (1990)** banned discrimination against people with disabilities. Native American activists sought sovereignty and treaty rights, and the **Indian Citizenship Act (1924)** made Native Americans born in the U.S. citizens.\n\nThe civil rights movement's **Civil Rights Act of 1964** banned discrimination based on race, colour, religion, sex or national origin.",
  "Which group, which leader, which law?",
  `Who co-founded the United Farm Workers with Dolores Huerta? || César Chávez || Martin Luther King Jr.|Thurgood Marshall|Malcolm X || They organised farm workers in California.
Which amendment guaranteed women the right to vote? || the 19th || the 14th|the 15th|the 26th || It was ratified in 1920.
Which suffrage leader was arrested for voting in 1872? || Susan B. Anthony || Harriet Tubman|Eleanor Roosevelt|Rosa Parks || The 19th Amendment was nicknamed after her.
The 1990 law banning discrimination against people with disabilities is the... || Americans with Disabilities Act || Civil Rights Act of 1866|Voting Rights Act|Equal Pay Act || It required accessible public places.
The Civil Rights Act of 1964 banned discrimination based on race, colour, religion, national origin and... || sex || height|hair colour|favourite sport || Title VII covers employment.
The Indian Citizenship Act of 1924 made Native Americans born in the U.S.... || citizens || leave their homelands|pay a special tax|join the army || Some states still limited their voting for years.
The Equal Pay Act of 1963 required... || equal pay for men and women doing equal work || a minimum wage for children|equal taxes for all states|free college || It amended the Fair Labor Standards Act.
The United Farm Workers' grape boycott was an example of... || nonviolent economic protest || armed rebellion|a military draft|a court ruling || Consumers refused to buy grapes.
Which slogan, meaning "Yes, it can be done", is linked to Dolores Huerta? || ¡Sí, se puede! || Remember the Alamo!|Fifty-four forty or fight!|Liberty, equality, fraternity! || It became a rallying cry.
Which amendment lowered the voting age to 18 in 1971? || the 26th || the 19th|the 24th|the 21st || Many argued that those old enough to be drafted should vote.
The 24th Amendment (1964) banned... || poll taxes in federal elections || all taxes|literacy for voters|women voting || Poll taxes had kept many poor and Black citizens from voting.
The Voting Rights Act of 1965 mainly targeted... || barriers like literacy tests that blocked Black voters || the right of women to vote|immigration quotas|income taxes || Federal examiners could register voters.`));

add(F("migrationUS", "Population movement in modern U.S. history",
  "Americans have moved within the country in large waves.\n\nDuring the **Great Migration** (about 1910-1970), roughly six million Black Americans left the rural South for cities in the North, Midwest and West, seeking jobs and escaping segregation and violence. In the 1930s, the **Dust Bowl** — severe drought and dust storms on the southern Great Plains — drove many farm families, often called \"Okies\", west to California.\n\nAfter World War II, many families moved to new **suburbs** like Levittown, helped by the GI Bill and new highways (the **Interstate Highway System** began in **1956**). Since the 1970s, population has shifted toward the **Sun Belt**, the warmer states of the South and Southwest. The **Immigration and Nationality Act of 1965** ended national-origin quotas and increased immigration from Asia and Latin America.",
  "Who moved, when, where and why?",
  `The movement of millions of Black Americans from the rural South to Northern and Western cities is called the... || Great Migration || Dust Bowl|Trail of Tears|Gold Rush || It lasted roughly from 1910 to 1970.
The Dust Bowl of the 1930s hit which region? || the southern Great Plains || New England|the Pacific Northwest|Florida || Drought and over-ploughing caused dust storms.
Many Dust Bowl migrants moved west to... || California || Maine|Alaska|New York City || John Steinbeck wrote about them.
After World War II, many families moved from cities to... || suburbs || rural farms in Europe|the Arctic|overseas colonies || New housing and highways encouraged suburban growth.
Levittown is a famous example of a postwar... || mass-produced suburb || factory town|ghost town|mining camp || Houses were built quickly and cheaply.
The warm states of the South and Southwest that gained population after the 1970s are called the... || Sun Belt || Rust Belt|Bible Belt|Corn Belt || Air conditioning and jobs drew people.
The older industrial region of the Midwest and Northeast that lost factory jobs is called the... || Rust Belt || Sun Belt|Cotton Belt|Black Belt || Steel and auto jobs declined.
Which 1956 law began the Interstate Highway System? || the Federal-Aid Highway Act || the Homestead Act|the GI Bill|the Interstate Commerce Act || President Eisenhower supported it.
The 1965 Immigration and Nationality Act ended... || national-origin quotas || all immigration|the Bracero Program only|the draft || Immigration from Asia and Latin America grew.
The GI Bill helped veterans after World War II by paying for... || college and home loans || new cars|vacations abroad|only medical bills || Millions of veterans used it.
One reason for the Great Migration was... || factory jobs in Northern cities and escaping Jim Crow laws || the Gold Rush in Alaska|a ban on farming in the South|free land in Europe || Pull factors and push factors combined.
John Steinbeck's novel about a Dust Bowl family's journey to California is... || The Grapes of Wrath || The Great Gatsby|The Jungle|To Kill a Mockingbird || It was published in 1939.`));

/* ------------------------------------------------------------------ Grade 12 */
add(F("civilLiberties", "Civil liberties and civil rights",
  "**Civil liberties** are freedoms protected **from** government interference, mostly listed in the Bill of Rights. **Civil rights** are guarantees of **equal treatment**, especially under the **14th Amendment's equal protection clause**.\n\nThe **First Amendment** protects freedom of religion, speech, press, assembly and petition. Its **establishment clause** bars an official state religion, and its **free exercise clause** protects practising one's faith. The **Fourth Amendment** bans unreasonable searches and seizures; the **Fifth** protects against self-incrimination and double jeopardy; the **Sixth** guarantees a speedy, public trial and a lawyer; the **Eighth** bans cruel and unusual punishment.\n\nRights have limits: for example, speech that directly incites imminent lawless action is not protected. Through **incorporation**, the Supreme Court has applied most of the Bill of Rights to the states via the 14th Amendment's **due process clause**.",
  "Which amendment or clause protects it?",
  `Which amendment to the U.S. Constitution protects against unreasonable searches and seizures? || the Fourth || the First|the Second|the Tenth || Police usually need a warrant.
The right to remain silent rather than testify against yourself comes from the... || Fifth Amendment || Third Amendment|Eighth Amendment|Tenth Amendment || It bans self-incrimination.
Which amendment guarantees the right to a speedy, public trial and a lawyer? || the Sixth || the Second|the Ninth|the Fourth || Gideon v. Wainwright applied the right to counsel to the states.
Which amendment bans cruel and unusual punishment? || the Eighth || the Fifth|the First|the Third || It also bars excessive bail.
The clause that prevents the government from setting up an official religion is the... || establishment clause || free exercise clause|elastic clause|commerce clause || It is part of the First Amendment.
The 14th Amendment clause requiring states to treat people equally under the law is the... || equal protection clause || establishment clause|necessary and proper clause|supremacy clause || Brown v. Board relied on it.
Being tried twice for the same crime is called... || double jeopardy || due process|habeas corpus|eminent domain || The Fifth Amendment forbids it.
Applying the Bill of Rights to the states through the 14th Amendment is called... || incorporation || nullification|secession|ratification || It happened case by case.
Freedoms protected from government interference, like free speech, are... || civil liberties || civil rights only|privileges of office|enumerated powers || Civil rights focus on equal treatment.
Which freedom is NOT listed in the First Amendment? || the right to bear arms || freedom of the press|freedom of assembly|the right to petition || That is the Second Amendment.
Which amendment says powers not given to the federal government are reserved to the states or the people? || the Tenth || the Ninth|the Fourth|the Seventh || It supports federalism.
A court order requiring that a jailed person be brought before a judge is a writ of... || habeas corpus || certiorari|mandamus|ex post facto || It protects against unlawful detention.`));

add(F("fedBanking", "Money, banking and the Federal Reserve",
  "**Money** serves as a **medium of exchange** (used to buy things), a **store of value** (keeps value over time) and a **unit of account** (measures prices). Today's dollar is **fiat money**: valuable because the government declares it legal tender and people trust it, not because it is backed by gold.\n\nBanks keep a fraction of deposits as **reserves** and lend the rest, which creates new money in the economy. The **Federal Reserve** (\"the Fed\"), created in **1913**, is the central bank of the U.S. Its **Board of Governors** and the **Federal Open Market Committee (FOMC)** conduct **monetary policy**.\n\nTo fight a recession, the Fed can lower its target interest rate and buy government bonds (**open market operations**), increasing the money supply. To fight inflation, it can raise rates and sell bonds. The **FDIC** insures bank deposits up to a limit so customers do not lose savings if a bank fails.",
  "What does money do, and what does the Fed do?",
  `The central bank of the United States is the... || Federal Reserve || U.S. Treasury Mint|Bank of America|World Bank || The Fed was created in 1913.
Money that has value because the government declares it legal tender is... || fiat money || commodity money|barter|gold coin only || The dollar is fiat money.
When money is used to buy goods and services, it acts as a... || medium of exchange || store of value only|unit of distance|tax || This is its most basic job.
Measuring the prices of different goods in dollars uses money as a... || unit of account || medium of exchange|store of value|reserve requirement || Prices are stated in a common unit.
To fight inflation, the Fed is most likely to... || raise interest rates || lower interest rates to zero|print more money|cut taxes || Higher rates slow borrowing and spending.
The Fed buying and selling government bonds is called... || open market operations || fiscal policy|tariff policy|deficit spending || It is the Fed's main everyday tool.
Which Fed committee sets the target for short-term interest rates? || the Federal Open Market Committee || the Senate Finance Committee|the Supreme Court|the Council of Economic Advisers || It meets about eight times a year.
The agency that insures bank deposits is the... || FDIC || FBI|SEC|IRS || It was created in 1933.
The portion of deposits a bank keeps rather than lends out is its... || reserves || dividends|profits|tariffs || Fractional reserve banking lends most deposits.
Changes in taxes and government spending by Congress and the President are... || fiscal policy || monetary policy|open market operations|reserve policy || Monetary policy is the Fed's job.
In what year was the Federal Reserve created? || 1913 || 1791|1933|1971 || The Federal Reserve Act set it up.
Keeping value over time so it can be spent later makes money a... || store of value || unit of account|medium of exchange|legal monopoly || Inflation weakens this role.`));

add(F("mediaPolls", "Public opinion, polls and the media",
  "**Public opinion** is what people think about issues and leaders. It is measured with **polls** (surveys).\n\nA good poll uses a **random sample**, in which every member of the population has an equal chance of being chosen, so the sample represents the whole. Polls report a **margin of error**: a result of 52% with a margin of ±3 points means the true value is likely between 49% and 55%. Larger samples give smaller margins of error. Leading or **loaded questions** and **self-selected** samples (like online \"click to vote\" polls) give misleading results.\n\nThe media influence politics through **agenda setting** (choosing which issues get attention) and **framing** (how a story is presented). Media literate citizens check sources, look for evidence and separate news reports from opinion pieces.",
  "Is this good polling and fair reporting, or a warning sign?",
  `A poll in which every person in the population has an equal chance of being chosen uses a... || random sample || self-selected sample|biased sample|push poll || Random samples represent the population.
A poll result of 48% with a margin of error of ±4 points means the true value is likely between... || 44% and 52% || 48% and 52%|40% and 56%|46% and 50% || 48 − 4 = 44 and 48 + 4 = 52.
In general, increasing a poll's sample size makes the margin of error... || smaller || larger|exactly zero|negative || More data means more precision.
An online "click to vote" poll where anyone can respond is a... || self-selected sample || random sample|stratified sample|census || It attracts people with strong opinions.
A question worded to push people toward a certain answer is a... || loaded (leading) question || neutral question|random question|control question || Wording can bias results.
When the media choose which issues get the most attention, it is called... || agenda setting || gerrymandering|filibustering|redistricting || It shapes what people think about.
Presenting a story in a way that shapes how people interpret it is called... || framing || polling|sampling|lobbying || Headlines and word choice frame stories.
A complete count of every member of a population, like the U.S. count every 10 years, is a... || census || poll|sample|straw vote || The U.S. Constitution requires a census every ten years.
A newspaper column giving the writer's personal view is an... || opinion piece (op-ed or column) || news report|press release from a court|census table || Opinion should be labelled separately from news.
A fake "poll" that spreads negative claims about a candidate while pretending to survey voters is a... || push poll || exit poll|tracking poll|benchmark poll || It is a persuasion tactic, not real research.
A survey of voters as they leave the polling place is an... || exit poll || push poll|straw poll|census || Exit polls help explain results.
Checking who published a claim, what evidence supports it and whether other reliable sources agree is part of... || media literacy || propaganda|gerrymandering|censorship || Media literacy protects against misinformation.`));

add(C("taxStructure", "Progressive, regressive or proportional tax?",
  "Economists describe taxes by how they affect people with **different incomes**.\n\nA **progressive** tax takes a **larger percentage** of income from people with higher incomes, like an income tax with rising brackets (such as the U.S. federal income tax). A **regressive** tax takes a **larger percentage** of income from people with lower incomes, even if everyone pays the same rate on purchases; sales taxes on everyday goods are a classic example, because lower-income families spend more of their income. A **proportional** (flat) tax takes the **same percentage** from everyone.\n\nExample: a \\$300 fee is 1% of a \\$30,000 income but only 0.3% of a \\$100,000 income, so a fixed fee is regressive.",
  "Does the share of income taken rise, fall, or stay the same as income rises?",
  ["progressive", "regressive", "proportional"], (c) => `Select every tax that is **${c}**.`,
  `an income tax with brackets of 10%, 20% and 35% || progressive || Higher incomes face higher rates.
a tax that charges 2% on incomes under \\$50,000 and 6% above || progressive || The rate rises with income.
an estate tax only on very large inheritances || progressive || It falls mainly on the wealthy.
a tax rate that climbs as profits climb || progressive || The share grows with income.
a sales tax on groceries || regressive || Lower-income families spend more of their income on groceries.
a fixed \\$200 fee charged to every adult || regressive || A fixed fee is a bigger share of a small income.
a gasoline tax per gallon || regressive || Fuel costs take a larger share of low incomes.
a tax on cigarettes per pack || regressive || It takes a larger share of low incomes.
a flat 10% tax on all income || proportional || Everyone pays the same share.
a single 5% rate on every dollar of income, with no exemptions || proportional || The share never changes.
a 7% tax on all wages, whatever the amount || proportional || One rate for everyone.
a flat 3% rate on every household's income || proportional || The percentage is constant.`));
