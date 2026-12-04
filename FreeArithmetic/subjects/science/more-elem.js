// FreeArithmetic science, extra skills for Pre-K .. grade 8 (observing, living things, plants, animals,
// habitats, weather, Earth materials, matter, magnets, sound & light, space, body, method & data).
// Generator prefix "sc2.", skill ids "sc2-". Pure ES module, no DOM. All wording is original.
// Exports: GENERATORS, SKILLS, BANKS, CLASSES, SIZE_ORDER, MORSE (tables exported for tests).
import { L, cap, img, fmt, roundTo, numX, mcProblem, bankGen, classifyGen } from "./more-util.js";
import { vocabGen } from "../../engine/vocab.js";
import { GLOSSARY } from "./glossary.js";

const G = {};
G["sc2.vocab"] = vocabGen(GLOSSARY, { label: "science word" });
const tbl = (head, rows) => ({ type: "table", head, rows });
const numP = (o) => ({ keypad: "num", ...o });
const sum = (a) => a.reduce((s, x) => s + x, 0);

/* =================================================================== BANKS (concept questions) */
// [question, correct, [wrongs...], why, emoji?]
export const BANKS = {
  "pk-animal-sounds": { easy: true, lesson: "# Animal sounds\n\nAnimals use sounds to talk to each other. A mother cow moos to call her calf, and a dog barks to say \"someone is here!\"\n\nListen carefully the next time you are outside: can you hear a bird chirping or a dog barking? Scientists **observe** with their ears as well as their eyes.\n\nTry it: make the sound, then name the animal that makes it.",
    hint: "Say the sound out loud. Which animal have you heard make it?",
    items: [
      ["Which animal says **moo**?", "cow", ["cat", "duck", "snake"], "Cows say **moo**.", "🐄"],
      ["Which animal says **quack**?", "duck", ["dog", "cow", "lion"], "Ducks say **quack**.", "🦆"],
      ["Which animal says **woof**?", "dog", ["sheep", "duck", "owl"], "Dogs bark: **woof!**", "🐕"],
      ["Which animal says **meow**?", "cat", ["cow", "horse", "frog"], "Cats say **meow**.", "🐈"],
      ["Which animal says **baa**?", "sheep", ["pig", "dog", "bee"], "Sheep say **baa**.", "🐑"],
      ["Which animal says **oink**?", "pig", ["duck", "cat", "owl"], "Pigs say **oink**.", "🐖"],
      ["Which animal goes **hoot hoot** at night?", "owl", ["cow", "fish", "horse"], "Owls hoot at night.", "🦉"],
      ["Which animal goes **ribbit** near the pond?", "frog", ["sheep", "lion", "dog"], "Frogs croak **ribbit**.", "🐸"],
      ["Which animal goes **buzz** around flowers?", "bee", ["pig", "cow", "duck"], "Bees **buzz** with their wings.", "🐝"],
      ["Which animal **roars**?", "lion", ["duck", "bee", "sheep"], "Lions **roar** loudly.", "🦁"],
      ["Which animal **neighs**?", "horse", ["frog", "owl", "cat"], "Horses **neigh**.", "🐎"],
      ["Which animal **hisses**?", "snake", ["cow", "sheep", "dog"], "Snakes **hiss**.", "🐍"],
    ] },
  "pk-grow-order": { easy: true, lesson: "# How a plant grows\n\nA plant starts as a tiny **seed**. With water, soil and sunshine the seed wakes up and a little **sprout** pokes out.\n\nThe sprout grows leaves and becomes a bigger **plant**. Later many plants grow **flowers**, and flowers can make new seeds.\n\nTry it at home: put a bean on a wet paper towel in a clear cup and watch it sprout over a few days.",
    hint: "Remember: seed, then sprout, then plant, then flower.",
    items: [
      ["What comes **first**?", "a seed", ["a flower", "a tall plant", "a fruit"], "Every plant here starts as a **seed**.", "🫘"],
      ["A seed gets water and sunshine. What grows out of it?", "a sprout", ["a rock", "a shell", "a feather"], "A tiny **sprout** grows from the seed.", "🌱"],
      ["What does a plant need to grow?", "water and sunlight", ["toys and blocks", "candy", "a blanket"], "Plants need **water and sunlight**.", "🌞"],
      ["What comes **after** the sprout?", "a bigger plant with leaves", ["a seed again right away", "an egg", "a puppy"], "The sprout grows into a **bigger plant with leaves**.", "🪴"],
      ["What comes **last**: seed, sprout or flower?", "flower", ["seed", "sprout"], "The **flower** comes last.", "🌸"],
      ["Where do we plant a seed?", "in the soil", ["in the freezer", "in a shoe", "on the roof"], "Seeds go **in the soil**.", "🪏"],
      ["Which grows from a sunflower seed?", "a sunflower", ["an apple tree", "a cactus", "a carrot"], "A sunflower seed grows into a **sunflower**.", "🌻"],
      ["A plant gets no water for many days. What happens?", "it droops and dries out", ["it grows faster", "it turns into a rock", "it starts to sing"], "Without water a plant **droops and dries out**.", "🥀"],
      ["Which part grows down into the soil?", "the roots", ["the flower", "the leaves", "the fruit"], "**Roots** grow down into the soil.", "🌿"],
      ["Is a sprout bigger or smaller than the grown plant?", "smaller", ["bigger", "the same"], "A sprout is **smaller**; it grows bigger over time.", "🌱"],
    ] },
  "pk-colors": { easy: true, lesson: "# Colours in nature\n\nScientists **observe**: they look closely and notice details. Colour is one of the first things we notice.\n\nA ripe strawberry is red, the sky on a sunny day is blue and grass is green. Some things change colour: a banana turns from green to yellow as it ripens, and leaves turn orange in autumn.\n\nTry it: go on a colour walk and find something red, something green and something yellow.",
    hint: "Picture the thing in your mind. What colour do you see?",
    items: [
      ["What colour is grass in spring?", "green", ["purple", "black", "orange"], "Healthy grass is **green**.", "🌿"],
      ["What colour is the sky on a sunny day?", "blue", ["green", "brown", "pink"], "A clear day sky is **blue**.", "☀️"],
      ["What colour is a ripe banana?", "yellow", ["blue", "purple", "black"], "Ripe bananas are **yellow**.", "🍌"],
      ["What colour is a ripe strawberry?", "red", ["blue", "white", "green"], "Ripe strawberries are **red**.", "🍓"],
      ["What colour is fresh snow?", "white", ["green", "red", "orange"], "Fresh snow is **white**.", "❄️"],
      ["What colour is a carrot?", "orange", ["blue", "pink", "black"], "Carrots are **orange**.", "🥕"],
      ["What colour is the night sky?", "dark blue or black", ["bright yellow", "green", "pink"], "At night the sky is **dark**.", "🌙"],
      ["What colour are many leaves in autumn?", "orange, red or yellow", ["blue", "white", "purple and black"], "In autumn many leaves turn **orange, red or yellow**.", "🍂"],
      ["What colour is an unripe (not ready) banana?", "green", ["red", "blue", "pink"], "Unripe bananas are **green**.", "🍌"],
      ["What colour is a lemon?", "yellow", ["purple", "blue", "brown"], "Lemons are **yellow**.", "🍋"],
      ["What colour is mud?", "brown", ["blue", "pink", "white"], "Mud is **brown**.", "🟫"],
    ] },
  "k-body-actions": { easy: true, lesson: "# My body parts\n\nYour body has many parts, and each one has jobs. You **see** with your eyes, **kick** with your feet and **clap** with your hands.\n\nWhen you play soccer you use your legs and feet to run and kick, your eyes to watch the ball and your arms to keep your balance.\n\nTry it: play \"Simon says\": touch your nose, wiggle your fingers, stamp your feet!",
    hint: "Act it out! Which part of your body moves?",
    items: [
      ["Which body part do you use to **kick** a ball?", "feet", ["ears", "nose", "hair"], "You kick with your **feet**.", "⚽"],
      ["Which body part do you use to **clap**?", "hands", ["knees", "eyes", "toes"], "You clap with your **hands**.", "👏"],
      ["Which body part do you use to **chew** food?", "teeth", ["elbows", "ears", "feet"], "Your **teeth** chew food.", "🦷"],
      ["Which body part helps you **see** a rainbow?", "eyes", ["knees", "teeth", "toes"], "You see with your **eyes**.", "👀"],
      ["Which body part helps you **hear** music?", "ears", ["nose", "elbows", "feet"], "You hear with your **ears**.", "🎵"],
      ["Which body part do you use to **smell** a flower?", "nose", ["chin", "knees", "hands"], "You smell with your **nose**.", "🌷"],
      ["Which body part do you **bend** to sit down?", "knees", ["ears", "nose", "teeth"], "Your **knees** bend when you sit.", "🪑"],
      ["Which body part helps you **taste** ice cream?", "tongue", ["elbow", "hair", "feet"], "Your **tongue** tastes food.", "🍦"],
      ["Which body part do you use to **wave** hello?", "hand", ["foot", "nose", "ear"], "You wave with your **hand**.", "👋"],
      ["Which body part **pumps** blood all around your body?", "heart", ["hair", "nails", "eyebrows"], "Your **heart** pumps blood.", "❤️"],
      ["Which body part helps you **think** and remember?", "brain", ["stomach", "knee", "toe"], "Your **brain** thinks and remembers.", "🧠"],
      ["Which body parts fill with air when you **breathe** in?", "lungs", ["bones of the foot", "fingernails", "teeth"], "Your **lungs** fill with air.", "🌬️"],
    ] },
  "k-earth-materials": { easy: true, lesson: "# Rocks, sand, soil and water\n\nThe ground under your feet is made of **Earth materials**. **Rocks** are hard and solid. **Sand** is made of tiny bits of broken rock. **Soil** is dark and crumbly and has bits of old leaves mixed in, which is why plants love it. **Water** flows and fills lakes, rivers and oceans.\n\nAt the beach you can find all four: rocks along the shore, sand under your toes, water in the waves, and soil where the beach grass grows.\n\nTry it: fill a jar with soil and water, shake it, and watch the layers settle.",
    hint: "Is it hard, gritty, crumbly or runny?",
    items: [
      ["I am hard and solid. You can find me on mountains. What am I?", "rock", ["water", "soil", "sand"], "**Rock** is hard and solid.", "🪨"],
      ["I am made of tiny grains. You build castles with me at the beach. What am I?", "sand", ["rock", "water", "soil"], "**Sand** is tiny grains of rock.", "🏖️"],
      ["I am dark and crumbly. Worms live in me and plants grow in me. What am I?", "soil", ["sand", "rock", "water"], "**Soil** is crumbly and full of old plant bits.", "🪱"],
      ["I flow downhill and fill rivers and lakes. What am I?", "water", ["rock", "sand", "soil"], "**Water** flows.", "💧"],
      ["Which Earth material do fish swim in?", "water", ["soil", "sand", "rock"], "Fish swim in **water**.", "🐟"],
      ["Which Earth material is best for planting a garden?", "soil", ["rock", "sand", "a bucket of water"], "**Soil** holds water and food for plants.", "🌻"],
      ["Which Earth material feels gritty and pours like sugar?", "sand", ["rock", "water", "clay soil"], "Dry **sand** is gritty and pours.", "⏳"],
      ["People build walls and statues from this hard material. What is it?", "rock", ["sand", "water", "soil"], "**Rock** is strong and hard.", "🗿"],
      ["Which Earth material soaks into a sponge?", "water", ["rock", "sand", "pebbles"], "A sponge soaks up **water**.", "🧽"],
      ["What is sand made from?", "tiny pieces of broken rock", ["melted snow", "old leaves only", "clouds"], "Sand is **tiny pieces of broken rock**.", "🏝️"],
    ] },
  "1-protect": { lesson: "# How animals stay safe\n\nAnimals have body parts and behaviours that help them stay safe from animals that want to eat them.\n\nA **turtle** hides inside its hard shell. A **porcupine** has sharp quills. A **skunk** sprays a bad smell. Some animals, like a stick insect, use **camouflage**: they blend in with their surroundings so they are hard to see.\n\nEngineers copy these ideas! Helmets work a bit like a turtle's shell, and soldiers wear camouflage clothing.",
    items: [
      ["How does a turtle protect itself?", "it pulls into its hard shell", ["it changes into a bird", "it sprays ink", "it grows taller"], "A turtle **pulls into its hard shell**.", "🐢"],
      ["How do a porcupine's quills help it?", "sharp quills poke attackers", ["they help it fly", "they keep it cool", "they help it swim fast"], "**Sharp quills poke attackers**.", "🦔"],
      ["What does a skunk do when it is scared?", "sprays a bad-smelling liquid", ["sings a song", "digs a hole to the ocean", "turns bright blue"], "A skunk **sprays a bad-smelling liquid**.", "🦨"],
      ["A stick insect looks just like a twig. This is called...", "camouflage", ["hibernation", "migration", "pollination"], "Blending in is **camouflage**.", "🌿"],
      ["How does an octopus escape a predator?", "squirts ink and swims away", ["grows a shell", "climbs a tree", "barks loudly"], "An octopus **squirts ink and swims away**.", "🐙"],
      ["Why are a polar bear's white fur and the snow a good match?", "it blends in with the snow", ["white fur is heavier", "it helps it breathe underwater", "it tastes better"], "White fur **blends in with the snow**.", "🐻‍❄️"],
      ["How does a zebra herd stay safer?", "living in a big group", ["living alone", "sleeping in trees", "eating rocks"], "**Living in a big group** means more eyes watching.", "🦓"],
      ["How do a cactus's spines protect it?", "they stop animals from biting it", ["they make it grow faster", "they catch rain like a cup", "they make it smell nice"], "Spines **stop animals from biting it**.", "🌵"],
      ["How does a rabbit escape a fox?", "it runs and hops away fast", ["it roars", "it hides in a shell", "it sprays ink"], "A rabbit **runs and hops away fast**.", "🐇"],
      ["Why do some frogs have very bright colours?", "to warn that they taste bad or are poisonous", ["to keep warm", "to see in the dark", "to fly better"], "Bright colours can **warn that they taste bad or are poisonous**.", "🐸"],
      ["How does an armadillo protect itself?", "it rolls up in its hard, bony shell", ["it changes colour", "it hops away on one leg", "it spits water"], "An armadillo **rolls up in its hard, bony shell**.", null],
    ] },
  "1-pitch": { lesson: "# High and low sounds\n\nSounds are made by **vibrations**. How high or low a sound is, its **pitch**, depends on how fast something vibrates.\n\nBig, long or loose things vibrate slowly and make **low** sounds, like a big bass drum or a tuba. Small, short or tight things vibrate quickly and make **high** sounds, like a whistle or a tiny bell.\n\nTry it: stretch a rubber band over a box and pluck it. Pull it tighter and pluck again: the sound gets higher!",
    items: [
      ["Which makes a **lower** sound?", "a big drum", ["a small drum", "a tiny bell", "a whistle"], "Big things vibrate slowly: **a big drum** sounds low.", "🥁"],
      ["Which makes a **higher** sound?", "a small bird chirping", ["a lion roaring", "a big truck horn", "a tuba"], "Small things vibrate fast: **a small bird** sounds high.", "🐦"],
      ["A rubber band is pulled tighter. Its sound becomes...", "higher", ["lower", "silent", "the same"], "Tighter bands vibrate faster: **higher**.", null],
      ["Which xylophone bar makes the **highest** note?", "the shortest bar", ["the longest bar", "the widest bar", "all are the same"], "**The shortest bar** vibrates fastest.", "🎶"],
      ["Which voice is usually **lower**?", "a big adult's voice", ["a baby's cry", "a squeaky toy", "a mouse's squeak"], "Bigger vocal cords vibrate slower: **a big adult's voice** is lower.", null],
      ["Which instrument plays **low** notes?", "tuba", ["piccolo", "triangle", "tiny bell"], "The large **tuba** plays low notes.", "🎺"],
      ["Which glass bottle sounds **lower** when you blow across it?", "the one with less water (more air)", ["the one with more water (less air)", "an empty spoon", "they all sound the same"], "More air space vibrates slower: **the one with less water** is lower.", "🍾"],
      ["What makes any sound?", "something vibrating", ["something sleeping", "light shining", "a magnet"], "All sounds come from **something vibrating**.", "🔊"],
      ["Which guitar string sounds **higher**?", "the thin, tight string", ["the thick, loose string", "a string that is not plucked", "all strings sound the same"], "**The thin, tight string** vibrates fastest.", "🎸"],
      ["Which animal sound is **lowest**?", "an elephant's rumble", ["a mouse's squeak", "a cricket's chirp", "a chick's peep"], "**An elephant's rumble** is very low.", "🐘"],
    ] },
  "3-groups": { lesson: "# Why animals live in groups\n\nMany animals live in **groups**, and the group helps each member survive.\n\nWolves hunt in packs to catch animals bigger than themselves. Fish swim in schools, so a predator has trouble picking out one fish. Honeybees divide the work: some collect nectar, some guard the hive, some care for young. Emperor penguins huddle together to stay warm through the Antarctic winter.\n\nLiving in a group also has costs: members must share food, and illness can spread quickly.",
    items: [
      ["Why do wolves hunt in packs?", "together they can catch larger prey", ["to keep their fur clean", "because wolves cannot see", "to make the forest grow"], "Working **together they can catch larger prey**.", "🐺"],
      ["How does swimming in a school help small fish?", "a predator finds it hard to pick out one fish", ["it makes the water warmer", "it helps them breathe air", "it makes them grow legs"], "**A predator finds it hard to pick out one fish**.", "🐟"],
      ["Why do emperor penguins huddle in winter?", "to share body heat and stay warm", ["to hide from the Sun", "to dig for worms", "to lay eggs in trees"], "Huddling lets them **share body heat and stay warm**.", "🐧"],
      ["How do honeybees in a hive share work?", "different bees do different jobs", ["every bee does nothing", "the queen does all the work", "they take turns sleeping all day"], "**Different bees do different jobs**.", "🐝"],
      ["A meerkat stands up and watches while others eat. Why?", "to warn the group about danger", ["to catch rain", "to get a suntan only", "to scare away plants"], "The lookout **warns the group about danger**.", null],
      ["How does living in a herd help elephants protect babies?", "adults surround the young to guard them", ["babies are left alone", "babies hide underwater", "babies can fly away"], "**Adults surround the young to guard them**.", "🐘"],
      ["Ants drag a dead caterpillar far too heavy for any one ant back to their nest. How?", "many ants work together", ["the caterpillar walks there", "the wind does it", "it rolls there by itself"], "**Many ants work together**.", "🐜"],
      ["Why do geese fly in a V shape?", "it saves energy for the birds behind the leader", ["it scares the clouds", "it helps them see underwater", "it keeps them dry"], "The V **saves energy for the birds behind the leader**.", null],
      ["What is one problem with living in a big group?", "members must share food", ["no one can find food at all", "it is always too quiet", "animals forget how to walk"], "Groups **must share food**, and sickness can spread.", null],
      ["Why do musk oxen form a circle with the young in the middle?", "to protect the young from wolves", ["to keep the grass short", "to dance", "to cool off"], "The circle **protects the young from wolves**.", null],
      ["How do zebras in a herd confuse lions?", "their stripes blur together as they run", ["they turn invisible", "they all roar at once", "they climb trees"], "Many striped bodies **blur together as they run**.", "🦓"],
    ] },
  "3-env-change": { lesson: "# When environments change\n\nAn **environment** includes all the living and non-living things around an organism. When it changes, some organisms **survive** and stay, some **move** away, and some **die**.\n\nIf a pond dries up during a drought, fish cannot survive, but frogs might hop to another pond. If a forest is cleared, birds that nested in the trees must find new homes. Changes can also help: a new wetland can bring in ducks, frogs and dragonflies.\n\nScientists watch these changes to protect habitats. Try the *Food web & energy pyramid* lab to see how a change ripples through an ecosystem.",
    items: [
      ["A pond dries up in a drought. What happens to the fish living in it?", "they cannot survive without water", ["they grow legs and walk away", "they start breathing air easily", "nothing changes"], "Fish need water, so **they cannot survive** if it dries up.", "🐟"],
      ["A forest is cut down. What do many birds that nested there do?", "move to find new homes", ["nest on the bare ground happily", "turn into fish", "stop needing homes"], "Birds must **move to find new homes**.", "🌲"],
      ["A very cold winter freezes the top of a lake. What helps fish survive?", "liquid water stays under the ice", ["the fish fly south", "the fish hibernate in trees", "the ice is warm"], "**Liquid water stays under the ice**, so fish can live there.", "🧊"],
      ["Farmers plant a field of flowers next to a town. Which animals will likely increase?", "bees and butterflies", ["sharks", "polar bears", "penguins"], "Flowers feed **bees and butterflies**.", "🌼"],
      ["A new kind of plant spreads and crowds out the plants deer eat. What happens to the deer?", "they have less food and may move or decline", ["they get more food", "nothing at all", "they start eating rocks"], "Less food means deer **may move or decline**.", "🦌"],
      ["A flood covers a meadow for weeks. Which animals are most harmed?", "animals living in burrows underground", ["fish in a river", "ducks", "frogs"], "Water fills burrows, so **underground animals** are harmed.", null],
      ["People build a dam and make a new lake. Which animals may move in?", "ducks and water plants", ["camels", "desert lizards", "scorpions"], "A lake attracts **ducks and water plants**.", "🦆"],
      ["Why might some animals survive a change when others do not?", "they have traits that suit the new conditions", ["they are always the biggest", "they are always the oldest", "luck has nothing to do with it"], "Organisms survive when **they have traits that suit the new conditions**.", null],
      ["A wildfire burns a forest. What usually grows back first?", "grasses and small plants", ["giant old trees", "coral reefs", "cactus forests"], "**Grasses and small plants** sprout first after a fire.", "🔥"],
      ["Sea ice melts earlier each spring. Which animal finds it harder to hunt seals?", "the polar bear", ["the camel", "the toucan", "the rattlesnake"], "**Polar bears** hunt seals from the ice.", "🐻‍❄️"],
    ] },
  "4-plant-structures": { lesson: "# Plant structures and their jobs\n\nPlants cannot run away or go looking for food, so their **structures** (parts) do special jobs.\n\n**Roots** hold the plant in place and soak up water and minerals. **Tubes in the stem** carry water up and sugar around. **Leaves** catch sunlight to make food, and tiny holes in leaves let air in and out. **Thorns** and **spines** protect against hungry animals. Bright **flowers** attract pollinators, and **fruits** help spread seeds.\n\nExample: a rose bush has thorns to stop deer from munching it, and colourful petals to bring in bees. Try the *Photosynthesis lab* to see what leaves do with light.",
    items: [
      ["What is the main job of roots?", "hold the plant and take in water and minerals", ["make seeds", "attract bees", "catch sunlight"], "Roots **hold the plant and take in water and minerals**.", "🌱"],
      ["Why do rose bushes have thorns?", "to protect against animals that eat them", ["to catch rain", "to make food", "to help them float"], "Thorns **protect against animals that eat them**.", "🌹"],
      ["What is the main job of a flower's bright petals?", "attract pollinators like bees", ["store water", "anchor the plant", "breathe for the roots"], "Bright petals **attract pollinators like bees**.", "🌸"],
      ["How does a cactus's thick, waxy skin help it?", "it keeps water from escaping", ["it helps it swim", "it makes it grow taller faster", "it attracts birds to nest"], "A waxy skin **keeps water from escaping** in the desert.", "🌵"],
      ["What carries water from the roots up to the leaves?", "tubes inside the stem", ["the petals", "the seeds", "the thorns"], "**Tubes inside the stem** carry water up.", "🌿"],
      ["What is the job of a juicy fruit?", "to help spread the seeds inside it", ["to catch sunlight", "to pull water from the soil", "to scare away bees"], "Animals eat fruit and **spread the seeds**.", "🍎"],
      ["A pea plant has curly tendrils. What do they do?", "wrap around supports so the plant can climb", ["make the plant taste sweet", "store seeds", "keep the roots warm"], "Tendrils **wrap around supports so the plant can climb**.", null],
      ["What do tiny holes in leaves do?", "let air and water vapour in and out", ["catch insects", "drink soil water", "make seeds"], "The holes **let air and water vapour in and out**.", "🍃"],
      ["What is the job of tree bark?", "protect the trunk from damage and insects", ["make flowers", "collect sunlight for food", "attract bees"], "Bark **protects the trunk from damage and insects**.", "🌳"],
      ["Where does a plant make most of its food?", "in its leaves", ["in its roots", "in its bark", "in its seeds"], "Most food is made **in its leaves**, using sunlight.", "🍃"],
      ["Why do sunflower heads turn toward the Sun while young?", "to get more light for making food", ["to scare birds", "to dry out", "to find water"], "Young sunflowers turn **to get more light for making food**.", "🌻"],
    ] },
  "4-map-patterns": { lesson: "# Earth's patterns on maps\n\nWhen scientists put earthquakes, volcanoes and mountains on a world map, **patterns** jump out.\n\nMost earthquakes and volcanoes happen in long belts along the **edges of tectonic plates**. A huge ring of them circles the Pacific Ocean: the **Ring of Fire**. Long mountain chains form where plates push together, and deep **ocean trenches** form where one plate sinks under another.\n\nExample: Japan, Chile and Alaska all sit on the Ring of Fire and have frequent earthquakes. Try the *Plate boundaries & earthquakes* lab.",
    items: [
      ["Where do most earthquakes happen?", "along the edges of tectonic plates", ["in the exact middle of every continent", "only at the North Pole", "randomly with no pattern"], "Most quakes are **along the edges of tectonic plates**.", "🗺️"],
      ["What is the Ring of Fire?", "a belt of volcanoes and earthquakes around the Pacific Ocean", ["a ring around Saturn", "a desert in Africa", "a type of cloud"], "It is **a belt of volcanoes and earthquakes around the Pacific Ocean**.", "🌋"],
      ["Where do the deepest parts of the ocean (trenches) form?", "where one plate sinks under another", ["in the middle of plates", "near the equator only", "under icebergs"], "Trenches form **where one plate sinks under another**.", "🌊"],
      ["How do tall mountain ranges like the Himalayas form?", "two plates push together", ["rivers pile up sand", "wind blows dirt into heaps", "meteorites land"], "The Himalayas rise where **two plates push together**.", "🏔️"],
      ["Volcanoes on a world map mostly line up...", "in belts near plate boundaries", ["in perfect circles in every country", "only in deserts", "only near the equator"], "Volcanoes form **in belts near plate boundaries**.", "🌋"],
      ["Why does Japan have many earthquakes?", "it sits where several plates meet", ["it is very cold", "it has many rivers", "it is a small country"], "Japan **sits where several plates meet**.", "🗾"],
      ["The Mid-Atlantic Ridge is an underwater mountain chain where...", "plates pull apart and new crust forms", ["two continents crash", "a giant meteor hit", "the ocean is shallowest everywhere"], "At the ridge **plates pull apart and new crust forms**.", null],
      ["Which kind of map helps people plan for earthquakes?", "a map showing where past earthquakes happened", ["a map of pizza shops", "a map of bus routes only", "a star chart"], "**Past earthquake locations** show where future ones are likely.", "📍"],
      ["Which place is LEAST likely to have strong earthquakes?", "the middle of a large, old plate far from edges", ["the coast of Chile", "Alaska", "Indonesia"], "Quakes are rarest **far from plate edges**.", null],
      ["Hawaii's volcanoes are in the middle of a plate. Why?", "they sit over a hot spot of rising magma", ["they are on the Ring of Fire edge", "glaciers melted there", "the plates pushed together"], "Hawaii sits **over a hot spot of rising magma**.", "🌺"],
    ] },
  "5-plant-matter": { lesson: "# Where does a plant's mass come from?\n\nA tiny acorn becomes a huge oak tree. Where does all that wood come from? Most people guess \"the soil\", but experiments show the soil barely changes in mass!\n\nPlants build their bodies mostly from **air and water**. In **photosynthesis**, leaves take in **carbon dioxide** from the air and **water** from the roots, and use **light energy** to make **sugar**. The plant uses that sugar to build leaves, stems and wood. Soil supplies only small amounts of minerals.\n\nTry the *Photosynthesis lab* to change light and carbon dioxide and watch how fast a plant makes sugar.",
    items: [
      ["Most of the mass of a tree comes from...", "carbon dioxide from the air and water", ["the soil it grows in", "sunlight turning into wood", "fertilizer only"], "A tree is built mostly from **carbon dioxide and water**.", "🌳"],
      ["A plant grows in a pot for a year. What happens to the mass of the soil?", "it barely changes", ["it drops to nothing", "it doubles", "it turns into wood"], "The soil mass **barely changes**: the plant got its matter from air and water.", "🪴"],
      ["Which gas do plants take in to make food?", "carbon dioxide", ["oxygen", "helium", "neon"], "Plants take in **carbon dioxide**.", "🍃"],
      ["What do plants get from the soil in small amounts?", "minerals", ["sugar", "light", "carbon dioxide"], "Soil gives small amounts of **minerals**.", "🟫"],
      ["What provides the energy for photosynthesis?", "sunlight", ["the soil", "the wind", "the moon"], "**Sunlight** powers photosynthesis.", "☀️"],
      ["What food do plants make in photosynthesis?", "sugar", ["protein powder", "salt", "chalk"], "Plants make **sugar**.", "🍬"],
      ["Which gas do plants release during photosynthesis?", "oxygen", ["carbon dioxide", "smoke", "steam only"], "Photosynthesis releases **oxygen**.", "🫧"],
      ["Why does a plant kept in the dark for weeks stop growing?", "it cannot make food without light", ["it gets too much water", "the soil disappears", "it becomes an animal"], "Without light **it cannot make food**.", "🌑"],
      ["Which part of a plant mostly takes in carbon dioxide?", "the leaves", ["the roots", "the seeds", "the flowers"], "Air enters through tiny holes in **the leaves**.", "🌿"],
      ["Which two things does a plant combine to make sugar?", "carbon dioxide and water", ["oxygen and soil", "salt and sand", "light and rocks"], "Sugar is made from **carbon dioxide and water**.", "💧"],
    ] },
  "5-separate": { lesson: "# Separating mixtures\n\nIn a **mixture** each substance keeps its own properties, so we can separate them using those properties.\n\nA **magnet** pulls iron out of sand. A **filter** (like a coffee filter) lets water through but holds back sand. A **sieve** sorts pebbles from fine sand by size. **Evaporation** leaves the salt behind when salt water is heated. Oil floats on water, so it can be **skimmed off** the top.\n\nReal example: recycling centres use giant magnets to pull steel cans out of the mixed recycling. Try the *Concentration & molarity* lab to see what happens when water evaporates from a solution.",
    items: [
      ["How can you separate iron filings from sand?", "use a magnet", ["add sugar", "freeze it", "shine a light on it"], "Iron is magnetic, so **use a magnet**.", "🧲"],
      ["How can you get sand out of water?", "pour it through a filter", ["use a magnet", "stir it faster", "add more water"], "A **filter** holds back the sand.", "☕"],
      ["How can you get salt back from salt water?", "let the water evaporate", ["use a magnet", "pour it through a sieve", "shake it"], "**Evaporation** leaves the salt behind.", "🧂"],
      ["How can you separate pebbles from fine sand?", "use a sieve", ["evaporate it", "use a magnet", "dissolve it"], "A **sieve** sorts by size.", null],
      ["Oil and water are mixed. Which method separates them?", "let it settle and skim the oil off the top", ["use a magnet", "use a sieve", "add salt"], "Oil floats, so **skim the oil off the top**.", "🛢️"],
      ["How do recycling centres pull steel cans from mixed trash?", "with big magnets", ["with sieves", "with heat lamps", "by dissolving them"], "Steel is magnetic: **big magnets** pull it out.", "♻️"],
      ["Which property does a filter use to separate a mixture?", "particle size", ["colour", "magnetism", "smell"], "A filter separates by **particle size**.", null],
      ["Why can't a filter separate salt from salt water?", "the dissolved salt passes through with the water", ["salt is magnetic", "salt is too big", "filters only work on oil"], "Dissolved salt particles are tiny, so **they pass through with the water**.", null],
      ["Paper clips and plastic beads are mixed. Fastest way to separate them?", "use a magnet", ["evaporate them", "use a filter with water", "melt them"], "Steel paper clips stick to **a magnet**.", "📎"],
      ["A gold miner swirls gravel and water in a pan. Gold stays at the bottom because it is...", "denser (heavier for its size)", ["magnetic", "lighter than water", "soluble"], "Gold is much **denser**, so it sinks.", "🪙"],
    ] },
  "6-small-bodies": { lesson: "# Comets, asteroids and meteors\n\nBesides planets and moons, the solar system holds many smaller objects.\n\n**Asteroids** are rocky or metal bodies, most of which orbit in the **asteroid belt** between Mars and Jupiter. **Comets** are balls of ice and dust from the far edges of the solar system; near the Sun the ice turns to gas and forms a glowing **tail** that points away from the Sun. A **meteoroid** is a small space rock; when it burns up in our atmosphere we see a streak of light called a **meteor** (a \"shooting star\"); if a piece reaches the ground it is a **meteorite**.\n\nEvery August Earth passes through dust left by a comet, giving the Perseid meteor shower. Try the *Solar system explorer* lab.",
    items: [
      ["Where do most asteroids orbit?", "between Mars and Jupiter", ["between Earth and the Moon", "inside the Sun", "beyond the nearest star"], "Most asteroids are **between Mars and Jupiter**.", "🪨"],
      ["A comet is mostly made of...", "ice and dust", ["solid iron", "burning gas like the Sun", "liquid water oceans"], "Comets are **ice and dust**.", "☄️"],
      ["A space rock burning up in the atmosphere makes a streak of light called a...", "meteor", ["comet", "planet", "nebula"], "The streak is a **meteor**.", "🌠"],
      ["A space rock that lands on Earth's surface is called a...", "meteorite", ["meteor", "comet", "moon"], "One that reaches the ground is a **meteorite**.", null],
      ["Which way does a comet's tail point?", "away from the Sun", ["always toward the Sun", "toward Earth", "straight down"], "Sunlight and solar wind push the tail **away from the Sun**.", "☄️"],
      ["Why does a comet grow a tail as it nears the Sun?", "heat turns its ice into gas", ["it catches fire like wood", "it breaks into planets", "it cools down"], "**Heat turns its ice into gas** and releases dust.", "☀️"],
      ["What causes a meteor shower?", "Earth passing through dust left by a comet", ["the Moon breaking apart", "lightning in space", "a planet exploding"], "Showers happen when **Earth passes through dust left by a comet**.", "🌠"],
      ["How is an asteroid different from a comet?", "asteroids are rocky or metal; comets are icy", ["asteroids are bigger than the Sun", "comets are made of metal", "there is no difference"], "**Asteroids are rocky or metal; comets are icy.**", null],
      ["Is a \"shooting star\" really a star?", "no, it is a small space rock burning up", ["yes, a star falling to Earth", "yes, a baby star", "no, it is a planet"], "A shooting star is **a small space rock burning up**.", "✨"],
      ["Why do most meteoroids never reach the ground?", "they burn up as they rush through the air", ["the Moon catches them", "gravity pushes them away", "they bounce off clouds"], "They **burn up as they rush through the air**: the air in front of them is squeezed and heated until the rock glows and vaporises.", null],
    ] },
  "6-currents": { lesson: "# Ocean currents and climate\n\nOcean water is always moving in giant rivers called **currents**. Winds push surface currents, and differences in temperature and saltiness drive deep currents.\n\nCurrents carry heat around the planet. **Warm currents** flow from the equator toward the poles and warm the coasts they pass. **Cold currents** flow toward the equator and cool coastal air. The **Gulf Stream** carries warm water across the Atlantic, which is one reason western Europe has milder winters than places at the same latitude in Canada.\n\nCold water is denser than warm water and salty water is denser than fresh water, so cold, salty water sinks near the poles and starts the deep **ocean conveyor belt**. Try the *Fronts, pressure & forecasting* lab to see how air and water temperature shape weather.",
    items: [
      ["What mainly drives surface ocean currents?", "wind", ["the Moon's light", "earthquakes", "fish swimming"], "Surface currents are pushed by **wind**.", "🌬️"],
      ["How does a warm current affect a nearby coast?", "it makes the climate milder and warmer", ["it makes it much colder", "it stops all rain", "it has no effect"], "Warm water **makes the climate milder and warmer**.", "🌊"],
      ["Why are western Europe's winters milder than Canada's at the same latitude?", "the warm Gulf Stream current", ["Europe is closer to the Sun", "Canada has no ocean", "Europe has more mountains"], "The **warm Gulf Stream current** brings heat.", "🗺️"],
      ["Which water sinks most easily?", "cold, salty water", ["warm, fresh water", "warm, salty water", "cold, fresh water floating on salty water"], "**Cold, salty water** is densest.", "🧊"],
      ["Where do cold currents usually flow?", "from the poles toward the equator", ["from the equator toward the poles", "straight up into the air", "only in lakes"], "Cold currents flow **from the poles toward the equator**.", null],
      ["What do ocean currents carry around the planet?", "heat energy", ["sand only", "electricity", "sunlight"], "Currents carry **heat energy**.", "🌡️"],
      ["A coast next to a cold current often has...", "cool air and foggy days", ["tropical heat all year", "the warmest water on Earth", "constant thunderstorms"], "Cold water makes **cool air and foggy days**.", "🌫️"],
      ["The slow, worldwide loop of deep ocean water is called the...", "ocean conveyor belt", ["jet stream", "water table", "Ring of Fire"], "It is the **ocean conveyor belt**.", null],
      ["Why does Earth's spin curve currents into big loops?", "the Coriolis effect", ["magnetism", "tides only", "volcanoes"], "The **Coriolis effect** curves moving water.", null],
      ["Warm currents flow from the ______ toward the poles.", "equator", ["poles", "ocean floor", "Moon"], "Warm water starts near the **equator**.", null],
    ] },
  "7-predator-prey": { lesson: "# Predators and prey\n\nA **predator** hunts and eats other animals; its **prey** is the animal it eats. Their populations rise and fall together in a repeating pattern.\n\nWhen prey are plentiful, predators have lots to eat and their numbers grow. More predators eat more prey, so the prey population falls. With less food, the predator population then falls too, which lets the prey recover. On a graph the predator curve rises and falls a little **after** the prey curve.\n\nA famous example is the snowshoe hare and the lynx in Canada, whose numbers cycle about every ten years. Try the *Food web & energy pyramid* lab.",
    items: [
      ["Prey become very plentiful. What usually happens next to the predators?", "their population increases", ["their population drops to zero", "they become prey", "nothing changes"], "More food lets the **predator population increase**.", "🐇"],
      ["Predator numbers rise sharply. What happens next to the prey?", "the prey population decreases", ["the prey population explodes", "the prey become predators", "nothing happens"], "More hunting makes **the prey population decrease**.", "🦊"],
      ["On a predator–prey graph, the predator peak usually comes...", "a little after the prey peak", ["long before the prey peak", "at exactly the same time always", "never"], "Predators respond to food, so their peak is **a little after the prey peak**.", "📈"],
      ["In the lynx and hare cycle, which animal is the prey?", "snowshoe hare", ["lynx", "both", "neither"], "The **snowshoe hare** is eaten by the lynx.", null],
      ["Wolves are removed from a park. What happens to the deer population at first?", "it grows", ["it shrinks", "it stays exactly the same", "all deer leave"], "With fewer predators the deer population **grows**.", "🦌"],
      ["Too many deer then overeat the plants. What happens next?", "food runs short and deer numbers fall", ["the plants grow faster", "the deer turn into predators", "wolves vanish forever"], "When **food runs short deer numbers fall**.", "🌿"],
      ["Which animal is a predator?", "an owl hunting mice", ["a rabbit eating clover", "a cow eating grass", "a caterpillar eating a leaf"], "**An owl hunting mice** is a predator.", "🦉"],
      ["Why do predator and prey populations rarely stay perfectly constant?", "each one's numbers affect the other's", ["animals cannot count", "the Sun changes every day", "plants control everything"], "**Each one's numbers affect the other's**, so they cycle.", null],
      ["A disease kills most of the prey. What happens to predators?", "they decline because food is scarce", ["they increase", "they are not affected", "they switch to eating rocks"], "Predators **decline because food is scarce**.", null],
      ["Which pair is a predator and its prey?", "ladybug and aphid", ["cow and grass farmer", "bee and flower", "tree and bird nest"], "Ladybugs eat aphids: **ladybug and aphid**.", "🐞"],
    ] },
  "8-electromagnet": { lesson: "# Electromagnets\n\nAn electric current makes a **magnetic field** around the wire. Wind the wire into a coil and the field gets stronger; put an iron nail inside the coil and it becomes an **electromagnet**.\n\nYou can make an electromagnet stronger by using **more turns of wire**, a **bigger current** (more battery voltage) or an **iron core**. Unlike a permanent magnet, an electromagnet can be **switched off** by stopping the current, and reversing the current **flips its poles**.\n\nScrapyard cranes use huge electromagnets to lift cars and drop them by switching off the current. Try the *Magnets & electromagnets* lab.",
    items: [
      ["Which change makes an electromagnet stronger?", "adding more turns of wire to the coil", ["using fewer turns of wire", "removing the iron core", "using a weaker battery"], "**More turns of wire** make a stronger field.", "🧲"],
      ["What happens when you switch off the current to an electromagnet?", "it loses most of its magnetism", ["it becomes twice as strong", "its poles become permanent", "it starts glowing"], "No current, **it loses most of its magnetism**.", "🔌"],
      ["What happens if you reverse the direction of the current?", "the north and south poles swap", ["it stops forever", "it gets heavier", "nothing changes"], "Reversing current means **the north and south poles swap**.", null],
      ["Why is an iron nail placed inside the coil?", "iron concentrates the magnetic field", ["iron blocks the current", "iron makes it lighter", "iron keeps it cool"], "Iron **concentrates the magnetic field**.", "🔩"],
      ["Why do scrapyards use electromagnets instead of permanent magnets?", "they can be switched on and off to drop loads", ["they are always weaker", "they never use electricity", "they only lift plastic"], "Electromagnets **can be switched on and off to drop loads**.", "🏗️"],
      ["What does an electric current in a wire create around it?", "a magnetic field", ["sound waves only", "a vacuum", "a gravitational field that repels"], "A current makes **a magnetic field**.", null],
      ["Which device uses an electromagnet to turn electricity into motion?", "an electric motor", ["a candle", "a mirror", "a glass prism"], "**An electric motor** uses electromagnets.", "⚙️"],
      ["A student doubles the battery current through a coil. The electromagnet will most likely...", "pick up more paper clips", ["pick up fewer paper clips", "pick up none at all", "repel all metal"], "More current makes it stronger, so it will **pick up more paper clips**.", "📎"],
      ["Which material makes the best core for an electromagnet?", "iron", ["wood", "plastic", "glass"], "**Iron** is strongly magnetic.", null],
      ["Which of these does NOT change an electromagnet's strength?", "the colour of the wire's insulation", ["the number of coils", "the size of the current", "having an iron core"], "**The colour of the insulation** has no effect.", null],
    ] },
};

/* =================================================================== CLASSIFY sets */
export const CLASSES = {
  "pk-soft-hard": { easy: true, q: "Is {x} **soft** or **hard**?", lesson: "# Soft or hard?\n\nWhen we **touch** things we find out about them. A pillow is **soft**: it squishes when you press it. A rock is **hard**: it does not squish at all.\n\nWe use soft things for comfort, like a blanket at bedtime, and hard things to be strong, like the bricks in a wall.\n\nTry it: press gently on things around you. Does it squish (soft) or stay the same (hard)?",
    cats: { soft: [["a pillow", "🛏️"], ["a cotton ball", null], ["a teddy bear", "🧸"], ["a feather", "🪶"], ["a kitten's fur", "🐱"], ["a sponge", "🧽"], ["a marshmallow", null], ["a wool scarf", "🧣"]],
      hard: [["a rock", "🪨"], ["a metal spoon", "🥄"], ["a brick", "🧱"], ["a wooden table", null], ["a seashell", "🐚"], ["an ice cube", "🧊"], ["a coin", "🪙"], ["a walnut shell", null]] },
    why: { soft: "It squishes when you press it.", hard: "It does not squish when you press it." } },
  "k-moves": { easy: true, q: "What is the main way {x} moves around?", lesson: "# How animals move\n\nAnimals move in many ways, and their bodies fit the way they move. **Fish swim** with fins and tails. **Birds fly** with wings. **Kangaroos hop** on strong back legs. **Snakes slither** on their bellies, and **elephants walk** on four sturdy legs.\n\nAt a zoo, watch the penguins: they waddle on land but they are amazing swimmers in the water!\n\nTry it: move like a frog, a snake and a bird. Which body parts do you use?",
    cats: { swims: [["a fish", "🐟"], ["a shark", "🦈"], ["a whale", "🐋"], ["a dolphin", "🐬"]], flies: [["an eagle", "🦅"], ["a bee", "🐝"], ["a butterfly", "🦋"], ["a bat", "🦇"]],
      hops: [["a kangaroo", "🦘"], ["a rabbit", "🐇"]], slithers: [["a snake", "🐍"], ["a slug", null]], walks: [["an elephant", "🐘"], ["a cow", "🐄"], ["a giraffe", "🦒"], ["a horse", "🐎"]] },
    why: { swims: "It has fins and a tail for moving through water.", flies: "It has wings.", hops: "It has strong back legs for jumping.", slithers: "It has no legs and moves on its belly.", walks: "It moves on legs on the ground." } },
  "k-natural-made": { easy: true, q: "Is {x} **natural** or **made by people**?", lesson: "# Natural or made by people?\n\n**Natural** things come from nature: trees, rocks, rivers, animals and the Sun. Things **made by people** are built or manufactured, like cars, chairs and plastic toys.\n\nMany made things start from natural materials! A wooden chair comes from a tree, and a glass window is made from melted sand.\n\nTry it: look around your room. Can you find three natural things and three things made by people?",
    cats: { natural: [["a tree", "🌳"], ["a rock", "🪨"], ["a river", null], ["a seashell", "🐚"], ["a flower", "🌸"], ["a cloud", "☁️"], ["a pinecone", null], ["an egg laid by a hen", "🥚"]],
      "made by people": [["a car", "🚗"], ["a chair", "🪑"], ["a plastic toy", "🧸"], ["a pencil", "✏️"], ["a bicycle", "🚲"], ["a house", "🏠"], ["a phone", "📱"], ["a glass bottle", "🍾"]] },
    why: { natural: "It comes from nature; no one built it.", "made by people": "People built or manufactured it." } },
  "1-eat-parts": { q: "Which plant part are you eating when you eat {x}?", lesson: "# Plant parts we eat\n\nEvery fruit and vegetable is a part of a plant. When you eat a **carrot** you eat a **root**. **Celery** is a **stem**. **Lettuce** and **spinach** are **leaves**. **Broccoli** is a bunch of tiny **flower** buds. An **apple** is a **fruit**, which holds seeds, and **peas** are **seeds**.\n\nAt dinner, see how many plant parts are on your plate. A salad with tomato, lettuce and sunflower seeds has a fruit, a leaf and seeds!",
    cats: { root: [["a carrot", "🥕"], ["a beet", null], ["a radish", null]], stem: [["celery", null], ["asparagus", null]], leaf: [["lettuce", "🥬"], ["spinach", null], ["cabbage", null]],
      flower: [["broccoli", "🥦"], ["cauliflower", null]], fruit: [["an apple", "🍎"], ["a tomato", "🍅"], ["a cucumber", "🥒"]], seed: [["peas", null], ["sunflower seeds", "🌻"], ["dried kidney beans", null]] },
    why: { root: "It grew under the ground, holding the plant and soaking up water.", stem: "It held the plant up and carried water to the leaves.", leaf: "It is a flat green part that catches sunlight.", flower: "It is a cluster of flower buds.", fruit: "It formed from a flower and holds seeds inside.", seed: "It could grow into a new plant." } },
  "1-signals": { q: "{x}: does this send a message with **light** or with **sound**?", lesson: "# Sending messages with light and sound\n\nPeople have used **light** and **sound** to send messages over distances for a very long time.\n\nA **lighthouse** flashes light to warn ships about rocks. **Traffic lights** tell drivers when to stop and go. A **fire alarm** rings loudly so everyone knows to leave, and a **whistle** gets attention on a sports field.\n\nTry it: with a friend, make up a code using a flashlight: one flash means yes, two flashes mean no.",
    cats: { light: [["A lighthouse beam", "🗼"], ["A traffic light", "🚦"], ["A flashlight blinking a code", "🔦"], ["A car's turn signal", "🚗"], ["A walk / don't walk sign at a crossing", null], ["Fireworks spelling a picture in the sky", "🎆"]],
      sound: [["A fire alarm bell", "🔔"], ["A coach's whistle", null], ["A drum beat", "🥁"], ["A doorbell", null], ["A ship's foghorn", null], ["A rooster crowing at sunrise", "🐓"]] },
    why: { light: "You see the message with your eyes.", sound: "You hear the message with your ears." } },
  "2-food-source": { q: "Does {x} come from a **plant** or an **animal**?", lesson: "# Food from plants and animals\n\nEverything we eat comes, in the end, from **plants** or **animals**. Bread is made from wheat (a plant), and rice and apples are plants too. Milk, cheese and eggs come from animals. Even honey comes from an animal: bees make it from flower nectar.\n\nA pizza has both: the crust and tomato sauce come from plants, and the cheese comes from cows' milk.\n\nTry it: list everything in your lunch and sort it into plant foods and animal foods.",
    cats: { plant: [["bread", "🍞"], ["rice", "🍚"], ["an apple", "🍎"], ["popcorn", "🍿"], ["peanut butter", "🥜"], ["maple syrup", null], ["cocoa powder (from cacao beans)", null], ["orange juice", "🍊"]],
      animal: [["milk", "🥛"], ["eggs", "🥚"], ["cheese", "🧀"], ["honey", "🍯"], ["butter", "🧈"], ["yogurt", null], ["a fish fillet", "🐟"]] },
    why: { plant: "It is made from part of a plant (seeds, fruit, sap or grain).", animal: "It comes from an animal or is made by one." } },
  "2-salt-fresh": { q: "Is {x} **salt water** or **fresh water**?", lesson: "# Salt water and fresh water\n\nMost of Earth's water is **salt water** in the oceans and seas. You cannot drink it, because it has a lot of salt dissolved in it.\n\n**Fresh water** has very little salt. It is found in rivers, most lakes, ponds, rain, snow and the ice of glaciers and icebergs. People, farm animals and many plants depend on fresh water.\n\nExample: an iceberg floats in the salty ocean, but the iceberg itself is frozen fresh water that broke off a glacier.",
    cats: { "salt water": [["the Pacific Ocean", "🌊"], ["the Atlantic Ocean", null], ["the Dead Sea", null], ["the Great Salt Lake", null], ["the water in an ocean tide pool", "🦀"]],
      "fresh water": [["a river", null], ["a pond", "🐸"], ["rain", "🌧️"], ["a glacier", "🏔️"], ["an iceberg", "🧊"], ["a mountain stream", null], ["melted snow", "❄️"]] },
    why: { "salt water": "It has a lot of salt dissolved in it.", "fresh water": "It has very little salt." } },
  "2-mass-units": { q: "Would you measure the mass of {x} in **grams** or **kilograms**?", lesson: "# Grams or kilograms?\n\nMass tells how much matter something has. We measure small, light things in **grams** (g) and heavy things in **kilograms** (kg). One kilogram is 1000 grams.\n\nA paper clip has a mass of about 1 gram. A big bag of flour is about 1 kilogram, and a bicycle is around 10 to 15 kilograms.\n\nTry it: hold a paper clip in one hand and a litre bottle of water in the other. The bottle is about 1 kilogram!",
    cats: { grams: [["a paper clip", "📎"], ["a grape", "🍇"], ["a pencil", "✏️"], ["a coin", "🪙"], ["an egg", "🥚"], ["a crayon", null], ["a strawberry", "🍓"]],
      kilograms: [["a bicycle", "🚲"], ["a dog", "🐕"], ["a grown-up person", null], ["a watermelon", "🍉"], ["a car", "🚗"], ["a sofa", "🛋️"], ["a big bag of potatoes", "🥔"]] },
    why: { grams: "It is small and light, so grams fit well.", kilograms: "It is heavy, so kilograms fit well." } },
  "6-uni-multi": { q: "Is {x} **unicellular** or **multicellular**?", lesson: "# One cell or many?\n\nAll living things are made of **cells**. A **unicellular** organism is just one cell that does everything: eating, moving and reproducing. Bacteria, amoebas and yeast are unicellular.\n\nA **multicellular** organism is made of many cells, often specialised for different jobs. You are made of tens of trillions of cells! Trees, mushrooms and earthworms are multicellular.\n\nBakers use unicellular yeast to make bread rise. Try the *Cell explorer* lab to look inside cells.",
    cats: { unicellular: [["a bacterium", "🦠"], ["an amoeba", null], ["a paramecium", null], ["baker's yeast", "🍞"], ["a euglena", null], ["a diatom", null]],
      multicellular: [["a mushroom", "🍄"], ["an oak tree", "🌳"], ["a human", null], ["a goldfish", "🐟"], ["moss", null], ["an earthworm", "🪱"], ["giant kelp", null]] },
    why: { unicellular: "Its whole body is a single cell.", multicellular: "Its body is made of many cells." } },
  "7-reproduction": { q: "{x}: is this **sexual** or **asexual** reproduction?", lesson: "# Sexual and asexual reproduction\n\nIn **asexual reproduction** one parent makes offspring that are genetically identical to it. Bacteria split in two (binary fission), yeast and hydra grow buds, and strawberry plants send out runners that root into new plants.\n\nIn **sexual reproduction** two parents each give half of the genetic information, so offspring are a new mix of traits. Flowers making seeds after pollination, and animals such as frogs, fish and dogs, reproduce this way.\n\nAsexual reproduction is fast; sexual reproduction creates **variation**, which helps a species survive changes. Try the *Punnett squares* lab to see how two parents' genes combine.",
    cats: { asexual: [["A bacterium splits into two identical cells", "🦠"], ["Yeast grows a bud that breaks off", null], ["A strawberry plant sends out a runner that roots", "🍓"], ["A potato piece with an eye sprouts a new plant", "🥔"], ["A hydra grows a small hydra from its side", null], ["A gardener grows a new plant from a cutting", "🌿"]],
      sexual: [["Pollen fertilises a flower, which then makes seeds", "🌸"], ["Two dogs have a litter of puppies", "🐕"], ["Frogs' eggs are fertilised in a pond", "🐸"], ["Salmon release eggs and sperm in a river", "🐟"], ["A hen's fertilised egg hatches into a chick", "🐣"]] },
    why: { asexual: "One parent makes offspring with identical genes.", sexual: "Two parents combine their genetic information." } },
  "8-synthetic": { q: "Is {x} a **natural** material or a **synthetic** material?", lesson: "# Natural and synthetic materials\n\n**Natural materials** come straight from plants, animals or the ground with little change: cotton, wool, silk, wood, leather and natural rubber.\n\n**Synthetic materials** are made by people through chemical reactions, often using petroleum or other natural resources as the starting point. Nylon, polyester, most plastics and Kevlar are synthetic.\n\nThe atoms in the starting materials are rearranged to make new substances with useful properties. A raincoat made of nylon is light and waterproof; a wool sweater is warm and breathable. Try the *Molecule builder* lab to see how atoms rearrange.",
    cats: { natural: [["cotton", null], ["wool", "🐑"], ["silk", null], ["wood", "🪵"], ["leather", null], ["natural rubber from tree sap", null]],
      synthetic: [["nylon", null], ["polyester", null], ["polystyrene foam", null], ["Kevlar", null], ["acrylic fibre", null], ["polyethylene plastic", null]] },
    why: { natural: "It comes from a plant or an animal with little change.", synthetic: "It is made by people through chemical reactions." } },
};

/* register bank and classify generators */
for (const [k, b] of Object.entries(BANKS)) G["sc2.b." + k] = bankGen(b);
for (const [k, c] of Object.entries(CLASSES)) G["sc2.c." + k] = classifyGen(c);

/* =================================================================== PROCEDURAL generators */

// Pre-K: bigger / smaller
export const SIZE_ORDER = [["bee", "🐝"], ["mouse", "🐭"], ["rabbit", "🐇"], ["goat", "🐐"], ["horse", "🐎"], ["elephant", "🐘"], ["whale", "🐋"]];
G["sc2.bigSmall"] = {
  lesson: "# Bigger or smaller?\n\nScientists **compare** things. Is it bigger or smaller? Taller or shorter?\n\nA mouse is much smaller than a horse. An elephant is bigger than a horse. A whale in the ocean is bigger than an elephant: it is the biggest animal of all!\n\nTry it: line up your toys from smallest to biggest.",
  gen(r, level) {
    const three = level >= 3;
    const idx = r.sample([...SIZE_ORDER.keys()], three ? 3 : 2).sort((a, b) => a - b);
    const want = level === 2 || level === 4 ? "smaller" : "bigger";
    const ansIdx = want === "bigger" ? idx[idx.length - 1] : idx[0];
    const word = three ? (want === "bigger" ? "biggest" : "smallest") : want;
    const names = idx.map((i) => SIZE_ORDER[i][0]);
    const p = mcProblem(r, { q: `${idx.map((i) => SIZE_ORDER[i][1]).join(" ")}\n\nWhich animal is **${word}**?`, correct: SIZE_ORDER[ansIdx][0], wrongs: names.filter((n) => n !== SIZE_ORDER[ansIdx][0]), n: names.length, eliminate: false,
      hints: ["Picture each animal standing next to you.", `Think: could one fit inside the other?`],
      steps: [`From smallest to biggest: ${names.join(", ")}.`, `**Answer:** ${SIZE_ORDER[ansIdx][0]}`], data: { names, want } });
    return p;
  },
};

// K: weather chart (pictograph)
G["sc2.weatherChart"] = {
  lesson: "# Reading a weather chart\n\nScientists keep track of the weather by recording it every day. A **picture graph** (pictograph) shows how many days had each kind of weather: each picture stands for one day.\n\nTo read it, count the pictures in each row. The row with the most pictures shows the most common weather. To find **how many more**, count both rows and take away.\n\nTry it: make your own weather chart for a month. Was your town sunnier or rainier?",
  gen(r, level) {
    const all = ["sunny", "cloudy", "rainy", "snowy", "windy"];
    const k = level <= 2 ? 3 : 4;
    const labels = r.sample(all, k);
    const hi = L(level, [5, 6, 8, 9, 10]);
    let values;
    for (let t = 0; t < 50; t++) { values = labels.map(() => r.int(1, hi)); if (new Set(values).size === values.length) break; }
    if (new Set(values).size !== values.length) values = labels.map((_, i) => i + 1);
    const ask = level === 1 ? "count" : level === 2 ? "most" : level === 3 ? r.pick(["count", "fewest"]) : level === 4 ? "more" : r.pick(["more", "total"]);
    const visual = { type: "pictograph", labels: labels.map(cap), values, key: 1, icon: "star" };
    const base = "This chart shows the weather for some days. Each star is 1 day.";
    if (ask === "most" || ask === "fewest") {
      const target = ask === "most" ? Math.max(...values) : Math.min(...values);
      const ans = labels[values.indexOf(target)];
      return mcProblem(r, { q: `${base}\n\nWhich kind of weather happened on the **${ask}** days?`, correct: ans, wrongs: labels.filter((l) => l !== ans), n: labels.length, order: labels, visual, eliminate: false,
        hints: ["Count the stars in each row.", `The ${ask === "most" ? "longest" : "shortest"} row is the answer.`], steps: [labels.map((l, i) => `${cap(l)}: ${values[i]}`).join(", ") + ".", `**Answer:** ${ans}`], data: { labels, values, ask } });
    }
    if (ask === "count") {
      const i = r.int(0, labels.length - 1);
      return numP({ q: `${base}\n\nHow many days were **${labels[i]}**?`, a: numX(values[i]), visual, hints: [`Find the ${labels[i]} row.`, "Count its stars one by one."], steps: [`The ${labels[i]} row has ${values[i]} stars.`, `**Answer:** ${values[i]}`], data: { labels, values, ask, i } });
    }
    if (ask === "total") {
      const t = sum(values);
      return numP({ q: `${base}\n\nHow many days are shown on the chart altogether?`, a: numX(t), visual, hints: ["Count the stars in every row.", "Add the rows together."], steps: [`${values.join(" + ")} = ${t}`, `**Answer:** ${t}`], data: { labels, values, ask } });
    }
    const [i, j] = r.sample([...labels.keys()], 2).sort((a, b) => values[b] - values[a]);
    const d = values[i] - values[j];
    return numP({ q: `${base}\n\nHow many **more** days were ${labels[i]} than ${labels[j]}?`, a: numX(d), visual, hints: ["Count both rows.", "Subtract the smaller number from the bigger one."], steps: [`${cap(labels[i])}: ${values[i]}, ${labels[j]}: ${values[j]}.`, `${values[i]} − ${values[j]} = ${d}`, `**Answer:** ${d}`], data: { labels, values, ask, i, j } });
  },
};

// Generic "data table" generator factory for experiment / observation tables.
// spec: { lesson, make(r, level) -> { head:[xLabel,yLabel], xs, ys, xUnit, yUnit, context, xWord, yWord } , asks: [...per level] }
function tableQuestion(r, level, t, asks) {
  const ask = r.pick(L(level, asks));
  const { xs, ys, head, context, xName, yName, yUnit } = t;
  const visual = tbl(head, xs.map((x, i) => [String(x), fmt(ys[i])]));
  const base = `${context}`;
  const data = { xs, ys, ask };
  const yu = yUnit ? " " + yUnit : "";
  if (ask === "maxX" || ask === "minX") {
    const target = ask === "maxX" ? Math.max(...ys) : Math.min(...ys);
    const ans = String(xs[ys.indexOf(target)]);
    return mcProblem(r, { q: `${base}\n\nFor which ${xName} was the ${yName} **${ask === "maxX" ? "greatest" : "least"}**?`, correct: ans, wrongs: xs.map(String).filter((x) => x !== ans), n: Math.min(xs.length, L(level, [3, 3, 4, 4, 5])), order: xs.map(String), visual, eliminate: false,
      hints: [`Look down the ${yName} column.`, `Find the ${ask === "maxX" ? "biggest" : "smallest"} number, then read across.`], steps: [`The ${ask === "maxX" ? "greatest" : "least"} ${yName} is ${fmt(target)}${yu}, at ${ans}.`, `**Answer:** ${ans}`], data });
  }
  if (ask === "read") {
    const i = r.int(0, xs.length - 1);
    return numP({ q: `${base}\n\nWhat was the ${yName} for ${xs[i]}?`, a: numX(ys[i], yUnit), visual, hints: [`Find ${xs[i]} in the first column.`, "Read across to the second column."], steps: [`At ${xs[i]} the ${yName} is ${fmt(ys[i])}${yu}.`, `**Answer:** ${fmt(ys[i])}`], data: { ...data, i } });
  }
  if (ask === "range") {
    const d = roundTo(Math.max(...ys) - Math.min(...ys), 4);
    return numP({ q: `${base}\n\nWhat is the **range** of the ${yName} values (greatest minus least)?`, a: numX(d, yUnit), visual, hints: ["Find the greatest and the least values.", "Subtract: greatest − least."], steps: [`${fmt(Math.max(...ys))} − ${fmt(Math.min(...ys))} = ${fmt(d)}`, `**Answer:** ${fmt(d)}`], data });
  }
  if (ask === "diff") {
    const [i, j] = r.sample([...xs.keys()], 2).sort((a, b) => a - b);
    const d = roundTo(Math.abs(ys[i] - ys[j]), 4);
    return numP({ q: `${base}\n\nHow big is the difference between the ${yName} at ${xs[i]} and at ${xs[j]}?`, a: numX(d, yUnit), visual, hints: ["Read both values from the table.", "Subtract the smaller from the bigger."], steps: [`${fmt(Math.max(ys[i], ys[j]))} − ${fmt(Math.min(ys[i], ys[j]))} = ${fmt(d)}`, `**Answer:** ${fmt(d)}`], data: { ...data, i, j } });
  }
  if (ask === "mean") {
    const exact = sum(ys) / ys.length, whole = Number.isInteger(roundTo(exact, 6));
    const m = roundTo(exact, whole ? 0 : 1);
    return numP({ q: `${base}\n\nWhat is the **mean** (average) ${yName}?${whole ? "" : " Round to one decimal place."}`, a: whole ? numX(m, yUnit) : { kind: "num", value: m, tol: 0.1, ...(yUnit ? { unit: yUnit } : {}) }, visual, hints: ["Add all the values.", `Divide the total by ${ys.length}.`], steps: [`(${ys.map(fmt).join(" + ")}) ÷ ${ys.length} = ${fmt(sum(ys))} ÷ ${ys.length} = ${fmt(m)}`, `**Answer:** ${fmt(m)}`], data });
  }
  if (ask === "total") {
    const s = roundTo(sum(ys), 4);
    return numP({ q: `${base}\n\nWhat is the **total** ${yName} for all the rows?`, a: numX(s, yUnit), visual, hints: ["Add every value in the second column."], steps: [`${ys.map(fmt).join(" + ")} = ${fmt(s)}`, `**Answer:** ${fmt(s)}`], data });
  }
  if (ask === "trend") {
    const up = ys[ys.length - 1] > ys[0];
    const correct = up ? `as the ${xName} increases, the ${yName} increases` : `as the ${xName} increases, the ${yName} decreases`;
    const other = up ? `as the ${xName} increases, the ${yName} decreases` : `as the ${xName} increases, the ${yName} increases`;
    return mcProblem(r, { q: `${base}\n\nWhich statement describes the pattern in the data?`, correct, wrongs: [other, `the ${yName} stays the same for every ${xName}`, `there is no way to tell from the table`], n: 4, visual,
      hints: ["Compare the first row with the last row.", `Does the ${yName} go up or down?`], steps: [`${yName} goes from ${fmt(ys[0])} to ${fmt(ys[ys.length - 1])}.`, `**Answer:** ${correct}`], data: { ...data, up } });
  }
  throw new Error("unknown ask " + ask);
}
// strictly monotone integer sequence
function mono(r, n, start, stepLo, stepHi, dir = 1) {
  const out = [start];
  for (let i = 1; i < n; i++) out.push(out[i - 1] + dir * r.int(stepLo, stepHi));
  return out;
}

// Grade 1: daylight hours
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYLIGHT = [9, 10, 12, 13, 14, 15, 15, 14, 12, 11, 10, 9]; // rough mid-northern-latitude pattern, whole hours
G["sc2.daylight"] = {
  lesson: "# Daylight through the year\n\nThe Sun does not shine for the same number of hours every day. In places north of the equator, summer days (June and July) are **long** and winter days (December and January) are **short**. In spring and autumn day and night are about equal: around 12 hours each.\n\nScientists find this pattern by measuring daylight and writing it in a table. You can read a table by finding a row and reading across.\n\nTry the *Reasons for the seasons* lab to see why the length of the day changes.",
  gen(r, level) {
    let ids;
    for (let t = 0; t < 60; t++) { ids = r.sample([...MONTHS.keys()], L(level, [3, 3, 4, 4, 5])).sort((a, b) => a - b); const v = ids.map((i) => DAYLIGHT[i]); if (new Set(v).size === v.length) break; }
    const xs = ids.map((i) => MONTHS[i]), ys = ids.map((i) => DAYLIGHT[i]);
    return tableQuestion(r, level, { xs, ys, head: ["Month", "Hours of daylight"], context: "A class measured how many hours of daylight their town had on one day in each of these months.", xName: "month", yName: "hours of daylight", yUnit: "hours" },
      [["maxX"], ["minX", "read"], ["maxX", "minX", "read"], ["diff"], ["diff", "range"]]);
  },
};

// Grade 2: plant growth bars
G["sc2.plantGraph"] = {
  lesson: "# Reading a plant growth graph\n\nIn an investigation, students grew bean plants in different conditions and measured their heights. A **bar graph** shows each plant's height as a bar: the taller the bar, the taller the plant.\n\nTo read a bar, look at the top of the bar and follow across to the number on the side. To compare, subtract the heights.\n\nPlants with sunlight and water usually grow tallest. Try the *Photosynthesis lab* to test what plants need.",
  gen(r, level) {
    const conds = ["sun and water", "shade and water", "sun, no water", "lamp light and water", "dark closet"];
    const k = level <= 2 ? 3 : 4;
    const labels = r.sample(conds, k);
    let ys;
    for (let t = 0; t < 50; t++) { ys = labels.map(() => r.int(1, L(level, [10, 12, 15, 20, 25]))); if (new Set(ys).size === ys.length) break; }
    if (new Set(ys).size !== ys.length) ys = labels.map((_, i) => 2 * i + 3);
    const ask = r.pick(L(level, [["maxX"], ["minX", "read"], ["read", "diff"], ["diff", "total"], ["diff", "range"]]));
    const p = tableQuestion(r, level, { xs: labels, ys, head: ["Plant", "Height (cm)"], context: "Students grew one bean plant in each condition for two weeks. The graph shows the heights in centimetres.", xName: "condition", yName: "height", yUnit: "cm" }, [[ask], [ask], [ask], [ask], [ask]]);
    p.visual = { type: "bars", labels, values: ys, yLabel: "cm", title: "Plant height" };
    return p;
  },
};

// Grade 2: biodiversity count
const POND = ["frog", "duck", "dragonfly", "turtle", "fish", "snail", "heron", "beetle", "tadpole"];
G["sc2.biodiversity"] = {
  lesson: "# Counting kinds of living things\n\n**Biodiversity** means the variety of living things in a place. A habitat with many different **kinds** of plants and animals has high biodiversity.\n\nTo measure it, scientists do not just count animals: they count how many **different kinds** they see. Five ducks are one kind; a duck, a frog and a turtle are three kinds.\n\nA healthy pond might have frogs, fish, snails, dragonflies and ducks. Try it: walk around a park and make a list of every different kind of living thing you spot.",
  gen(r, level) {
    const mk = () => { const k = r.int(2, L(level, [3, 4, 5, 6, 7])); const kinds = r.sample(POND, k); const seen = kinds.slice(); const extra = r.int(1, L(level, [2, 3, 4, 5, 6])); for (let i = 0; i < extra; i++) seen.push(r.pick(kinds)); return r.shuffle(seen); };
    const A = mk();
    const kindsA = new Set(A).size;
    if (level <= 2) {
      return numP({ q: `Students wrote down every animal they saw at a pond:\n\n*${A.join(", ")}*\n\nHow many **different kinds** of animals did they see?`, a: numX(kindsA), hints: ["Cross out repeats: count each kind only once.", "Make a list with each animal name written once."], steps: [`Different kinds: ${[...new Set(A)].join(", ")}.`, `**Answer:** ${kindsA}`], data: { A, mode: "count" } });
    }
    let B; for (let t = 0; t < 40; t++) { B = mk(); if (new Set(B).size !== kindsA) break; }
    if (new Set(B).size === kindsA) B = [...new Set(A)].slice(0, Math.max(1, kindsA - 1));
    const kindsB = new Set(B).size;
    if (level === 5) {
      const d = Math.abs(kindsA - kindsB);
      return numP({ q: `Two ponds were surveyed.\n\n**Pond A:** *${A.join(", ")}*\n\n**Pond B:** *${B.join(", ")}*\n\nHow many more different kinds were seen at the pond with **more** biodiversity?`, a: numX(d), hints: ["Count the different kinds at each pond.", "Subtract the smaller count from the bigger."], steps: [`Pond A: ${kindsA} kinds. Pond B: ${kindsB} kinds.`, `Difference: ${d}`, `**Answer:** ${d}`], data: { A, B, mode: "diff" } });
    }
    const ans = kindsA > kindsB ? "Pond A" : "Pond B";
    return mcProblem(r, { q: `Two ponds were surveyed.\n\n**Pond A:** *${A.join(", ")}*\n\n**Pond B:** *${B.join(", ")}*\n\nWhich pond has **more biodiversity** (more different kinds of animals)?`, correct: ans, wrongs: [ans === "Pond A" ? "Pond B" : "Pond A"], n: 2, order: ["Pond A", "Pond B"], eliminate: false,
      hints: ["Do not count repeats.", "Count the different kinds at each pond."], steps: [`Pond A: ${kindsA} kinds. Pond B: ${kindsB} kinds.`, `**Answer:** ${ans}`], data: { A, B, mode: "which" } });
  },
};

// Grade 3: temperature data
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
G["sc2.tempData"] = {
  lesson: "# Weather data: highs, lows and averages\n\nMeteorologists record the temperature every day. From a table they can find the **warmest** and **coldest** days, the **range** (warmest minus coldest), and the **mean** or average (add all the temperatures, then divide by how many there are).\n\nExample: if Monday was 20 °C, Tuesday 24 °C and Wednesday 22 °C, the range is 24 − 20 = 4 °C and the mean is (20 + 24 + 22) ÷ 3 = 22 °C.\n\nRecords like these, kept for many years, describe a place's **climate**. Try the *Fronts, pressure & forecasting* lab.",
  gen(r, level) {
    const n = L(level, [3, 4, 4, 5, 5]);
    let ys;
    for (let t = 0; t < 80; t++) {
      ys = Array.from({ length: n }, () => r.int(L(level, [10, 5, 0, -3, -5]), L(level, [25, 28, 30, 32, 34])));
      if (new Set(ys).size === n && (level < 5 || sum(ys) % n === 0)) break;
    }
    if (level === 5 && sum(ys) % n !== 0) ys[n - 1] -= sum(ys) % n;
    if (new Set(ys).size !== n) ys = ys.map((y, i) => y + i * 7);
    const xs = DAYS.slice(0, n);
    return tableQuestion(r, level, { xs, ys, head: ["Day", "High temperature (°C)"], context: "A weather station recorded these high temperatures.", xName: "day", yName: "temperature", yUnit: "°C" },
      [["maxX"], ["minX", "read"], ["range"], ["diff", "range"], ["mean"]]);
  },
};

// Grade 3: magnet and distance
G["sc2.magnetDistance"] = {
  lesson: "# Magnets and distance\n\nA magnet's pull gets **weaker** as you move farther away from it. Up close a magnet can pick up a chain of paper clips; a few centimetres away it may not hold even one.\n\nScientists test this by changing one thing (the **distance**) and measuring the result (how many paper clips the magnet can hold through a gap). The pattern is clear: the bigger the distance, the weaker the force.\n\nThat is why a fridge magnet holds a paper note but falls off if you put a thick book in between. Try the *Magnets & electromagnets* lab.",
  gen(r, level) {
    const n = L(level, [3, 4, 4, 5, 5]);
    const xs = Array.from({ length: n }, (_, i) => `${i + 1} cm`);
    const ys = mono(r, n, r.int(n * 2 + 4, n * 3 + 10), 1, 4, -1).map((y) => Math.max(0, y));
    for (let i = 1; i < n; i++) if (ys[i] >= ys[i - 1]) ys[i] = Math.max(0, ys[i - 1] - 1);
    return tableQuestion(r, level, { xs, ys, head: ["Distance from magnet", "Paper clips held"], context: "A student measured how many paper clips a magnet could hold at different distances.", xName: "distance", yName: "number of paper clips" },
      [["maxX", "read"], ["minX", "read"], ["diff", "trend"], ["diff", "trend"], ["trend", "range", "total"]]);
  },
};

// Grade 3: variation in traits
const TRAIT_SETS = [["bean pod", "bean pods", "length", "cm", 6, 14], ["sunflower", "sunflowers", "height", "cm", 90, 180], ["leaf", "oak leaves", "length", "cm", 8, 16], ["puppy", "puppies in one litter", "mass", "g", 300, 500]];
G["sc2.traitVariation"] = {
  lesson: "# Variation in traits\n\nIndividuals of the same kind of living thing are **not all identical**. Bean pods from one plant have different lengths; puppies in one litter have different masses. These differences are called **variation**.\n\nScientists measure variation by recording many individuals and finding the **longest**, **shortest** and **range**. Variation matters: in a drought, a plant with longer roots might survive while others do not.\n\nTry the *Natural selection* lab to see how variation lets a population change over time.",
  gen(r, level) {
    const [one, many, trait, unit, lo, hi] = r.pick(TRAIT_SETS);
    const n = L(level, [3, 4, 5, 5, 5]);
    let ys;
    for (let t = 0; t < 50; t++) { ys = Array.from({ length: n }, () => r.int(lo, hi)); if (new Set(ys).size === n) break; }
    if (new Set(ys).size !== n) ys = ys.map((_, i) => lo + i * 2);
    const xs = Array.from({ length: n }, (_, i) => `${cap(one)} ${String.fromCharCode(65 + i)}`);
    return tableQuestion(r, level, { xs, ys, head: [cap(one), `${cap(trait)} (${unit})`], context: `A student measured the ${trait} of some ${many}.`, xName: one, yName: trait, yUnit: unit },
      [["maxX"], ["minX"], ["range", "diff"], ["range", "diff"], ["range", "mean"].slice(0, 1)]);
  },
};

// Grade 4: Morse code
export const MORSE = { A: ".-", C: "-.-.", D: "-..", E: ".", G: "--.", N: "-.", O: "---", P: ".--.", S: "...", T: "-", I: "..", M: "--", U: "..-" };
const CODE_WORDS = ["CAT", "DOG", "SUN", "TEN", "NET", "POT", "TOP", "SAT", "DOT", "PAN", "NAP", "TAN", "SET", "PET", "PIN", "MAP", "STOP", "SPOT", "POND", "NOTE", "TONE", "MOST", "COAST", "PAINT", "STEM", "MIST", "DIME", "TIME", "MITE", "EMIT", "ITEM", "MEAT", "TEAM", "MATE", "TAME", "PATS", "TAPS", "SPAT", "PAST"];
const morseTex = (w) => w.split("").map((c) => MORSE[c].replace(/\./g, "•").replace(/-/g, "—")).join("  /  ");
G["sc2.morse"] = {
  lesson: "# Sending information with codes\n\nTo send a message over a long distance, people turn words into **patterns** that a wire, a flashlight or a radio can carry. **Morse code** uses short signals (dots •) and long signals (dashes —). For example S is • • • and O is — — —, so SOS is • • • / — — — / • • •.\n\nComputers do the same thing with patterns of 0s and 1s. Every photo or text you send is turned into a code, carried by light, radio waves or electricity, and turned back at the other end.\n\nTry it: tap a word in Morse code on the table and see if a friend can decode it.",
  gen(r, level) {
    const pool = CODE_WORDS.filter((w) => w.length <= L(level, [3, 3, 4, 5, 5]) && (level < 4 || w.length >= 4));
    const word = r.pick(pool);
    const letters = [...new Set(word.split(""))];
    const keyLetters = [...new Set([...letters, ...r.sample(Object.keys(MORSE).filter((c) => !letters.includes(c)), L(level, [1, 2, 2, 3, 3]))])].sort();
    const key = keyLetters.map((c) => `${c} = ${MORSE[c].replace(/\./g, "•").replace(/-/g, "—")}`).join("    ");
    // distractors: other words spelled with key letters, or rearrangements
    const wrongs = CODE_WORDS.filter((w) => w !== word && w.split("").every((c) => keyLetters.includes(c)));
    const perms = [];
    for (let t = 0; t < 30 && perms.length < 6; t++) { const s = r.shuffle(word.split("")).join(""); if (s !== word && !perms.includes(s)) perms.push(s); }
    const n = L(level, [3, 3, 4, 4, 5]);
    return mcProblem(r, { q: `Use the code key to decode the message. Each letter is separated by a slash.\n\n**Key:** ${key}\n\n**Message:** ${morseTex(word)}`, correct: word, wrongs: [...r.shuffle(wrongs), ...perms], n,
      hints: ["Decode one letter at a time.", `The first letter is ${morseTex(word[0])}, which is **${word[0]}**.`], steps: [word.split("").map((c) => `${morseTex(c)} = ${c}`).join(", "), `**Answer:** ${word}`], data: { word, keyLetters } });
  },
};

// Grade 4: metric conversions
const METRIC = [["m", "cm", 100, "length"], ["cm", "mm", 10, "length"], ["km", "m", 1000, "length"], ["kg", "g", 1000, "mass"], ["L", "mL", 1000, "volume"]];
G["sc2.metric"] = {
  lesson: "# Metric conversions\n\nScientists all over the world use the **metric system**, which is built on tens. That makes converting easy: you multiply or divide by 10, 100 or 1000.\n\n1 m = 100 cm, 1 cm = 10 mm, 1 km = 1000 m, 1 kg = 1000 g and 1 L = 1000 mL.\n\nTo go from a **big unit to a small unit**, multiply (there will be more of the small units). To go from a **small unit to a big unit**, divide. Example: a 2 L bottle holds 2 × 1000 = 2000 mL of water.",
  gen(r, level) {
    const [big, small, f, kind] = r.pick(METRIC);
    const down = level <= 2 ? true : r.chance(0.5);
    let v;
    if (down) v = level <= 2 ? r.int(2, 9) : level === 3 ? r.int(11, 60) : roundTo(r.int(12, 95) / 10, 1);
    else v = level <= 3 ? r.int(2, 9) * f : level === 4 ? r.int(11, 60) * f : r.int(12, 95) * f / 10;
    const from = down ? big : small, to = down ? small : big;
    const ans = roundTo(down ? v * f : v / f, 6);
    return numP({ q: `Convert ${fmt(v)} ${from} to ${to}.`, a: numX(ans, to), unit: to,
      hints: [`1 ${big} = ${f} ${small}.`, down ? `Big unit to small unit: multiply by ${f}.` : `Small unit to big unit: divide by ${f}.`],
      steps: [`${fmt(v)} ${down ? "×" : "÷"} ${f} = ${fmt(ans)}`, `**Answer:** ${fmt(ans)} ${to}`], data: { v, from, to, f, down } });
  },
};

// Grade 4: erosion data
G["sc2.erosionData"] = {
  lesson: "# An erosion experiment\n\nStudents built small hills of soil in trays, tilted them to different **slopes**, and poured the same amount of water over each one. Then they weighed how much soil washed off.\n\nThe slope is the variable they **changed**; the soil lost is what they **measured**. Everything else (amount of water, type of soil) stayed the same, so the test was fair.\n\nSteeper slopes make water run faster, and faster water carries away more soil. That is why farmers on hillsides build terraces. Try the *The rock cycle* lab to follow eroded sediment.",
  gen(r, level) {
    const n = L(level, [3, 4, 4, 5, 5]);
    const xs = Array.from({ length: n }, (_, i) => `${(i + 1) * 10}°`);
    const ys = mono(r, n, r.int(5, 20), 4, 15, 1);
    return tableQuestion(r, level, { xs, ys, head: ["Slope", "Soil washed away (g)"], context: "Students poured the same amount of water over soil hills with different slopes and measured the soil washed away.", xName: "slope", yName: "soil washed away", yUnit: "g" },
      [["maxX", "minX"], ["read", "diff"], ["diff", "trend"], ["total", "trend"], ["range", "mean", "trend"]]);
  },
};

// Grade 5: shadow lengths
G["sc2.shadowData"] = {
  lesson: "# Shadows through the day\n\nAs Earth rotates, the Sun seems to move across the sky: it rises in the **east**, is highest around **noon**, and sets in the **west**.\n\nA stick's shadow is **longest** in the early morning and late afternoon, when the Sun is low, and **shortest** around midday, when the Sun is highest. A shadow always points **away from the Sun**, so in the morning (Sun in the east) shadows point west, and in the afternoon they point east.\n\nPeople used this to tell time with sundials for thousands of years. Try the *Reasons for the seasons* lab.",
  gen(r, level) {
    if (level === 5 && r.chance(0.5)) {
      const morning = r.chance(0.5);
      const ans = morning ? "west" : "east";
      return mcProblem(r, { q: `At ${morning ? "8 in the morning" : "5 in the afternoon"} the Sun is low in the ${morning ? "east" : "west"}. Which way does a flagpole's shadow point?`, correct: ans, wrongs: ["north", "south", morning ? "east" : "west"], n: 4,
        hints: ["A shadow points away from the light."], steps: [`The Sun is in the ${morning ? "east" : "west"}, so the shadow points **${ans}**.`, `**Answer:** ${ans}`], data: { mode: "dir", morning } });
    }
    const times = ["8 am", "10 am", "12 noon", "2 pm", "4 pm"];
    const hiNoon = r.int(1, 3) * 10 + r.int(0, 9);
    const a = hiNoon + r.int(30, 60), b = hiNoon + r.int(8, 25), c = hiNoon + r.int(10, 25), d = hiNoon + r.int(40, 70);
    let ys = [a, b, hiNoon, c, d];
    if (b === c) ys[3] = c + 1;
    if (a === d) ys[4] = d + 1;
    return tableQuestion(r, level, { xs: times, ys, head: ["Time", "Shadow length (cm)"], context: "Students measured the shadow of a metre stick at different times of one sunny day.", xName: "time", yName: "shadow length", yUnit: "cm" },
      [["minX"], ["maxX", "read"], ["diff"], ["diff", "range"], ["range"]]);
  },
};

// Grade 5: dissolving rate
G["sc2.dissolveData"] = {
  lesson: "# Dissolving and temperature\n\nWhen sugar **dissolves**, it breaks into particles too small to see that spread through the water. In warmer water the water particles move faster and bump into the sugar more often and harder, so sugar dissolves **faster**.\n\nIn an investigation, the **temperature** is changed on purpose, and the **time to dissolve** is measured. The amount of sugar, the amount of water and the stirring are kept the same.\n\nThat is why iced tea is hard to sweeten but hot tea dissolves sugar quickly. Try the *Concentration & molarity* lab.",
  gen(r, level) {
    const n = L(level, [3, 4, 4, 5, 5]);
    const xs = Array.from({ length: n }, (_, i) => `${10 + i * 20} °C`);
    const ys = mono(r, n, r.int(90, 160), 10, 30, -1);
    return tableQuestion(r, level, { xs, ys, head: ["Water temperature", "Time to dissolve (s)"], context: "A spoonful of sugar was stirred into the same amount of water at different temperatures.", xName: "water temperature", yName: "time to dissolve", yUnit: "s" },
      [["minX", "maxX"], ["read", "trend"], ["diff", "trend"], ["diff", "range"], ["mean", "range", "trend"]]);
  },
};

// Grade 5: water percentages
G["sc2.waterPercent"] = {
  lesson: "# Earth's water by the numbers\n\nAlmost all of Earth's water, about **97 out of every 100 litres**, is salty ocean water. Only about **3 out of 100** is fresh.\n\nAnd most of that fresh water is not easy to use: about **two thirds** of it is frozen in glaciers and ice sheets, and much of the rest is underground. Only a tiny part is in rivers and lakes.\n\nThat is why saving fresh water matters. If all of Earth's water fit in a 100-litre tub, the fresh water would fill just 3 one-litre bottles! Try the *The water cycle* lab.",
  gen(r, level) {
    const mode = L(level, ["fresh100", "scaled", "freshOf", "frozen", "two"]);
    if (mode === "fresh100") {
      const salt = r.pick([97, 97, 96, 98]);
      return numP({ q: `Imagine Earth's water shared out as 100 cups. In this model ${salt} cups are salt water. How many cups are fresh water?`, a: numX(100 - salt), hints: ["Salt water + fresh water = all the water.", `100 − ${salt}`], steps: [`100 − ${salt} = ${100 - salt}`, `**Answer:** ${100 - salt}`], data: { mode, salt } });
    }
    if (mode === "scaled") {
      const total = r.pick([200, 300, 500, 1000, 2000]);
      return numP({ q: `A model of Earth's water has ${total} drops. About 3 out of every 100 drops are fresh water. How many drops of fresh water are in the model?`, a: numX(total * 3 / 100), hints: [`${total} ÷ 100 = ${total / 100} groups of 100.`, "Each group of 100 has 3 fresh drops."], steps: [`${total / 100} × 3 = ${total * 3 / 100}`, `**Answer:** ${total * 3 / 100}`], data: { mode, total } });
    }
    if (mode === "freshOf") {
      const total = r.pick([1000, 2000, 5000, 10000]);
      const f = total * 3 / 100;
      return numP({ q: `A tank model holds ${total} litres to stand for all of Earth's water. If 3% is fresh water, how many litres are salt water?`, a: numX(total - f, "L"), hints: [`3% of ${total} = ${f}.`, "Subtract the fresh water from the total."], steps: [`Fresh: ${f} L.`, `Salt: ${total} − ${f} = ${total - f}`, `**Answer:** ${total - f} L`], data: { mode, total } });
    }
    if (mode === "frozen") {
      const fresh = r.pick([30, 60, 90, 120, 300, 600]);
      return numP({ q: `In a model, ${fresh} cups stand for all of Earth's fresh water. About two thirds of fresh water is frozen in ice. How many cups are frozen?`, a: numX(fresh * 2 / 3), hints: [`One third of ${fresh} is ${fresh / 3}.`, "Two thirds is twice that."], steps: [`${fresh} ÷ 3 × 2 = ${fresh * 2 / 3}`, `**Answer:** ${fresh * 2 / 3}`], data: { mode, fresh } });
    }
    const total = r.pick([1000, 2000, 3000, 5000]);
    const fresh = total * 3 / 100, frozen = fresh * 2 / 3;
    return numP({ q: `A model of Earth's water has ${total} cups. 3 out of 100 cups are fresh, and two thirds of the fresh water is frozen. How many cups of fresh water are **not** frozen?`, a: numX(fresh - frozen), hints: [`Fresh: ${total} × 3 ÷ 100 = ${fresh}.`, `Frozen: two thirds of ${fresh} = ${frozen}.`], steps: [`Not frozen: ${fresh} − ${frozen} = ${fresh - frozen}`, `**Answer:** ${fresh - frozen}`], data: { mode, total } });
  },
};

// Grade 6: speed from distance-time table
G["sc2.dtTable"] = {
  lesson: "# Speed from a distance–time table\n\nWhen something moves at a **constant speed**, it covers the same distance every second. In a distance–time table the distance goes up by the same amount each step, and the graph is a straight line.\n\n**Speed = change in distance ÷ change in time.** If a toy car is at 4 m after 2 s and 10 m after 5 s, its speed is (10 − 4) ÷ (5 − 2) = 2 m/s. If the distance stops changing, the object has **stopped** (speed 0).\n\nThe steeper the line on a distance–time graph, the faster the motion. Try the *Forces & motion* lab.",
  gen(r, level) {
    const v = L(level, [r.int(1, 5), r.int(2, 8), r.int(2, 12), r.pick([1.5, 2.5, 3, 4, 6]), r.int(3, 15)]);
    const dt = level <= 2 ? 1 : r.pick([1, 2]);
    const n = 5;
    const ts = Array.from({ length: n }, (_, i) => i * dt);
    const stopAt = level >= 3 && r.chance(0.5) ? r.int(2, 3) : n; // index after which it stops
    const ds = ts.map((t, i) => roundTo(v * ts[Math.min(i, stopAt)], 4));
    const visual = tbl(["Time (s)", "Distance (m)"], ts.map((t, i) => [String(t), fmt(ds[i])]));
    let i = 0, j = n - 1;
    if (stopAt < n) { if (r.chance(0.5)) { i = stopAt; j = n - 1; } else { i = 0; j = stopAt; } }
    else if (level >= 4) { [i, j] = r.sample([0, 1, 2, 3, 4], 2).sort((a, b) => a - b); }
    const ans = roundTo((ds[j] - ds[i]) / (ts[j] - ts[i]), 4);
    return numP({ q: `A cart rolls along a track. The table shows its distance from the start.\n\nWhat was its average speed between t = ${ts[i]} s and t = ${ts[j]} s, in m/s?`, a: numX(ans, "m/s"), unit: "m/s", visual,
      hints: ["Speed = change in distance ÷ change in time.", `Distance changed from ${fmt(ds[i])} m to ${fmt(ds[j])} m.`],
      steps: [`(${fmt(ds[j])} − ${fmt(ds[i])}) ÷ (${ts[j]} − ${ts[i]}) = ${fmt(ds[j] - ds[i])} ÷ ${ts[j] - ts[i]} = ${fmt(ans)}`, `**Answer:** ${fmt(ans)} m/s`], data: { ts, ds, i, j } });
  },
};

// Grade 6: predict from linear data
const LIN_CTX = [["Mass hung on spring (g)", "Stretch (cm)", "A spring was stretched by hanging different masses on it.", "stretch", "cm", "g", [10, 50]], ["Number of batteries", "Paper clips lifted", "An electromagnet lifted paper clips with different numbers of batteries.", "number of paper clips", "", "batteries", [1]], ["Time heated (min)", "Water temperature (°C)", "Water was heated on a hot plate and its temperature recorded.", "temperature", "°C", "minutes", [2, 4]], ["Ramp height (cm)", "Distance rolled (cm)", "A ball was released from different ramp heights.", "distance rolled", "cm", "cm of ramp height", [2, 5, 10]]];
G["sc2.predict"] = {
  lesson: "# Predicting from experiment data\n\nWhen data change by the **same amount each step**, they follow a straight-line pattern. You can use the pattern to **predict** values you did not measure.\n\nPredicting **between** measured values is called **interpolation** and is usually reliable. Predicting **beyond** the data is **extrapolation**: it works only if the pattern keeps going (a spring stretched too far stops following the pattern!).\n\nExample: a spring stretches 2 cm for every 50 g. With 125 g, halfway between 100 g (4 cm) and 150 g (6 cm), we predict 5 cm. Try the *Springs & Hooke's law* lab.",
  gen(r, level) {
    const [xh, yh, ctx, yName, yu, xWord, steps] = r.pick(LIN_CTX);
    const step = r.pick(steps);
    const k = r.int(1, 6) * (level >= 4 ? 2 : 1), b = yu === "°C" ? r.int(15, 25) : 0;
    const xs = [1, 2, 3, 4].map((i) => i * step), ys = xs.map((x) => b + (k * x) / step);
    const half = step / 2;
    let x;
    if (level === 1) x = xs[3] + step;
    else if (level <= 3) x = xs[r.int(0, 2)] + half;
    else x = xs[3] + step * r.int(1, 3) + (level === 5 ? half : 0);
    if (xWord === "batteries" && !Number.isInteger(x)) x = Math.round(x + 0.5);
    const ans2 = roundTo(b + (k * x) / step, 4);
    return numP({ q: `${ctx}\n\nThe pattern is a straight line. Predict the ${yName} for ${fmt(x)} ${xWord}.`, a: numX(ans2, yu || undefined), visual: tbl([xh, yh], xs.map((xx, i) => [fmt(xx), fmt(ys[i])])),
      hints: [`Each step of ${step} adds ${k} to the ${yName}.`, `Every 1 unit adds ${fmt(k / step)}.`],
      steps: [`Rate: ${k} per ${step} = ${fmt(k / step)} per unit.`, `${fmt(ys[0])} + ${fmt(k / step)} × (${fmt(x)} − ${fmt(xs[0])}) = ${fmt(ans2)}`, `**Answer:** ${fmt(ans2)}`], data: { xs, ys, x } });
  },
};

// Grade 7: count atoms
export const FORMULAS = ["H2O", "CO2", "NH3", "CH4", "C6H12O6", "Ca(OH)2", "Al2(SO4)3", "NaHCO3", "Mg(NO3)2", "(NH4)3PO4", "C2H5OH", "H2SO4", "CaCO3", "Fe2O3", "NaCl", "KMnO4", "C12H22O11", "Ba(OH)2", "H3PO4", "Cu(NO3)2"];
function parse(f) {
  let i = 0;
  const grp = () => { const out = {}; while (i < f.length && f[i] !== ")") { let part; if (f[i] === "(") { i++; part = grp(); i++; } else { const m = /^[A-Z][a-z]?/.exec(f.slice(i)); part = { [m[0]]: 1 }; i += m[0].length; } const nm = /^\d+/.exec(f.slice(i)); const k = nm ? +nm[0] : 1; if (nm) i += nm[0].length; for (const s in part) out[s] = (out[s] || 0) + part[s] * k; } return out; };
  return grp();
}
const chemTex = (f) => "$" + ("\\text{" + f.replace(/(\d+)/g, "}_{$1}\\text{") + "}").replace(/\\text\{\}/g, "") + "$";
G["sc2.countAtoms"] = {
  lesson: "# Counting atoms in a formula\n\nA chemical formula tells which atoms are in one unit of a substance and how many of each. A small number written low after a symbol (a **subscript**) counts the atom just before it: $\\text{H}_2\\text{O}$ has 2 hydrogen atoms and 1 oxygen atom.\n\nA subscript after **brackets** multiplies everything inside: $\\text{Ca(OH)}_2$ has 1 Ca, 2 O and 2 H. A big number in front (a **coefficient**) multiplies the whole formula: $3\\,\\text{H}_2\\text{O}$ contains 6 H atoms and 3 O atoms.\n\nTable sugar, $\\text{C}_{12}\\text{H}_{22}\\text{O}_{11}$, has 45 atoms in every molecule! Try the *Molecule builder* lab.",
  gen(r, level) {
    const pool = level <= 2 ? FORMULAS.filter((f) => !f.includes("(")) : FORMULAS;
    const f = r.pick(pool);
    const c = parse(f);
    const coef = level === 5 ? r.int(2, 4) : 1;
    const els = Object.keys(c);
    const mode = level === 1 ? "el" : level === 2 ? r.pick(["el", "total"]) : r.pick(["el", "total"]);
    const show = (coef > 1 ? `$${coef}\\,$` : "") + chemTex(f);
    if (mode === "total") {
      const t = sum(Object.values(c)) * coef;
      return numP({ q: `How many atoms in total are in ${show}?`, a: numX(t), hints: ["Count each kind of atom, then add.", coef > 1 ? `Multiply by the coefficient ${coef}.` : "Brackets: multiply everything inside by the number after them."], steps: [els.map((e) => `${e}: ${c[e] * coef}`).join(", "), `Total: ${t}`, `**Answer:** ${t}`], data: { f, coef, mode } });
    }
    const e = r.pick(els);
    return numP({ q: `How many **${e}** atoms are in ${show}?`, a: numX(c[e] * coef), hints: [`Find every ${e} in the formula.`, "A subscript after a bracket multiplies everything inside it."], steps: [`${e}: ${c[e]}${coef > 1 ? ` × ${coef}` : ""} = ${c[e] * coef}`, `**Answer:** ${c[e] * coef}`], data: { f, coef, mode, e } });
  },
};

// Grade 7: thunder distance
G["sc2.thunder"] = {
  lesson: "# How far away is the lightning?\n\nLight travels about 300 000 km every second, so we see a lightning flash almost instantly. Sound is much slower: in air at about 20 °C it travels about **343 m/s**.\n\nSo the delay between the flash and the thunder tells you the distance: **distance = speed of sound × time**. A 3-second delay means about 343 × 3 ≈ 1029 m, roughly 1 km. (A handy rule: about 3 seconds per kilometre.)\n\nIf the delay gets shorter, the storm is moving toward you: time to go indoors! Try the *Waves on a string & sound* lab.",
  gen(r, level) {
    const v = 343;
    const mode = L(level, ["m", "m", "km", "time", "km"]);
    if (mode === "time") {
      const t = r.int(2, 12);
      const d = v * t;
      return numP({ q: `Thunder from a lightning strike ${fmt(d)} m away travels at 343 m/s. How many seconds after the flash will you hear it?`, a: numX(t, "s"), unit: "s", hints: ["time = distance ÷ speed"], steps: [`${d} ÷ 343 = ${t}`, `**Answer:** ${t} s`], data: { mode, t, v } });
    }
    const t = level === 5 ? roundTo(r.int(15, 120) / 10, 1) : r.int(2, 15);
    const d = v * t;
    if (mode === "km") return numP({ q: `You see lightning and hear the thunder ${fmt(t)} seconds later. Sound travels at 343 m/s. How far away was the strike, in kilometres? Round to two decimal places.`, a: { kind: "num", value: roundTo(d / 1000, 2), tol: 0.01, unit: "km" }, unit: "km", hints: ["distance = speed × time (in metres)", "Divide by 1000 to get km."], steps: [`343 × ${fmt(t)} = ${fmt(d)} m`, `${fmt(d)} ÷ 1000 ≈ ${fmt(roundTo(d / 1000, 2))} km`, `**Answer:** ${fmt(roundTo(d / 1000, 2))} km`], data: { mode, t, v } });
    return numP({ q: `You see lightning and hear the thunder ${t} seconds later. Sound travels at 343 m/s. How far away was the strike, in metres?`, a: numX(d, "m"), unit: "m", hints: ["distance = speed × time"], steps: [`343 × ${t} = ${d}`, `**Answer:** ${d} m`], data: { mode, t, v } });
  },
};

// Grade 7: photosynthesis rate experiment
G["sc2.photoData"] = {
  lesson: "# A photosynthesis experiment\n\nAn underwater pondweed gives off bubbles of oxygen while it photosynthesises. Students placed a lamp at different **distances** from the plant and counted the **bubbles per minute**.\n\nThe lamp distance is the **independent variable** (changed on purpose). The bubble count is the **dependent variable** (measured). Water temperature, type of plant and the lamp itself are **controlled variables**. Repeating each test several times and averaging makes results more reliable.\n\nCloser light is brighter, so the plant photosynthesises faster and makes more bubbles. Try the *Photosynthesis lab*.",
  gen(r, level) {
    if (level <= 2) {
      const ask = r.pick(["iv", "dv", "cv"]);
      const correct = ask === "iv" ? "the distance of the lamp" : ask === "dv" ? "the number of bubbles per minute" : "the water temperature";
      const all = ["the distance of the lamp", "the number of bubbles per minute", "the water temperature"];
      const name = { iv: "independent variable (the one changed on purpose)", dv: "dependent variable (the one measured)", cv: "controlled variable (kept the same)" }[ask];
      return mcProblem(r, { q: `Students moved a lamp to different distances from a pondweed and counted bubbles of oxygen per minute, keeping the water at the same temperature.\n\nWhat is the **${name}**?`, correct, wrongs: [...all.filter((x) => x !== correct), "the colour of the beaker label"], n: level === 1 ? 3 : 4,
        hints: ["Changed on purpose = independent. Measured = dependent. Kept the same = controlled."], steps: [`The ${name.split(" (")[0]} is **${correct}**.`, `**Answer:** ${correct}`], data: { ask } });
    }
    if (level === 5 && r.chance(0.6)) {
      const dist = r.pick([10, 20, 30]);
      let tr; for (let t = 0; t < 40; t++) { tr = [r.int(20, 40), r.int(20, 40), r.int(20, 40)]; if (sum(tr) % 3 === 0) break; }
      if (sum(tr) % 3) tr[2] -= sum(tr) % 3;
      const m = sum(tr) / 3;
      return numP({ q: `With the lamp ${dist} cm away, three trials gave ${tr.join(", ")} bubbles per minute. What is the mean number of bubbles per minute?`, a: numX(m), hints: ["Add the three trials.", "Divide by 3."], steps: [`(${tr.join(" + ")}) ÷ 3 = ${sum(tr)} ÷ 3 = ${m}`, `**Answer:** ${m}`], data: { tr, mode: "mean" } });
    }
    const n = 4;
    const xs = Array.from({ length: n }, (_, i) => `${(i + 1) * 10} cm`);
    const ys = mono(r, n, r.int(35, 60), 4, 10, -1);
    return tableQuestion(r, level, { xs, ys, head: ["Lamp distance", "Bubbles per minute"], context: "Students counted oxygen bubbles from a pondweed with a lamp at different distances.", xName: "lamp distance", yName: "number of bubbles per minute" },
      [["read"], ["read"], ["maxX", "minX", "read"], ["diff", "trend"], ["range", "trend"]]);
  },
};

// Grade 8: gravity ratios
G["sc2.gravityRatio"] = {
  lesson: "# Gravity, mass and distance\n\nEvery mass pulls on every other mass. The gravitational force gets **bigger when the masses are bigger** and **smaller when they are farther apart**.\n\nIf one mass doubles, the force doubles. But distance matters more strongly: if the distance between the centres **doubles**, the force drops to **one quarter** (1/2²); if the distance triples, it drops to one ninth. This is called an **inverse-square** relationship.\n\nThat is why astronauts far from Earth feel a weaker pull, and why the Moon (close) affects our tides more than the Sun (far, though far more massive) does. Try the *Orbits & gravity* lab.",
  gen(r, level) {
    let a, b;
    if (level === 1) { a = r.int(2, 4); b = 1; }
    else if (level === 2) { a = 1; b = r.int(2, 3); }
    else { a = r.int(1, 4); b = r.int(2, level >= 4 ? 4 : 3); }
    const F = b * b * r.int(2, 12);
    const ans = (F * a) / (b * b);
    const parts = [];
    if (a !== 1) parts.push(`one of the masses is made ${a} times larger`);
    if (b !== 1) parts.push(`the distance between their centres is made ${b} times larger`);
    return numP({ q: `Two objects pull on each other with a gravitational force of ${F} N. If ${parts.join(" and ")}, what is the new force?`, a: numX(ans, "N"), unit: "N",
      hints: ["Force is proportional to each mass.", "Force is proportional to 1 ÷ distance²."], steps: [`New force = ${F} × ${a} ÷ ${b}² = ${F} × ${a} ÷ ${b * b} = ${fmt(ans)}`, `**Answer:** ${fmt(ans)} N`], data: { F, a, b } });
  },
};

// Grade 8: CO2 trend
G["sc2.co2Trend"] = {
  lesson: "# Reading a carbon dioxide trend\n\nScientists measure the amount of carbon dioxide (CO₂) in the air in **parts per million (ppm)**. Long records from monitoring stations show it rising year after year, mainly because people burn fossil fuels.\n\nTo describe a trend, find the **average rate of change**: (last value − first value) ÷ (number of years between them). If CO₂ went from 380 ppm to 400 ppm over 10 years, it rose 20 ÷ 10 = 2 ppm per year. Assuming the rate stays the same, you can then **predict** future values.\n\nMore CO₂ traps more heat. Try the *Greenhouse effect & climate* lab.",
  gen(r, level) {
    const y0 = r.pick([2000, 2004, 2008, 2012]);
    const step = level <= 2 ? 1 : r.pick([2, 5]);
    const n = 5;
    const years = Array.from({ length: n }, (_, i) => y0 + i * step);
    const rate = r.pick([2, 2, 3, 2.5]) * (level <= 2 ? 1 : 1);
    const v0 = r.int(370, 395);
    const vals = years.map((y, i) => roundTo(v0 + rate * i * step + (i > 0 && i < n - 1 ? r.pick([-1, 0, 1]) : 0), 1));
    const visual = tbl(["Year", "CO₂ (ppm)"], years.map((y, i) => [String(y), fmt(vals[i])]));
    const rateObs = roundTo((vals[n - 1] - vals[0]) / (years[n - 1] - years[0]), 4);
    const ask = L(level, ["rise", "rise", "rate", "rate", "predict"]);
    const ctx = "A monitoring station recorded these yearly average carbon dioxide levels.";
    if (ask === "rise") { const d = roundTo(vals[n - 1] - vals[0], 4); return numP({ q: `${ctx}\n\nBy how many ppm did CO₂ rise from ${years[0]} to ${years[n - 1]}?`, a: numX(d, "ppm"), visual, hints: ["Subtract the first value from the last."], steps: [`${fmt(vals[n - 1])} − ${fmt(vals[0])} = ${fmt(d)}`, `**Answer:** ${fmt(d)} ppm`], data: { years, vals, ask } }); }
    if (ask === "rate") return numP({ q: `${ctx}\n\nWhat was the average rate of increase from ${years[0]} to ${years[n - 1]}, in ppm per year? Round to two decimal places if needed.`, a: { kind: "num", value: roundTo(rateObs, 2), tol: 0.01, unit: "ppm/yr" }, visual, hints: ["rate = (last − first) ÷ years between", `${years[n - 1]} − ${years[0]} = ${years[n - 1] - years[0]} years`], steps: [`(${fmt(vals[n - 1])} − ${fmt(vals[0])}) ÷ ${years[n - 1] - years[0]} = ${fmt(roundTo(rateObs, 2))}`, `**Answer:** ${fmt(roundTo(rateObs, 2))} ppm per year`], data: { years, vals, ask } });
    const ahead = r.pick([5, 10]);
    const pred = roundTo(vals[n - 1] + rateObs * ahead, 1);
    return numP({ q: `${ctx}\n\nUsing the average rate from ${years[0]} to ${years[n - 1]}, predict the CO₂ level ${ahead} years after ${years[n - 1]}. Round to one decimal place.`, a: { kind: "num", value: pred, tol: 0.1, unit: "ppm" }, visual, hints: ["Find the average rate first.", `Add rate × ${ahead} to the last value.`], steps: [`Rate = ${fmt(roundTo(rateObs, 3))} ppm/yr.`, `${fmt(vals[n - 1])} + ${fmt(roundTo(rateObs, 3))} × ${ahead} ≈ ${fmt(pred)}`, `**Answer:** ${fmt(pred)} ppm`], data: { years, vals, ask, ahead } });
  },
};

// Grade 8: KE ratios
G["sc2.keRatio"] = {
  lesson: "# Kinetic energy: mass and speed\n\nKinetic energy is the energy of motion: $KE = \\tfrac{1}{2}mv^2$.\n\nKE is proportional to **mass**: double the mass at the same speed and the KE doubles. But KE depends on the **square of the speed**: double the speed and the KE becomes **four** times as big; triple it and it becomes **nine** times as big.\n\nThis is why speed limits matter so much: a car at 100 km/h has about four times the kinetic energy of the same car at 50 km/h, and needs about four times the distance to brake. Try the *Energy skate park* lab.",
  gen(r, level) {
    const a = level === 1 ? r.int(2, 4) : level === 2 ? 1 : r.int(1, 3);
    const b = level === 1 ? 1 : r.int(2, level >= 4 ? 4 : 3);
    const KE = r.int(2, 20) * 10;
    const ans = KE * a * b * b;
    const parts = [];
    if (a !== 1) parts.push(`its mass is multiplied by ${a}`);
    if (b !== 1) parts.push(`its speed is multiplied by ${b}`);
    return numP({ q: `A moving cart has ${KE} J of kinetic energy. If ${parts.join(" and ")}, what is its new kinetic energy?`, a: numX(ans, "J"), unit: "J",
      hints: ["$KE = \\tfrac{1}{2}mv^2$", "Mass multiplies KE directly; speed multiplies it by speed factor squared."], steps: [`${KE} × ${a} × ${b}² = ${ans}`, `**Answer:** ${ans} J`], data: { KE, a, b } });
  },
};

/* =================================================================== SKILLS */
const S = (id, name, grade, category, topic, std, gen, params = {}) => ({ id, name, grade, category, topic, std, gen, params });
const V = (grade) => S(`sc2-${grade === "college" ? "c" : grade}-vocab`, "Science vocabulary", grade, "method", "Vocabulary", "SCI-VOC", "sc2.vocab", { from: grade, to: grade });

export const SKILLS = [
  /* Pre-K */
  S("sc2-pk-animal-sounds", "Animal sounds", "prek", "life", "Animals", "PK-SCI", "sc2.b.pk-animal-sounds"),
  S("sc2-pk-big-small", "Bigger or smaller?", "prek", "life", "Animals", "PK-SCI", "sc2.bigSmall"),
  S("sc2-pk-soft-hard", "Soft or hard?", "prek", "physical", "Senses & observing", "PK-SCI", "sc2.c.pk-soft-hard"),
  S("sc2-pk-grow", "How a plant grows", "prek", "life", "Plants", "PK-SCI", "sc2.b.pk-grow-order"),
  S("sc2-pk-colors", "Colours in nature", "prek", "method", "Observing", "PK-SCI", "sc2.b.pk-colors"),
  V("prek"),
  /* K */
  S("sc2-k-moves", "How animals move", "k", "life", "Animals", "K-LS1-1", "sc2.c.k-moves"),
  S("sc2-k-body", "My body parts", "k", "body", "Human body", "K-LS1-1", "sc2.b.k-body-actions"),
  S("sc2-k-weather-chart", "Read a weather chart", "k", "method", "Measurement & data", "K-ESS2-1", "sc2.weatherChart"),
  S("sc2-k-natural-made", "Natural or made by people?", "k", "environment", "Caring for Earth", "K-ESS3-3", "sc2.c.k-natural-made"),
  S("sc2-k-earth-materials", "Rocks, sand, soil and water", "k", "earth", "Earth materials", "K-ESS2-2", "sc2.b.k-earth-materials"),
  V("k"),
  /* 1 */
  S("sc2-1-daylight", "Daylight through the year", "1", "space", "Sky", "1-ESS1-2", "sc2.daylight"),
  S("sc2-1-protect", "How animals stay safe", "1", "life", "Animals", "1-LS1-1", "sc2.b.1-protect"),
  S("sc2-1-eat-parts", "Plant parts we eat", "1", "life", "Plants", "1-LS1-1", "sc2.c.1-eat-parts"),
  S("sc2-1-pitch", "High and low sounds", "1", "physical", "Sound", "1-PS4-1", "sc2.b.1-pitch"),
  S("sc2-1-signals", "Messages with light and sound", "1", "physical", "Light", "1-PS4-4", "sc2.c.1-signals"),
  V("1"),
  /* 2 */
  S("sc2-2-food-source", "Food from plants or animals?", "2", "life", "Living things", "2-LS4-1", "sc2.c.2-food-source"),
  S("sc2-2-salt-fresh", "Salt water or fresh water?", "2", "earth", "Water on Earth", "2-ESS2-3", "sc2.c.2-salt-fresh"),
  S("sc2-2-plant-graph", "Read a plant growth graph", "2", "method", "Measurement & data", "2-LS2-1", "sc2.plantGraph"),
  S("sc2-2-biodiversity", "Counting kinds of living things", "2", "environment", "Biodiversity", "2-LS4-1", "sc2.biodiversity"),
  S("sc2-2-mass-units", "Grams or kilograms?", "2", "method", "Measurement & data", "2-MD", "sc2.c.2-mass-units"),
  V("2"),
  /* 3 */
  S("sc2-3-groups", "Why animals live in groups", "3", "life", "Animal behaviour", "3-LS2-1", "sc2.b.3-groups"),
  S("sc2-3-temp-data", "Weather data: highs, lows and averages", "3", "earth", "Weather", "3-ESS2-1", "sc2.tempData"),
  S("sc2-3-magnet-distance", "Magnets and distance", "3", "physical", "Magnets", "3-PS2-3", "sc2.magnetDistance"),
  S("sc2-3-env-change", "When environments change", "3", "environment", "Habitats", "3-LS4-4", "sc2.b.3-env-change"),
  S("sc2-3-variation", "Variation in traits", "3", "life", "Traits", "3-LS3-1", "sc2.traitVariation"),
  V("3"),
  /* 4 */
  S("sc2-4-plant-structures", "Plant structures and their jobs", "4", "life", "Structure and function", "4-LS1-1", "sc2.b.4-plant-structures"),
  S("sc2-4-morse", "Sending information with codes", "4", "physical", "Waves & information", "4-PS4-3", "sc2.morse"),
  S("sc2-4-metric", "Metric conversions", "4", "method", "Measurement & data", "4-MD-1", "sc2.metric"),
  S("sc2-4-erosion-data", "An erosion experiment", "4", "earth", "Earth changes", "4-ESS2-1", "sc2.erosionData"),
  S("sc2-4-map-patterns", "Earth's patterns on maps", "4", "earth", "Plate tectonics", "4-ESS2-2", "sc2.b.4-map-patterns"),
  V("4"),
  /* 5 */
  S("sc2-5-plant-matter", "Where a plant's mass comes from", "5", "life", "Plants", "5-LS1-1", "sc2.b.5-plant-matter"),
  S("sc2-5-shadow-data", "Shadows through the day", "5", "space", "Earth and Sun", "5-ESS1-2", "sc2.shadowData"),
  S("sc2-5-separate", "Separating mixtures", "5", "physical", "Mixtures & solutions", "5-PS1-3", "sc2.b.5-separate"),
  S("sc2-5-dissolve-data", "Dissolving and temperature", "5", "physical", "Mixtures & solutions", "5-PS1-4", "sc2.dissolveData"),
  S("sc2-5-water-percent", "Earth's water by the numbers", "5", "earth", "Water on Earth", "5-ESS2-2", "sc2.waterPercent"),
  V("5"),
  /* 6 */
  S("sc2-6-dt-table", "Speed from a distance–time table", "6", "physics", "Motion", "MS-PS3-1", "sc2.dtTable"),
  S("sc2-6-uni-multi", "Unicellular or multicellular?", "6", "life", "Cells", "MS-LS1-1", "sc2.c.6-uni-multi"),
  S("sc2-6-small-bodies", "Comets, asteroids and meteors", "6", "space", "Solar system", "MS-ESS1-3", "sc2.b.6-small-bodies"),
  S("sc2-6-predict", "Predict from experiment data", "6", "method", "Measurement & data", "MS-ETS1-3", "sc2.predict"),
  S("sc2-6-currents", "Ocean currents and climate", "6", "earth", "Oceans", "MS-ESS2-6", "sc2.b.6-currents"),
  V("6"),
  /* 7 */
  S("sc2-7-count-atoms", "Count atoms in a formula", "7", "chemistry", "Structure of matter", "MS-PS1-1", "sc2.countAtoms"),
  S("sc2-7-thunder", "How far away is the lightning?", "7", "physics", "Waves", "MS-PS4-1", "sc2.thunder"),
  S("sc2-7-reproduction", "Sexual or asexual reproduction?", "7", "life", "Reproduction", "MS-LS3-2", "sc2.c.7-reproduction"),
  S("sc2-7-predator-prey", "Predators and prey", "7", "environment", "Ecosystems", "MS-LS2-1", "sc2.b.7-predator-prey"),
  S("sc2-7-photo-data", "A photosynthesis experiment", "7", "method", "Scientific method", "MS-LS1-6", "sc2.photoData"),
  V("7"),
  /* 8 */
  S("sc2-8-gravity-ratio", "Gravity, mass and distance", "8", "physics", "Forces & gravity", "MS-PS2-4", "sc2.gravityRatio"),
  S("sc2-8-electromagnet", "Electromagnets", "8", "physics", "Electricity & magnetism", "MS-PS2-3", "sc2.b.8-electromagnet"),
  S("sc2-8-synthetic", "Natural or synthetic materials?", "8", "chemistry", "Chemical reactions", "MS-PS1-3", "sc2.c.8-synthetic"),
  S("sc2-8-co2-trend", "Reading a CO₂ trend", "8", "environment", "Climate", "MS-ESS3-5", "sc2.co2Trend"),
  S("sc2-8-ke-ratio", "Kinetic energy: mass and speed", "8", "physics", "Work & energy", "MS-PS3-1", "sc2.keRatio"),
  V("8"),
];

export const GENERATORS = G;
export { parse as parseFormula2 };
