// Festival picks: hand-curated programmes of public-domain and Creative
// Commons films from the Internet Archive, each with a short write-up of our
// own (written for FreeVideo). Every identifier is one already used by the
// live channels; all were checked against archive.org (December 2026) and are
// marked public domain / CC there, or were published before 1930.
export const PROGRAMMES = [
  {
    id: "keaton", title: "Keaton, Engineer of Laughs", kids: true,
    blurb: "Buster Keaton built gags the way other people build bridges: with measurements, rehearsals and a total refusal to fake the dangerous part. Start with the locomotive chase of The General, then watch a flat-pack house fall apart in One Week and a whole house rebel in The Electric House.",
    notes: {
      TheGeneral: "A Civil War train chase shot with real locomotives. The bridge scene was one of the most expensive single shots of the silent era.",
      OneWeek: "Newlyweds, a mail-order house and a sabotaged assembly guide: the original flat-pack nightmare.",
      TheElectricHouse: "A botany graduate wires a mansion with gadgets. The escalator alone is worth it.",
      steamboat_bill_ipod: "Home of the falling house-front: Keaton stood exactly where a window would land.",
      Cops: "One misunderstanding, one horse cart and every policeman in Los Angeles.",
      TheGoat: "Mistaken for a killer, Buster spends twenty minutes outrunning an entire city.",
    },
    ids: ["TheGeneral", "OneWeek", "TheElectricHouse", "steamboat_bill_ipod", "Cops", "TheGoat"],
  },
  {
    id: "shoestring-noir", title: "Noir on a Shoestring",
    blurb: "Six thrillers proving that fog, shadows and a desperate face cost almost nothing. Most were made fast and cheap by small studios, and the limits show up as style: cramped cars, empty roads, one bare bulb.",
    notes: {
      Detour: "Shot in about a week; a hitchhiker's luck goes from bad to worse with every mile.",
      Hitch_Hiker: "Ida Lupino directs the first mainstream American noir made by a woman. Two friends, one gun, the Mexican desert.",
      suddenly: "Frank Sinatra as a gunman waiting in a small-town house for the President's train.",
      Quicksand_clear: "A mechanic borrows twenty dollars from the till. Everything after that is quicksand.",
      Woman_on_the_Run: "A witness disappears and his wife races the police and a killer across San Francisco.",
      kansascityconfidencial: "Four masked robbers who never saw each other's faces, and the man framed for their job.",
    },
    ids: ["Detour", "Hitch_Hiker", "suddenly", "Quicksand_clear", "Woman_on_the_Run", "kansascityconfidencial"],
  },
  {
    id: "atomic-midnight", title: "Atomic Age Midnight Movies",
    blurb: "Cold War nerves turned into rubber monsters and flying saucers. Watch for what scared people in the 1950s (radiation, brainwashing, the end of everything) hiding inside the drive-in fun.",
    notes: {
      things_to_come_ipod: "H. G. Wells imagines a century of war and rebuilding, from 1940 to the first trip around the Moon.",
      Killers_from_space: "Bug-eyed aliens kidnap a nuclear scientist. The eyes were ping-pong balls.",
      Phantom_From_Space: "An invisible visitor loose in Los Angeles, tracked by radio vans and nervous scientists.",
      The_Atomic_Man_1955: "A reporter fished out of the Thames is living seven seconds in the future.",
      brain_that_wouldnt_die: "A surgeon keeps his fiancée's head alive in a tray. As lurid as it sounds.",
      ThisisNotaTest: "A roadblock, a radio warning and strangers waiting for the bombs: grim, tense and very small-scale.",
    },
    ids: ["things_to_come_ipod", "Killers_from_space", "Phantom_From_Space", "The_Atomic_Man_1955", "brain_that_wouldnt_die", "ThisisNotaTest"],
  },
  {
    id: "ink-and-rubber", title: "Ink & Rubber Hose", kids: true,
    blurb: "A short history of cartoons before television, from the Fleischer brothers' Out of the Inkwell, where a clown climbs out of the ink bottle, to the lush Technicolor Superman. Great for families.",
    notes: {
      Fleischer_The_Tantalizing_Fly_1919: "Koko the Clown versus one very annoying fly, drawn over live-action film.",
      OutOfTheInkwellFishing: "The animator and his creation go fishing, and the line between them blurs.",
      bb_snow_white: "Betty Boop's surreal fairy tale, with Cab Calloway's voice and dance moves rotoscoped into a ghost.",
      bb_minnie_the_moocher: "Betty runs away from home into a haunted cave, where Cab Calloway's walrus sings the title song.",
      Felix_BoldKingCole: "Felix, a stormy night and a castle full of ghosts: late, colourful Felix from 1936.",
      "Superman-1941": "The Fleischer Superman: art-deco skylines and the first time he flew rather than leaped.",
      TheFriendlyGhost: "Casper's first appearance: a ghost who just wants to make friends.",
    },
    ids: ["Fleischer_The_Tantalizing_Fly_1919", "OutOfTheInkwellFishing", "bb_snow_white", "bb_minnie_the_moocher", "Felix_BoldKingCole", "Superman-1941", "TheFriendlyGhost"],
  },
  {
    id: "open-source-cinema", title: "Open Source Cinema",
    blurb: "Films made in the open with free software (mostly Blender) and released under Creative Commons, so anyone can watch, remix and learn from every frame. Watch them in order to see a community teach itself to make movies.",
    notes: {
      ElephantsDream: "The first open movie (2006): a strange machine-world and two men who see it differently.",
      BigBuckBunny_124: "A gentle giant rabbit takes revenge on three bullies. The internet's favourite test video.",
      Sintel: "A girl searches the world for her lost baby dragon. Bigger, sadder and more ambitious.",
      "Tears-of-Steel": "Live action plus visual effects, shot in Amsterdam: giant robots and a break-up.",
      CosmosLaundromatFirstCycle: "A suicidal sheep is offered a second life by a mysterious salesman.",
      agent327operationbarbershop: "A pitch for a feature: a Dutch comic-book spy and a very dangerous barbershop.",
      wing_it: "A cat and a dog build a rocket from junk. What could go wrong?",
    },
    ids: ["ElephantsDream", "BigBuckBunny_124", "Sintel", "Tears-of-Steel", "CosmosLaundromatFirstCycle", "agent327operationbarbershop", "wing_it"],
  },
  {
    id: "chaplin-mutual", title: "Chaplin at Mutual, 1916–17", kids: true,
    blurb: "Chaplin later called his year at the Mutual company the happiest of his career. Twelve two-reelers, each a little machine of escalating chaos; here are the best to start with.",
    notes: {
      CC_1917_06_17_TheImmigrant: "A rough sea crossing, a hungry restaurant and a love story in twenty minutes.",
      CC_1916_12_04_TheRink: "Chaplin on roller skates, gliding through a chase like a dancer.",
      CC_1916_10_02_ThePawnshop: "The famous scene where he 'examines' an alarm clock until nothing is left.",
      CC_1916_08_07_One_A_M: "Almost a solo show: a tipsy man versus his own staircase and folding bed.",
      CC_1917_10_22_TheAdventurer: "An escaped convict crashes a high-society party.",
      CC_1916_11_13_BehindtheScreen: "A film studio from the inside, with pies.",
    },
    ids: ["CC_1917_06_17_TheImmigrant", "CC_1916_12_04_TheRink", "CC_1916_10_02_ThePawnshop", "CC_1916_08_07_One_A_M", "CC_1917_10_22_TheAdventurer", "CC_1916_11_13_BehindtheScreen"],
  },
];
export const programmeById = (id) => PROGRAMMES.find((p) => p.id === id) || null;
export const programmesFor = ({ kids = false } = {}) => PROGRAMMES.filter((p) => !kids || p.kids);
