// Doodle Pass word list: easy-to-draw nouns and verbs, written for FreeGames.
// Three tiers: easy (simple objects), medium (scenes / actions), hard (trickier ideas).
// Pure module (no DOM). All lowercase letters and single spaces.
const split = (s) => s.trim().split(/\s*,\s*/);

export const TIERS = {
  easy: split(`
    apple, banana, cat, dog, fish, bird, sun, moon, star, tree, flower, house, car, boat, ball, hat, shoe, sock,
    cup, spoon, fork, key, door, window, chair, table, bed, book, pencil, clock, heart, cloud, rain, snowman,
    egg, cake, pizza, cookie, carrot, cheese, bread, lemon, cherry, grapes, pear, mushroom, leaf, worm, snail,
    frog, duck, cow, pig, sheep, horse, mouse, rabbit, bear, lion, snake, spider, bee, butterfly, kite, balloon,
    candle, lamp, phone, glasses, ring, crown, robot, rocket, train, bus, bike, drum, guitar, bell, flag, tent,
    umbrella, ladder, hammer, scissors, comb, toothbrush, bucket, box, gift, sandwich, ice cream, lollipop,
    bone, eye, nose, ear, hand, foot, smile, rainbow, mountain, island, volcano, ghost, owl, whale, turtle
  `),
  medium: split(`
    sleeping, swimming, running, jumping, dancing, crying, laughing, sneezing, fishing, skiing, painting,
    reading, cooking, singing, climbing, flying, digging, juggling, knitting, sweeping, yawning, waving,
    skateboard, castle, lighthouse, bridge, windmill, igloo, pyramid, treehouse, campfire, waterfall,
    beach, desert, jungle, garden, playground, zoo, farm, river, pond, cave, tornado, lightning, snowflake,
    sunflower, cactus, palm tree, pumpkin, watermelon, pineapple, popcorn, hot dog, pancake, spaghetti, soup,
    teapot, kettle, toaster, fridge, oven, sofa, bathtub, mirror, pillow, blanket, backpack, suitcase,
    wallet, camera, television, computer, headphones, microphone, magnet, anchor, compass, map, treasure,
    pirate, wizard, dragon, mermaid, unicorn, alien, astronaut, knight, king, queen, clown, chef, farmer,
    doctor, firefighter, octopus, jellyfish, shark, crab, penguin, giraffe, elephant, monkey, kangaroo,
    zebra, camel, peacock, parrot, bat, fox, wolf, squirrel, hedgehog, dinosaur, scarecrow, sandcastle
  `),
  hard: split(`
    shadow, echo, gravity, wind, music, dream, birthday, holiday, vacation, picnic, parade, wedding,
    homework, library, museum, hospital, airport, traffic jam, roller coaster, ferris wheel, merry go round,
    hide and seek, tug of war, high five, thumbs up, piggyback, somersault, cartwheel, sleepwalking,
    snoring, hiccups, tickling, whispering, shouting, slipping, sunburn, haircut, toothache, bubble bath,
    pillow fight, snowball fight, magic trick, fortune teller, time machine, black hole, solar system,
    eclipse, earthquake, avalanche, quicksand, iceberg, glacier, constellation, meteor, satellite,
    submarine, helicopter, parachute, hot air balloon, escalator, elevator, vending machine, washing machine,
    lawn mower, wheelbarrow, paper airplane, spider web, bird nest, beehive, ant hill, cobweb, footprint,
    fingerprint, skeleton, mummy, vampire, werewolf, zombie, superhero, ninja, cowboy, detective,
    lifeguard, mail carrier, referee, conductor, sculptor, photographer, juggler, acrobat, tightrope,
    trampoline, seesaw, swing, sandbox, treasure map, message in a bottle, shipwreck, desert island,
    north pole, recycling, fireworks, spring cleaning, alarm clock, sunrise, sunset, rush hour
  `),
};

export const TIER_NAMES = ["easy", "medium", "hard"];
export const ALL_WORDS = TIER_NAMES.flatMap((t) => TIERS[t]);
