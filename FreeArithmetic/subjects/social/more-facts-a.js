// Social studies (expansion) fact and sorting banks: Pre-K to Grade 5. Original text.
// F(): question || answer || wrong|wrong|wrong|wrong || why     C(): item || category || why
import { F, C } from "./bankfmt.js";

export const MORE_FACTS_A = {};
export const MORE_SORT_A = {};
const add = (b) => { (b.type === "fact" ? MORE_FACTS_A : MORE_SORT_A)[b.key] = b; };

/* ------------------------------------------------------------------ Pre-K */
add(F("feelings", "Feelings and kindness",
  "Everyone has **feelings**. We can feel happy, sad, angry, scared or excited. All feelings are okay, and we can learn kind ways to show them.\n\nWhen a friend is sad, we can be **kind**: ask \"Are you okay?\", share, or sit with them. When we feel angry, we can take deep breaths and use words instead of hitting.\n\nExample: Leo's tower falls down and he feels sad. Mia helps him build it again. That is kindness!",
  "Think about how you would feel, and what a kind friend would do.",
  `Your friend falls down and is crying. What is a kind thing to do? || ask if they are okay || laugh at them|walk away|take their toy || Helping shows we care.
When you get a present you like, you probably feel... || happy || sad|angry|sleepy || Nice surprises make us happy.
If you feel angry, what is a good thing to do? || take deep breaths || hit someone|throw toys|yell at a friend || Deep breaths help us calm down.
What is a kind word to say when someone helps you? || thank you || go away|no|that's mine || Saying thank you shows we noticed their help.
Someone is playing alone and looks lonely. What could you do? || ask them to play with you || ignore them|tease them|hide from them || Inviting someone in is kind.
If you bump into someone by accident, you can say... || I'm sorry || you're silly|move|whatever || Saying sorry helps fix a mistake.
How might you feel if your ice cream fell on the ground? || sad || excited|proud|silly || Losing something we wanted can make us sad.
A friend shares crayons with you. That is... || kind || mean|unfair|rude || Sharing is a kind thing to do.
When it is your friend's turn on the swing, you should... || wait for your turn || push them off|cry loudly|take the swing || Taking turns is fair.
Using gentle hands means we... || touch others softly and do not hit || hit when we are mad|grab toys|push in line || Gentle hands keep everyone safe.
How can you tell a friend is happy? || they are smiling || they are crying|they are frowning|they look scared || A smile often shows happiness.`));

add(F("safety", "Staying safe",
  "Safety rules help keep us from getting hurt. Grown-ups like parents, teachers, crossing guards and firefighters teach us these rules.\n\nWhen we cross the street, we **stop, look both ways and listen**, and we hold a grown-up's hand. A traffic light shows **red for stop**, **yellow for slow down** and **green for go**.\n\nIn a car we wear a **seat belt**. On a bike we wear a **helmet**. If we are ever lost, we can ask a police officer or a store worker for help.",
  "Which choice keeps you from getting hurt?",
  `What does a red traffic light mean? || stop || go|dance|run || Red means stop.
What does a green traffic light mean? || go || stop|sleep|turn around || Green means it is time to go.
Before crossing the street, you should... || stop and look both ways || run across fast|close your eyes|cross alone in the middle of the road || Looking both ways helps you see cars.
What should you wear when you ride a bike? || a helmet || a party hat|sunglasses only|a scarf over your eyes || A helmet protects your head.
What do you wear to stay safe in a car? || a seat belt || a backpack|a crown|mittens || Seat belts keep us in our seats.
Who can help you cross a busy street near school? || a crossing guard || a baby|a puppy|a stranger in a car || Crossing guards help children cross safely.
If you get lost in a store, who can you ask for help? || a store worker at the counter || nobody|a pigeon|a stranger in the parking lot || Store workers can call your family.
What does a yellow traffic light mean? || slow down, the light will soon be red || go faster|stop forever|turn on the radio || Yellow warns that red is coming.
Where is the safest place to play ball? || in a park or backyard || in the street|in a parking lot|on train tracks || Streets and lots have cars.
What should you do with matches or lighters you find? || tell a grown-up and do not touch them || play with them|hide them in your toy box|give them to a friend || Fire can hurt people.
If you hear a fire alarm at school, you should... || line up and follow your teacher outside || hide under a desk|keep playing|go back for your toys || Following the teacher keeps everyone safe.`));

add(F("seasons", "Weather and seasons",
  "**Weather** is what the air outside is like: sunny, rainy, windy, snowy, hot or cold. We choose our clothes to match the weather.\n\nIn many places there are **four seasons**: **spring**, **summer**, **fall** (also called autumn) and **winter**. They come in the same order every year.\n\nIn spring many flowers bloom. Summer is often the hottest season. In fall many trees drop their leaves. Winter is often the coldest, and in some places it snows.",
  "Think about what the weather is like and what people wear.",
  `What should you wear on a rainy day? || a raincoat and boots || a swimsuit|sandals only|a paper hat || Raincoats and boots keep us dry.
In which season do many trees drop their leaves? || fall (autumn) || summer|spring|no season || Many trees lose their leaves in fall, which is also called autumn.
What do you wear on a very cold, snowy day? || a warm coat, hat and mittens || shorts|a swimsuit|flip-flops || Warm clothes keep us warm.
Which season is often the hottest? || summer || winter|fall|spring || Summer days are often hot.
In which season do many flowers start to bloom? || spring || winter|fall|night-time || Spring brings new flowers.
What can you build when there is lots of snow? || a snowman || a sandcastle at the beach|a campfire|a sunflower || Snow can be packed into a snowman.
Which season comes after winter? || spring || summer|fall|winter again || The order is spring, summer, fall, winter.
On a sunny, hot day, what helps protect your skin? || sunscreen and a hat || a heavy coat|mittens|a scarf || Sunscreen and hats protect us from the sun.
What do we call it when water falls from clouds? || rain || wind|sunshine|smoke || Rain falls from clouds.
Which of these is something you see in the sky on a sunny day? || the sun || snowflakes falling|a rainbow at night|the moon covering the sun every day || Sunny days have bright sunshine.
How many seasons are there in many places? || four || two|ten|one || Spring, summer, fall and winter.`));

add(C("earthCare", "Caring for the Earth",
  "The **Earth** is our home. We share its air, water, land, plants and animals with everyone.\n\nSome things we do **help the Earth**: recycling bottles and paper, turning off lights, using both sides of the paper and picking up litter.\n\nSome things **hurt the Earth**: throwing trash on the ground, leaving water running and wasting food. Small choices every day make a big difference.",
  "Does this keep the Earth clean and save things, or make a mess and waste things?",
  ["helps the Earth", "hurts the Earth"], (c) => `Select every action that **${c}**.`,
  `putting a can in the recycling bin || helps the Earth || Recycled cans become new things.
turning off the light when you leave a room || helps the Earth || It saves energy.
picking up litter at the park || helps the Earth || It keeps the park clean for animals and people.
planting a tree || helps the Earth || Trees give shade and clean the air.
turning off the water while brushing your teeth || helps the Earth || It saves water.
drawing on both sides of the paper || helps the Earth || We use less paper.
throwing a wrapper on the ground || hurts the Earth || Litter makes places dirty and can harm animals.
leaving the water running || hurts the Earth || It wastes clean water.
leaving the TV on in an empty room || hurts the Earth || It wastes energy.
breaking branches off young trees || hurts the Earth || It harms the tree.
dropping plastic bags in a pond || hurts the Earth || Plastic can hurt fish and birds.
throwing away a sheet of paper after one doodle || hurts the Earth || It wastes paper.`));

/* ------------------------------------------------------------------ Kindergarten */
add(F("jobs", "Work and jobs",
  "Grown-ups do many kinds of **work**, or **jobs**. Some jobs make **goods** (things we can touch, like bread or chairs). Other jobs give **services** (helping, like cutting hair or teaching).\n\nMost people work to **earn money**. They use the money to buy what their families need and want.\n\nSome people **volunteer**: they help without being paid, like reading to children at the library or cleaning up a beach.",
  "Think about what each worker does every day.",
  `Who grows fruits and vegetables on a farm? || a farmer || a pilot|a dentist|a mail carrier || Farmers grow food.
Who bakes bread and cakes to sell? || a baker || a firefighter|a vet|a bus driver || Bakers make baked goods.
Why do most grown-ups go to work? || to earn money for their families || to take naps|because they are bored|to play video games || Work pays money.
Who takes care of sick animals? || a vet || a chef|a plumber|a librarian || A vet is an animal doctor.
Who flies an airplane? || a pilot || a farmer|a baker|a barber || Pilots fly planes.
A person who helps for free, without pay, is a... || volunteer || boss|customer|robot || Volunteers give their time.
Who fixes leaking pipes and sinks? || a plumber || a teacher|a pilot|a cashier || Plumbers fix water pipes.
Who cooks meals in a restaurant? || a chef || a dentist|a mail carrier|a lifeguard || Chefs cook food.
Who helps keep swimmers safe at a pool? || a lifeguard || a baker|a farmer|a librarian || Lifeguards watch swimmers.
Who builds houses with wood and tools? || a builder (carpenter) || a nurse|a judge|a pilot || Carpenters build with wood.
Who helps you find books at the library? || a librarian || a mechanic|a farmer|a dentist || Librarians help with books.`));

add(F("homes", "Homes around the world",
  "Everyone needs **shelter**: a home that keeps them safe, dry and comfortable. Homes look different around the world because people build with what is nearby and for the weather where they live.\n\nIn cities, many families live in tall **apartment buildings**. Some families live on **houseboats** that float on water. In places that flood, some homes stand on tall poles called **stilts**.\n\nIn hot, dry places, people have built thick **adobe** homes from sun-dried mud bricks that stay cool inside. Some people who move from place to place live in **tents** that can be packed up and carried.",
  "Think about the weather and what people could build with.",
  `Why do people need homes? || to have shelter and stay safe and dry || to keep their toys only|to grow food inside|to park cars || Shelter protects us from weather.
A home that floats on water is a... || houseboat || igloo|castle|treehouse || Houseboats float.
A tall building where many families live in their own homes is an... || apartment building || barn|tent|cave || Apartments stack homes together.
Why are some homes built on tall poles called stilts? || to stay dry when water rises || to look tall|to keep cars out|to be closer to the moon || Stilts lift homes above floods.
Adobe bricks are made from... || mud dried in the sun || ice|glass|paper || Adobe is sun-dried mud.
What kind of home can be packed up and carried to a new place? || a tent || a brick house|an apartment building|a castle || Tents are easy to move.
In a hot, dry place, thick mud walls help keep a home... || cool inside || wet inside|noisy|cold and snowy || Thick walls block heat.
Some Inuit in the Arctic traditionally built winter and hunting shelters from... || blocks of snow || bamboo|clay pots|palm leaves || These snow houses are called igloos.
Homes in very rainy places often have steep roofs so that... || rain runs off quickly || birds can sit on them|they look like hats|snow can pile up higher || Steep roofs shed water.
Which home is found on a farm? || a farmhouse || a houseboat in the ocean|a space station|a lighthouse in the desert || Farm families live in farmhouses.
Why do homes look different around the world? || people build for their weather and with nearby materials || everyone copies one picture|homes are chosen by lottery|only kings design homes || Climate and materials shape homes.`));

add(F("location", "Location words",
  "**Location words** tell where something is. They help us give directions and read maps.\n\n**Near** means close; **far** means a long way away. **Above** means higher than; **below** means lower than. **Left** and **right** tell which side. **Inside** and **outside**, **in front of** and **behind** tell where too.\n\nExample: \"The library is **near** the school, and the park is **behind** the library.\" Now a friend can find the park!",
  "Picture it in your mind: where would it be?",
  `If your house is close to the school, it is ___ the school. || near || far from|above|under || Near means close.
Birds fly in the sky ___ the houses. || above || below|inside|under || Above means higher.
Roots of a tree are ___ the ground. || below || above|on top of|beside the clouds || Roots grow under the ground.
The moon is very ___ from Earth. || far || near|inside|next to || The moon is a long way away.
When you are in your bedroom, you are ___ your house. || inside || outside|above|far from || The bedroom is in the house.
A line leader stands ___ the rest of the line. || in front of || behind|under|inside || The leader is first.
The last person in line stands ___ everyone else. || behind || in front of|above|inside || Last means at the back.
Your hand that is not your left hand is your ___ hand. || right || top|bottom|front || We have a left hand and a right hand.
When you play in the yard, you are ___. || outside || inside|under the floor|in the attic || The yard is outside.
A rug lies ___ the table. || under || above|on top of|over || The table stands on the rug.
A word that means the same as "beside" is... || next to || far away|under|above || Beside means right next to.`));

add(C("safeUnsafe", "Safe or not safe?",
  "Some choices keep us **safe**, and some are **not safe** because someone could get hurt.\n\nSafe choices include wearing a seat belt, holding a grown-up's hand in a parking lot and walking (not running) near the pool.\n\nNot-safe choices include touching a hot stove, playing with matches and talking to strangers who ask you to go with them. If you are not sure, ask a trusted grown-up.",
  "Could someone get hurt?",
  ["safe", "not safe"], (c) => `Select every choice that is **${c}**.`,
  `wearing a helmet on your bike || safe || Helmets protect your head.
buckling your seat belt || safe || Seat belts protect you in a car.
holding a grown-up's hand in a parking lot || safe || Cars may not see small children.
walking near the pool || safe || Wet floors are slippery.
washing your hands before eating || safe || Clean hands keep germs away.
telling a grown-up when you feel sick || safe || Grown-ups can help you.
touching a hot stove || not safe || It can burn you.
playing with matches || not safe || Fire is dangerous.
running into the street after a ball || not safe || Cars could hit you.
going off with a stranger || not safe || Always stay with trusted grown-ups.
climbing on a high shelf || not safe || You could fall.
tasting cleaning spray || not safe || Cleaners are poison.`));

/* ------------------------------------------------------------------ Grade 1 */
add(F("communityPlaces", "Places in a community",
  "A **community** is a place where people live, work and play together. Communities have special places that help everyone.\n\nThe **library** lends books. The **post office** sends and delivers mail. The **fire station** is home to firefighters and fire trucks. The **hospital** cares for sick and hurt people. The **grocery store** sells food.\n\nExample: Ava mails a birthday card at the post office, borrows a book at the library and buys apples at the grocery store, all in her community.",
  "What happens at that place?",
  `Where can you borrow books for free? || the library || the bakery|the gas station|the bank || Libraries lend books.
Where do people go to send letters and packages? || the post office || the fire station|the zoo|the park || The post office handles mail.
Where are fire trucks kept? || the fire station || the library|the grocery store|the school || Firefighters work from the fire station.
Where do doctors and nurses care for very sick people? || the hospital || the movie theatre|the playground|the post office || Hospitals treat the sick and hurt.
Where can families buy food to cook at home? || the grocery store || the fire station|the library|the police station || Grocery stores sell food.
Where do children go to learn reading and math? || school || the car wash|the bank|the gas station || Schools are for learning.
Where can people keep their money safe? || the bank || the bakery|the zoo|the playground || Banks store money.
Where can you play on swings and slides? || the park or playground || the post office|the bank|the hospital || Parks are for play.
Where do people buy fuel for their cars? || the gas (petrol) station || the library|the school|the dentist || Gas stations, also called petrol stations, sell fuel.
Where do some families go to pray or worship? || a place of worship || the car wash|the bank|the post office || Churches, mosques, synagogues and temples are places of worship.
Where can you see wild animals from around the world up close? || the zoo || the post office|the bank|the library || Zoos care for animals.`));

add(F("landmarksUS", "American landmarks",
  "A **landmark** is a famous place or structure that is easy to recognise. Many American landmarks honour important people or ideas.\n\nThe **Statue of Liberty** in New York Harbor was a gift from France and stands for freedom. **Mount Rushmore** in South Dakota shows the faces of four presidents carved into a mountain. The **Washington Monument** and **Lincoln Memorial** in Washington, D.C. honour two great presidents.\n\nSome landmarks are natural. The **Grand Canyon** in Arizona was carved by the Colorado River over millions of years.",
  "Remember what each landmark honours or where it is.",
  `Which country gave the Statue of Liberty to the United States? || France || England|Mexico|China || It was a gift of friendship.
Mount Rushmore shows the faces of... || four presidents || four astronauts|four inventors|four kings || Washington, Jefferson, Theodore Roosevelt and Lincoln.
The Lincoln Memorial honours President... || Abraham Lincoln || George Washington|John Adams|Thomas Jefferson || It is in Washington, D.C.
The tall stone tower in Washington, D.C. that honours the first president is the... || Washington Monument || Gateway Arch|Space Needle|Golden Gate Bridge || George Washington was the first president.
Which river carved the Grand Canyon? || the Colorado River || the Mississippi River|the Nile River|the Hudson River || The river cut through rock over a very long time.
The Golden Gate Bridge is in which city? || San Francisco || Chicago|Miami|Boston || It crosses the entrance to San Francisco Bay.
The big curved arch in St. Louis, Missouri, is the... || Gateway Arch || Liberty Bell|White House|Alamo || It honours the city's role as a gateway to the West.
In which building does Congress meet? || the U.S. Capitol || the White House|the Pentagon|the Empire State Building || Congress makes laws in the Capitol.
The Statue of Liberty stands for... || freedom || winter|money|sports || Lady Liberty holds a torch of freedom.
In which state is the Grand Canyon? || Arizona || Florida|Maine|Alaska || Grand Canyon National Park is in northern Arizona.
Mount Rushmore is in which state? || South Dakota || Texas|California|New York || It is in the Black Hills.`));

add(F("cultures1", "Families and cultures",
  "**Culture** is the way of life of a group of people: the languages they speak, the foods they eat, the clothes they wear, their music, holidays and beliefs.\n\nFamilies around the world are alike in many ways: they care for each other, share meals and celebrate special days. They are also different, and learning about differences is interesting and helps us respect one another.\n\nExample: to say hello, a Spanish speaker says **hola**, a French speaker says **bonjour** and a Japanese speaker says **konnichiwa**.",
  "Think about language, food, clothing and celebrations.",
  `What is culture? || a group's way of life, like its language, food and holidays || only the weather of a place|the price of toys|the number of houses on a street || Culture includes customs and traditions.
How do you say "hello" in Spanish? || hola || bonjour|ciao bella|konnichiwa || Hola is Spanish for hello. [[say:es-ES|hola]]
How do you say "hello" in French? || bonjour || hola|gracias|arigato || Bonjour means hello or good day. [[say:fr-FR|bonjour]]
How do you say "hello" in Japanese? || konnichiwa || hola|bonjour|danke || Konnichiwa is a Japanese greeting. [[say:ja-JP|こんにちは]]
In many families in China, Japan and Korea, people often eat with... || chopsticks || only spoons made of ice|their elbows|forks made of paper || Chopsticks are common in East Asia.
What is a tradition? || something a family or group does again and again over time || a new toy|a kind of weather|a math problem || Traditions are passed down.
Which is something that is the same for families everywhere? || they care for each other || they all eat the same breakfast|they all speak English|they all live in igloos || Caring is shared by families everywhere.
Learning about other cultures helps us to... || understand and respect people || make fun of people|stop making friends|forget our own family || Learning builds respect.
"Gracias" is Spanish for... || thank you || goodbye|good night|please || Gracias means thank you.
A language is... || the words people use to speak and write || a kind of food|a type of house|a holiday song only || There are thousands of languages.
Grandparents often share family traditions by... || telling stories and teaching customs || hiding photos|forgetting the past|never talking || Stories pass culture on.`));

/* ------------------------------------------------------------------ Grade 2 */
add(F("barter", "Trade, barter and money",
  "People **trade** to get things they want. **Barter** is trading goods or services without money: \"I'll give you my apple for your orange.\"\n\nBarter only works when each person wants what the other has. **Money** makes trading easier because everyone accepts it. Long ago people used shells, salt and metal as money; today we use coins, paper bills and cards.\n\n**Producers** make goods or provide services. **Consumers** buy and use them. Most people are both!",
  "Is money being used, or are things swapped directly?",
  `Trading goods without using money is called... || barter || saving|borrowing|taxing || Barter is a direct swap.
Why is money easier than barter? || everyone accepts money, so you do not need to find someone who wants your goods || money never runs out|money grows on trees|you never have to work for money || Money solves the 'do we want each other's things' problem.
Sam trades his sandwich for Kai's crackers. This is an example of... || barter || saving|a tax|a loan || No money changed hands.
Long ago, some people used ___ as money. || shells || clouds|rainbows|shadows || Shells, salt and metals were once used as money.
A person who buys and uses goods and services is a... || consumer || producer|mayor|crossing guard || Consumers use goods and services.
A person who makes goods or provides services is a... || producer || consumer|customer|shopper || Producers make or do things for others.
When you put money aside to use later, you are... || saving || spending|bartering|borrowing || Saving means keeping money for later.
Paying money for something you want is... || buying || bartering|saving|producing || Buying uses money.
When two countries exchange goods, it is called... || trade || barter only for children|recycling|voting || Countries trade too.
Which is a service, not a good? || a haircut || a toy car|a loaf of bread|a pair of shoes || A haircut is an action someone does for you.
A place where people buy and sell goods is a... || market || museum|library|forest || Markets bring buyers and sellers together.`));

add(F("leadersLevels", "Leaders at every level",
  "Communities, states and countries all have **leaders** who help make and carry out laws.\n\nIn the United States, a **mayor** leads a city or town, a **governor** leads a state and the **President** leads the whole country.\n\nLeaders are **elected**: citizens vote to choose them. Groups of elected people also make laws: a **city council** for a city, a **state legislature** for a state and **Congress** for the country.",
  "City, state or country?",
  `Who is the leader of a city or town? || the mayor || the governor|the President|the principal || Mayors lead cities.
In the U.S., who is the leader of a state? || the governor || the mayor|the President|the sheriff || Each state has a governor.
Who is the leader of the United States? || the President || the governor|the mayor|the king || The President leads the country.
How do citizens choose most of their leaders? || by voting || by drawing straws|by a race|by guessing || Elections let citizens choose.
Which group makes laws for the whole United States? || Congress || the city council|the school board|the PTA || Congress makes national laws.
A city council makes rules for... || a city or town || the whole country|another planet|a single family || City councils make local rules.
The U.S. President lives and works in the... || White House || state capitol|city hall|Statue of Liberty || The White House is in Washington, D.C.
In the U.S., a governor works in the state's... || capital city || smallest town|national park|capital of another country || The capitol building is in the state capital.
In the U.S., how old must citizens be to vote? || 18 || 10|13|50 || The voting age is 18.
Where does a mayor usually work? || city hall || the White House|the Supreme Court|a farm field || City hall is the centre of city government.
Rules made by governments that everyone must follow are called... || laws || chores|games|recipes || Laws apply to everyone.`));

add(F("mapParts", "Parts of a map",
  "A **map** is a drawing of a place seen from above. Most maps have the same helpful parts.\n\nThe **title** tells what the map shows. The **map key** (or **legend**) explains what the **symbols** mean, like a tree for a park. The **compass rose** shows north, south, east and west.\n\nThe **scale** tells how far real distances are, like \"1 inch = 1 mile\". Some maps have a **grid** of lettered and numbered squares to help you find places.",
  "Which map part does that job?",
  `Which part of a map tells what the map is about? || the title || the scale|the compass rose|the grid || The title names the map.
Which part of a map explains what the symbols mean? || the map key || the title|the scale|the border || The key (legend) explains symbols.
Which part of a map shows directions like north and south? || the compass rose || the key|the title|the scale || The compass rose shows directions.
Which part of a map helps you find real distances? || the scale || the title|the compass rose|the key || The scale compares map distance to real distance.
Another name for a map key is a... || legend || title|globe|grid || Key and legend mean the same thing.
A small picture on a map that stands for a real thing is a... || symbol || title|scale|compass || Symbols stand for real things.
Lines of squares with letters and numbers on a map make a... || grid || scale|compass rose|key || A grid helps locate places.
A round model of the whole Earth is a... || globe || map key|atlas page|compass || Globes are round like Earth.
A book full of maps is an... || atlas || almanac|encyclopedia of animals|address book || Atlases collect maps.
On most maps, north is toward the... || top || bottom|left side|middle || North is usually at the top.
A map drawn from above shows places as if you were... || looking down like a bird || standing in a hole|looking through a microscope|under the sea || Maps show a bird's-eye view.`));

add(C("naturalHuman", "Natural or human-made?",
  "Some features of a place are **natural**: nature made them, like mountains, rivers, lakes, forests and oceans.\n\nOther features are **human-made**: people built them, like bridges, roads, buildings, dams and farms' fences.\n\nMaps show both kinds. Geographers study how people change natural places, for example by building a dam across a river to make a reservoir.",
  "Did nature make it, or did people build it?",
  ["natural", "human-made"], (c) => `Select every feature that is **${c}**.`,
  `a mountain || natural || Mountains form over long periods of time.
a river || natural || Rivers flow on their own.
an ocean || natural || Oceans are natural bodies of salt water.
a forest of wild trees || natural || Wild forests grow on their own.
a volcano || natural || Volcanoes form from melted rock.
a canyon carved by a river || natural || Water cut the canyon.
a bridge || human-made || People build bridges.
a highway || human-made || People pave roads.
a skyscraper || human-made || Builders make tall buildings.
a dam || human-made || People build dams across rivers.
a railroad || human-made || People lay tracks.
a lighthouse || human-made || People built it to guide ships.`));

/* ------------------------------------------------------------------ Grade 3 */
add(F("localGov", "Local government and services",
  "**Local government** runs a city, town or county. Leaders may include a **mayor** and a **city council**, who are elected by local voters.\n\nLocal governments provide **public services** that everyone shares: police and fire protection, parks, libraries, garbage pickup, clean water and street repair.\n\nThese services are paid for mostly by **taxes**, money that people and businesses pay to the government. Citizens can attend council meetings and speak up about problems, like a broken streetlight.",
  "Who provides it, and how is it paid for?",
  `Most public services, like parks and fire protection, are paid for by... || taxes || bake sales only|lucky coins|the President's own money || Taxes fund public services.
Which is a service usually provided by local government? || picking up garbage || selling video games|running a movie studio|making toys || Garbage pickup is a local service.
Who usually leads a city government? || a mayor || a governor|a king|a principal || Mayors lead cities.
A group of elected people who make laws for a city is the... || city council || Supreme Court|Senate|Cabinet || City councils pass local laws.
Rules made by a city or town are often called... || ordinances || amendments|treaties|recipes || Local laws are ordinances.
Where can citizens share ideas with local leaders? || at a public council meeting || only on vacation|at the zoo|in secret || Council meetings are open to the public.
Who keeps the city's water clean and safe to drink? || the water department || the school band|the toy store|the library|the bakery || Local water departments treat water.
Which service do public libraries provide? || free use of books and computers || free cars|free houses|free vacations || Libraries are open to everyone.
In the U.S., a county is... || a part of a state with its own local government || a kind of country|a type of farm|a city street || States are divided into counties (in Louisiana, parishes; in Alaska, boroughs).
If a street has a dangerous pothole, who should you tell? || the city or town government || the President|a TV show|nobody || Local governments repair streets.
Police officers help communities by... || keeping people safe and enforcing laws || making laws|selling tickets to movies|choosing the mayor || Police enforce laws.`));

add(F("settlements", "Early colonies and settlements",
  "In the 1500s and 1600s, Europeans began building settlements in North America, where Native American nations already lived.\n\nThe Spanish founded **St. Augustine**, Florida, in **1565**; it is the oldest continuously inhabited city founded by Europeans in what is now the U.S. The English founded **Jamestown**, Virginia, in **1607**, their first permanent settlement. The **Pilgrims** sailed on the **Mayflower** and founded **Plymouth** in **1620**.\n\nNative people helped settlers survive. **Tisquantum (Squanto)**, a Patuxet man, showed the Plymouth colonists how to grow corn. The Dutch founded **New Amsterdam**, which the English later took over and renamed **New York**.",
  "Which settlement, which year, which people?",
  `In what year was Jamestown founded? || 1607 || 1492|1776|1620 || Jamestown was founded in 1607.
Jamestown was the first permanent English settlement in North America. In which present-day state is it? || Virginia || Massachusetts|Florida|New York || It is on the James River.
The Pilgrims sailed to America on a ship called the... || Mayflower || Santa Maria|Titanic|Half Moon || The Mayflower landed in 1620.
The Pilgrims founded which colony in 1620? || Plymouth || Jamestown|St. Augustine|Roanoke || Plymouth is in present-day Massachusetts.
Who showed the Plymouth colonists how to plant corn? || Tisquantum (Squanto) || Christopher Columbus|George Washington|Pocahontas's father, Powhatan || Tisquantum spoke English and helped the settlers.
Which European country founded St. Augustine in 1565? || Spain || England|France|Sweden || St. Augustine is in Florida.
The Dutch settlement of New Amsterdam later became... || New York || Boston|Philadelphia|Chicago || The English renamed it in 1664.
Which Native nation helped the Pilgrims at Plymouth? || the Wampanoag || the Aztec|the Inca|the Maya || Massasoit was a Wampanoag leader.
Pocahontas was the daughter of a leader of which people? || the Powhatan || the Wampanoag|the Lakota|the Cherokee || The Powhatan lived near Jamestown.
A colony is... || a settlement ruled by a faraway country || a type of boat|a large lake|a kind of crop || Colonies were ruled from Europe.
Which crop became the main cash crop of Jamestown? || tobacco || bananas|coffee|rice only in Maine || Tobacco was sold to England.`));

add(F("citizenship", "Citizens and voting",
  "A **citizen** is an official member of a country. U.S. citizens have **rights** (freedoms the government protects) and **responsibilities** (duties they should do).\n\nMost people born in the U.S. are citizens, and immigrants can become citizens through **naturalization**: living in the country for some years, learning about its history and government, passing a test and taking an oath.\n\nCitizens 18 and older can **vote**. Voting is done by **secret ballot**, so no one has to tell how they voted. Other responsibilities include obeying laws, paying taxes and serving on a **jury** when called.",
  "Is it a right, a responsibility, or part of how elections work?",
  `How old must a U.S. citizen be to vote? || 18 || 12|16|21 || The 26th Amendment set the voting age at 18.
The process an immigrant follows to become a U.S. citizen is called... || naturalization || nationalization|vaccination|graduation || Naturalized citizens take an oath.
A secret ballot means... || no one has to reveal how they voted || votes are counted in secret by one person|only some people may vote|ballots are hidden after voting forever || Secret ballots protect free choice.
A group of citizens that decides the facts in a trial is a... || jury || cabinet|council|committee of judges || Jury duty is a citizen responsibility.
Which is a responsibility of citizens? || obeying laws || ignoring jury duty|breaking rules you dislike|never voting ever || Citizens should obey the law.
Which is a right of U.S. citizens? || freedom of speech || the right to break laws|the right to skip taxes|the right to vote at age 10 || Free speech is protected by the First Amendment.
A list of candidates or choices that voters mark is a... || ballot || budget|bill|ticket to a show || Voters mark ballots.
A person running in an election is a... || candidate || juror|judge|citizen only by birth || Candidates ask for votes.
Paying taxes helps pay for... || schools, roads and other public services || only private vacations|video games for officials|nothing at all || Taxes fund shared services.
New citizens promise to support the Constitution by taking the... || Oath of Allegiance || Pledge of the Pilgrims|Mayflower Compact|Declaration of Independence || The oath is part of naturalization.
In an election, the candidate with the most votes usually... || wins || loses|must leave the country|becomes a judge || Most votes wins most U.S. elections.`));

add(F("landmarksWorld", "Famous landmarks of the world",
  "Famous **landmarks** help us picture places around the world. Some are ancient, some are modern, and some are natural wonders.\n\nThe **Great Wall** stretches across northern China. The **Great Pyramid of Giza** in Egypt was built more than 4,000 years ago. The **Taj Mahal** in India is a white marble tomb built by an emperor for his wife.\n\nThe **Eiffel Tower** rises over Paris, France. **Machu Picchu** is an Inca city high in the Andes of Peru. The **Colosseum** is an ancient Roman arena in Rome, Italy.",
  "Match the landmark with its country or city.",
  `In which country is the Great Wall? || China || Egypt|Mexico|Italy || It was built over many centuries.
The Eiffel Tower is in which city? || Paris || London|Rome|Madrid || It was finished in 1889.
The Great Pyramid of Giza is in which country? || Egypt || Peru|China|Greece || It was built for a pharaoh.
The Taj Mahal is in which country? || India || Japan|Brazil|Egypt || It is in the city of Agra.
Machu Picchu was built by the... || Inca || Romans|Vikings|Egyptians || It sits high in the Andes of Peru.
The Colosseum, an ancient arena, is in which city? || Rome || Athens|Cairo|Beijing || Romans watched games there.
The clock tower often called Big Ben is in which city? || London || Paris|Berlin|Tokyo || It is part of the Palace of Westminster.
The Sydney Opera House is in which country? || Australia || Canada|Spain|India || Its roof looks like sails.
Christ the Redeemer, a giant statue on a mountain, overlooks which city? || Rio de Janeiro || Mexico City|Lima|Buenos Aires || It is in Brazil.
The Acropolis, with the Parthenon temple, is in which city? || Athens || Rome|Istanbul|Paris || It was built in ancient Greece.
Mount Everest, the highest mountain above sea level, is in which mountain range? || the Himalayas || the Alps|the Andes|the Rockies || It is on the border of Nepal and China.`));

/* ------------------------------------------------------------------ Grade 4 */
add(F("usGeo", "U.S. rivers, mountains and lakes",
  "The United States has many important physical features.\n\nThe **Mississippi River** flows south through the middle of the country into the **Gulf of Mexico** (called the Gulf of America by the U.S. federal government since 2025); together with the **Missouri River** it forms one of the world's longest river systems. The **Rocky Mountains** run through the West, and the older, lower **Appalachian Mountains** run through the East.\n\nThe five **Great Lakes** are Superior, Michigan, Huron, Erie and Ontario; Lake Superior is the largest. **Death Valley** in California has the lowest point in North America, and **Denali** in Alaska is the highest peak in North America (in 2025 the U.S. federal government renamed it Mount McKinley, but Alaska still calls it Denali).",
  "Picture a map of the U.S.: east, west, north or south?",
  `Which river flows south through the middle of the U.S. into the Gulf of Mexico? || the Mississippi River || the Hudson River|the Columbia River|the Rio Grande|the Colorado River || The Mississippi drains much of the central U.S.
Which mountain range runs through the western U.S.? || the Rocky Mountains || the Appalachian Mountains|the Alps|the Himalayas || The Rockies stretch from Canada to New Mexico.
Which older mountain range runs through the eastern U.S.? || the Appalachian Mountains || the Rocky Mountains|the Sierra Nevada|the Andes || The Appalachians are very old and worn down.
Which is the largest of the Great Lakes? || Lake Superior || Lake Erie|Lake Ontario|Lake Huron || Superior is the largest by area.
Which of these is NOT one of the Great Lakes? || Lake Tahoe || Lake Michigan|Lake Huron|Lake Erie || Lake Tahoe is on the California-Nevada border.
The highest mountain peak in North America is... || Denali, in Alaska || Mount Washington, in New Hampshire|Pikes Peak, in Colorado|Mount Everest, in Nepal || Denali rises about 20,300 feet (6,190 m). The U.S. federal government renamed it Mount McKinley in 2025; Alaska still calls it Denali.
Death Valley, the lowest place in North America, is in... || California || Florida|Ohio|Maine || Badwater Basin is below sea level.
Which river forms part of the border between Texas and Mexico? || the Rio Grande || the Ohio River|the Missouri River|the Potomac River || Rio Grande means 'big river' in Spanish.
The Great Plains are a large region of... || flat grassland in the middle of the U.S. || tall mountains on the coast|thick rainforest|icy glaciers || The plains are major farming land.
Which ocean lies along the east coast of the U.S.? || the Atlantic Ocean || the Pacific Ocean|the Indian Ocean|the Arctic Ocean || The Pacific is on the west coast.
Which body of water lies south of Texas, Louisiana and Florida? || the Gulf of Mexico || the Bering Sea|Hudson Bay|the Red Sea || The Mississippi empties into it. Since 2025 the U.S. federal government has called it the Gulf of America.`));

add(F("biomes", "Climate regions and biomes",
  "A **biome** is a large region with a similar climate, plants and animals. Climate depends a lot on **latitude**, **elevation** and nearness to oceans.\n\n**Tropical rainforests** near the equator are hot and wet all year. **Deserts** get very little rain; some are hot, and some are cold. **Grasslands** have grasses and few trees. **Temperate forests** have four seasons and trees that often drop their leaves.\n\n**Tundra** near the poles is cold and treeless, with frozen ground called **permafrost**. **Taiga** (boreal forest) has long, cold winters and evergreen trees like pines and spruces.",
  "Hot or cold? Wet or dry? Trees or no trees?",
  `Which biome is hot and wet all year, near the equator? || tropical rainforest || tundra|taiga|desert || Rainforests get heavy rain.
A region that gets very little rain is a... || desert || rainforest|swamp|temperate forest || Deserts are dry.
Cold, treeless land near the Arctic with frozen ground is... || tundra || savanna|rainforest|prairie || The frozen ground is permafrost.
Ground that stays frozen all year is called... || permafrost || topsoil|lava|sand dunes || It lies under the tundra.
A large biome of evergreen forests with long, cold winters is the... || taiga || savanna|desert|coral reef || Taiga is also called boreal forest.
Grasslands with scattered trees in warm parts of Africa are called... || savanna || tundra|taiga|glacier || Lions and zebras live on the savanna.
Which biome has four seasons and many trees that lose their leaves in fall? || temperate deciduous forest || tropical rainforest|tundra|hot desert || Deciduous trees drop leaves.
The Sahara in northern Africa is a... || desert || rainforest|tundra|taiga || It is the largest hot desert.
The Amazon in South America is mostly... || tropical rainforest || tundra|desert|taiga || It is the largest tropical rainforest.
As you climb higher up a mountain, the air usually gets... || colder || hotter|wetter every time|thicker || Temperature drops with elevation.
Places near the equator are usually... || warm all year || frozen all year|snowy every summer|treeless || The sun is high in the sky there.`));

add(C("renewable", "Renewable or nonrenewable resources",
  "**Natural resources** are things from nature that people use. Some are **renewable**: nature replaces them in a human lifetime, like sunlight, wind, trees (if replanted) and fresh water.\n\nOthers are **nonrenewable**: once used, they take millions of years to form again, so we can run out. These include **fossil fuels** (coal, oil and natural gas) and minerals like iron and copper.\n\nUsing renewable resources wisely and saving nonrenewable ones is called **conservation**.",
  "Can nature replace it soon, or does it take millions of years?",
  ["renewable", "nonrenewable"], (c) => `Select every **${c}** resource.`,
  `sunlight || renewable || The sun shines every day.
wind || renewable || Wind keeps blowing.
trees that are replanted || renewable || New trees can grow in years.
fresh water from rain || renewable || The water cycle refills it.
fish (if not overfished) || renewable || Fish populations can grow back.
cotton plants || renewable || Farmers grow new cotton each year.
coal || nonrenewable || Coal took millions of years to form.
oil (petroleum) || nonrenewable || Oil is a fossil fuel.
natural gas || nonrenewable || It is a fossil fuel.
iron ore || nonrenewable || Minerals do not grow back.
copper || nonrenewable || It is a mined metal.
gold || nonrenewable || Gold is mined and does not regrow.`));

add(F("lawsCourts", "Laws, courts and rights",
  "**Laws** are rules made by governments. They protect people's safety, property and rights. Breaking a law can lead to a fine or other penalty.\n\n**Courts** decide what laws mean and settle disagreements. A **judge** runs the court, and in many trials a **jury** of citizens decides the facts. Anyone accused of a crime is **presumed innocent** until proven guilty.\n\nIn the United States, the **Bill of Rights** (the first ten amendments to the U.S. Constitution) protects freedoms such as speech, religion and the press, and the right to a fair trial.",
  "Who makes it, who decides it, who is protected?",
  `What is a law? || a rule made by a government that everyone must follow || a suggestion for fun|a family chore|a math rule || Laws apply to everyone.
Who runs a courtroom and makes rulings? || a judge || a mayor|a juror|a governor || Judges oversee trials.
In the U.S., a person accused of a crime is considered ___ until proven guilty. || innocent || guilty|famous|lucky || This is called the presumption of innocence.
The first ten amendments to the U.S. Constitution are called the... || Bill of Rights || Declaration of Independence|Articles of Confederation|Gettysburg Address || They were ratified in 1791.
Which freedom is protected by the First Amendment to the U.S. Constitution? || freedom of speech || the right to drive|the right to a free car|freedom from homework || The First Amendment protects speech, religion, press, assembly and petition.
The highest court in the United States is the... || Supreme Court || Congress|county court|White House || It has nine justices.
Why do communities have laws? || to keep people safe and protect their rights || to make life boring|to punish everyone|to stop people from voting || Laws create order and fairness.
A fine is... || money paid as a penalty for breaking a rule || a prize for winning|a kind of tax refund|a court building || Speeding can lead to a fine.
The group of citizens who decide the facts in many trials is the... || jury || audience|council|cabinet || In the U.S., juries in serious criminal trials usually have 12 members.
A lawyer who defends someone accused of a crime is a... || defence attorney || prosecutor|juror|sheriff || The prosecutor tries to prove guilt.
If people disagree about a contract, they can go to court to have a judge... || settle the dispute || write a new constitution|elect a new president|make it a holiday || Courts settle disputes.`));

/* ------------------------------------------------------------------ Grade 5 */
add(F("colonialRegions", "Colonial regions and economies",
  "The thirteen English colonies are often grouped into three regions.\n\nThe **New England Colonies** (such as Massachusetts) had rocky soil and long winters, so many people fished, cut timber and built ships. The **Middle Colonies** (such as Pennsylvania and New York) had rich soil and grew so much wheat they were called the **breadbasket colonies**.\n\nThe **Southern Colonies** (such as Virginia and South Carolina) had a long growing season. Large farms called **plantations** grew cash crops like **tobacco**, **rice** and **indigo**, and relied on the forced labour of **enslaved Africans**.\n\nPennsylvania was founded by **William Penn** as a place of religious freedom for Quakers.",
  "New England, Middle or Southern colonies?",
  `Which colonial region was known for fishing, timber and shipbuilding? || New England || the Southern Colonies|the Middle Colonies|the Spanish missions || Rocky soil made farming hard there.
Why were the Middle Colonies called the "breadbasket" colonies? || they grew large amounts of wheat and other grains || they made baskets|they baked bread for England only|they had no farms || Their rich soil grew grain.
Large Southern farms that grew cash crops were called... || plantations || ranches|communes|missions || Plantations grew tobacco, rice and indigo.
Who was forced to work on many Southern plantations? || enslaved Africans || European kings|Pilgrims|French soldiers || Slavery was central to the Southern economy.
Which crop was the main cash crop in colonial Virginia? || tobacco || wheat|coffee|apples || Tobacco was sold to England.
Which colony was founded by William Penn as a haven for Quakers? || Pennsylvania || Georgia|Massachusetts|Virginia || Penn promised religious freedom.
Massachusetts was part of which colonial region? || New England || the Middle Colonies|the Southern Colonies|New Spain || Boston was its main port.
Rice and indigo were important crops in... || South Carolina || New Hampshire|Connecticut|New York || Its warm, wet lowlands suited rice.
A good grown to sell for money, rather than to eat at home, is a... || cash crop || subsistence crop|harvest moon|tax || Tobacco was a cash crop.
New York and New Jersey were part of the... || Middle Colonies || New England Colonies|Southern Colonies|Spanish colonies || The Middle Colonies were very diverse.
Why was farming hard in New England? || rocky soil and long, cold winters || too much sunshine|no rivers|deserts everywhere || Colonists turned to the sea instead.`));

add(F("founding", "Founding documents",
  "The **Declaration of Independence**, adopted on **July 4, 1776**, announced that the colonies were free from British rule. Its main author, **Thomas Jefferson**, wrote that all people have rights to **life, liberty and the pursuit of happiness**.\n\nThe first national government was set up by the **Articles of Confederation**. It was weak: Congress could not collect taxes or regulate trade well.\n\nIn **1787**, delegates met in **Philadelphia** and wrote the **U.S. Constitution**, which created a stronger federal government with three branches. **James Madison** is called the \"Father of the Constitution\". The **Bill of Rights** was added in **1791**.",
  "Which document, which year, which purpose?",
  `On what date was the Declaration of Independence adopted? || July 4, 1776 || December 25, 1776|July 4, 1787|January 1, 1800 || Americans celebrate Independence Day on July 4.
Who was the main author of the Declaration of Independence? || Thomas Jefferson || George Washington|Benjamin Franklin|Abraham Lincoln || Jefferson drafted it.
The Declaration says people have rights to life, liberty and... || the pursuit of happiness || a free farm|a king|endless money || These are called unalienable rights.
The first plan of government for the United States was the... || Articles of Confederation || Bill of Rights|Mayflower Compact|Magna Carta || It was replaced by the Constitution.
A main weakness of the Articles of Confederation was that Congress could not... || collect taxes || hold meetings|write letters|name the country || Without taxes it could not pay debts.
In what city was the Constitution written in 1787? || Philadelphia || Boston|New York|Washington, D.C. || Washington, D.C. did not exist yet.
Who is called the "Father of the Constitution"? || James Madison || John Adams|Paul Revere|Patrick Henry || Madison planned much of it.
The first ten amendments to the Constitution are the... || Bill of Rights || Articles of Confederation|Federalist Papers|Declaration of Sentiments || They were added in 1791.
Which document begins with "We the People"? || the U.S. Constitution || the Declaration of Independence|the Articles of Confederation|the Mayflower Compact || These words open the Preamble.
The Declaration of Independence explained why the colonies were breaking away from... || Great Britain || France|Spain|Canada || King George III ruled Britain.
Who led the Constitutional Convention as its president? || George Washington || Thomas Jefferson|King George III|Benedict Arnold || Washington was later the first president.`));

add(F("newNation", "The early republic",
  "**George Washington** became the first president in **1789**. He set examples later presidents followed, such as serving only two terms.\n\nIn **1803**, President **Thomas Jefferson** bought the huge **Louisiana Territory** from **France**, about doubling the size of the country. He sent **Meriwether Lewis** and **William Clark** to explore it; **Sacagawea**, a Lemhi Shoshone woman, helped guide and translate.\n\nThe **War of 1812** was fought against Britain. During it, Francis Scott Key wrote the poem that became the national anthem, **\"The Star-Spangled Banner\"**.",
  "Which president, which year, which event?",
  `Who was the first president of the United States? || George Washington || John Adams|Thomas Jefferson|Abraham Lincoln || He took office in 1789.
From which country did the U.S. buy the Louisiana Territory in 1803? || France || Spain|Great Britain|Mexico || Napoleon sold it to raise money.
Which president made the Louisiana Purchase? || Thomas Jefferson || George Washington|James Madison|Andrew Jackson || It roughly doubled the nation's size.
Who led the expedition to explore the Louisiana Territory? || Lewis and Clark || Columbus and Magellan|Washington and Adams|Boone and Crockett || They set out in 1804.
Which Lemhi Shoshone woman helped guide and translate for Lewis and Clark? || Sacagawea || Pocahontas|Harriet Tubman|Betsy Ross || She travelled with her baby son.
The War of 1812 was fought between the U.S. and... || Great Britain || France|Spain|Mexico || It ended in 1815.
The poem that became the U.S. national anthem was written during the War of 1812 by... || Francis Scott Key || Paul Revere|Thomas Paine|Betsy Ross || It became 'The Star-Spangled Banner'.
How many terms did George Washington serve as president? || two || one|three|four || He chose to step down after two terms.
Who was the second president of the United States? || John Adams || Thomas Jefferson|James Monroe|Andrew Jackson || Adams served from 1797 to 1801.
The city chosen as the permanent national capital was... || Washington, D.C. || Philadelphia|New York City|Boston || The government moved there in 1800.
The Louisiana Purchase about ___ the size of the United States. || doubled || halved|tripled overnight|did not change || It added about 828,000 square miles.`));

add(C("patriotLoyalist", "Patriot or Loyalist?",
  "During the American Revolution, colonists disagreed. **Patriots** wanted independence from Britain. **Loyalists** (also called Tories) wanted to stay loyal to the British king.\n\nPatriots objected to **taxation without representation**, since colonists had no members in Parliament. Many Loyalists feared war, depended on trade with Britain or believed the king was the rightful ruler.\n\nExample: Patrick Henry's famous words \"Give me liberty, or give me death!\" express a Patriot view.",
  "Does the speaker want independence, or loyalty to the king?",
  ["Patriot", "Loyalist"], (c) => `Select every statement a **${c}** would most likely make.`,
  `No taxation without representation! || Patriot || Colonists wanted a say in their taxes.
The colonies should be free and independent states. || Patriot || That is the goal of the Declaration.
Give me liberty, or give me death! || Patriot || Patrick Henry spoke for independence.
I will join the Continental Army under General Washington. || Patriot || Washington led the Patriot army.
We should boycott British tea until the taxes end. || Patriot || Boycotts protested British taxes.
The king is our rightful ruler, and we owe him our loyalty. || Loyalist || Loyalists supported King George III.
Breaking from Britain will ruin our trade and bring war. || Loyalist || Many Loyalists feared the costs.
Parliament has the right to tax the colonies. || Loyalist || Patriots denied this.
The British army will protect us; rebellion is a crime. || Loyalist || Loyalists saw the revolution as illegal.
I will move to Canada to stay under British rule. || Loyalist || Many Loyalists left for Canada.`));
