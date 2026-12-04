// Social studies fact banks: Grade 7 (world history to 1600). Original text.
import { F } from "./bankfmt.js";

export const FACTS_G7 = {};
const add = (b) => { FACTS_G7[b.key] = b; };

add(F("greece", "Ancient Greece",
  "Ancient Greece was not one country but many independent **city-states** (each called a *polis*), separated by mountains and sea. **Athens** developed an early form of **democracy**, in which adult male citizens voted directly on laws; women, enslaved people and foreigners could not vote. **Sparta** focused on military training.\n\nGreek city-states joined to defeat the **Persian Empire** at battles such as Marathon (490 BCE). Athens then had a Golden Age under **Pericles**, building the **Parthenon**. Philosophers **Socrates**, **Plato** and **Aristotle** shaped Western thought.\n\nIn the 300s BCE **Alexander the Great** of Macedonia built an empire stretching to Egypt and India, spreading Greek culture.",
  "Athens or Sparta? Philosopher, poet, or general?",
  `Which Greek city-state is known as the birthplace of democracy? || Athens || Sparta|Troy|Corinth|Rome || Athenian citizens voted in an assembly.
Which city-state was famous for its strong focus on military training? || Sparta || Athens|Delphi|Olympia|Alexandria || Spartan boys began training at age seven.
Ancient Greece was made up of independent cities with their own governments called... || city-states || provinces|empires|colonies|dynasties || Each polis had its own laws.
Which poet is traditionally credited with the Iliad and the Odyssey? || Homer || Sophocles|Plato|Herodotus|Virgil || These epics tell of the Trojan War and its aftermath.
Which philosopher was Plato's teacher and taught by asking questions? || Socrates || Aristotle|Homer|Pericles|Archimedes || This is called the Socratic method.
Which student of Plato later tutored Alexander the Great? || Aristotle || Socrates|Pythagoras|Homer|Herodotus || Aristotle wrote on science, politics and ethics.
The temple to Athena on the Acropolis in Athens is the... || Parthenon || Colosseum|Pantheon|Ziggurat of Ur|Hagia Sophia || It was finished in 432 BCE.
Which leader built an empire from Greece to Egypt and India in the 300s BCE? || Alexander the Great || Julius Caesar|Pericles|Hannibal|Darius I || Alexander died in 323 BCE.
In Athenian democracy, who could vote? || adult male citizens only || everyone, including enslaved people|only the king|women only|all residents || Most residents were excluded.
Greek city-states joined to fight which empire at battles such as Marathon (490 BCE)? || the Persian Empire || the Roman Empire|the Ottoman Empire|the Mongol Empire|the Byzantine Empire || The Persian Wars lasted from 499 to 449 BCE.
The first recorded Olympic Games, in 776 BCE, were held in honour of... || Zeus || Poseidon|Athena|Apollo|Hermes || The games took place at Olympia.
Who led Athens during its Golden Age in the 400s BCE? || Pericles || Alexander|Socrates|Homer|Leonidas || Pericles supported democracy and the arts.`));

add(F("rome", "Ancient Rome",
  "According to legend, **Rome** was founded in 753 BCE by **Romulus and Remus**. In 509 BCE the Romans set up a **republic**, with elected officials and a powerful **Senate**. Rome's first written laws, the **Twelve Tables**, were posted around 450 BCE. Rome defeated **Carthage** in the Punic Wars.\n\nAfter **Julius Caesar** was killed in 44 BCE, his heir Octavian became **Augustus**, the first emperor, in 27 BCE. Romans built roads, **aqueducts** and the **Colosseum**, and spoke **Latin**.\n\nEmperor **Constantine** legalised Christianity in 313 CE. The Western Empire fell in **476 CE**, but the Eastern (**Byzantine**) Empire lasted until 1453.",
  "Republic first, then empire. Watch the dates.",
  `The huge arena in Rome where gladiators fought is the... || Colosseum || Parthenon|Pantheon|Acropolis|Circus of Athens || It opened in 80 CE.
The language of ancient Rome was... || Latin || Arabic|Persian|Sanskrit|Gaelic || Spanish, French and Italian grew from Latin.
According to legend, Rome was founded by twin brothers named... || Romulus and Remus || Castor and Pollux|Julius and Augustus|Caesar and Pompey|Zeus and Apollo || The traditional date is 753 BCE.
Roman structures that carried water over long distances were... || aqueducts || ziggurats|pyramids|pagodas|obelisks || Aqueducts used gentle downhill slopes.
Who became the first Roman emperor in 27 BCE? || Augustus || Julius Caesar|Nero|Constantine|Romulus || Augustus was born Octavian.
The powerful council of wealthy, experienced leaders in the Roman Republic was the... || Senate || Parliament|Diet|Duma|House of Lords || The word senate comes from senex, "old man."
Mount Vesuvius erupted in 79 CE and buried which Roman city? || Pompeii || Rome|Carthage|Athens|Alexandria || Ash preserved the city.
Julius Caesar was killed in 44 BCE on a date known as the... || Ides of March || Kalends of January|Day of the Dead|Fourth of July|Midsummer || The Ides of March is March 15.
Which emperor made Christianity legal with the Edict of Milan in 313 CE? || Constantine || Augustus|Nero|Caligula|Hadrian || Constantine also founded Constantinople.
The Western Roman Empire is usually said to have fallen in... || 476 CE || 44 BCE|1453 CE|753 BCE|1066 CE || The last western emperor was removed in 476.
The Eastern Roman Empire, which lasted until 1453, is often called the... || Byzantine Empire || Ottoman Empire|Holy Roman Empire|Persian Empire|Mongol Empire || Its capital was Constantinople.
Rome's early written laws, displayed around 450 BCE, were the... || Twelve Tables || Code of Hammurabi|Magna Carta|Analects|Domesday Book || They were posted for all citizens to see.
Which city did Rome fight in the three Punic Wars? || Carthage || Athens|Sparta|Babylon|Troy || Carthage was in present-day Tunisia.`));

add(F("mesoamerica", "Maya, Aztec and Inca",
  "Great civilisations rose in the Americas long before Europeans arrived.\n\nThe **Maya** built city-states such as Tikal and Palenque in southern Mexico and Central America. They developed a glyph writing system, advanced calendars and the concept of **zero**.\n\nThe **Aztecs** built their capital **Tenochtitlan** (founded 1325) on an island in Lake Texcoco, with floating gardens called **chinampas**. Mexico City stands there today. The **Inca** ruled a huge empire along the **Andes** from **Cusco**, built roads and terraces, and kept records on knotted strings called **quipu**.\n\nSpanish conquistadors **Hernán Cortés** (Aztecs, 1521) and **Francisco Pizarro** (Inca, from 1532) conquered these empires, aided by allies and by diseases like smallpox.",
  "Maya = writing and calendars; Aztec = Tenochtitlan; Inca = Andes.",
  `The Inca Empire stretched along which mountain range? || Andes || Rockies|Himalayas|Alps|Appalachians || The Andes run down western South America.
The Aztec capital, built on an island in Lake Texcoco, was... || Tenochtitlan || Cusco|Chichén Itzá|Tikal|Machu Picchu || It was founded around 1325.
Today, Mexico City stands on the site of which ancient city? || Tenochtitlan || Tikal|Cusco|Palenque|Teotihuacan || The Spanish built over the Aztec capital.
The Inca capital city was... || Cusco || Tenochtitlan|Tikal|Teotihuacan|Chichén Itzá || Cusco is in present-day Peru.
Which civilisation had a glyph writing system, a famous calendar, and cities like Tikal and Palenque? || Maya || Inca|Aztec|Mississippian|Ancestral Puebloan || Maya cities flourished from about 250 to 900 CE.
The Inca kept records with knotted strings called... || quipu || codices|hieroglyphs|scrolls|tablets || Knots and colours recorded numbers.
Floating gardens the Aztecs built on lakes were called... || chinampas || terraces|quipus|pyramids|aqueducts || They produced several harvests a year.
The Inca grew crops on steep mountainsides using... || terraces || chinampas|oases|polders|rice paddies on plains || Terraces made flat steps for farming.
Which Spanish conquistador defeated the Aztec Empire in 1521? || Hernán Cortés || Francisco Pizarro|Christopher Columbus|Hernando de Soto|Ferdinand Magellan || Cortés had many Indigenous allies.
Which conquistador led the Spanish conquest of the Inca Empire beginning in 1532? || Francisco Pizarro || Hernán Cortés|Juan Ponce de León|Vasco da Gama|Amerigo Vespucci || Pizarro captured the Inca ruler Atahualpa.
The famous Inca site high in the Andes, brought to world attention in 1911, is... || Machu Picchu || Chichén Itzá|Teotihuacan|Tikal|Cahokia || It was built in the 1400s.
Besides warfare, what caused huge numbers of deaths among Indigenous peoples after Europeans arrived? || diseases such as smallpox || volcanoes|floods|earthquakes|meteors || Indigenous peoples had no immunity to these diseases.
The Maya were one of the first peoples to use a symbol for... || zero || the wheel|the printing press|iron tools|gunpowder || Zero was vital to their calendar maths.`));

add(F("medieval", "The medieval world",
  "The **Middle Ages** in Europe lasted roughly from the fall of Rome (476) to about 1500. Under **feudalism**, kings granted land to lords, lords granted land to **knights** for military service, and **serfs** worked the land. In 800 the Pope crowned **Charlemagne** emperor. In 1066 William of Normandy conquered England at **Hastings**, and in 1215 English barons forced King John to accept the **Magna Carta**.\n\nThe **Crusades** began in 1096. The **Black Death** killed about a third of Europe's people in the mid-1300s.\n\nElsewhere, the **Islamic Golden Age** made Baghdad a centre of learning; **Genghis Khan** founded the Mongol Empire in 1206; **Mansa Musa** of Mali made a famous pilgrimage in 1324; Japan had **samurai**; and the Ottomans captured **Constantinople** in 1453.",
  "Think about who held land and power, and which region the clue points to.",
  `In medieval Europe, the system in which lords gave land to knights in exchange for military service was... || feudalism || democracy|capitalism|socialism|federalism || Land was traded for loyalty and service.
Peasants who were bound to work a lord's land were called... || serfs || knights|nobles|clergy|merchants || Serfs could not leave without permission.
The plague that killed about a third of Europe's people in the mid-1300s was the... || Black Death || Spanish flu|Great Fire|Hundred Years' War|Great Famine || It reached Europe in 1347.
Which document, accepted by King John of England in 1215, limited the king's power? || Magna Carta || English Bill of Rights|Domesday Book|Twelve Tables|Declaration of the Rights of Man || It said the king was subject to the law.
In 1066, William of Normandy conquered England after the Battle of... || Hastings || Agincourt|Waterloo|Tours|Marathon || He became known as William the Conqueror.
Which leader united the Mongol tribes and founded the Mongol Empire in 1206? || Genghis Khan || Kublai Khan|Tamerlane|Attila|Saladin || It became the largest connected land empire in history.
In feudal Japan, warriors who served lords (daimyo) were... || samurai || knights|serfs|pharaohs|gladiators || Samurai followed a code of loyalty.
Which Frankish king was crowned emperor by the Pope in 800 CE? || Charlemagne || William the Conqueror|Clovis|Otto I|Justinian || He ruled much of western Europe.
The religious wars in which European Christians sought control of Jerusalem, beginning in 1096, are called the... || Crusades || Hundred Years' War|Wars of the Roses|Punic Wars|Thirty Years' War || There were several crusades over two centuries.
Which ruler of the Mali Empire became famous for his wealthy pilgrimage to Mecca in 1324? || Mansa Musa || Sundiata|Genghis Khan|Saladin|Charlemagne || He gave away so much gold that prices in Cairo dropped.
During the Islamic Golden Age, scholars in Baghdad's House of Wisdom... || translated and expanded knowledge in maths, science and medicine || invented the printing press|built the pyramids|reached the Americas|wrote the Magna Carta || Algebra gets its name from an Arabic book title.
The city of Constantinople fell to which empire in 1453? || the Ottoman Empire || the Mongol Empire|the Roman Empire|the Mali Empire|the Holy Roman Empire || It became Istanbul, the Ottoman capital.`));

add(F("renaissance", "Renaissance and Reformation",
  "The **Renaissance** (French for \"rebirth\") began in the city-states of **Italy** in the 1300s and spread across Europe. Thinkers called **humanists** studied ancient Greek and Roman writings and celebrated human abilities. Wealthy families like the **Medici** of Florence paid artists such as **Leonardo da Vinci** and **Michelangelo**.\n\nAround 1450 **Johannes Gutenberg** developed a printing press with movable type, so books and ideas spread quickly. In 1517 **Martin Luther** posted his 95 Theses, criticising Church practices and starting the **Protestant Reformation**. **Henry VIII** broke with the Pope and created the Church of England. The Catholic Church responded with the **Counter-Reformation**.\n\nScience changed too: in 1543 **Copernicus** argued that Earth moves around the Sun.",
  "Art, printing, religion or science?",
  `Who painted the Mona Lisa? || Leonardo da Vinci || Michelangelo|Raphael|Rembrandt|Vincent van Gogh || Leonardo was also an inventor and scientist.
The word Renaissance means... || rebirth || revolution|reform|retreat|reunion || It describes renewed interest in classical learning.
The Renaissance began in the 1300s in the city-states of... || Italy || England|Spain|Russia|Sweden || Florence was an early centre.
Who painted the ceiling of the Sistine Chapel? || Michelangelo || Leonardo da Vinci|Botticelli|Rembrandt|Titian || He finished it in 1512.
Johannes Gutenberg's printing press (around 1450) helped... || spread books and ideas much faster || end the Black Death|reach America|start the Crusades || Printed books became cheaper.
Who wrote plays such as Romeo and Juliet and Hamlet? || William Shakespeare || Geoffrey Chaucer|Dante Alighieri|Niccolò Machiavelli|Miguel de Cervantes || Shakespeare wrote in the late 1500s and early 1600s.
In 1517, Martin Luther posted his 95 Theses, beginning the... || Protestant Reformation || Renaissance|Crusades|Scientific Revolution|Enlightenment || Luther challenged the sale of indulgences.
Renaissance thinkers who studied classical writings and focused on human abilities were called... || humanists || Puritans|Vikings|samurai|Stoics || Humanism stressed education and individual achievement.
Which wealthy banking family supported artists in Florence? || the Medici || the Tudors|the Habsburgs|the Romanovs|the Bourbons || Lorenzo de' Medici was a famous patron.
Which English king broke with the Pope and founded the Church of England in the 1530s? || Henry VIII || Richard III|William the Conqueror|George III|John || The 1534 Act of Supremacy made him head of the church.
The Catholic Church's response to the Reformation, including the Council of Trent, is called the... || Counter-Reformation || Renaissance|Enlightenment|Crusades|Great Schism || The Council of Trent met from 1545 to 1563.
Which astronomer argued in 1543 that Earth moves around the Sun? || Nicolaus Copernicus || Ptolemy|Isaac Newton|Aristotle|Leonardo da Vinci || This is the heliocentric model.`));

add(F("ageExploration", "The Age of Exploration",
  "In the 1400s **Portugal**, encouraged by Prince Henry the Navigator, sent ships down the coast of Africa using new ships called **caravels** and tools like the magnetic **compass**. **Bartolomeu Dias** rounded the **Cape of Good Hope** in 1488, and **Vasco da Gama** reached India in 1498.\n\nSpain backed Columbus (1492). The 1494 **Treaty of Tordesillas** split newly claimed lands between Spain and Portugal. The **Columbian Exchange** moved crops, animals, people and diseases between hemispheres: potatoes and corn went east; horses, cattle and wheat went west.\n\nEuropean colonies relied on the forced labour of Indigenous peoples and of millions of enslaved Africans carried across the Atlantic on the brutal **Middle Passage**.",
  "Think about who sailed where, and what moved between the hemispheres.",
  `Which explorer reached India by sea in 1498? || Vasco da Gama || Christopher Columbus|Ferdinand Magellan|Henry Hudson|Jacques Cartier || He sailed around Africa.
Prince Henry the Navigator supported sea exploration for which country? || Portugal || Spain|England|France|the Netherlands || He funded voyages down the African coast.
The magnetic tool sailors used to find direction was the... || compass || telescope|hourglass|anchor|rudder || The compass needle points north.
Bartolomeu Dias was the first European to sail around the southern tip of Africa, the... || Cape of Good Hope || Cape Horn|Strait of Gibraltar|Horn of Africa|Cape Cod || He rounded it in 1488.
The 1494 Treaty of Tordesillas divided newly claimed lands between... || Spain and Portugal || England and France|Spain and England|France and the Netherlands || A line was drawn down the Atlantic.
The movement of plants, animals, people and diseases between the Americas and the rest of the world is called the... || Columbian Exchange || Silk Road|Industrial Revolution|Reconquista|Grand Tour || It is named after Columbus.
Which crops travelled from the Americas to the rest of the world in the Columbian Exchange? || potatoes, corn and tomatoes || wheat, rice and sugarcane|coffee, bananas and oranges|grapes, olives and barley || These crops changed diets worldwide.
Which animals did Europeans bring to the Americas? || horses, cattle and pigs || llamas and alpacas|turkeys and guinea pigs|bison and jaguars || Horses transformed life on the Plains.
The forced transport of enslaved Africans across the Atlantic to the Americas is known as the... || Middle Passage || Northwest Passage|Silk Road|Oregon Trail|Grand Tour || Millions suffered and many died on the voyage.
The ship design that helped Portuguese and Spanish sailors travel far was the... || caravel || longship|steamship|trireme|canoe || Its triangular (lateen) sails let it sail closer into the wind.
Amerigo Vespucci's name became the source of the word... || America || Atlantic|Caribbean|Florida|Brazil || A 1507 map labelled the new lands America.
Europeans searched for a Northwest Passage, a sea route around North America to... || Asia || Africa|Antarctica|South America|Europe || No practical route was found in that era.`));

add(F("religions2", "World religions: texts and places of worship",
  "Each major religion has sacred texts and places of worship. Learning these terms helps us talk about religions accurately and respectfully.\n\nThe **Torah** is the central text of Judaism, and Jews worship in a **synagogue**. The Christian **Bible** has the Old and New Testaments; Christians worship in **churches**. Muslims read the **Quran**, worship in a **mosque**, and follow the **Five Pillars**. Hindu scriptures include the **Vedas**. Sikhs honour the **Guru Granth Sahib** and worship in a **gurdwara**. Buddhists follow the **Four Noble Truths** and the **Eightfold Path**.\n\nSome cities hold special importance: Mecca for Muslims, Varanasi for Hindus, Amritsar's Golden Temple for Sikhs, and Jerusalem for Jews, Christians and Muslims.",
  "Match the text or building to its religion.",
  `What is the holy book of Islam? || the Quran || the Torah|the Bible|the Vedas|the Guru Granth Sahib || The Quran is written in Arabic.
A Muslim house of worship is a... || mosque || synagogue|gurdwara|cathedral|shrine || Mosques often have a minaret.
A Jewish house of worship is a... || synagogue || mosque|church|gurdwara|pagoda || Synagogues hold Torah scrolls.
The Torah is the most sacred text of... || Judaism || Islam|Hinduism|Buddhism|Sikhism || It contains the five books of Moses.
The Christian Bible includes the Old Testament and the... || New Testament || Quran|Vedas|Analects|Tripitaka || The New Testament tells of Jesus and early Christians.
What is the central holy text of Sikhism? || the Guru Granth Sahib || the Quran|the Torah|the Vedas|the Analects || Sikhs treat it as a living guru.
A Sikh house of worship is a... || gurdwara || mosque|synagogue|cathedral|pagoda || Gurdwaras serve free meals (langar) to all visitors.
The Vedas are ancient sacred texts of... || Hinduism || Islam|Christianity|Judaism|Shinto || They were composed in Sanskrit.
The Four Noble Truths and the Eightfold Path are teachings of... || Buddhism || Islam|Judaism|Christianity|Sikhism || They describe suffering and a path beyond it.
The Five Pillars are core practices of... || Islam || Buddhism|Hinduism|Judaism|Christianity || They include prayer, charity and fasting.
Mecca, the city Muslims face when they pray, is in... || Saudi Arabia || Israel|Egypt|India|Turkey || The Kaaba is in Mecca.
The Golden Temple (Harmandir Sahib) in Amritsar, India, is the holiest site of... || Sikhism || Hinduism|Islam|Buddhism|Jainism || Its upper floors are covered in gold.
Varanasi, on the Ganges River, is one of the holiest cities in... || Hinduism || Islam|Christianity|Sikhism|Shinto || Pilgrims bathe in the Ganges there.
The Analects record the sayings of... || Confucius || the Buddha|Laozi|Muhammad|Moses || They were compiled by his followers.`));
