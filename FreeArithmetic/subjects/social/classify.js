// Social studies classification banks (sort items into categories). Original text.
import { C } from "./bankfmt.js";

export const CLASSIFY = {};
const add = (b) => { CLASSIFY[b.key] = b; };

add(C("needsWants", "Needs and wants",
  "**Needs** are things we must have to live and stay healthy: food, water, clothing, shelter (a home) and care when we are sick.\n\n**Wants** are things that are nice to have but we can live without, like toys, games, candy and a bigger TV.\n\nAsk yourself: *Could I stay alive and healthy without it?* If yes, it is a want.",
  "Could you stay alive and healthy without it?",
  ["need", "want"], (c) => `Select all the **${c}s**.`,
  `food || need || Our bodies need food.
water || need || Everyone needs water to live.
a home to live in || need || Shelter keeps us safe and warm.
warm clothes in winter || need || Clothing protects us from cold.
medicine when you are sick || need || Medicine helps us get well.
clean air || need || We need air to breathe.
a video game || want || A game is fun, but we can live without it.
a toy robot || want || Toys are wants.
candy || want || Candy is a treat, not a need.
a bigger TV || want || We do not need a TV to live.
stickers || want || Stickers are nice to have.
a party balloon || want || A balloon is fun but not needed.`));

add(C("pastPresent", "Long ago and today",
  "Life **long ago** was different from life **today**. People long ago lit homes with candles, travelled by horse and wagon, and washed clothes by hand. Today we use electric lights, cars and washing machines.\n\nSome things have not changed: people still need homes, food and families. But the **tools** and **technology** we use have changed a lot.\n\nAsk: *Did people have electricity, engines and computers for this?*",
  "Does it use electricity, engines or computers? Then it is probably from today.",
  ["long ago", "today"], (c) => `Select all the things from **${c}**.`,
  `writing with a feather quill pen || long ago || Quill pens were used before modern pens.
riding in a horse-drawn wagon || long ago || Wagons were used before cars.
lighting a home with candles and oil lamps || long ago || Candles were used before electric lights.
washing clothes on a washboard || long ago || Washboards came before washing machines.
churning butter by hand || long ago || Butter was made by hand long ago.
learning in a one-room schoolhouse || long ago || Many children once learned in one room.
cooking every meal over an open fireplace || long ago || Families cooked in fireplaces before stoves.
video calling on a tablet || today || Tablets are modern technology.
charging an electric car at a charging station || today || Charging stations for electric cars are modern.
streaming a movie || today || Streaming needs the internet.
sending a text message || today || Text messages need phones.
heating food in a microwave || today || Microwaves are modern.`));

add(C("landWater", "Land and water",
  "Earth's surface is made of **land** and **water**.\n\nLand features include mountains, hills, valleys, plains, deserts and islands. Water features include oceans, lakes, rivers, ponds and bays.\n\nAn **island** is land, even though water is all around it. A **waterfall** is water falling over the edge of land.",
  "Can you stand on it or swim in it?",
  ["land", "water"], (c) => `Select all the **${c}** features.`,
  `mountain || land || Mountains are high land.
hill || land || Hills are raised land.
valley || land || A valley is low land.
desert || land || Deserts are dry land.
plain || land || Plains are flat land.
island || land || An island is land with water around it.
ocean || water || Oceans are huge bodies of salt water.
lake || water || Lakes are water surrounded by land.
river || water || Rivers are flowing water.
pond || water || A pond is a small body of water.
bay || water || A bay is water curving into land.
waterfall || water || A waterfall is falling water.`));

add(C("goodsServices", "Goods and services",
  "**Goods** are things you can touch that people make or grow, like apples, books and shoes.\n\n**Services** are jobs people do for others, like cutting hair, teaching, fixing cars or delivering mail.\n\nAsk: *Am I paying for a thing, or for someone's work?*",
  "Can you hold it in your hands? Then it is a good.",
  ["good", "service"], (c) => `Select all the **${c}s**.`,
  `an apple || good || An apple is a thing you can hold.
a book || good || A book is a thing.
a bicycle || good || A bicycle is a thing.
a loaf of bread || good || Bread is a good.
a pair of shoes || good || Shoes are goods.
a toy truck || good || A toy is a good.
a box of pencils || good || Pencils are goods.
a haircut || service || A barber does work for you.
a check-up at the doctor || service || The doctor does a job for you.
a bus ride || service || The driver takes you places.
fixing a car || service || A mechanic does the work.
delivering mail || service || Mail carriers provide a service.
teaching a class || service || Teachers provide a service.`));

add(C("producerConsumer", "Producers and consumers",
  "A **producer** makes goods or provides services. A **consumer** buys and uses goods and services.\n\nA baker who makes bread is a producer. A family who buys the bread is a consumer. Most people are both: a farmer produces corn, then goes to a store and consumes shoes.\n\nAsk: *Is this person making or selling something, or buying and using it?*",
  "Making/selling = producer. Buying/using = consumer.",
  ["producer", "consumer"], (c) => `Select everyone acting as a **${c}**.`,
  `A baker makes cakes to sell. || producer || The baker makes goods.
A farmer grows corn to sell. || producer || The farmer grows goods.
A tailor sews shirts for customers. || producer || The tailor makes goods.
A potter makes bowls to sell. || producer || The potter makes goods.
A carpenter builds tables for customers. || producer || The carpenter makes goods.
A beekeeper sells honey at the market. || producer || The beekeeper produces honey.
Lily buys a birthday cake. || consumer || Lily buys a good.
Dad buys fuel for the car. || consumer || Dad buys a good.
Ben pays for a haircut. || consumer || Ben buys a service.
Grandma buys tomatoes at the market. || consumer || Grandma buys goods.
Kai pays to ride the bus. || consumer || Kai buys a service.
Ava buys a ticket to a show. || consumer || Ava buys a service.`));

add(C("resources", "Natural, human and capital resources",
  "Producers use three kinds of **resources**.\n\n**Natural resources** come from nature: trees, water, soil, oil and sunlight. **Human resources** are people and the work and skills they bring. **Capital resources** are things people make and use to produce other goods and services, such as tools, machines, trucks and buildings.\n\nAsk: *Did it come from nature, is it a person's work, or is it a made tool?*",
  "Nature, people, or made tools?",
  ["natural", "human", "capital"], (c) => `Select all the **${c}** resources.`,
  `trees in a forest || natural || Trees come from nature.
water in a river || natural || Water is a natural resource.
oil underground || natural || Oil formed in nature.
sunlight || natural || Sunlight comes from nature.
rich soil || natural || Soil is a natural resource.
fish in a lake || natural || Fish come from nature.
a teacher's work || human || People's work is a human resource.
a chef cooking meals || human || The chef's skill is a human resource.
a builder's skills || human || Skills are human resources.
a nurse caring for patients || human || A nurse's work is a human resource.
a tractor || capital || A tractor is a made tool.
a hammer || capital || A hammer is a made tool.
a delivery truck || capital || A truck is a made tool used for work.
a factory machine || capital || Machines are capital resources.
a computer used at work || capital || Work computers are capital.`));

add(C("rightsResp", "Rights and responsibilities",
  "Citizens have **rights**: freedoms and protections that belong to them, like speaking freely, practising their religion and getting a fair trial.\n\nCitizens also have **responsibilities**: duties that help the community, like obeying laws, paying taxes, serving on a jury, and respecting others' rights.\n\nRights and responsibilities go together. When we use our rights, we must respect the same rights of others.",
  "Is it a freedom you have, or a duty you owe?",
  ["right", "responsibility"], (c) => `Select all the **${c === "right" ? "rights" : "responsibilities"}**.`,
  `speaking your mind freely || right || Free speech is a right.
practising your own religion || right || Freedom of religion is a right.
getting a fair trial || right || A fair trial is a right.
gathering peacefully with others || right || Peaceful assembly is a right.
owning property || right || Owning property is a right.
reading news from a free press || right || A free press is a right.
obeying laws || responsibility || Following laws is a duty.
paying taxes || responsibility || Taxes pay for shared services.
serving on a jury when called || responsibility || Jury service is a civic duty.
respecting the rights of others || responsibility || We must respect others' rights.
staying informed about issues || responsibility || Informed citizens make good choices.
taking care of public places || responsibility || Shared places need our care.`));

add(C("govLevels", "Levels of government",
  "The United States has three **levels of government**.\n\nThe **local** government (city, town or county) runs things close to home: libraries, local police and fire departments, trash pickup and city streets. The **state** government handles driver's licences, state highways, state parks and statewide school rules. The **federal** (national) government handles things for the whole country: printing money, the military, the postal service, passports and treaties with other countries.\n\nAsk: *Does this affect my town, my state, or the whole country?*",
  "Town, state, or whole country?",
  ["local", "state", "federal"], (c) => `In the United States, select all the jobs of the **${c}** government.`,
  `running the town library || local || Libraries are run locally.
picking up trash || local || Towns and cities collect trash.
running the city fire department || local || Fire departments are local.
fixing potholes on city streets || local || City streets are local.
issuing driver's licences || state || States issue driver's licences.
building state highways || state || States build their highways.
running state parks || state || States run state parks.
setting statewide rules for public schools || state || States set school standards.
printing money || federal || Only the national government prints money.
making treaties with other countries || federal || Foreign affairs are national.
running the army and navy || federal || The military is national.
running the U.S. Postal Service || federal || The post office is national.
issuing passports || federal || Passports are issued by the national government.`));

add(C("colonies", "The thirteen colonies",
  "The thirteen British colonies in North America (which became the first U.S. states) are often grouped into three regions.\n\nThe **New England** colonies (Massachusetts, New Hampshire, Connecticut, Rhode Island) had rocky soil and cold winters; people fished, built ships and traded. The **Middle** colonies (New York, New Jersey, Pennsylvania, Delaware) had rich farmland and grew so much grain they were called the breadbasket colonies. The **Southern** colonies (Maryland, Virginia, North Carolina, South Carolina, Georgia) had long growing seasons and large plantations growing tobacco and rice, worked by enslaved Africans.",
  "North (New England), middle, or south?",
  ["New England", "Middle", "Southern"], (c) => `Select all the **${c}** colonies.`,
  `Massachusetts || New England || Boston was its main city.
New Hampshire || New England || It is in northern New England.
Connecticut || New England || It is in southern New England.
Rhode Island || New England || Roger Williams founded it.
New York || Middle || New York was taken from the Dutch.
New Jersey || Middle || It lies between New York and Pennsylvania.
Pennsylvania || Middle || William Penn founded it.
Delaware || Middle || It was once part of Pennsylvania's lands.
Maryland || Southern || In this grouping Maryland is Southern: it grew tobacco like Virginia.
Virginia || Southern || Jamestown was founded there in 1607.
North Carolina || Southern || It grew tobacco and naval stores.
South Carolina || Southern || Rice and indigo were major crops.
Georgia || Southern || Founded in 1732, it was the last of the thirteen.`));

add(C("sources", "Primary and secondary sources",
  "A **primary source** was made at the time of an event, usually by someone who was there: diaries, letters, photographs, speeches, original documents and artefacts.\n\nA **secondary source** was made later by someone who studied primary sources: textbooks, encyclopedias, biographies written by others, and documentaries.\n\nAsk: *Was this created by someone who was there, at the time?*",
  "Was it made at the time by someone who was there?",
  ["primary", "secondary"], (c) => `Select all the **${c}** sources.`,
  `a diary written by a soldier during a war || primary || The soldier wrote it at the time.
a photograph taken at the 1963 March on Washington || primary || The photo was taken at the event.
a letter Abigail Adams wrote to John Adams || primary || It was written at the time.
the original Declaration of Independence || primary || It is the original document.
a recording of a speech by the person who gave it || primary || It captures the event itself.
a pottery jar dug up from an ancient city || primary || Artefacts are primary sources.
a newspaper report by a reporter who saw the event that day || primary || An eyewitness wrote it at the time.
an interview with someone who lived through the Dust Bowl || primary || The person experienced it.
a textbook chapter about the Civil War || secondary || It was written later from other sources.
an encyclopedia article about ancient Rome || secondary || It summarises research.
a documentary film made in 2015 about World War I || secondary || It was made long after.
a biography of Harriet Tubman written in 2010 || secondary || The author studied sources later.
a historian's book comparing two ancient empires || secondary || It analyses other sources.
a website summary of the causes of the Great Depression || secondary || It explains events later.`));

add(C("federalism", "Federalism: dividing powers",
  "Under **federalism** in the United States, the U.S. Constitution divides power between the national government and the states.\n\n**Delegated** (enumerated) powers belong to the national government: coining money, declaring war, making treaties, regulating trade between states and with other countries, and running the post office. **Reserved** powers, protected by the 10th Amendment, belong to the states: running elections, setting up schools and local governments, and issuing licences. **Concurrent** powers are shared by both: taxing, borrowing money, setting up courts, and making and enforcing laws.",
  "National only, states only, or both?",
  ["delegated (national)", "reserved (state)", "concurrent (shared)"], (c) => `Select all the **${c}** powers.`,
  `coining money || delegated (national) || Only Congress coins money.
declaring war || delegated (national) || Only Congress can declare war.
making treaties || delegated (national) || Foreign relations are national.
regulating trade between states || delegated (national) || This is the commerce power.
establishing post offices || delegated (national) || Article I gives this to Congress.
running elections || reserved (state) || States conduct elections.
setting up public schools || reserved (state) || Education is a state power.
issuing marriage licences || reserved (state) || States license marriages.
creating local governments || reserved (state) || States create counties and cities.
issuing driver's licences || reserved (state) || States license drivers.
collecting taxes || concurrent (shared) || Both levels tax.
borrowing money || concurrent (shared) || Both levels can borrow.
establishing courts || concurrent (shared) || Both have court systems.
making and enforcing laws || concurrent (shared) || Both pass laws.
chartering banks || concurrent (shared) || Both can charter banks.`));

add(C("fiscalMonetary", "Fiscal and monetary policy",
  "**Fiscal policy** is the use of government **taxes and spending** to influence the economy. In the U.S. it is set by Congress and the President.\n\n**Monetary policy** is the management of **interest rates and the money supply** by the central bank, the Federal Reserve. Its tools include the federal funds rate target, open-market purchases and sales of government bonds, the discount rate and reserve requirements.\n\nAsk: *Is Congress taxing or spending, or is the Fed changing money and interest rates?*",
  "Congress (taxes/spending) or the Fed (money/interest rates)?",
  ["fiscal", "monetary"], (c) => `Select all the examples of **${c}** policy.`,
  `Congress cuts income tax rates. || fiscal || Taxes are fiscal policy.
The government spends more on highways. || fiscal || Spending is fiscal policy.
The government sends stimulus checks to households. || fiscal || Transfers are fiscal policy.
Congress increases defence spending. || fiscal || Spending is fiscal policy.
Congress creates a new tax credit for families. || fiscal || Tax changes are fiscal policy.
The Fed raises its target for the federal funds rate. || monetary || Interest-rate targets are monetary policy.
The Fed buys government bonds in the open market. || monetary || Open-market operations are monetary policy.
The Fed lowers the discount rate. || monetary || The discount rate is a Fed tool.
The Fed changes the reserve requirement for banks. || monetary || Reserve requirements are a Fed tool.
The Fed sells government bonds to reduce the money supply. || monetary || Bond sales are monetary policy.`));

add(C("parlPres", "Parliamentary and presidential systems",
  "In a **presidential system**, the chief executive (president) is elected separately from the legislature for a fixed term and normally cannot be removed except by impeachment. The United States, Mexico, Brazil and Argentina use this system.\n\nIn a **parliamentary system**, the head of government (prime minister) is chosen from and by the legislature and stays in power only while keeping its confidence; a **vote of no confidence** can bring the government down. Ministers usually sit in parliament. The United Kingdom, Canada, Germany, Japan and India use this system.",
  "Is the executive separate from the legislature, or chosen by it?",
  ["parliamentary", "presidential"], (c) => `Select everything that describes or is an example of a **${c}** system.`,
  `The head of government is chosen by the legislature. || parliamentary || The prime minister depends on parliament.
The government can fall after a vote of no confidence. || parliamentary || Parliament can remove the government.
Ministers are usually also members of the legislature. || parliamentary || Executive and legislature are fused.
the United Kingdom || parliamentary || The prime minister leads from Parliament.
Canada || parliamentary || Canada follows the Westminster model.
Japan || parliamentary || The Diet chooses the prime minister.
Germany || parliamentary || The Bundestag elects the chancellor.
India || parliamentary || The Lok Sabha supports the prime minister.
The chief executive is elected separately from the legislature for a fixed term. || presidential || Separate elections define the system.
The executive cannot normally be removed by the legislature except through impeachment. || presidential || Fixed terms protect the executive.
the United States || presidential || The President is elected separately.
Mexico || presidential || Mexico elects a president for six years.
Brazil || presidential || Brazil elects its president directly.
Argentina || presidential || Argentina elects its president directly.`));
