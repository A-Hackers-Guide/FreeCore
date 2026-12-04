// Social studies fact banks: Pre-K, Kindergarten, Grade 1. Original text.
import { F } from "./bankfmt.js";

export const FACTS_EARLY = {};
const add = (b) => { FACTS_EARLY[b.key] = b; };

add(F("family", "My family",
  "A **family** is a group of people who love and take care of each other. Some families are big and some are small. Some children live with a mom and a dad, some with one parent, some with grandparents, and some with other grown-ups who care for them.\n\nWe have special names for family members. Your parent's mother is your **grandmother**, and your parent's father is your **grandfather**. Your parent's sister is your **aunt**, and your parent's brother is your **uncle**. Your aunt's or uncle's children are your **cousins**.\n\nEvery family is different, and every family matters.",
  "Think about the family names: grandmother, grandfather, aunt, uncle, cousin, brother, sister.",
  `Who is your mom's or dad's mother? || grandmother || grandfather|aunt|cousin|sister || Your parent's mother is your grandmother.
Who is your mom's or dad's father? || grandfather || grandmother|uncle|cousin|brother || Your parent's father is your grandfather.
A boy who has the same parents as you is your... || brother || cousin|uncle|grandfather|aunt || Children with the same parents are brothers and sisters.
A girl who has the same parents as you is your... || sister || aunt|cousin|grandmother|uncle || Children with the same parents are brothers and sisters.
Your mom's or dad's sister is your... || aunt || uncle|cousin|grandmother|sister || Your parent's sister is your aunt.
Your mom's or dad's brother is your... || uncle || aunt|cousin|grandfather|brother || Your parent's brother is your uncle.
Your aunt's or uncle's child is your... || cousin || sister|grandmother|uncle|parent || Children of your aunts and uncles are your cousins.
What is a family? || people who love and care for each other || only people on the same street|a group of pets|people you have never met || A family is about caring for each other.
Which is true about families? || every family is different || all families have four people|all families have a dog|all families live in a house || Families come in many sizes and kinds.
Which is a way to help your family at home? || put away your toys || leave the door open in the rain|hide the spoons|draw on the walls || Helping with chores is a way to care for your family.`));

add(F("helpers", "Community helpers",
  "A **community** is a place where people live, work and play together. **Community helpers** are people whose jobs help everyone in the community.\n\nFirefighters put out fires. Doctors and nurses help sick people get better. Police officers help keep people safe. Mail carriers bring letters and packages. Farmers grow food, and teachers help children learn.\n\nWhen you need help, think: *which helper does this job?*",
  "Think about what each helper does at work all day.",
  `Who puts out fires? || firefighter || baker|mail carrier|farmer|librarian || Firefighters put out fires and rescue people.
Who helps you when you are sick? || doctor || firefighter|bus driver|baker|pilot || Doctors help sick people get well.
Who brings letters and packages? || mail carrier || dentist|teacher|police officer|farmer || Mail carriers deliver the mail.
Who grows fruit and vegetables? || farmer || pilot|dentist|mail carrier|firefighter || Farmers grow food.
Who helps you learn at school? || teacher || farmer|firefighter|pilot|baker || Teachers help children learn.
Who takes care of your teeth? || dentist || farmer|police officer|baker|pilot || Dentists check and clean teeth.
Who helps keep people safe and directs traffic? || police officer || baker|librarian|artist|farmer || Police officers help keep the community safe.
Who helps sick animals? || veterinarian || teacher|baker|bus driver|mail carrier || A veterinarian (vet) is an animal doctor.
Who drives children to school in a big bus? || bus driver || pilot|farmer|dentist|chef || The school bus driver takes children to school safely.
Who helps you find books at the library? || librarian || dentist|firefighter|farmer|pilot || Librarians help people find books.
Who bakes bread to sell? || baker || firefighter|dentist|librarian|pilot || Bakers make bread and cakes.
Who picks up trash and recycling? || sanitation worker || chef|nurse|teacher|pilot || Sanitation workers keep the community clean.`));

add(F("schoolRules", "Rules at school",
  "A **rule** tells us what to do or what not to do. Rules help keep us **safe**, help us be **fair**, and help everyone get along.\n\nAt school we walk in the hallway so nobody gets hurt. We raise our hand so everyone gets a turn to talk. We clean up so things are ready for next time.\n\nWhen you are not sure what to do, ask: *What would keep everyone safe and happy?*",
  "Pick the choice that keeps people safe and is fair to everyone.",
  `Why do we walk, not run, in the hallway? || so nobody gets hurt || so we can be late|because running is noisy fun|to bump into friends || Walking keeps everyone safe.
What should you do when you want to talk in a group? || raise your hand and wait || shout loudly|talk while others talk|leave the room || Raising your hand gives everyone a turn.
When you finish playing with blocks, you should... || put them away || leave them on the floor|throw them|hide them || Cleaning up keeps the room tidy and safe.
What do we do before eating a snack? || wash our hands || run outside|take a nap|paint a picture || Washing hands removes germs.
Your friend wants a turn on the swing. What can you do? || take turns || swing forever|push your friend|hide the swing || Taking turns is fair.
When someone is talking to you, you should... || listen || walk away|cover your ears|talk louder || Listening shows respect.
Why do we have rules? || to keep us safe and help us get along || to make us sad|to waste time|so nobody can play || Rules help groups work well.
Where does trash go? || in the trash can || on the floor|in your desk|under the slide || Trash in the can keeps school clean.
What should you say when someone helps you? || thank you || go away|no|hurry up || Saying thank you is polite.`));

add(F("places", "Places in my community",
  "A community has many **places** that people use every day. Each place has a special job.\n\nWe borrow books at the **library**, buy food at the **grocery store**, and mail letters at the **post office**. Sick or hurt people get care at the **hospital**. Children learn at **school** and play at the **park**.\n\nThink about what you would *do* there, and you will know the place.",
  "Think about what people do at each place.",
  `Where do you go to borrow books? || library || bakery|bank|gas station|zoo || You borrow books at the library.
Where do you go to buy food for your home? || grocery store || library|fire station|post office|school || Grocery stores sell food.
Where do you go to mail a letter? || post office || park|hospital|bakery|playground || The post office sends mail.
Where do children go to learn with a teacher? || school || bank|zoo|farm|post office || Children learn at school.
Where can you play on swings and slides? || park || bank|post office|hospital|library || Parks have playgrounds.
Where can you see lions, giraffes and zebras? || zoo || library|post office|bank|school || A zoo cares for wild animals.
Where do firefighters wait for a call? || fire station || library|school|farm|zoo || Firefighters work from the fire station.
Where do very sick or hurt people go to get care? || hospital || museum|bank|movie theater|post office || Hospitals have doctors and nurses.
Where do people keep their money safe? || bank || park|zoo|bakery|farm || Banks keep money safe.
Where do cows and chickens live? || farm || library|bank|post office|school || Farms raise animals and crops.`));

add(F("goodCitizen", "Being a good friend and citizen",
  "A **good citizen** helps make the community a nice place for everyone. At home and at school, that means being kind, sharing, taking turns and telling the truth.\n\nWhen someone is sad or hurt, a good friend helps. When we make a mistake, we say sorry. When we see trash, we put it in the bin.\n\nSmall kind acts make a big difference.",
  "Which choice is kind and helpful?",
  `Your friend falls down. What do you do? || help your friend up and ask if they are okay || laugh|walk away|keep running || Helping shows you care.
You have two crayons and your friend has none. What can you do? || share a crayon || hide both crayons|break the crayons|tell your friend to go away || Sharing is kind.
You bump into someone by accident. What do you say? || Sorry! || Move!|nothing|That was your fault || Saying sorry shows respect.
How can you help keep the park clean? || put trash in the bin || leave wrappers on the grass|pick all the flowers|write on the benches || Clean parks are better for everyone.
Someone new joins your class. A kind thing to do is... || invite them to play || ignore them|make fun of them|take their snack || Including others is kind.
What does it mean to take turns? || everyone gets a chance, one at a time || one person goes forever|nobody gets to play|the biggest person always goes first || Taking turns is fair.
Your friend is sad. What could you do? || ask what is wrong and listen || laugh at them|take their toy|tell them to stop || Listening helps a sad friend.
A good helper at clean-up time... || picks up toys even if they did not use them || keeps playing|hides under the table|throws toys || Everyone helps clean up.`));

add(F("transport", "Ways to travel",
  "**Transportation** is how people and things move from place to place.\n\nSome vehicles travel on **land**, like cars, buses, bicycles, trucks and trains. Some travel on **water**, like boats and ships. Some travel in the **air**, like airplanes and helicopters.\n\nAsk yourself: does it roll on roads or tracks, float on water, or fly?",
  "Does it move on land, on water, or in the air?",
  `Which one flies in the sky? || airplane || bus|train|bicycle|boat || Airplanes fly.
Which one moves on water? || boat || car|airplane|bicycle|train || Boats float on water.
Which one rides on tracks? || train || boat|airplane|scooter|helicopter || Trains run on rails.
Which one has two wheels and pedals? || bicycle || bus|truck|train|boat || A bicycle has two wheels and pedals.
Which one carries many children to school? || school bus || rowboat|skateboard|bicycle|scooter || A school bus has many seats.
Which one carries big loads of goods on roads? || truck || canoe|bicycle|hot-air balloon|skateboard || Trucks carry goods.
Which one is pushed along by the wind? || sailboat || train|car|bus|truck || Wind fills a sailboat's sails.
Which one can go under the water? || submarine || bus|bicycle|airplane|train || Submarines travel underwater.
Which one flies using spinning blades on top? || helicopter || sailboat|train|bicycle|car || Helicopter blades spin to lift it.`));

add(F("helperTools", "Tools community helpers use",
  "Community helpers use special **tools** to do their jobs.\n\nA firefighter sprays water with a **hose**. A doctor listens to your heart with a **stethoscope**. A carpenter builds with a **hammer**. A farmer drives a **tractor**.\n\nIf you know the job, you can guess the tool!",
  "Think about what the helper needs to do the job.",
  `Which tool does a firefighter use to spray water? || hose || stethoscope|rolling pin|mail bag|paintbrush || Firefighters spray water through hoses.
Which tool does a doctor use to listen to your heart? || stethoscope || hose|hammer|whistle|shovel || A stethoscope lets doctors hear your heartbeat.
A mail carrier carries letters in a... || mail bag || fire hose|tractor|toolbox|stethoscope || Mail carriers carry mail in a bag.
A carpenter builds with a... || hammer || stethoscope|mail bag|fire hose|whisk || Carpenters use hammers and saws.
Which machine would a farmer drive in a field? || tractor || fire truck|school bus|ambulance|police car || Farmers use tractors.
A chef stirs the soup with a... || spoon || hose|hammer|whistle|tractor || Cooks stir with spoons.
A crossing guard holds up a sign that says... || STOP || SALE|OPEN|EXIT|MENU || The STOP sign tells cars to wait.
A dentist uses a small ___ to see your back teeth. || mirror || hose|shovel|hammer|tractor || A tiny mirror helps dentists see.
A pilot flies a... || airplane || tractor|fire truck|bus|bicycle || Pilots fly airplanes.
A librarian uses a scanner to... || check out books || put out fires|fix teeth|plant corn || Scanners record which books are borrowed.
A teacher writes on the... || board || tractor|stethoscope|fire hose|oven || Teachers write on the board.`));

add(F("usSymbols", "U.S. symbols",
  "A **symbol** is a picture or thing that stands for an idea. The United States has many symbols that stand for the country and for **freedom**.\n\nThe **flag** is red, white and blue. It has 50 stars, one for each state, and 13 stripes for the first 13 colonies. The **bald eagle** is the national bird. The **Statue of Liberty** and the **Liberty Bell** stand for freedom.\n\nThe **White House** is where the President lives and works.",
  "Remember: 50 stars for 50 states, 13 stripes for 13 colonies.",
  `What colours are on the U.S. flag? || red, white and blue || green, white and red|black, red and yellow|blue and yellow|green and yellow || The flag is red, white and blue.
How many stars are on the U.S. flag? || 50 || 13|48|100|25 || There is one star for each of the 50 states.
How many stripes are on the U.S. flag? || 13 || 50|10|20|7 || The 13 stripes stand for the first 13 colonies.
Each star on the U.S. flag stands for a... || state || city|president|war|holiday || 50 stars for 50 states.
Which bird is the national bird of the United States? || bald eagle || robin|pigeon|parrot|owl || The bald eagle was chosen as the national bird.
Where does the President live and work? || the White House || the Statue of Liberty|the Grand Canyon|the Liberty Bell|the Golden Gate Bridge || The White House is in Washington, D.C.
Which statue in New York Harbor holds up a torch? || the Statue of Liberty || the Lincoln Memorial|Mount Rushmore|the Liberty Bell|the Washington Monument || The Statue of Liberty welcomes people arriving by sea.
Which cracked bell in Philadelphia is a symbol of freedom? || the Liberty Bell || the Statue of Liberty|the White House|Mount Rushmore|the Golden Gate Bridge || The Liberty Bell has a famous crack.
The 13 stripes on the flag stand for the first 13... || colonies || cities|rivers|holidays|mountains || The colonies became the first states.
In the United States, what is the promise to the flag many students say at school? || the Pledge of Allegiance || the Bill of Rights|the alphabet song|a lullaby || The Pledge of Allegiance is a promise of loyalty.
Which mountain carving shows the faces of four presidents? || Mount Rushmore || the Statue of Liberty|the Liberty Bell|the White House|the Lincoln Memorial || Mount Rushmore is in South Dakota.
What is the name of the U.S. national anthem? || The Star-Spangled Banner || Happy Birthday|Twinkle, Twinkle, Little Star|Row, Row, Row Your Boat || The national anthem is The Star-Spangled Banner.`));

add(F("holidays", "U.S. holidays",
  "A **holiday** is a special day when people remember someone or something important.\n\nOn **Independence Day** (July 4) Americans celebrate the country's birthday. **Thanksgiving** in November is a day to give thanks. **Martin Luther King Jr. Day** honours a leader who worked for fair treatment of all people. **Memorial Day** remembers people who died serving in the military, and **Veterans Day** honours everyone who served.\n\nEach holiday has a reason. Knowing the reason helps you remember the holiday.",
  "Think about *why* people celebrate each holiday.",
  `Which holiday celebrates the birthday of the United States on July 4? || Independence Day || Thanksgiving|Labor Day|Memorial Day|Presidents' Day || The Declaration of Independence was adopted on July 4, 1776.
In which month is Thanksgiving in the United States? || November || July|February|May|January || Thanksgiving is the fourth Thursday in November.
In the United States, which holiday honours a leader who worked for civil rights and fair treatment? || Martin Luther King Jr. Day || Labor Day|Flag Day|Thanksgiving|New Year's Day || Dr. King led the civil rights movement.
On which date do many people celebrate New Year's Day? || January 1 || July 4|October 31|March 17|November 11 || New Year's Day is January 1.
In the United States, which holiday honours workers and comes on the first Monday in September? || Labor Day || Thanksgiving|Memorial Day|Flag Day|Presidents' Day || Labor Day honours working people.
In the United States, Presidents' Day is in which month? || February || July|October|December|June || It honours presidents around Washington's February birthday.
Which holiday honours all people who have served in the U.S. military? || Veterans Day || Labor Day|New Year's Day|Thanksgiving|Valentine's Day || Veterans Day is November 11.
Which holiday remembers U.S. military members who died while serving? || Memorial Day || Labor Day|Independence Day|New Year's Day|Thanksgiving || Memorial Day is the last Monday in May.
What do many Americans watch on Independence Day (July 4)? || fireworks || an egg hunt|trick-or-treaters|snow sculptures || Fireworks are a July 4 tradition.
Flag Day, on June 14, honours the... || U.S. flag || first airplane|first library|ocean|moon || The flag was adopted on June 14, 1777.`));

add(F("rulesWhy", "Rules and laws",
  "A **rule** is a guide for how to act. A **law** is a rule that everyone in a town, state or country must follow.\n\nRules and laws keep people **safe** and make things **fair**. A red light tells cars to stop so people can cross safely. Seat belts and helmets protect our bodies.\n\nWhen people break a law, there can be a **consequence**, such as a fine. Police officers and judges help make sure laws are followed fairly.",
  "Ask: how does this rule keep people safe or make things fair?",
  `What is a rule? || a guide that tells us what we should or should not do || a kind of game piece|a type of food|a song || Rules guide how we act.
What is a law? || a rule that everyone in a community or country must follow || a rule for only one family|a wish|a story || Laws apply to everyone.
Why do cars stop at a red light? || it is the law, and it keeps people safe || red is a pretty colour|drivers are tired|to let the car rest || Traffic laws prevent crashes.
Why do people wear seat belts? || to stay safe in a crash || to look nice|to keep warm|to make the car go faster || Seat belts protect riders.
Why should you wear a helmet on a bike? || to protect your head || to go faster|to keep your hair dry|to look taller || Helmets protect your head in a fall.
What can happen if a person breaks a law? || there can be a consequence, like a fine || they get a prize|nothing ever happens|they get a holiday || Laws have consequences so people follow them.
Who often makes the rules for a classroom? || the teacher, often with the class || the bus driver|the mail carrier|nobody || Teachers and students make class rules together.
A pool sign says NO RUNNING. Why? || wet floors are slippery and you could fall || running is too quiet|the water gets angry|to keep the pool warm || Rules prevent accidents.
Who helps make sure people follow laws in a town? || police officers || bakers|painters|farmers|pilots || Police officers enforce laws.
Why are there laws against littering? || to keep places clean and healthy || to make more trash|to feed birds|to fill up parks || Clean places are healthier for everyone.`));

add(F("leaders", "Leaders and government",
  "A **leader** helps a group make decisions and solve problems. A good leader listens and is fair.\n\nDifferent places have different leaders. A school has a **principal**. A city or town has a **mayor**. In the United States, each state has a **governor**, and the whole country has a **President**.\n\nIn the United States, people choose many leaders by **voting**. Americans elect a President every 4 years.",
  "Match the leader to the place: school, city, state or country.",
  `Who is the leader of a school? || principal || mayor|governor|President|judge || The principal leads a school.
Who is the leader of a city or town? || mayor || principal|governor|President|captain || A mayor leads a city or town.
In the United States, who is the leader of a state? || governor || mayor|principal|President|captain || Each state has a governor.
Who is the leader of the United States? || the President || a governor|a mayor|a principal|a judge || The President leads the country.
How do Americans choose the President? || by voting in an election || by drawing names from a hat|the oldest person is chosen|by running a race || Citizens vote in elections.
How often do Americans elect a President? || every 4 years || every year|every 10 years|every 2 years|every 6 years || Presidential elections are every four years.
What does a good leader do? || listens to others and is fair || yells at everyone|breaks the rules|only helps friends || Good leaders are fair.
In what building does a mayor often work? || city hall || the White House|the post office|the library|the fire station || City government meets at city hall.
Who works in the U.S. Congress making laws for the whole country? || senators and representatives || librarians|bus drivers|principals|bakers || Congress makes national laws.
Where does the U.S. President live? || the White House || city hall|a state capitol|the Supreme Court building|the Pentagon || The White House is the President's home.`));

add(F("mapTools", "Maps and globes",
  "A **map** is a drawing of a place as if you were looking down from above. A **globe** is a round model of Earth.\n\nMost maps have helpful parts. The **title** tells what the map shows. The **map key** (or legend) tells what the symbols mean. The **compass rose** shows directions: north, south, east and west. The **scale** helps you find real distances.\n\nOn most maps, north is at the top, and water is coloured blue.",
  "Think about the job of each map part: title, key, compass rose, scale.",
  `What is a map? || a drawing of a place seen from above || a photo of a person|a list of foods|a kind of calendar || Maps show places from above.
What is a globe? || a round model of Earth || a flat drawing of a classroom|a kind of compass|a book of stories || A globe is shaped like Earth.
Which map part explains what the symbols mean? || the map key || the title|the compass rose|the scale || The key (legend) explains symbols.
Which map part shows directions like north and south? || the compass rose || the map key|the title|the scale || The compass rose shows directions.
What does a map's title tell you? || what the map is about || how far apart places are|which way is north|what the colours mean || The title names the map's topic.
On most maps, which direction is at the top? || north || south|east|west || Maps usually put north at the top.
On a map, water is usually coloured... || blue || red|yellow|black|purple || Blue stands for water.
What does a map scale help you find? || real distances between places || the colour of the land|what time it is|who lives there || The scale turns map distance into real distance.
A small picture on a map that stands for a real thing is a... || symbol || title|scale|globe || Symbols stand for real things.
What is the imaginary line around the middle of a globe, halfway between the poles? || the equator || the prime meridian|the North Pole|the map key|the compass rose || The equator circles Earth's middle.`));
