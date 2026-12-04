// Know-It-Owl question bank. Original questions written for FreeGames.
// Each raw line: question | correct answer | wrong | wrong | wrong
// Exported as { q, a: [4 options], c: index of the correct option, cat }.
// The correct option's position is rotated through the bank (the game also
// shuffles options at runtime). Pure module (no DOM).
export const CATEGORIES = ["Nature", "Science", "Geography", "History", "Food", "Sport & Games", "Language", "Space & Tech"];

const RAW = {
  Nature: `
What do caterpillars grow up to become?|Butterflies or moths|Bees|Spiders|Snails
How many legs does a spider have?|8|6|10|12
How many legs does an insect have?|6|8|4|10
What is a baby frog called?|Tadpole|Kit|Cub|Fawn
Which gas do plants take from the air to make food?|Carbon dioxide|Oxygen|Helium|Neon
What is the largest animal that has ever lived?|Blue whale|African elephant|Tyrannosaurus|Giraffe
What sweet food do bees make?|Honey|Silk|Pearls|Amber
Which flightless bird lives in Antarctica?|Penguin|Ostrich|Puffin|Albatross
What is a group of wolves called?|Pack|Herd|Flock|School
What is a baby kangaroo called?|Joey|Calf|Pup|Chick
Which part of a plant takes in water from the soil?|Roots|Petals|Leaves|Seeds
What is the tallest animal in the world?|Giraffe|Elephant|Camel|Moose
What do fish use to breathe underwater?|Gills|Lungs|Fins|Scales
Which is the fastest animal on land?|Cheetah|Lion|Horse|Greyhound
What do giant pandas mostly eat?|Bamboo|Fish|Berries|Grass
A butterfly tastes things with its...?|Feet|Wings|Antennae|Eyes
What colour is a polar bear's skin?|Black|White|Pink|Yellow
Which tree grows acorns?|Oak|Pine|Maple|Birch
Which of these mammals can truly fly?|Bat|Flying squirrel|Sugar glider|Flying lemur
How many hearts does an octopus have?|3|1|2|4
What do we call animals that eat only plants?|Herbivores|Carnivores|Omnivores|Scavengers
Which bird can turn its head about 270 degrees?|Owl|Parrot|Eagle|Robin
What is a female deer called?|Doe|Mare|Ewe|Sow
What are baby swans called?|Cygnets|Goslings|Ducklings|Kits
What is the largest of the big cats?|Tiger|Lion|Jaguar|Leopard
How many arms does a common starfish have?|5|4|6|8
Which animal sleeps hanging upside down?|Bat|Owl|Hedgehog|Squirrel
Which reptile can change colour to blend in?|Chameleon|Crocodile|Tortoise|Python
What is the hard covering on a turtle's back called?|Shell|Hide|Husk|Crust
Which big yellow flower turns to face the sun?|Sunflower|Rose|Tulip|Daisy
Which animal is famous for building dams in rivers?|Beaver|Otter|Badger|Mole
What is a young cow called?|Calf|Foal|Lamb|Kid
`,
  Science: `
What is H2O better known as?|Water|Salt|Air|Sugar
What force pulls things down toward the Earth?|Gravity|Magnetism|Friction|Wind
At what temperature does water freeze?|0 °C|10 °C|32 °C|-10 °C
At what temperature does water boil at sea level?|100 °C|90 °C|50 °C|212 °C
Which gas do people need to breathe to stay alive?|Oxygen|Carbon dioxide|Helium|Neon
What is the hardest natural material?|Diamond|Gold|Iron|Granite
How many bones are in an adult human body?|206|150|312|98
Which organ pumps blood around the body?|Heart|Lungs|Liver|Brain
What is the chemical symbol for gold?|Au|Ag|Gd|Go
What is the chemical symbol for oxygen?|O|Ox|G|Oy
Ice is water in which state?|Solid|Liquid|Gas|Plasma
Which colour of visible light has the longest wavelength?|Red|Blue|Green|Violet
What is a material that lets electricity flow easily called?|Conductor|Insulator|Magnet|Battery
Which metal is a liquid at room temperature?|Mercury|Iron|Silver|Copper
What is the largest organ of the human body?|Skin|Liver|Heart|Brain
Which part of a cell holds most of its DNA?|Nucleus|Cell wall|Vacuole|Cytoplasm
Sound travels fastest through which of these?|Steel|Air|Water|Empty space
What does a thermometer measure?|Temperature|Weight|Pressure|Speed
What is the main gas in the air we breathe?|Nitrogen|Oxygen|Carbon dioxide|Argon
What tiny building blocks make up all matter?|Atoms|Cells|Pixels|Grains
What is a scientist who studies rocks called?|Geologist|Biologist|Astronomer|Chemist
What happens to most solids when they are heated?|They expand|They shrink|They get heavier|They lose colour
Sunlight helps your body make which vitamin?|Vitamin D|Vitamin C|Vitamin A|Vitamin K
Which particle in an atom has a negative charge?|Electron|Proton|Neutron|Photon
What are the two ends of a magnet called?|Poles|Tips|Edges|Points
Which organs help you breathe?|Lungs|Kidneys|Stomach|Liver
What is frozen carbon dioxide commonly called?|Dry ice|Snow|Frost|Glass ice
How many teeth does an adult human usually have?|32|28|24|36
Which blood cells fight germs and infection?|White blood cells|Red blood cells|Platelets|Plasma
Which of these travels the fastest?|Light|Sound|A jet plane|A cheetah
What do we call a liquid turning into a gas?|Evaporation|Condensation|Freezing|Melting
What is the pH of pure water?|7|0|14|1
Which simple machine is really just a ramp?|Inclined plane|Lever|Pulley|Wheel and axle
`,
  Geography: `
What is the largest ocean on Earth?|Pacific|Atlantic|Indian|Arctic
Which is the largest continent?|Asia|Africa|Europe|North America
What is the longest river in Africa?|Nile|Congo|Niger|Zambezi
What is the capital of France?|Paris|Lyon|Marseille|Nice
What is the capital of Japan?|Tokyo|Kyoto|Osaka|Seoul
Which mountain is the tallest above sea level?|Mount Everest|K2|Kilimanjaro|Mont Blanc
What is the largest hot desert in the world?|Sahara|Gobi|Kalahari|Mojave
How many continents are there?|7|5|6|8
What is the capital of Australia?|Canberra|Sydney|Melbourne|Perth
What is the capital of Canada?|Ottawa|Toronto|Vancouver|Montreal
Which country is shaped like a boot?|Italy|Spain|Greece|Portugal
Which is the largest country by area?|Russia|Canada|China|United States
Which river flows through London?|Thames|Seine|Danube|Rhine
The Great Barrier Reef lies off the coast of...?|Australia|Brazil|Mexico|India
On which continent is the Sahara?|Africa|Asia|Australia|South America
What is the capital of Egypt?|Cairo|Alexandria|Luxor|Giza
In which country is the city of Rio de Janeiro?|Brazil|Argentina|Portugal|Mexico
Which is the smallest continent?|Australia|Europe|Antarctica|South America
The Andes mountains are on which continent?|South America|Asia|Africa|Europe
What is the capital of Italy?|Rome|Milan|Venice|Naples
Which ocean lies between Europe and North America?|Atlantic|Pacific|Indian|Arctic
In which country is the city of Mumbai?|India|Pakistan|Nepal|Sri Lanka
What is the capital of Spain?|Madrid|Barcelona|Seville|Lisbon
Which is the coldest continent?|Antarctica|Asia|Europe|North America
What is the capital of Germany?|Berlin|Munich|Hamburg|Vienna
Which country is famous for its deep coastal fjords?|Norway|Egypt|Kenya|Brazil
Which imaginary line splits Earth into north and south halves?|Equator|Prime meridian|Tropic of Cancer|Date line
Which US state is a chain of islands in the Pacific?|Hawaii|Alaska|Florida|California
What is the capital of Kenya?|Nairobi|Mombasa|Lagos|Addis Ababa
In which country is Mount Kilimanjaro?|Tanzania|Kenya|Uganda|Ethiopia
Which sea is so salty that people float in it easily?|Dead Sea|Red Sea|Black Sea|North Sea
What is the capital of China?|Beijing|Shanghai|Hong Kong|Shenzhen
What is the capital of Mexico?|Mexico City|Cancún|Guadalajara|Tijuana
`,
  History: `
Who was the first person to walk on the Moon?|Neil Armstrong|Buzz Aldrin|Yuri Gagarin|John Glenn
In which country are the ancient pyramids of Giza?|Egypt|Mexico|Greece|Peru
Which ancient city is home to the Colosseum?|Rome|Athens|Cairo|Carthage
Who painted the Mona Lisa?|Leonardo da Vinci|Michelangelo|Vincent van Gogh|Pablo Picasso
The Wright brothers built the first successful...?|Powered airplane|Telephone|Motor car|Light bulb
Who was the first President of the United States?|George Washington|Abraham Lincoln|Thomas Jefferson|John Adams
In which year did World War II end?|1945|1918|1939|1950
Which ship sank on its first voyage in 1912?|Titanic|Mayflower|Lusitania|Beagle
The ancient Olympic Games began in which country?|Greece|Italy|Egypt|China
Who brought the movable-type printing press to Europe?|Johannes Gutenberg|Isaac Newton|Galileo Galilei|William Shakespeare
Which famous wall stretches across northern China?|The Great Wall|Hadrian's Wall|The Berlin Wall|The Western Wall
In which year did people first land on the Moon?|1969|1959|1975|1981
Which civilisation built Machu Picchu?|Inca|Aztec|Maya|Olmec
What was the name of the ship Charles Darwin sailed on?|Beagle|Endeavour|Victory|Bounty
Who was the first woman to win a Nobel Prize?|Marie Curie|Ada Lovelace|Florence Nightingale|Rosalind Franklin
Which wall came down in 1989?|The Berlin Wall|The Great Wall|Hadrian's Wall|The Wall of Troy
Ancient Egyptians wrote with picture symbols called...?|Hieroglyphs|Runes|Emojis|Cuneiform
Who was the first person to travel into space?|Yuri Gagarin|Neil Armstrong|Alan Shepard|Valentina Tereshkova
Whose 1492 voyage reached the Americas?|Christopher Columbus|Ferdinand Magellan|Vasco da Gama|James Cook
Julius Caesar was a leader of ancient...?|Rome|Greece|Egypt|Persia
What were knights' metal suits called?|Armour|Robes|Togas|Kimonos
Which queen ruled Britain for over 63 years in the 1800s?|Victoria|Elizabeth I|Anne|Mary I
Who discovered penicillin in 1928?|Alexander Fleming|Louis Pasteur|Marie Curie|Edward Jenner
Who explained evolution by natural selection?|Charles Darwin|Isaac Newton|Albert Einstein|Gregor Mendel
The Statue of Liberty was a gift from which country?|France|Britain|Spain|Italy
Which ancient wonder stood in Alexandria?|The Lighthouse|The Hanging Gardens|The Colossus|The Temple of Artemis
Who was granted the first patent for the telephone in 1876?|Alexander Graham Bell|Thomas Edison|Nikola Tesla|Samuel Morse
Thomas Edison is famous for a practical version of the...?|Light bulb|Telephone|Airplane|Steam engine
The Vikings came from which region?|Scandinavia|Spain|North Africa|Arabia
Who developed the theory of relativity?|Albert Einstein|Isaac Newton|Stephen Hawking|Niels Bohr
Which young Egyptian king's tomb was found in 1922?|Tutankhamun|Ramesses II|Cleopatra|Khufu
In which century did World War I begin?|20th|19th|18th|21st
In which country did the Renaissance begin?|Italy|France|England|Germany
`,
  Food: `
Which fruit is dried to make raisins?|Grapes|Plums|Figs|Dates
Guacamole is made mainly from which fruit?|Avocado|Banana|Mango|Kiwi
What is the main ingredient in hummus?|Chickpeas|Lentils|Peas|Rice
Which country is famous for sushi?|Japan|Thailand|Italy|Mexico
Which nut is used to make marzipan?|Almond|Peanut|Walnut|Cashew
Which vegetable can make your eyes water when you cut it?|Onion|Carrot|Potato|Celery
What is tofu made from?|Soybeans|Rice|Wheat|Milk
Pizza first became famous in which country?|Italy|France|United States|Greece
Popcorn is made from which grain?|Corn|Wheat|Rice|Oats
Which fruit wears its seeds on the outside?|Strawberry|Raspberry|Cherry|Apple
What is the main ingredient of an omelette?|Eggs|Flour|Cheese|Potatoes
Which spice is the most expensive by weight?|Saffron|Pepper|Cinnamon|Nutmeg
What kind of food is cheddar?|Cheese|Bread|Sausage|Pasta
Which drink is made from roasted beans?|Coffee|Tea|Lemonade|Milk
Chocolate is made from the seeds of which plant?|Cacao|Coconut|Vanilla|Coffee
What is the yellow part of an egg called?|Yolk|White|Shell|Albumen
What colour is the inside of a ripe watermelon usually?|Red|Green|Orange|White
Pasta is usually made mostly from...?|Wheat|Rice|Corn|Potato
Which orange vegetable grows underground?|Carrot|Pumpkin|Pepper|Corn
Paella is a famous rice dish from which country?|Spain|Italy|India|Brazil
What is the main green herb in classic pesto?|Basil|Spinach|Mint|Parsley
Which fruit is the main ingredient in ketchup?|Tomato|Strawberry|Red pepper|Cherry
Butter is made by churning...?|Cream|Water|Juice|Flour
Which grain is a staple food for over half the world's people?|Rice|Wheat|Barley|Rye
Which country is famous for maple syrup?|Canada|Brazil|India|Egypt
Which small citrus fruit is green and sour?|Lime|Orange|Grapefruit|Tangerine
Kimchi is a spicy fermented dish from which country?|Korea|Japan|Vietnam|Turkey
What fills the inside of a pomegranate?|Juicy seeds|One big pit|Creamy pulp|Air
Which of these "nuts" is really a legume?|Peanut|Almond|Walnut|Pecan
Croissants are most linked with which country?|France|Germany|Spain|Japan
What makes bread dough rise and fill with bubbles?|Yeast|Salt|Sugar|Butter
Which fruit grows in bunches and turns yellow when ripe?|Banana|Lemon|Mango|Pineapple
Which vegetable looks like a tiny tree?|Broccoli|Cabbage|Lettuce|Leek
`,
  "Sport & Games": `
How many players does a soccer team have on the field?|11|9|10|12
In which sport do you hit a shuttlecock?|Badminton|Tennis|Squash|Golf
How many rings are on the Olympic flag?|5|4|6|7
Which chess piece can only move diagonally?|Bishop|Rook|Knight|King
How many squares are on a chessboard?|64|81|48|100
How many points is a basketball shot from beyond the arc?|3|2|4|1
Which sport is played at Wimbledon?|Tennis|Cricket|Golf|Rugby
How many faces does a standard die have?|6|4|8|12
In golf, what is one stroke under par called?|Birdie|Eagle|Bogey|Albatross
Which chess piece moves in an L shape?|Knight|Bishop|Queen|Pawn
How many players does a basketball team have on court?|5|6|7|4
Which country hosted the first modern Olympics in 1896?|Greece|France|Britain|United States
In tennis, what is a score of zero called?|Love|Nil|Duck|Blank
About how long is a marathon?|42 km|26 km|10 km|50 km
In which sport would you see a slam dunk?|Basketball|Volleyball|Tennis|Baseball
What colour is the centre of an archery target?|Gold|Red|Blue|Black
In cricket, how many balls are in a standard over?|6|5|8|10
Which sport is played with a puck?|Ice hockey|Curling|Lacrosse|Polo
How many dots are there in total on a six-sided die?|21|18|24|36
In bowling, knocking down every pin with the first ball is a...?|Strike|Spare|Split|Gutter
In chess, what ends the game by trapping the king?|Checkmate|Castling|En passant|Promotion
In which sport do players score a "try"?|Rugby|Soccer|Baseball|Hockey
Which winter sport slides heavy stones toward a target?|Curling|Bobsleigh|Skeleton|Luge
How many players per team are on a volleyball court?|6|5|7|4
How many cards are in a standard deck without jokers?|52|54|48|50
How many suits are in a standard deck of cards?|4|3|5|6
In which sport do batters hit home runs?|Baseball|Cricket|Tennis|Hockey
Which swimming stroke is done lying on your back?|Backstroke|Butterfly|Breaststroke|Freestyle
Which martial art's name means "the gentle way"?|Judo|Karate|Taekwondo|Kung fu
How many holes are in a standard round of golf?|18|9|12|20
In a relay race, what do runners pass to each other?|Baton|Torch|Ball|Flag
Which ancient board game uses black and white stones on a grid?|Go|Chess|Checkers|Backgammon
What shape is a rugby ball?|Oval|Round|Flat|Hexagonal
`,
  Language: `
What is the opposite of "ancient"?|Modern|Old|Huge|Quiet
Which of these words is a noun?|Table|Run|Quickly|Blue
What is the plural of "mouse"?|Mice|Mouses|Meese|Mousen
Which word means the same as "happy"?|Joyful|Angry|Tired|Sleepy
How many letters are in the English alphabet?|26|24|25|28
Which word rhymes with "cat"?|Hat|Cot|Cut|Cap
What is the past tense of "go"?|Went|Goed|Going|Goes
Which of these letters is a vowel?|E|B|T|K
A word that sounds like another but means something different is a...?|Homophone|Synonym|Antonym|Acronym
"Bonjour" means hello in which language?|French|Spanish|Italian|German
"Hola" means hello in which language?|Spanish|Portuguese|French|Greek
What is the plural of "child"?|Children|Childs|Childes|Childrens
Which of these words is an adjective?|Shiny|Jump|Slowly|Under
Which punctuation mark ends a question?|Question mark|Full stop|Comma|Colon
What is the opposite of "brave"?|Cowardly|Bold|Strong|Loud
Which word is spelled correctly?|Necessary|Neccessary|Necesary|Neccesary
"Danke" means thank you in which language?|German|Dutch|Swedish|Polish
A word with the opposite meaning is called a...?|Antonym|Synonym|Homonym|Pronoun
Which of these words is a verb?|Swim|Happy|Green|Chair
What is the plural of "goose"?|Geese|Gooses|Geeses|Goosen
Which letter is silent in the word "knot"?|K|N|O|T
Which language has the most native speakers?|Mandarin Chinese|English|Spanish|Hindi
What is the comparative form of "good"?|Better|Gooder|Best|Weller
"Arigato" means thank you in which language?|Japanese|Chinese|Korean|Thai
What does "bi" mean in words like bicycle?|Two|One|Three|Many
Which word reads the same forwards and backwards?|Level|Lever|Label|Lemon
What is the opposite of "empty"?|Full|Hollow|Bare|Light
How many syllables are in "banana"?|3|2|4|1
Words with a subject and verb forming a complete thought make a...?|Sentence|Paragraph|Syllable|Letter
Which of these words is a pronoun?|She|Dog|Fast|Over
"Gracias" means thank you in which language?|Spanish|Italian|French|Romanian
What does adding "un" to "happy" do?|Makes the opposite|Makes it bigger|Makes it plural|Makes it past tense
Which word comes first in alphabetical order?|Anchor|Animal|Apple|Arrow
`,
  "Space & Tech": `
Which planet is known as the Red Planet?|Mars|Venus|Jupiter|Mercury
What is the largest planet in our solar system?|Jupiter|Saturn|Neptune|Earth
Which planet is closest to the Sun?|Mercury|Venus|Mars|Earth
What is the name of our galaxy?|Milky Way|Andromeda|Whirlpool|Sombrero
How many planets are in our solar system?|8|9|7|10
Which planet has the most famous rings?|Saturn|Mars|Venus|Mercury
What is the Sun?|A star|A planet|A comet|A moon
About how long does Earth take to orbit the Sun?|One year|One day|One month|Ten years
What is a space rock that lands on Earth called?|Meteorite|Comet|Nebula|Satellite
Which planet is the hottest?|Venus|Mercury|Mars|Jupiter
What does "www" stand for in web addresses?|World Wide Web|Wide World Web|Web World Wide|World Web Wire
What does CPU stand for?|Central Processing Unit|Computer Power Unit|Core Program Utility|Central Power Unit
In computing, a "bit" is...?|A 0 or a 1|A small screen|A type of cable|A keyboard key
How many bits make one byte?|8|4|10|16
Which planet spins tipped over on its side?|Uranus|Neptune|Saturn|Venus
What causes day and night on Earth?|Earth spinning|Earth orbiting the Sun|Passing clouds|The Moon's shadow
What is the closest star to Earth?|The Sun|Sirius|Polaris|Alpha Centauri
What does a telescope do?|Makes far things look closer|Measures heat|Records sound|Weighs stars
What is a scientist who studies stars and planets called?|Astronomer|Geologist|Botanist|Chemist
Which device turns sound into an electrical signal?|Microphone|Speaker|Monitor|Battery
What does Wi-Fi let devices do?|Connect without wires|Charge faster|Print photos|Cool down
Which planet has a giant storm called the Great Red Spot?|Jupiter|Mars|Saturn|Neptune
What is the path of a planet around the Sun called?|Orbit|Axis|Spiral|Lap
After the Sun, what is the brightest object in our sky?|The Moon|Venus|Sirius|Mars
What do solar panels on a roof do?|Make electricity from sunlight|Keep rain out|Store water|Block noise
Which binary number equals two?|10|2|11|01
What is software made to harm computers called?|Malware|Firmware|Freeware|Hardware
Which part of a computer keeps files when it's switched off?|Storage drive|Monitor|Speaker|Mouse
About how long does the Moon take to orbit Earth?|About a month|About a day|About a year|About a week
Which planet is farthest from the Sun?|Neptune|Uranus|Saturn|Jupiter
What is a "shooting star" really?|A meteor|A tiny star|A planet|A satellite
What was the first artificial satellite, launched in 1957?|Sputnik 1|Apollo 11|Voyager 1|Hubble
What were NASA's crewed Moon-landing missions called?|Apollo|Gemini|Mercury|Artemis
`,
};

export const QUESTIONS = [];
for (const cat of CATEGORIES) {
  for (const line of RAW[cat].trim().split("\n")) {
    const [q, right, ...wrong] = line.split("|").map((s) => s.trim());
    const c = QUESTIONS.length % 4;
    const a = wrong.slice();
    a.splice(c, 0, right);
    QUESTIONS.push({ q, a, c, cat });
  }
}
