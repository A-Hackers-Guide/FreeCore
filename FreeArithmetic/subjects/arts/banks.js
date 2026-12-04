// Art & music: original factual banks and the generators that quiz them (prefix "art.").
// PAIRS banks: [term, meaning, lv] where every term and every meaning in a bank is distinct,
// so other entries are always safe distractors. QUIZ banks: [lv, question, answer, [wrongs], why].
import { L, cap, mc, orderQ, nCh } from "./lib.js";

/* ====================================================================== PAIRS */
export const PAIRS = {
  dynamics: {
    title: "Dynamics", qDef: "What does the dynamic marking **{t}** mean?", qTerm: "Which dynamic marking means **{d}**?",
    hint: "Italian words: *piano* means soft, *forte* means loud, *mezzo* means moderately, and *-issimo* means very.",
    lesson: "**Dynamics** tell performers how loud or soft to play. They are written as Italian words or letters under the music.\n\n" +
      "**p** (*piano*) = soft and **f** (*forte*) = loud. Add *mezzo* (moderately) to get **mp** and **mf**; add *-issimo* (very) to get **pp** and **ff**.\n\n" +
      "From softest to loudest: pp, p, mp, mf, f, ff.\n\nA **crescendo** (a sign that opens like <) means gradually get louder; a **decrescendo** or *diminuendo* (>) means gradually get softer.",
    items: [["piano (p)", "soft", 1], ["forte (f)", "loud", 1], ["crescendo", "gradually getting louder", 1], ["decrescendo (diminuendo)", "gradually getting softer", 1],
      ["pianissimo (pp)", "very soft", 2], ["fortissimo (ff)", "very loud", 2], ["mezzo piano (mp)", "moderately soft", 2], ["mezzo forte (mf)", "moderately loud", 2],
      ["sforzando (sfz)", "a sudden strong accent on a single note", 3], ["fortepiano (fp)", "loud, then immediately soft", 3], ["pianississimo (ppp)", "as soft as possible", 3], ["fortississimo (fff)", "as loud as possible", 3]],
  },
  tempo: {
    title: "Tempo", qDef: "What does the tempo marking **{t}** mean?", qTerm: "Which tempo term means **{d}**?",
    hint: "Andante comes from the Italian for *walking*; allegro means *cheerful*; presto means *quickly*.",
    lesson: "**Tempo** is the speed of the beat. Composers write tempo words in Italian at the start of a piece.\n\n" +
      "From slowest to fastest: **largo** (very slow and broad), **adagio** (slow), **andante** (walking pace), **moderato** (moderate), **allegro** (fast and lively), **presto** (very fast).\n\n" +
      "Some terms change the speed: **accelerando** gradually speeds up, **ritardando** gradually slows down, and **a tempo** returns to the first speed. A **fermata** (an arc over a dot) means hold the note longer.\n\nMetronome marks give exact speeds: ♩ = 60 means 60 beats per minute.",
    items: [["largo", "very slow and broad", 1], ["adagio", "slow and at ease", 1], ["andante", "at a walking pace", 1], ["moderato", "at a moderate speed", 1], ["allegro", "fast and lively", 1], ["presto", "very fast", 1],
      ["allegretto", "moderately fast, a little slower than allegro", 2], ["accelerando", "gradually getting faster", 2], ["ritardando", "gradually getting slower", 2], ["a tempo", "go back to the original speed", 2], ["fermata", "hold this note longer than its written value", 2],
      ["prestissimo", "as fast as possible", 3], ["rubato", "flexible timing that stretches and pushes the beat for expression", 3]],
  },
  articulation: {
    title: "Articulation & expression", qDef: "What does the musical term **{t}** mean?", qTerm: "Which musical term means **{d}**?",
    hint: "Many of these come from everyday Italian: *dolce* = sweet, *legato* = tied together, *staccato* = detached.",
    lesson: "**Articulation** marks show how each note starts, ends and connects. **Legato** (often shown by a curved slur) means smooth and connected; **staccato** (a dot above or below the note) means short and detached; an **accent** (>) means emphasise the note.\n\n" +
      "**Expression** words describe the mood: *dolce* (sweetly), *cantabile* (in a singing style), *maestoso* (majestically), *con brio* (with spirit).\n\n" +
      "Directions tell players what to do: *pizzicato* (pluck the strings), *arco* (use the bow again), *D.C.* (go back to the beginning), *tutti* (everyone plays).",
    items: [["legato", "smooth and connected", 1], ["staccato", "short and detached", 1], ["accent", "play this note with extra emphasis", 1], ["solo", "one performer plays alone", 1],
      ["tenuto", "hold the note for its full value, slightly leaning on it", 2], ["slur", "a curved line over different notes meaning play them smoothly together", 2], ["dolce", "sweetly", 2], ["cantabile", "in a singing style", 2], ["pizzicato", "pluck the strings instead of bowing", 2], ["da capo (D.C.)", "go back to the beginning", 2],
      ["maestoso", "majestically", 3], ["con brio", "with spirit and vigour", 3], ["arco", "play with the bow again after plucking", 3], ["fine", "the end, where a D.C. repeat stops", 3], ["coda", "an ending section added after the main part of a piece", 3], ["tutti", "everyone plays together", 3]],
  },
  forms: {
    title: "Musical forms", qDef: "Which description fits **{t}**?", qTerm: "Which musical form or device is **{d}**?",
    hint: "Letters describe sections: A is the first idea, B a contrasting idea, and a returning A means the opening comes back.",
    lesson: "**Form** is the structure or plan of a piece. Analysts label sections with letters: A for the first idea, B for something contrasting, and A again if the opening returns.\n\n" +
      "Common forms: **binary** (A B), **ternary** (A B A), **rondo** (A B A C A ...), **theme and variations**, **strophic** song (same music each verse) and **through-composed** song (new music throughout).\n\n" +
      "Larger forms include **sonata form** (exposition, development, recapitulation), the **fugue** (a subject passed between voices in imitation) and the **twelve-bar blues**.\n\nDevices: an **ostinato** is a stubbornly repeated pattern; a **leitmotif** is a theme attached to a character or idea.",
    items: [["sonata form", "a movement in three parts: exposition, development and recapitulation of themes", 1], ["rondo", "a main theme that keeps coming back between contrasting sections (A B A C A)", 1], ["theme and variations", "a melody followed by a series of altered versions of it", 1], ["binary form", "two contrasting sections, A then B, often each repeated", 1], ["ternary form", "three sections in which the opening returns: A B A", 1],
      ["fugue", "a piece where a short subject enters in one voice after another and is woven together in imitation", 2], ["strophic form", "a song that uses the same music for every verse", 2], ["through-composed song", "a song with new music for each part of the text and no repeated verses", 2], ["twelve-bar blues", "a 12-measure chord pattern built on chords I, IV and V", 2], ["ostinato", "a short musical pattern repeated over and over", 2],
      ["passacaglia", "a set of variations over a bass line or chord pattern that repeats throughout", 3], ["minuet and trio", "a stately triple-metre dance, a contrasting middle dance, then the first dance again", 3], ["cadenza", "a showy solo passage, often improvised-sounding, near the end of a concerto movement", 3], ["leitmotif", "a short musical idea linked to a particular character, place or idea", 3]],
  },
  lines: {
    title: "Kinds of lines", qDef: "What does a **{t}** look like?", qTerm: "[[img:✏️]] Which line is **{d}**?",
    hint: "Say the name and move your finger in the air the way the line goes.",
    lesson: "A **line** is a mark made by a moving point, like a pencil sliding across paper.\n\n" +
      "Lines can go **straight across** (horizontal, like the edge of the sea), **straight up and down** (vertical, like a tall tree) or **slanted** (diagonal, like a slide).\n\n" +
      "They can bend like waves (**wavy**), bounce in sharp points (**zigzag**), curl round and round (**spiral**), or be made of little dots (**dotted**).\n\nArtists choose lines to show feelings: a flat line feels calm, a zigzag feels excited.",
    items: [["horizontal line", "a straight line going side to side, like the edge of the sea", 1], ["vertical line", "a straight line going up and down, like a tall tree", 1], ["zigzag line", "a line with sharp points that keeps changing direction", 1], ["wavy line", "a line that bends up and down smoothly, like water", 1],
      ["diagonal line", "a straight, slanted line, like a slide", 2], ["spiral line", "a line that curls round and round a centre, like a snail shell", 2], ["dotted line", "a line made of little dots", 2], ["dashed line", "a line made of short dashes with gaps", 3]],
  },
  elements: {
    title: "Elements of art", qDef: "Which description matches the element of art **{t}**?", qTerm: "Which element of art is **{d}**?",
    hint: "There are seven elements: line, shape, form, space, colour, value and texture.",
    lesson: "The **elements of art** are the building blocks every artist uses, the way a writer uses words.\n\n" +
      "**Line** is a mark made by a moving point. **Shape** is a flat area with height and width. **Form** is three-dimensional, with depth too. **Space** is the area around, between and inside things.\n\n" +
      "**Colour** comes from light reflecting off a surface. **Value** is how light or dark something is. **Texture** is how something feels, or looks as if it would feel.\n\nExample: a drawing of a fluffy cat uses line for its outline and texture for its fur.",
    items: [["line", "a mark made by a moving point", 1], ["shape", "a flat, enclosed area with height and width only", 1], ["form", "a three-dimensional object with height, width and depth", 1], ["colour", "the hue we see when light reflects off a surface", 1],
      ["value", "how light or dark something is", 1], ["texture", "how something feels, or looks as if it would feel", 1], ["space", "the area around, between and within objects", 1]],
  },
  principles: {
    title: "Principles of design", qDef: "What does the design principle **{t}** mean?", qTerm: "Which principle of design is **{d}**?",
    hint: "Principles describe how the elements are *arranged*: balance, contrast, emphasis, pattern, rhythm, movement, unity, variety and proportion.",
    lesson: "The **principles of design** are the ways artists arrange the elements.\n\n" +
      "**Balance** spreads visual weight so a work feels stable (symmetrical or asymmetrical). **Contrast** puts opposites together, like light against dark. **Emphasis** makes one area the focal point.\n\n" +
      "**Pattern** repeats an element; **rhythm** uses repetition to create a visual beat; **movement** guides the viewer's eye along a path.\n\n" +
      "**Unity** makes everything feel like it belongs together, **variety** adds interest through differences, and **proportion** is the size relationship between parts.",
    items: [["balance", "spreading visual weight so the work feels stable", 1], ["contrast", "putting very different things together, such as light next to dark", 1], ["emphasis", "making one part stand out as the centre of interest", 1], ["pattern", "a shape, line or colour repeated in a planned way", 1],
      ["rhythm", "repeated elements that create a visual beat", 2], ["movement", "the path the viewer's eye follows through the artwork", 2], ["unity", "the feeling that all the parts belong together", 2], ["variety", "using differences to add interest", 2], ["proportion", "the size of parts compared with each other and the whole", 2]],
  },
  media: {
    title: "Art media & techniques", qDef: "What is **{t}**?", qTerm: "Which art medium or technique is **{d}**?",
    hint: "Think about the material used and how it goes onto the surface.",
    lesson: "A **medium** is the material an artist works with: paint, clay, charcoal, stone, film and more. A **technique** is the way it is used.\n\n" +
      "Paints differ by what holds the colour together: watercolour (water, transparent), oil (slow-drying oil), tempera (egg yolk), fresco (painted into wet plaster so it becomes part of the wall).\n\n" +
      "Drawing techniques for shading include **hatching**, **cross-hatching** and **stippling**. Painters also use **impasto** (thick paint), **chiaroscuro** (strong light and dark) and **sfumato** (soft, smoky blending).\n\nOther media: collage, mosaic, ceramics, printmaking (woodcut, linocut, screen print) and sculpture.",
    items: [["watercolour", "transparent paint thinned with water", 1], ["collage", "a picture made by gluing paper, fabric or found objects onto a surface", 1], ["mosaic", "a picture made from small pieces of tile, glass or stone", 1], ["sculpture", "three-dimensional art that is carved, modelled or built", 1], ["charcoal", "a soft black drawing stick made from burnt wood", 1], ["ceramics", "objects made from clay and hardened by firing in a kiln", 1],
      ["printmaking", "making images by pressing an inked surface onto paper so copies can be made", 2], ["fresco", "painting onto fresh, wet plaster", 2], ["pastel", "sticks of powdered colour held together with a little binder", 2], ["stippling", "shading with many tiny dots", 2], ["cross-hatching", "shading with layers of crossing lines", 2], ["weaving", "interlacing threads at right angles to make cloth", 2],
      ["tempera", "paint made by mixing pigment with egg yolk", 3], ["impasto", "paint laid on so thickly that brush or knife marks stand out", 3], ["chiaroscuro", "strong contrast of light and dark used to model form", 3], ["sfumato", "soft, smoky blending with no hard outlines", 3], ["linocut", "a print made from a design carved into a sheet of linoleum", 3]],
  },
  drama: {
    title: "Drama terms", qDef: "In drama, what is **{t}**?", qTerm: "Which drama term means **{d}**?",
    hint: "Think about what happens on stage and in a script.",
    lesson: "Plays have their own vocabulary.\n\nThe **protagonist** is the main character and the **antagonist** opposes them. Characters talk in **dialogue**; one long speech to others is a **monologue**; a **soliloquy** is a character alone speaking their thoughts; an **aside** is a quick remark to the audience that other characters can't hear.\n\n" +
      "A script contains **stage directions** in italics. **Blocking** is planning actors' movements. A **cue** is the signal to speak, move or change the lights. **Props** are objects actors handle.\n\n**Improvisation** is acting without a script, and a **tableau** is a frozen picture made with actors' bodies.",
    items: [["protagonist", "the main character the story follows", 1], ["antagonist", "the character or force that opposes the main character", 1], ["dialogue", "conversation between characters", 1], ["stage directions", "notes in a script about movement, setting or how lines are spoken", 1], ["improvisation", "acting without a script, making it up on the spot", 1], ["props", "objects that actors handle on stage", 1], ["playwright", "the person who writes a play", 1],
      ["monologue", "a long speech by one character to other characters", 2], ["soliloquy", "a speech in which a character alone on stage speaks their thoughts aloud", 2], ["aside", "a short remark to the audience that the other characters do not hear", 2], ["blocking", "planning where actors move and stand", 2], ["cue", "a signal for an actor or technician to do something", 2], ["tableau", "a frozen stage picture made with actors' bodies", 2],
      ["dramatic irony", "when the audience knows something a character does not", 3], ["ensemble", "the whole group of performers working as a team", 3]],
  },
  shots: {
    title: "Camera shots", qDef: "What does a **{t}** show?", qTerm: "Which camera shot is **{d}**?",
    hint: "Shots are named by how much of the subject fills the frame and where the camera is.",
    lesson: "Film-makers choose the **shot size** to control what the audience notices.\n\n" +
      "A **long shot** shows a whole person and their surroundings. A **medium shot** shows a person from about the waist up. A **close-up** fills the screen with a face, so we read feelings. An **extreme close-up** shows one tiny detail.\n\n" +
      "**Camera angle** changes meaning too: a **high angle** looks down and makes a subject seem small or weak; a **low angle** looks up and makes them seem powerful.\n\nAn **over-the-shoulder** shot frames one character from behind another; a **point-of-view** shot shows exactly what a character sees.",
    items: [["close-up", "a face or small object filling the frame", 1], ["long shot", "a whole person and their surroundings", 1], ["medium shot", "a person from about the waist up", 1],
      ["extreme long shot", "a very wide, distant view in which people look tiny", 2], ["extreme close-up", "one small detail, such as an eye", 2], ["over-the-shoulder shot", "one character seen from behind another character's shoulder", 2], ["point-of-view shot", "exactly what a character is seeing", 2], ["high-angle shot", "the subject seen from above, making it seem small", 2], ["low-angle shot", "the subject seen from below, making it seem powerful", 2],
      ["establishing shot", "the opening view that tells us where a scene takes place", 3], ["two-shot", "two characters framed together", 3]],
  },
  filmTech: {
    title: "Film techniques", qDef: "In film-making, what is a **{t}**?", qTerm: "Which film technique is **{d}**?",
    hint: "Some terms describe camera movement, some describe editing, and some describe sound or planning.",
    lesson: "**Camera movement**: a **pan** turns left or right from one spot, a **tilt** pivots up or down, a **tracking (dolly) shot** moves the whole camera alongside the action, and a **zoom** changes the lens so the subject looks nearer without moving the camera.\n\n" +
      "**Editing** joins shots: a **cut** switches instantly, a **fade** goes to or from black, a **montage** strings many short shots together to show time passing, and a **match cut** links two shots by a similar shape or movement.\n\n" +
      "Before filming, directors draw a **storyboard**. In post-production, **foley** artists record everyday sounds like footsteps to match the picture.",
    items: [["pan", "the camera turns left or right from a fixed spot", 1], ["tilt", "the camera pivots up or down from a fixed spot", 1], ["tracking shot", "the camera travels along beside or behind the action", 1], ["zoom", "the lens makes the subject look closer while the camera stays put", 1], ["cut", "an instant change from one shot to the next", 1], ["storyboard", "a series of sketches planning each shot", 1], ["screenplay", "the written script of a film", 1],
      ["fade", "the picture gradually darkens to black or appears out of black", 2], ["montage", "a quick series of short shots that shows time passing or builds an idea", 2], ["Dutch angle", "a tilted camera that makes a scene feel uneasy", 2], ["foley", "everyday sound effects recorded in a studio to match the action", 2],
      ["jump cut", "an abrupt cut that makes time seem to skip forward within the same shot", 3], ["crane shot", "a view from high above with the camera lifted on a long arm", 3], ["match cut", "a cut linking two shots through a similar shape or movement", 3]],
  },
  filmAdv: {
    title: "Film analysis", qDef: "In film studies, what does **{t}** mean?", qTerm: "Which film-studies term means **{d}**?",
    hint: "Ask whether the term is about sound, the image, the camera or editing.",
    lesson: "Film analysts look at how every choice creates meaning.\n\n" +
      "**Mise-en-scène** is everything placed in front of the camera: set, props, costume, lighting and the actors' positions. **Depth of field** is how much of the image is sharp from front to back.\n\n" +
      "**Diegetic** sound belongs to the story world (a radio the characters hear); **non-diegetic** sound is for the audience only (the musical score, a narrator).\n\n" +
      "**Continuity editing** hides the cuts so time and space feel unbroken; it relies on the **180-degree rule** and **shot–reverse shot**. The **Kuleshov effect** shows that viewers read emotion into a face based on the shot placed next to it.",
    items: [["diegetic sound", "sound that exists in the story world, which the characters could hear", 1], ["non-diegetic sound", "sound added only for the audience, such as the score or a narrator", 1], ["mise-en-scène", "everything arranged in front of the camera: set, lighting, costume and actors' positions", 1], ["cinematographer", "the person in charge of the camera work and lighting", 1],
      ["180-degree rule", "keeping the camera on one side of an imaginary line between characters so screen directions stay consistent", 2], ["shot–reverse shot", "alternating shots of two characters, usually during a conversation", 2], ["depth of field", "how much of the image, from near to far, is in sharp focus", 2], ["three-point lighting", "key, fill and back lights used together on a subject", 2], ["long take", "a single shot that runs for an unusually long time without a cut", 2],
      ["continuity editing", "cutting so that action looks smooth and time and space seem unbroken", 3], ["auteur", "a director whose personal style shapes all of their films", 3], ["Kuleshov effect", "viewers read different emotions into the same face depending on the shot placed next to it", 3]],
  },
  dramaAdv: {
    title: "Theatre theory", qDef: "In theatre, what does **{t}** refer to?", qTerm: "Which theatre term refers to **{d}**?",
    hint: "Some terms come from acting methods, some from ancient drama, and some from theatre traditions around the world.",
    lesson: "Theatre-makers have developed many approaches.\n\n" +
      "**Stanislavski** asked actors to build truthful performances from a character's inner life and goals (objectives). **Brecht** did the opposite on purpose: his *Verfremdung* (alienation or distancing) effect reminds audiences they are watching a play so they think critically.\n\n" +
      "Ancient Greek tragedy used a **chorus** and aimed at **catharsis**, an emotional release; its heroes fall through **hamartia**, a fatal error or flaw.\n\n" +
      "Traditions worldwide include Italian **commedia dell'arte** and Japanese **Noh** and **kabuki**. The twentieth century brought the **theatre of the absurd** and **physical theatre**.",
    items: [["Stanislavski's system", "an approach in which actors build truthful performances from a character's inner life and goals", 1], ["commedia dell'arte", "Italian improvised comedy with masked stock characters", 1], ["Greek chorus", "a group that comments on the action together in ancient Greek drama", 1], ["subtext", "the meaning underneath the words that a character does not say directly", 1], ["fourth wall", "the imaginary wall between the stage and the audience", 1],
      ["Brecht's alienation effect", "techniques that remind the audience they are watching a play so they think critically", 2], ["catharsis", "the release of emotion an audience feels at the climax of a tragedy", 2], ["theatre of the absurd", "drama that shows life as meaningless through illogical plots and dialogue", 2], ["kabuki", "Japanese theatre with stylised acting, bold make-up and elaborate costumes", 2], ["physical theatre", "performance that tells its story mainly through movement", 2],
      ["hamartia", "the error or flaw that leads to a tragic hero's downfall", 3], ["Noh", "a slow, masked classical Japanese drama with music and dance", 3], ["super-objective", "what a character wants most across the whole play", 3]],
  },
  ballet: {
    title: "Ballet & dance terms", qDef: "In dance, what does **{t}** mean?", qTerm: "Which dance term means **{d}**?",
    hint: "Ballet terms are French: *plier* = to bend, *relever* = to rise, *jeter* = to throw, *pirouetter* = to spin.",
    lesson: "Ballet developed in the royal courts of Renaissance Italy and France, so its steps have **French** names that dancers everywhere use.\n\n" +
      "A **plié** bends the knees; a **relevé** rises onto the balls of the feet or the toes; a **tendu** stretches the foot along the floor; a **grand battement** is a big, high kick.\n\n" +
      "A **pirouette** turns on one leg; a **jeté** leaps from one foot to the other; an **arabesque** balances on one leg with the other stretched behind.\n\nClass starts at the **barre**, a handrail. A **pas de deux** is a dance for two.",
    items: [["plié", "bending the knees", 1], ["relevé", "rising onto the balls of the feet or the toes", 1], ["pirouette", "a spin on one leg", 1], ["jeté", "a leap from one foot to the other", 1], ["barre", "the handrail dancers hold while warming up", 1], ["choreographer", "the person who creates the dance steps", 1],
      ["arabesque", "balancing on one leg with the other leg stretched out behind", 2], ["pas de deux", "a dance for two people", 2], ["chassé", "a gliding step where one foot chases the other", 2],
      ["port de bras", "the carriage and movement of the arms", 3], ["tendu", "stretching the foot along the floor until only the toes touch", 3], ["grand battement", "a big, high kick of a straight leg", 3], ["corps de ballet", "the group of dancers who perform together, not the soloists", 3]],
  },
  careers: {
    title: "Careers in the arts", qDef: "What does a **{t}** do?", qTerm: "Who **{d}**?",
    hint: "Break the word apart: *illustrate*, *architecture*, *animate*, *choreography*...",
    lesson: "The arts lead to many jobs.\n\nVisual art: **illustrators** draw pictures for books and products, **graphic designers** combine images and lettering for logos and websites, **architects** design buildings, **industrial designers** design everyday products, **animators** make images move, **curators** choose and care for museum collections, and **conservators** repair damaged works.\n\n" +
      "Music: **composers** write music, **conductors** lead orchestras and choirs, **sound engineers** record and mix, **luthiers** build stringed instruments, and **music therapists** use music to help people heal.\n\nStage and screen: **choreographers**, **set designers**, **costume designers**, **stage managers** and **cinematographers**.",
    items: [["illustrator", "creates pictures for books, magazines and products", 1], ["architect", "designs buildings", 1], ["animator", "makes drawings or models appear to move for films and games", 1], ["graphic designer", "combines lettering and images for logos, posters and websites", 1], ["composer", "writes music", 1], ["conductor", "leads an orchestra or choir", 1], ["choreographer", "creates dances", 1], ["costume designer", "designs what performers wear", 1],
      ["curator", "chooses and looks after the artworks shown in a museum", 2], ["art conservator", "cleans and repairs damaged artworks", 2], ["industrial designer", "designs everyday products such as chairs, phones and cars", 2], ["art therapist", "uses art-making to help people cope with difficulties", 2], ["sound engineer", "records, mixes and balances sound", 2], ["music therapist", "uses music to support people's health and wellbeing", 2], ["set designer", "designs the scenery for a play or film", 2],
      ["luthier", "builds and repairs stringed instruments", 3], ["cinematographer", "plans and films the camera shots of a movie", 3], ["stage manager", "runs rehearsals and calls the cues during a show", 3]],
  },
};

/* ====================================================================== QUIZ */
export const QUIZ = {
  artTools: {
    title: "Art tools", hint: "Think about what you do with each tool.",
    lesson: "Artists use **tools** to make art.\n\nWe **draw** with pencils and crayons, **paint** with brushes, **cut** with scissors and **mix** paint on a palette.\n\nAlways use tools carefully and put them away when you finish!",
    items: [[1, "[[img:✂️]] What do we use scissors for?", "cutting paper", ["painting", "drawing lines", "mixing paint"], "Scissors cut paper."],
      [1, "[[img:🖌️]] What do we use a paintbrush for?", "painting", ["cutting paper", "rubbing out mistakes", "measuring"], "A brush spreads paint."],
      [1, "[[img:🖍️]] What is this?", "a crayon", ["a paintbrush", "scissors", "a ruler"], "Crayons are waxy sticks for colouring."],
      [1, "[[img:✏️]] What do we use a pencil for?", "drawing", ["cutting", "mixing paint", "gluing"], "Pencils draw lines and shapes."],
      [2, "[[img:🎨]] What is a palette for?", "holding and mixing paint", ["cutting paper", "drawing straight lines", "taking photos"], "Painters mix colours on a palette."],
      [2, "[[img:📏]] What helps you draw a straight line?", "a ruler", ["a sponge", "a paintbrush", "scissors"], "A ruler has a straight edge."],
      [2, "[[img:🧽]] An artist can dab paint with a…", "sponge", ["ruler", "pair of scissors", "pencil sharpener"], "A sponge makes soft, dotty paint marks."],
      [3, "[[img:📷]] Which tool takes photographs?", "a camera", ["a paintbrush", "a crayon", "a ruler"], "Photographers make art with cameras."]],
  },
  dramaYoung: {
    title: "Pretend play & drama", hint: "Imagine you are on a stage putting on a show.",
    lesson: "In **drama** we pretend to be someone or something else. Actors use their **voice**, their **face** and their **body** to show how a character feels.\n\n" +
      "People who watch a show are the **audience**. Actors may wear **costumes** and use **props** (pretend objects, like a toy crown).\n\nAt the end, the audience claps to say thank you: that is called **applause**.",
    items: [[1, "[[img:🎭]] When you pretend to be a lion, you are…", "acting", ["sleeping", "reading", "counting"], "Pretending to be a character is acting."],
      [1, "[[img:👑]] A toy crown used in a play is called a…", "prop", ["stage", "script", "ticket"], "Objects actors use are props."],
      [1, "[[img:👗]] Special clothes actors wear to look like their character are…", "costumes", ["props", "tickets", "scripts"], "Actors wear costumes."],
      [1, "[[img:👏]] Clapping at the end of a show is called…", "applause", ["a costume", "a prop", "a script"], "Applause means clapping."],
      [2, "[[img:😢]] How can an actor show a character is sad?", "a droopy face and slow, heavy movements", ["jumping and laughing", "a big smile", "shouting happily"], "Face and body show feelings."],
      [2, "[[img:🪑]] The people who sit and watch a show are the…", "audience", ["actors", "director", "props"], "The audience watches."],
      [2, "[[img:🤫]] Acting out a story with movements but no words is called…", "mime", ["singing", "reading aloud", "applause"], "Mime tells a story without words."],
      [3, "[[img:📣]] The person who helps actors know where to stand and what to do is the…", "director", ["audience", "ticket seller", "prop"], "The director guides the actors."],
      [3, "[[img:😄]] Which voice fits a happy, excited character?", "a bright, bouncy voice", ["a slow, sad voice", "a tiny, scared whisper", "a grumpy growl"], "Voices show feelings too."]],
  },
  danceYoung: {
    title: "Moving & dancing", hint: "Try the movement with your own body.",
    lesson: "Dancers move their bodies to music.\n\nSome moves **travel** from place to place: walk, run, hop, skip, gallop, jump and leap. Some moves stay **in one spot**: bend, twist, stretch, sway and shake.\n\n" +
      "Dancers can move at a **high level** (up on tiptoes, arms reaching to the sky), a **middle level** (standing normally) or a **low level** (close to the floor).\n\nMove fast to fast music and slowly to slow music!",
    items: [[1, "[[img:🐇]] Hopping like a bunny is a move that…", "travels from place to place", ["stays in one spot", "makes no movement", "only uses your arms"], "Hopping moves you across the floor."],
      [1, "[[img:🌳]] Swaying like a tree in the wind is a move that…", "stays in one spot", ["travels across the room", "needs a partner", "is always fast"], "Swaying happens in one place."],
      [1, "[[img:☁️]] Reaching up high on tiptoes is dancing at a…", "high level", ["low level", "middle level", "no level"], "Up high is the high level."],
      [1, "[[img:🐛]] Wiggling along the floor like a caterpillar is dancing at a…", "low level", ["high level", "middle level", "jumping level"], "Close to the floor is the low level."],
      [2, "[[img:🐎]] Which of these is a travelling move?", "galloping", ["bending", "twisting", "stretching"], "A gallop takes you somewhere."],
      [2, "[[img:🧘]] Which of these moves stays in one place?", "twisting", ["skipping", "running", "leaping"], "You can twist without moving your feet."],
      [2, "[[img:🐢]] How should you move to very slow music?", "slowly and smoothly", ["as fast as you can", "with sudden jumps", "by stopping completely"], "Match your speed to the music."],
      [3, "[[img:🧊]] When the music stops in a freeze dance, you…", "hold perfectly still", ["keep spinning", "run around", "shout loudly"], "Freeze means stop and hold still."],
      [3, "[[img:🦘]] Taking off from one foot and landing on the other in a big stretched jump is a…", "leap", ["hop", "sway", "bend"], "A leap goes from one foot to the other."]],
  },
  shapes: {
    title: "Shapes & forms in art", hint: "Geometric shapes have neat, measurable edges; organic shapes are free and natural, like things in nature.",
    lesson: "Artists use two families of shapes.\n\n**Geometric shapes** have straight sides or perfect curves, like circles, squares and triangles. They look neat and man-made.\n\n**Organic shapes** are free and irregular, like leaves, clouds and puddles. They are found in nature.\n\n" +
      "A **shape** is flat (2-D), like a circle drawn on paper. A **form** is solid (3-D), like a ball you can hold.",
    items: [[1, "[[img:🍃]] Is a leaf shape geometric or organic?", "organic", ["geometric"], "Leaves have free, natural edges."],
      [1, "[[img:🔺]] Is a triangle geometric or organic?", "geometric", ["organic"], "Triangles have straight, measurable sides."],
      [1, "[[img:☁️]] Is a cloud shape geometric or organic?", "organic", ["geometric"], "Clouds are irregular and natural."],
      [1, "[[img:🟦]] Is a square geometric or organic?", "geometric", ["organic"], "Squares have four equal straight sides."],
      [2, "[[img:🌸]] Is a flower shape geometric or organic?", "organic", ["geometric"], "Flowers grow in natural, uneven shapes."],
      [2, "[[img:⚪]] Is a circle geometric or organic?", "geometric", ["organic"], "A circle is a perfect curve."],
      [2, "[[img:⚽]] A ball you can hold is a…", "form (3-D)", ["flat shape (2-D)", "line"], "A ball has depth: it is a form."],
      [2, "[[img:🟥]] A square drawn on paper is a…", "flat shape (2-D)", ["form (3-D)", "line"], "It is flat: a shape."],
      [3, "[[img:📦]] A cardboard box is a…", "form (3-D)", ["flat shape (2-D)", "line"], "A box has height, width and depth."],
      [3, "[[img:🐚]] Is a seashell's outline geometric or organic?", "organic", ["geometric"], "Shells are natural forms."]],
  },
  stage: {
    title: "The stage", hint: "Stage directions are given from the actor's point of view, facing the audience.",
    lesson: "Stage directions use the **actor's** point of view as they face the audience.\n\n**Downstage** is towards the audience and **upstage** is away from it (old stages sloped upwards at the back). **Stage left** is the actor's left; **stage right** is the actor's right.\n\n" +
      "The **wings** are the hidden areas at the sides. The **house** is where the audience sits. A **proscenium** stage has a frame like a picture window; in **theatre in the round** the audience surrounds the stage; a **thrust** stage pushes out into the audience on three sides.",
    items: [[1, "An actor walks towards the audience. Which way are they moving?", "downstage", ["upstage", "stage left", "into the wings"], "Downstage is closer to the audience."],
      [1, "An actor moves away from the audience to the back of the stage. That is…", "upstage", ["downstage", "the house", "stage right"], "Upstage is the back of the stage."],
      [1, "Facing the audience, an actor steps to their own left. That is…", "stage left", ["stage right", "upstage", "house left"], "Directions are from the actor's view."],
      [1, "Where does the audience sit?", "the house", ["the wings", "upstage", "the green room"], "The audience area is the house."],
      [2, "The hidden spaces at the sides of the stage are the…", "wings", ["house", "apron", "aisles"], "Actors wait in the wings."],
      [2, "A stage with the audience all the way around it is…", "theatre in the round", ["a proscenium stage", "a thrust stage", "the wings"], "In the round = surrounded."],
      [2, "A stage framed like a big picture window, with the audience on one side only, is a…", "proscenium stage", ["thrust stage", "theatre in the round", "black box"], "The proscenium arch frames the stage."],
      [3, "A stage that sticks out so the audience sits on three sides is a…", "thrust stage", ["proscenium stage", "theatre in the round", "orchestra pit"], "It thrusts into the audience."],
      [3, "Why is the back of the stage called upstage?", "old stages sloped upward away from the audience", ["it is closer to the sky", "the best actors stood there", "it is above the orchestra"], "Raked stages rose towards the back."]],
  },
  danceStyles: {
    title: "Dance styles", hint: "Think about where each dance comes from and what makes it special.",
    lesson: "Every culture dances.\n\n**Ballet** began in royal courts of Italy and France and uses pointed feet and turned-out legs. **Tap** dancers wear shoes with metal plates to make rhythms. **Hip hop** dance grew up in New York in the 1970s with breaking and popping.\n\n" +
      "**Flamenco** from southern Spain features stamping footwork and hand claps. **Tango** began in Argentina and Uruguay. The **waltz** turns smoothly in 3/4 time. **Hula** from Hawaii uses hand movements to tell stories. **Bharatanatyam** is a classical dance of southern India with expressive hand gestures. **Capoeira** from Brazil mixes dance and martial arts.",
    items: [[1, "Which dancers wear shoes with metal plates to make rhythms?", "tap dancers", ["ballet dancers", "hula dancers", "ballroom waltzers"], "Tap shoes click on the floor."],
      [1, "Which dance style uses pointe shoes and French step names?", "ballet", ["hip hop", "flamenco", "capoeira"], "Ballet terms are French."],
      [1, "Which dance style began in New York in the 1970s, including breaking?", "hip hop", ["ballet", "waltz", "tango"], "Hip hop culture began in the Bronx."],
      [1, "The hula comes from…", "Hawaii", ["Spain", "Brazil", "Ireland"], "Hula is a Hawaiian tradition."],
      [2, "Flamenco, with its stamping feet and hand claps, comes from…", "southern Spain", ["Argentina", "Japan", "Scotland"], "Flamenco grew in Andalusia."],
      [2, "The tango began in…", "Argentina and Uruguay", ["Austria", "India", "Hawaii"], "Tango started around the Río de la Plata."],
      [2, "Which ballroom dance turns smoothly in 3/4 time?", "the waltz", ["the tango", "the polka", "the cha-cha"], "The waltz counts 1-2-3."],
      [2, "Irish step dancing is known for…", "quick footwork while the arms stay still", ["swinging hips and hand stories", "breakdancing spins", "slow hand gestures"], "The upper body stays still."],
      [3, "Which Brazilian tradition blends dance, music and martial arts?", "capoeira", ["samba de roda only", "kabuki", "polka"], "Capoeira players move to the berimbau."],
      [3, "Bharatanatyam is a classical dance from…", "southern India", ["Japan", "Mexico", "Ghana"], "It comes from Tamil Nadu."],
      [3, "In Bharatanatyam, the symbolic hand gestures are called…", "mudras", ["pliés", "arabesques", "steps"], "Mudras tell the story."]],
  },
  perspective: {
    title: "Perspective & depth", hint: "Think about how things look when they are far away.",
    lesson: "**Perspective** is a set of tricks for showing depth on a flat surface.\n\n**Linear perspective**: parallel lines going away from the viewer seem to meet at a **vanishing point** on the **horizon line** (the viewer's eye level). One-point perspective uses one vanishing point (looking straight down a road); two-point uses two (a building seen from a corner); three-point adds a third, above or below (a skyscraper from the street).\n\n" +
      "Other depth clues: far things look **smaller**, sit **higher** on the page, **overlap** behind nearer things, and look **paler and bluer** (atmospheric perspective).\n\nItalian Renaissance artists worked out linear perspective as a mathematical system in the 1400s.",
    items: [[1, "In a drawing, objects that are far away usually look…", "smaller", ["larger", "the same size", "brighter and sharper"], "Distance makes things look smaller."],
      [1, "When one shape is drawn partly hiding another, the hidden one looks…", "farther away", ["closer", "bigger", "the same distance"], "Overlapping shows which is in front."],
      [1, "The line where the sky seems to meet the land or sea is the…", "horizon line", ["vanishing line", "contour line", "border"], "The horizon is at eye level."],
      [2, "In linear perspective, parallel lines going away from you seem to meet at a…", "vanishing point", ["focal line", "horizon edge", "centre of the paper"], "They converge at the vanishing point."],
      [2, "How many vanishing points does one-point perspective use?", "one", ["two", "three", "none"], "As the name says, one."],
      [2, "Two-point perspective is best for drawing…", "a building seen from one corner", ["a road going straight away from you", "a flat map", "a single circle"], "Each side recedes to its own point."],
      [2, "Distant mountains looking paler and bluer is called…", "atmospheric perspective", ["foreshortening", "one-point perspective", "symmetry"], "Air and haze soften faraway colours."],
      [3, "Which perspective adds a third vanishing point to show a tall building from below?", "three-point perspective", ["one-point perspective", "two-point perspective", "isometric drawing"], "The verticals converge too."],
      [3, "Drawing an arm that points at you shorter than its true length so it looks right is…", "foreshortening", ["stippling", "overlapping", "contour drawing"], "Foreshortening compresses depth."],
      [3, "Lines that run back towards the vanishing point are called…", "orthogonal lines", ["horizontal lines", "contour lines", "gesture lines"], "Orthogonals lead to the vanishing point."],
      [3, "Linear perspective was worked out as a mathematical system during the…", "Italian Renaissance (1400s)", ["Stone Age", "Impressionist period (1870s)", "Pop Art era (1960s)"], "Brunelleschi and Alberti developed it."]],
  },
  seating: {
    title: "Orchestra seating", hint: "Quieter instruments sit in front; loud ones sit further back.",
    lesson: "A symphony orchestra of around 70 to 100 players is seated so the sound blends.\n\n" +
      "The **strings** sit at the front in a fan around the conductor, with the first violins on the conductor's left. The **woodwinds** sit in the middle, the **brass** behind them, and the **percussion** at the very back, because the loudest instruments would cover the quieter ones if they were in front.\n\n" +
      "The leader of the first violins is the **concertmaster** (also called the leader). Before a concert the **oboe** plays an A and everyone tunes to it. The **conductor** stands on a podium facing the players.",
    items: [[1, "Which family sits closest to the conductor?", "strings", ["brass", "percussion", "woodwinds"], "Strings fan out at the front."],
      [1, "Which family usually sits at the very back of the orchestra?", "percussion", ["strings", "woodwinds", "the harp alone"], "Drums are loud, so they go at the back."],
      [1, "Where does the conductor stand?", "at the front on a podium, facing the orchestra", ["at the back behind the percussion", "in the middle of the violins", "in the audience"], "The conductor faces the players."],
      [2, "Where do the woodwinds usually sit?", "in the middle, behind the strings", ["at the very front", "at the back behind the brass", "off stage"], "Woodwinds are in the centre."],
      [2, "The first violins usually sit on the conductor's…", "left", ["right", "back", "podium"], "First violins are front left."],
      [2, "Why do the brass and percussion sit at the back?", "they are loud and would cover the quieter instruments", ["they arrive last", "they need to see the audience", "they are the smallest instruments"], "Balance: loud at the back."],
      [3, "Which instrument plays the A that the orchestra tunes to?", "oboe", ["trumpet", "timpani", "double bass"], "The oboe's steady tone carries well."],
      [3, "The leader of the first violins, who helps tune the orchestra, is the…", "concertmaster", ["conductor", "principal cellist", "stage manager"], "Also called the leader in Britain."],
      [3, "About how many musicians play in a full symphony orchestra?", "about 70 to 100", ["about 10", "about 25", "about 500"], "A large orchestra needs many strings."]],
  },
  voices: {
    title: "Voice types", hint: "Choirs use the abbreviation SATB: soprano, alto, tenor, bass.",
    lesson: "Singers are grouped by **range**, how high or low they can comfortably sing.\n\nFrom highest to lowest: **soprano**, **mezzo-soprano**, **alto** (or contralto), **tenor**, **baritone**, **bass**. Sopranos and altos are usually women's and children's voices; tenors, baritones and basses are usually men's voices.\n\n" +
      "A four-part choir is called **SATB**. A boy's unchanged high voice is a **treble**. A man who sings in the alto range using a light head voice is a **countertenor**. Singing without instruments is called **a cappella**.",
    items: [[1, "Which is the highest common voice type?", "soprano", ["alto", "tenor", "bass"], "Soprano is at the top."],
      [1, "Which is the lowest common voice type?", "bass", ["tenor", "baritone", "alto"], "Bass is at the bottom."],
      [1, "What does SATB stand for?", "soprano, alto, tenor, bass", ["solo, accompaniment, tune, beat", "strings, alto, trumpet, bass", "slow, allegro, tempo, beat"], "The four standard choir parts."],
      [2, "Which voice type sits between tenor and bass?", "baritone", ["alto", "mezzo-soprano", "soprano"], "Baritone is the middle male voice."],
      [2, "Which voice type sits between soprano and alto?", "mezzo-soprano", ["baritone", "tenor", "bass"], "Mezzo means middle."],
      [2, "Singing with no instruments at all is called…", "a cappella", ["accompanied", "pizzicato", "staccato"], "A cappella means in the chapel style."],
      [3, "A man who sings in the alto range with a light head voice is a…", "countertenor", ["baritone", "basso profundo", "soprano"], "Countertenors were popular in Baroque music."],
      [3, "A boy's unchanged high voice is called a…", "treble", ["tenor", "bass", "baritone"], "Trebles sing in many cathedral choirs."]],
  },
  theatreHistory: {
    title: "Theatre history", hint: "Think about where and when each tradition began.",
    lesson: "**Ancient Greece** (from the 500s BCE) staged tragedies and comedies at festivals for the god Dionysus in huge open-air theatres; actors wore masks and a chorus commented on the action. Sophocles wrote *Oedipus Rex*.\n\n" +
      "In **Elizabethan England**, Shakespeare's company performed at the **Globe Theatre** in London (built 1599), where boys played the women's roles. Italy's **commedia dell'arte** toured with masked stock characters. In Japan, **Noh** (1300s) and **kabuki** (1600s) developed.\n\n" +
      "Modern drama brought **realism** (Ibsen's *A Doll's House*, 1879; Chekhov), the American musical on **Broadway**, and the **theatre of the absurd** (Beckett's *Waiting for Godot*, 1953).",
    items: [[1, "Ancient Greek plays were performed in honour of which god?", "Dionysus", ["Zeus", "Poseidon", "Apollo"], "Theatre festivals honoured Dionysus."],
      [1, "Shakespeare's company performed at which London theatre?", "the Globe", ["the Colosseum", "La Scala", "the Bolshoi"], "The Globe opened in 1599."],
      [1, "In Shakespeare's time, women's roles on stage were played by…", "boys and young men", ["women", "puppets", "the audience"], "Women did not act on the public English stage then."],
      [2, "Which ancient Greek playwright wrote *Oedipus Rex*?", "Sophocles", ["Shakespeare", "Molière", "Ibsen"], "Sophocles was a great Athenian tragedian."],
      [2, "Commedia dell'arte comes from…", "Italy", ["Japan", "Norway", "Greece"], "It flourished in 16th-century Italy."],
      [2, "Kabuki theatre comes from…", "Japan", ["China", "India", "France"], "Kabuki began in the early 1600s."],
      [2, "Broadway is the famous theatre district of…", "New York City", ["London", "Paris", "Los Angeles"], "Broadway is in Manhattan."],
      [3, "Henrik Ibsen's *A Doll's House* (1879) is an example of…", "realism", ["theatre of the absurd", "Greek tragedy", "kabuki"], "Ibsen showed ordinary life truthfully."],
      [3, "Samuel Beckett's *Waiting for Godot* belongs to the…", "theatre of the absurd", ["Elizabethan theatre", "commedia dell'arte", "Noh tradition"], "Two tramps wait for someone who never comes."],
      [3, "Molière was a famous 17th-century writer of comedies from…", "France", ["Russia", "Spain", "England"], "Molière wrote *Tartuffe*."]],
  },
  critique: {
    title: "Art criticism & aesthetics", hint: "Separate what you *see* (facts) from what you *think it means* and whether it *succeeds*.",
    lesson: "A common method for talking about art has four steps in order: **describe** (list what you see, no opinions), **analyse** (how the elements and principles are used), **interpret** (what it means or expresses) and **judge** (whether it succeeds, with reasons).\n\n" +
      "People judge art by different theories: **imitationalism** values realistic depiction, **formalism** values the arrangement of elements and principles, **emotionalism (expressionism)** values the feelings communicated, and **instrumentalism** values the work's purpose or message.\n\n" +
      "**Aesthetics** is the branch of philosophy about beauty and art. **Iconography** studies symbols in art; **provenance** is a work's history of ownership.",
    items: [[1, "What is the first step when critiquing an artwork?", "describe what you see", ["judge whether it is good", "interpret its meaning", "find out its price"], "Start with facts."],
      [1, "\"The painting shows three people at a table under a lamp.\" Which step is this?", "describing", ["judging", "interpreting", "analysing"], "It lists what is visible, with no opinion."],
      [1, "\"I think this painting is successful because the colours create a lonely mood.\" Which step is this?", "judging", ["describing", "analysing", "listing"], "It gives an opinion with reasons."],
      [2, "\"The bright red coat contrasts with the grey street, creating emphasis.\" Which step is this?", "analysing", ["judging", "describing only", "provenance"], "It explains how principles are used."],
      [2, "Which theory judges art mainly by how realistic it looks?", "imitationalism", ["formalism", "emotionalism", "instrumentalism"], "It values faithful imitation."],
      [2, "Which theory judges art mainly by its use of the elements and principles of design?", "formalism", ["imitationalism", "instrumentalism", "emotionalism"], "Form is what matters."],
      [2, "Which theory judges art mainly by the feelings it communicates?", "emotionalism", ["formalism", "imitationalism", "provenance"], "Expressing emotion is the goal."],
      [3, "Which theory judges art mainly by its purpose, such as teaching or persuading?", "instrumentalism", ["formalism", "imitationalism", "emotionalism"], "Art as an instrument."],
      [3, "The record of who has owned an artwork over time is its…", "provenance", ["iconography", "aesthetic", "medium"], "Provenance helps prove authenticity."],
      [3, "The study of symbols and their meanings in art is…", "iconography", ["provenance", "perspective", "formalism"], "A skull can symbolise death, for example."],
      [3, "The branch of philosophy concerned with beauty and the nature of art is…", "aesthetics", ["ethics", "logic", "iconography"], "Aesthetics asks what makes art valuable."]],
  },
  artTheory: {
    title: "Art & design theory", hint: "Recall the key thinker or idea behind each term.",
    lesson: "**Gestalt** principles describe how we group what we see: **proximity** (near things group together), **similarity** (alike things group together), **closure** (we fill in gaps to see whole shapes) and **figure–ground** (we separate an object from its background).\n\n" +
      "The **Bauhaus** school, founded by Walter Gropius in Weimar, Germany, in 1919, united art, craft and industry; the phrase **\"form follows function\"** came from the architect Louis Sullivan. Josef Albers, in *Interaction of Color*, showed that a colour's appearance changes with its neighbours (**simultaneous contrast**).\n\n" +
      "Marcel Duchamp's **readymades** presented ordinary objects as art. Walter Benjamin argued that mechanical reproduction weakens an artwork's unique **aura**.",
    items: [[1, "Seeing a circle even though its outline has gaps is the Gestalt principle of…", "closure", ["proximity", "similarity", "figure–ground"], "The mind closes the gaps."],
      [1, "Dots placed close together are seen as a group. This is the Gestalt principle of…", "proximity", ["closure", "contrast", "symmetry"], "Nearness groups things."],
      [1, "Separating an object from its background is the Gestalt idea of…", "figure–ground", ["proximity", "closure", "rhythm"], "Figure versus ground."],
      [2, "Which school, founded in Germany in 1919, aimed to unite art, craft and industry?", "the Bauhaus", ["the Royal Academy", "the École des Beaux-Arts", "the Florentine guild"], "Walter Gropius founded it in Weimar."],
      [2, "Who coined the phrase \"form follows function\"?", "Louis Sullivan", ["Leonardo da Vinci", "Andy Warhol", "Claude Monet"], "An American architect of early skyscrapers."],
      [2, "A grey square looks warmer on blue and cooler on orange. This effect is called…", "simultaneous contrast", ["atmospheric perspective", "chiaroscuro", "closure"], "Neighbouring colours change perception."],
      [2, "Things that look alike are seen as belonging together. This is the Gestalt principle of…", "similarity", ["closure", "figure–ground", "proximity"], "Like groups with like."],
      [3, "Which artist's book *Interaction of Color* explored how colours affect each other?", "Josef Albers", ["Pablo Picasso", "Frida Kahlo", "Georgia O'Keeffe"], "Albers taught at the Bauhaus and later in the USA."],
      [3, "Ordinary manufactured objects presented as art, like Duchamp's *Fountain*, are called…", "readymades", ["frescoes", "assemblages of oil paint", "triptychs"], "Duchamp chose rather than made them."],
      [3, "Which thinker argued that mechanical reproduction weakens an artwork's \"aura\"?", "Walter Benjamin", ["Louis Sullivan", "Leon Battista Alberti", "Josef Albers"], "From his 1935 essay on reproduction."],
      [3, "Which Renaissance writer set out the rules of linear perspective in the treatise *On Painting* (1435)?", "Leon Battista Alberti", ["Michelangelo", "Johannes Vermeer", "Walter Gropius"], "Alberti wrote it after Brunelleschi's experiments."]],
  },
};

/* ====================================================================== ORDER banks */
export const ORDERS = {
  dynamics: { title: "dynamics", q: "Put these dynamic markings in order from **softest to loudest**.", items: [["ppp", 0, 3], ["pp", 1, 1], ["p", 2, 1], ["mp", 3, 2], ["mf", 4, 2], ["f", 5, 1], ["ff", 6, 1], ["fff", 7, 3]], hint: "p = soft, f = loud; m (mezzo) means moderately; doubling a letter makes it more extreme.", lessonKey: "dynamics" },
  tempo: { title: "tempo", q: "Put these tempo markings in order from **slowest to fastest**.", items: [["largo", 0, 1], ["adagio", 1, 1], ["andante", 2, 1], ["moderato", 3, 1], ["allegretto", 4, 2], ["allegro", 5, 1], ["presto", 6, 1], ["prestissimo", 7, 3]], hint: "Andante is a walking pace; allegro is fast; presto is very fast.", lessonKey: "tempo" },
  voices: { title: "voices", q: "Put these voice types in order from **highest to lowest**.", items: [["soprano", 0, 1], ["mezzo-soprano", 1, 2], ["alto", 2, 1], ["tenor", 3, 1], ["baritone", 4, 2], ["bass", 5, 1]], hint: "SATB lists the four main parts from top to bottom.", lessonKey: "voices" },
  strings: { title: "strings", q: "Put these string instruments in order from **highest to lowest** pitch.", items: [["violin", 0, 1], ["viola", 1, 1], ["cello", 2, 1], ["double bass", 3, 1]], hint: "Bigger string instruments have longer strings and sound lower." },
  brass: { title: "brass", q: "Put these brass instruments in order from **highest to lowest** pitch.", items: [["trumpet", 0, 1], ["French horn", 1, 1], ["trombone", 2, 1], ["tuba", 3, 1]], hint: "The trumpet is the highest and the tuba the lowest; the French horn usually plays in a higher range than the trombone." },
  values: { title: "note values", q: "Put these notes in order from **longest to shortest**.", items: [["whole note", 0, 1], ["dotted half note", 1, 2], ["half note", 2, 1], ["dotted quarter note", 3, 2], ["quarter note", 4, 1], ["eighth note", 5, 1], ["sixteenth note", 6, 2]], hint: "In 4/4 time: whole = 4 beats, half = 2, quarter = 1, eighth = ½, sixteenth = ¼; a dot adds half." },
};

/* ====================================================================== history tables */
export const MOVEMENTS = [
  ["Renaissance", 1400, "15th–16th centuries", "a rebirth of ancient Greek and Roman ideas, with lifelike figures and mathematical perspective"],
  ["Northern Renaissance", 1420, "15th–16th centuries", "minutely detailed oil paintings from Flanders, the Netherlands and Germany", true],
  ["Baroque", 1600, "17th century", "drama, movement and strong contrasts of light and shadow"],
  ["Rococo", 1720, "18th century", "light, playful, decorative scenes in soft pastel colours"],
  ["Neoclassicism", 1760, "late 18th century", "calm, orderly compositions modelled on ancient Greece and Rome, often with heroic or moral themes"],
  ["Romanticism", 1800, "late 18th to mid 19th century", "powerful emotion, wild nature and the awe-inspiring sublime"],
  ["Realism", 1840, "mid 19th century", "ordinary people and everyday work shown truthfully, without idealising"],
  ["Impressionism", 1870, "1870s–1880s", "quick, visible brushstrokes capturing light and a passing moment, often painted outdoors"],
  ["Post-Impressionism", 1885, "1880s–1900s", "bold colour and either solid structure or expressive brushwork, going beyond Impressionism"],
  ["Art Nouveau", 1890, "1890s–1910s", "flowing, decorative lines based on plants and natural forms"],
  ["Expressionism", 1905, "early 20th century, with forerunners in the 1890s", "distorted forms and intense colour used to show inner feelings"],
  ["Cubism", 1908, "early 20th century", "objects broken into geometric planes and shown from several viewpoints at once"],
  ["Dada", 1916, "1910s–1920s", "absurd, provocative anti-art made in reaction to the First World War"],
  ["De Stijl", 1917, "1917–1931", "straight black lines and rectangles of primary colours with white", true],
  ["Suprematism", 1915, "1910s", "pure geometric shapes such as squares and circles floating on a plain ground", true],
  ["Surrealism", 1924, "1920s–1940s", "dreamlike, irrational scenes drawn from the unconscious mind"],
  ["Abstract Expressionism", 1945, "1940s–1950s", "huge, energetic abstract canvases such as drip paintings and fields of colour"],
  ["Pop Art", 1955, "1950s–1960s", "images borrowed from advertising, comic strips and mass-produced goods"],
  ["Minimalism", 1962, "1960s–1970s", "simple geometric forms stripped to essentials, often made with industrial materials"],
  ["Ukiyo-e", 1660, "17th–19th centuries (Japan)", "Japanese woodblock prints of landscapes, actors and everyday city life", true],
  ["Regionalism", 1930, "1930s (USA)", "scenes of rural American life in the Midwest", true],
  ["American Realism", 1925, "early-mid 20th century (USA)", "quiet, realistic scenes of modern American city life", true],
];
export const ARTWORKS = [
  ["Mona Lisa", "Leonardo da Vinci", "Renaissance", 1503, 1], ["The Last Supper", "Leonardo da Vinci", "Renaissance", 1495, 2], ["the Sistine Chapel ceiling", "Michelangelo", "Renaissance", 1508, 1],
  ["David (the marble statue)", "Michelangelo", "Renaissance", 1501, 2], ["The Birth of Venus", "Sandro Botticelli", "Renaissance", 1485, 2], ["The School of Athens", "Raphael", "Renaissance", 1509, 3],
  ["The Arnolfini Portrait", "Jan van Eyck", "Northern Renaissance", 1434, 3], ["The Garden of Earthly Delights", "Hieronymus Bosch", "Northern Renaissance", 1495, 3], ["Hunters in the Snow", "Pieter Bruegel the Elder", "Northern Renaissance", 1565, 3],
  ["The Night Watch", "Rembrandt van Rijn", "Baroque", 1642, 2], ["Girl with a Pearl Earring", "Johannes Vermeer", "Baroque", 1665, 1], ["Las Meninas", "Diego Velázquez", "Baroque", 1656, 3], ["David with the Head of Goliath", "Caravaggio", "Baroque", 1610, 3],
  ["The Swing", "Jean-Honoré Fragonard", "Rococo", 1767, 3], ["Oath of the Horatii", "Jacques-Louis David", "Neoclassicism", 1784, 3],
  ["Liberty Leading the People", "Eugène Delacroix", "Romanticism", 1830, 2], ["The Third of May 1808", "Francisco Goya", "Romanticism", 1814, 3], ["Wanderer above the Sea of Fog", "Caspar David Friedrich", "Romanticism", 1818, 2], ["The Hay Wain", "John Constable", "Romanticism", 1821, 3],
  ["The Gleaners", "Jean-François Millet", "Realism", 1857, 3],
  ["Impression, Sunrise", "Claude Monet", "Impressionism", 1872, 2], ["Luncheon of the Boating Party", "Pierre-Auguste Renoir", "Impressionism", 1881, 2], ["The Dance Class", "Edgar Degas", "Impressionism", 1874, 2],
  ["The Starry Night", "Vincent van Gogh", "Post-Impressionism", 1889, 1], ["Sunflowers", "Vincent van Gogh", "Post-Impressionism", 1888, 1], ["A Sunday Afternoon on the Island of La Grande Jatte", "Georges Seurat", "Post-Impressionism", 1884, 2], ["The Card Players", "Paul Cézanne", "Post-Impressionism", 1892, 3],
  ["The Kiss", "Gustav Klimt", "Art Nouveau", 1908, 2], ["The Scream", "Edvard Munch", "Expressionism", 1893, 1], ["The Large Blue Horses", "Franz Marc", "Expressionism", 1911, 3],
  ["Three Musicians", "Pablo Picasso", "Cubism", 1921, 2], ["Violin and Candlestick", "Georges Braque", "Cubism", 1910, 3], ["Fountain", "Marcel Duchamp", "Dada", 1917, 2],
  ["Composition with Red, Blue and Yellow", "Piet Mondrian", "De Stijl", 1930, 2], ["Black Square", "Kazimir Malevich", "Suprematism", 1915, 3],
  ["The Persistence of Memory", "Salvador Dalí", "Surrealism", 1931, 1], ["The Son of Man", "René Magritte", "Surrealism", 1964, 2], ["Autumn Rhythm (Number 30)", "Jackson Pollock", "Abstract Expressionism", 1950, 2],
  ["Campbell's Soup Cans", "Andy Warhol", "Pop Art", 1962, 1], ["Drowning Girl", "Roy Lichtenstein", "Pop Art", 1963, 3], ["The Great Wave off Kanagawa", "Katsushika Hokusai", "Ukiyo-e", 1831, 1],
  ["Nighthawks", "Edward Hopper", "American Realism", 1942, 2], ["American Gothic", "Grant Wood", "Regionalism", 1930, 2],
];
export const PERIODS = [
  ["Medieval", 500, "about 500–1400", "plainchant: a single unaccompanied melody sung in church"],
  ["Renaissance", 1400, "about 1400–1600", "flowing vocal polyphony with several independent voices, often unaccompanied"],
  ["Baroque", 1600, "about 1600–1750", "ornamented melodies over a basso continuo, often with harpsichord, and the birth of opera"],
  ["Classical", 1750, "about 1750–1820", "clear, balanced phrases and forms such as the symphony, string quartet and sonata"],
  ["Romantic", 1820, "about 1820–1900", "big emotions, rich harmony, large orchestras and virtuoso soloists"],
  ["20th century", 1900, "about 1900–2000", "experiments such as atonality, jazz influences, minimalism and electronic sound"],
];
// [name, period, nationality, famous work, lv, alsoOk (periods/nationalities that must not be distractors)]
export const COMPOSERS = [
  ["Hildegard of Bingen", "Medieval", "German", "Ordo Virtutum", 3], ["Guillaume de Machaut", "Medieval", "French", "Messe de Nostre Dame", 3],
  ["Josquin des Prez", "Renaissance", "Franco-Flemish", "Ave Maria … Virgo serena", 3, ["French"]], ["Giovanni Pierluigi da Palestrina", "Renaissance", "Italian", "Pope Marcellus Mass", 2], ["Thomas Tallis", "Renaissance", "English", "Spem in alium", 3],
  ["Claudio Monteverdi", "Baroque", "Italian", "L'Orfeo", 3, ["Renaissance"]], ["Johann Sebastian Bach", "Baroque", "German", "the Brandenburg Concertos", 1], ["Antonio Vivaldi", "Baroque", "Italian", "The Four Seasons", 1],
  ["George Frideric Handel", "Baroque", "German-born British", "Messiah", 1, ["German", "British", "English"]], ["Henry Purcell", "Baroque", "English", "Dido and Aeneas", 3],
  ["Wolfgang Amadeus Mozart", "Classical", "Austrian", "The Magic Flute", 1], ["Joseph Haydn", "Classical", "Austrian", "the \"Surprise\" Symphony", 2], ["Ludwig van Beethoven", "Classical", "German", "Symphony No. 5", 1, ["Romantic"]],
  ["Franz Schubert", "Romantic", "Austrian", "Erlkönig (The Erl-King)", 2, ["Classical"]], ["Frédéric Chopin", "Romantic", "Polish", "the \"Minute\" Waltz", 1, ["French"]], ["Robert Schumann", "Romantic", "German", "Scenes from Childhood (Kinderszenen)", 3],
  ["Franz Liszt", "Romantic", "Hungarian", "the Hungarian Rhapsodies", 2], ["Pyotr Ilyich Tchaikovsky", "Romantic", "Russian", "The Nutcracker", 1], ["Johannes Brahms", "Romantic", "German", "A German Requiem", 2],
  ["Giuseppe Verdi", "Romantic", "Italian", "La traviata", 2], ["Richard Wagner", "Romantic", "German", "The Ring of the Nibelung", 2], ["Antonín Dvořák", "Romantic", "Czech", "the \"New World\" Symphony", 2],
  ["Edvard Grieg", "Romantic", "Norwegian", "Peer Gynt", 2], ["Camille Saint-Saëns", "Romantic", "French", "The Carnival of the Animals", 1],
  ["Claude Debussy", "20th century", "French", "Clair de lune", 2, ["Romantic"]], ["Igor Stravinsky", "20th century", "Russian", "The Rite of Spring", 1, ["French", "American"]], ["Arnold Schoenberg", "20th century", "Austrian", "Pierrot lunaire", 3, ["American"]],
  ["Sergei Prokofiev", "20th century", "Russian", "Peter and the Wolf", 1], ["Gustav Holst", "20th century", "English", "The Planets", 2], ["Benjamin Britten", "20th century", "English", "The Young Person's Guide to the Orchestra", 2],
  ["Aaron Copland", "20th century", "American", "Appalachian Spring", 2], ["George Gershwin", "20th century", "American", "Rhapsody in Blue", 1], ["Leonard Bernstein", "20th century", "American", "West Side Story", 2],
  ["Duke Ellington", "20th century", "American", "Mood Indigo", 2], ["John Cage", "20th century", "American", "4′33″", 3], ["Philip Glass", "20th century", "American", "Einstein on the Beach", 3],
];
export const STYLES = [
  ["blues", "the southern United States (Mississippi Delta)", "a 12-bar chord pattern and expressive \"blue\" bent notes", 1],
  ["jazz", "New Orleans, United States", "improvisation and a swinging rhythm", 1],
  ["reggae", "Jamaica", "off-beat guitar chords and a deep, heavy bass line", 1],
  ["samba", "Brazil", "fast syncopated rhythms played by big drum groups at Carnival", 1],
  ["flamenco", "Andalusia, southern Spain", "passionate singing, intricate guitar, hand claps and stamping footwork", 1],
  ["mariachi", "Mexico", "trumpets, violins and guitars played by bands in charro outfits", 1],
  ["hip hop", "the Bronx, New York", "rapping over beats and DJ breaks", 1],
  ["K-pop", "South Korea", "polished pop with tightly synchronised group choreography", 1],
  ["gamelan", "Indonesia (Java and Bali)", "interlocking patterns on bronze gongs and metallophones", 2],
  ["Hindustani classical music", "northern India", "a raga melody improvised over a tala rhythm cycle, often on sitar and tabla", 2],
  ["calypso", "Trinidad and Tobago", "witty topical lyrics over a lively rhythm", 2],
  ["tango", "Argentina and Uruguay", "dramatic dance music led by the bandoneón", 2],
  ["bluegrass", "the Appalachian region of the United States", "fast banjo, fiddle and mandolin playing with high, close harmony", 2],
  ["taiko", "Japan", "powerful ensemble drumming on large drums", 2],
  ["polka", "Central Europe (Bohemia)", "a lively couple dance in 2/4 time, often with accordion", 2],
  ["Celtic folk", "Ireland and Scotland", "jigs and reels on fiddle, tin whistle and pipes", 2],
  ["highlife", "Ghana", "dance music blending local rhythms with guitars and horns", 3],
  ["Afrobeat", "Nigeria", "long grooves mixing West African rhythms with jazz and funk", 3],
  ["klezmer", "Jewish communities of Eastern Europe", "expressive clarinet and violin melodies for celebrations", 3],
  ["fado", "Portugal", "mournful songs of longing with the Portuguese guitar", 3],
  ["qawwali", "Pakistan and northern India", "Sufi devotional singing with harmonium, tabla and hand claps", 3],
  ["mbira music", "Zimbabwe", "cycling patterns on a thumb piano with metal keys", 3],
];
// [name, family, how (young category), emoji, reed, orchestral, lv, note]
export const INSTRUMENTS = [
  ["violin", "strings", "bow", "🎻", null, true, 1, "the smallest, highest member of the orchestral string family"], ["viola", "strings", "bow", "", null, true, 2, "a little larger and lower than the violin"],
  ["cello", "strings", "bow", "", null, true, 1, "played sitting down with the instrument between the knees"], ["double bass", "strings", "bow", "", null, true, 2, "the largest and lowest orchestral string instrument"],
  ["harp", "strings", "pluck", "", null, true, 1, "has dozens of strings plucked with the fingers"], ["guitar", "strings", "pluck", "🎸", null, false, 1, "strummed or plucked strings over a hollow or solid body"],
  ["banjo", "strings", "pluck", "🪕", null, false, 2, "a drum-like body with plucked strings"],
  ["flute", "woodwinds", "blow", "", "none", true, 1, "played by blowing across a hole; no reed"], ["piccolo", "woodwinds", "blow", "", "none", true, 2, "a half-size flute and the highest woodwind"],
  ["clarinet", "woodwinds", "blow", "", "single", true, 1, "uses a single reed on a mouthpiece"], ["oboe", "woodwinds", "blow", "", "double", true, 2, "uses a double reed"],
  ["bassoon", "woodwinds", "blow", "", "double", true, 2, "a long, low double-reed instrument"], ["saxophone", "woodwinds", "blow", "🎷", "single", false, 2, "made of brass but uses a single reed, so it is a woodwind"],
  ["recorder", "woodwinds", "blow", "", "none", false, 1, "a simple duct flute often learned at school"],
  ["trumpet", "brass", "blow", "🎺", null, true, 1, "the highest common brass instrument, with three valves"], ["French horn", "brass", "blow", "", null, true, 2, "coiled tubing with a wide bell, played with a hand in the bell"],
  ["trombone", "brass", "blow", "", null, true, 1, "changes pitch with a sliding tube"], ["tuba", "brass", "blow", "", null, true, 1, "the largest and lowest brass instrument"],
  ["timpani", "percussion", "hit", "", null, true, 2, "large tuned kettle drums"], ["snare drum", "percussion", "hit", "🥁", null, true, 1, "a crisp drum with wires (snares) underneath"],
  ["xylophone", "percussion", "hit", "", null, true, 1, "tuned wooden bars struck with mallets"], ["cymbals", "percussion", "hit", "", null, true, 1, "metal plates crashed together or struck"],
  ["triangle", "percussion", "hit", "", null, true, 1, "a metal bar bent into a triangle and struck with a beater"], ["glockenspiel", "percussion", "hit", "", null, true, 2, "tuned metal bars struck with hard mallets"],
  ["piano", "keyboard", "keys", "🎹", null, false, 1, "pressing a key makes a felt hammer strike strings", ["percussion", "strings"]], ["harpsichord", "keyboard", "keys", "", null, false, 3, "pressing a key plucks a string; popular in the Baroque era", ["strings"]],
  ["organ", "keyboard", "keys", "", null, false, 2, "pressing a key sends air through pipes", ["woodwinds"]],
];
const HOW_LABEL = { bow: "usually draw a bow across the strings", pluck: "strum or pluck the strings", blow: "blow into it", hit: "hit it with hands, sticks or mallets", keys: "press the keys" };
const ENSEMBLES = [["solo", 1], ["duet", 2], ["trio", 3], ["quartet", 4], ["quintet", 5], ["sextet", 6], ["septet", 7], ["octet", 8], ["nonet", 9]];
const OPP = {
  pitch: { more: "higher", less: "lower", noun: "sound", items: [["🐦", "a little bird chirping", 10], ["🐭", "a mouse squeaking", 10], ["🔔", "a tiny bell tinkling", 9], ["🐣", "a baby chick peeping", 9], ["🐱", "a kitten mewing", 7], ["🦆", "a duck quacking", 5], ["🐄", "a cow mooing", 3], ["🐸", "a big frog croaking", 3], ["🦁", "a lion roaring", 2], ["🐻", "a bear growling", 1], ["🐘", "an elephant rumbling", 1], ["🥁", "a big bass drum booming", 1]],
    lesson: "Sounds can be **high** or **low**. This is called **pitch**.\n\nA little bird chirping makes a **high** sound. A big bear growling makes a **low** sound.\n\nTry it: squeak like a mouse (high), then rumble like an elephant (low). Small things often make high sounds and big things often make low sounds." },
  volume: { more: "louder", less: "softer (quieter)", noun: "sound", items: [["🚒", "a fire engine siren", 10], ["🦁", "a lion roaring", 9], ["⏰", "an alarm clock ringing", 8], ["🥁", "a drum being banged", 8], ["🐶", "a dog barking", 7], ["🐝", "a bee buzzing", 3], ["🍃", "leaves rustling", 2], ["🐱", "a cat purring", 2], ["🤫", "someone whispering", 1], ["🐭", "a mouse tiptoeing", 1]],
    lesson: "Sounds can be **loud** or **soft** (quiet). Musicians call this **dynamics**.\n\nA fire engine siren is very **loud**. A whisper is very **soft**.\n\nIn music, *forte* means loud and *piano* means soft. Try clapping loudly, then very softly!" },
  tempo: { more: "faster", less: "slower", noun: "one", items: [["🐆", "a cheetah running", 10], ["🏎️", "a racing car", 10], ["🐎", "a galloping horse", 9], ["🐇", "a rabbit hopping", 8], ["🐕", "a dog trotting", 6], ["🐘", "an elephant walking", 3], ["🐢", "a tortoise walking", 1], ["🐌", "a snail crawling", 1], ["🦥", "a sloth climbing", 1]],
    lesson: "Music can be **fast** or **slow**. Musicians call the speed of music its **tempo**.\n\nFast music makes us want to run and jump, like a cheetah. Slow music makes us want to move gently, like a snail or a tortoise.\n\nTry walking to a slow drum beat, then running on the spot to a fast one." },
};

/* ====================================================================== generators */
const G = {};
const lvPool = (items, level, getLv, maxLv = 3, min = 3) => {
  const cap = Math.min(maxLv, L(level, [1, 2, 2, 3, 3]));
  let pool = items.filter((it) => getLv(it) <= cap);
  if (level >= 5) { const top = pool.filter((it) => getLv(it) >= Math.min(cap, 2)); if (top.length >= min) pool = top; }
  if (pool.length < min) pool = items.filter((it) => getLv(it) <= cap + 1);
  if (pool.length < min) pool = items.slice();
  return pool;
};
const fill = (s, t, d) => s.replace("{t}", t).replace("{d}", d);

G["art.pairs"] = {
  lesson: (p = {}) => (PAIRS[p.bank] || PAIRS.dynamics).lesson,
  gen(r, level, p = {}) {
    const bank = PAIRS[p.bank] || PAIRS.dynamics;
    const pool = lvPool(bank.items, level, (it) => it[2], p.maxLv || 3);
    const item = r.pick(pool);
    const dir = p.dir === "term" ? "term" : p.dir === "def" ? "def" : (level >= 3 ? r.pick(["def", "term"]) : "term");
    const idx = bank.items.indexOf(item);
    const others = bank.items.filter((it) => it !== item);
    const field = dir === "def" ? 1 : 0;
    const q = dir === "def" ? fill(bank.qDef, item[0], item[1]) : fill(bank.qTerm, item[0], item[1]);
    const wr = others.map((it) => it[field]);
    // prefer distractors of similar difficulty
    const near = others.filter((it) => Math.abs(it[2] - item[2]) <= 1).map((it) => it[field]);
    const out = mc(r, { q, correct: item[field], wrongs: near.length >= 4 ? near : wr, n: nCh(level),
      hints: [bank.hint, `It is not "${(dir === "def" ? others[0][1] : others[0][0])}" — that ${dir === "def" ? `is what **${others[0][0]}** means` : `means ${others[0][1]}`}.`],
      steps: [`**${item[0]}** means ${item[1]}.`], data: { bank: p.bank, idx, dir } });
    // make the elimination hint use a distractor actually shown
    const shownWrong = out.data.opts.find((o) => o !== item[field]);
    const w = others.find((it) => it[field] === shownWrong);
    if (w) out.hints[1] = dir === "def" ? `It is not "${w[1]}" — that is what **${w[0]}** means.` : `It is not **${w[0]}** — that means ${w[1]}.`;
    return out;
  },
};

G["art.quiz"] = {
  lesson: (p = {}) => (QUIZ[p.bank] || QUIZ.artTools).lesson,
  gen(r, level, p = {}) {
    const bank = QUIZ[p.bank] || QUIZ.artTools;
    const pool = lvPool(bank.items, level, (it) => it[0], p.maxLv || 3);
    const item = r.pick(pool);
    const [, q, a, wrongs, why] = item;
    const out = mc(r, { q, correct: a, wrongs, n: Math.min(wrongs.length + 1, nCh(level)), hints: [bank.hint], steps: [why, `Answer: **${a}**.`], data: { bank: p.bank, idx: bank.items.indexOf(item) } });
    const shown = out.data.opts.filter((o) => o !== a);
    if (shown.length > 1) out.hints.push(`You can rule out "${shown[0]}".`);
    return out;
  },
};

G["art.order"] = {
  lesson: (p = {}) => {
    const b = ORDERS[p.bank] || ORDERS.dynamics;
    if (b.lessonKey && PAIRS[b.lessonKey]) return PAIRS[b.lessonKey].lesson;
    if (b.lessonKey && QUIZ[b.lessonKey]) return QUIZ[b.lessonKey].lesson;
    return p.bank === "values" ? "Note values tell how long notes last. In 4/4 time: whole = 4 beats, half = 2, quarter = 1, eighth = ½, sixteenth = ¼. A dot adds half the note's value, so a dotted half = 3 and a dotted quarter = 1½.\n\nTo order them, write the number of beats under each and sort."
      : "Instruments in a family have the same basic design but different sizes. **Bigger instruments, with longer strings or tubes, play lower.**\n\nStrings from highest to lowest: violin, viola, cello, double bass. Brass from highest to lowest (by their usual playing range): trumpet, French horn, trombone, tuba. The horn's coiled tube is actually long, but horn players use its higher notes.";
  },
  gen(r, level, p = {}) {
    const b = ORDERS[p.bank] || ORDERS.dynamics;
    const pool = lvPool(b.items, level, (it) => it[2], 3, 3);
    const k = Math.min(pool.length, L(level, [3, 3, 4, 4, 5]));
    const items = r.sample(pool, k);
    const sorted = items.slice().sort((x, y) => x[1] - y[1]);
    return orderQ(r, { q: b.q, items, key: (it) => it[1], label: (it) => it[0], hints: [b.hint, `Start with **${sorted[0][0]}**.`],
      steps: [`In order: ${sorted.map((it) => it[0]).join(", ")}.`], data: { bank: p.bank, names: items.map((it) => it[0]) } });
  },
};

// Movements whose names overlap enough that one must never be a distractor for the other.
const RELATED = { "Renaissance": ["Northern Renaissance"], "Northern Renaissance": ["Renaissance"], "Realism": ["American Realism"], "American Realism": ["Realism", "Regionalism"], "Regionalism": ["American Realism", "Realism"] };
const notRelated = (a) => (b) => b !== a && !(RELATED[a] || []).includes(b);
const youngName = (n) => (n === "snare drum" ? "drum" : n);
const century = (y) => Math.floor((y - 1) / 100) + 1;
const ORD = (n) => n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th");
G["art.history"] = {
  lesson: (p = {}) => {
    const m = p.mode || "workArtist";
    if (m.startsWith("composer") || m.startsWith("period")) return "Western music history is usually divided into periods:\n\n" +
      PERIODS.map((x) => `**${x[0]}** (${x[2]}): ${x[3]}.`).join("\n") +
      "\n\nKey composers: Bach, Vivaldi and Handel (Baroque); Haydn and Mozart (Classical); Beethoven (bridging Classical and Romantic); Chopin, Tchaikovsky and Verdi (Romantic); Stravinsky, Gershwin and Copland (20th century).";
    if (m.startsWith("style")) return "Every part of the world has its own musical traditions. A style is shaped by its instruments, rhythms and purpose.\n\n" +
      "Some examples: **blues** and **jazz** grew from African American communities in the southern United States; **reggae** comes from Jamaica; **samba** from Brazil; **flamenco** from southern Spain; **gamelan** orchestras of bronze gongs from Indonesia; **taiko** drumming from Japan; and **Hindustani classical music**, built on ragas, from northern India.\n\nListening for the instruments and rhythm is often the quickest clue.";
    return "Art history groups artworks into **movements**: artists working at the same time with shared ideas.\n\n" +
      MOVEMENTS.filter((x) => !x[4]).map((x) => `**${x[0]}** (${x[2]}): ${x[3]}.`).join("\n") +
      "\n\nFamous examples: Leonardo da Vinci's *Mona Lisa* (Renaissance), Vermeer's *Girl with a Pearl Earring* (Baroque), Monet's *Impression, Sunrise* (it gave Impressionism its name), Van Gogh's *The Starry Night* (Post-Impressionism), Dalí's *The Persistence of Memory* (Surrealism) and Warhol's *Campbell's Soup Cans* (Pop Art).";
  },
  gen(r, level, p = {}) {
    const mode = p.mode || "workArtist";
    const n = nCh(level);
    const maxLv = p.maxLv || 3;
    const data = { mode };
    if (mode === "workArtist" || mode === "artistWork" || mode === "workMovement" || mode === "workEra") {
      const pool = lvPool(ARTWORKS, level, (w) => w[4], maxLv);
      const w = r.pick(pool);
      const [work, artist, mov, year] = w;
      data.idx = ARTWORKS.indexOf(w);
      if (mode === "workArtist") {
        const wr = [...new Set(ARTWORKS.filter((x) => x[1] !== artist).map((x) => x[1]))];
        return mc(r, { q: `Who created *${work}*?`, correct: artist, wrongs: wr, n, hints: [`*${work}* belongs to ${mov === "Ukiyo-e" ? "the Japanese ukiyo-e print tradition" : `the ${mov} movement`}.`, `It was made around ${year}.`],
          steps: [`*${work}* (about ${year}) is by **${artist}**.`], data });
      }
      if (mode === "artistWork") {
        const wr = ARTWORKS.filter((x) => x[1] !== artist).map((x) => `*${x[0]}*`);
        return mc(r, { q: `Which work is by **${artist}**?`, correct: `*${work}*`, wrongs: wr, n, hints: [`${artist} worked in the ${mov} style.`, `Look for a work made around ${year}.`],
          steps: [`**${artist}** made *${work}* (about ${year}).`], data });
      }
      if (mode === "workMovement") {
        const wr = [...new Set(MOVEMENTS.map((x) => x[0]).filter(notRelated(mov)))];
        const mv = MOVEMENTS.find((x) => x[0] === mov);
        return mc(r, { q: `*${work}* by ${artist} (about ${year}) belongs to which art movement or tradition?`, correct: mov, wrongs: wr, n, hints: [`It was made around ${year}.`, `Its style features ${mv[3]}.`],
          steps: [`*${work}* shows ${mv[3]}.`, `It belongs to **${mov}**.`], data });
      }
      const c = century(year);
      const wr = [13, 14, 15, 16, 17, 18, 19, 20, 21].filter((x) => x !== c).map((x) => `${ORD(x)} century`);
      return mc(r, { q: `In which century was *${work}* by ${artist} made?`, correct: `${ORD(c)} century`, wrongs: wr, n, hints: [`It belongs to the ${mov} movement (${MOVEMENTS.find((x) => x[0] === mov)[2]}).`, "The 1500s are the 16th century: add one to the hundreds."],
        steps: [`It was made around ${year}.`, `${year} is in the 1${String(year).slice(1, 2)}00s → **${ORD(c)} century**.`], data });
    }
    if (mode === "artistMovement") {
      const pool = lvPool(ARTWORKS, level, (w) => w[4], maxLv);
      const w = r.pick(pool);
      data.idx = ARTWORKS.indexOf(w);
      const movs = new Set(ARTWORKS.filter((x) => x[1] === w[1]).map((x) => x[2]));
      const wr = MOVEMENTS.map((x) => x[0]).filter((x) => !movs.has(x) && [...movs].every((m) => notRelated(m)(x)));
      return mc(r, { q: `**${w[1]}** is best known as an artist of which movement?`, correct: w[2], wrongs: wr, n, hints: [`${w[1]} painted *${w[0]}*.`, `That was around ${w[3]}.`], steps: [`${w[1]} (*${w[0]}*) belongs to **${w[2]}**.`], data });
    }
    if (mode === "movementTrait") {
      const pool = MOVEMENTS.filter((x) => (level <= 2 ? !x[4] : true));
      const m = r.pick(pool);
      data.idx = MOVEMENTS.indexOf(m);
      if (level >= 4 && r.chance(0.5)) {
        return mc(r, { q: `Which description best fits **${m[0]}**?`, correct: m[3], wrongs: MOVEMENTS.filter((x) => notRelated(m[0])(x[0])).map((x) => x[3]), n, hints: [`${m[0]} dates from the ${m[2]}.`], steps: [`${m[0]}: ${m[3]}.`], data: { ...data, rev: true } });
      }
      return mc(r, { q: `Which art movement is known for **${m[3]}**?`, correct: m[0], wrongs: MOVEMENTS.filter((x) => notRelated(m[0])(x[0])).map((x) => x[0]), n, hints: [`It dates from the ${m[2]}.`, "Think about how the artworks look rather than when they were made."], steps: [`That describes **${m[0]}** (${m[2]}).`], data });
    }
    if (mode === "movementOrder") {
      const pool = MOVEMENTS.filter((x) => !x[4]);
      const k = L(level, [3, 3, 4, 4, 5]), gap = L(level, [150, 60, 30, 20, 9]);
      let items = [];
      for (let t = 0; t < 40 && items.length < k; t++) {
        items = [];
        for (const m of r.shuffle(pool.slice())) if (items.length < k && items.every((x) => Math.abs(x[1] - m[1]) >= gap)) items.push(m);
      }
      const sorted = items.slice().sort((a, b) => a[1] - b[1]);
      return orderQ(r, { q: "Put these art movements in order from **earliest to latest**.", items, key: (m) => m[1], label: (m) => m[0], hints: ["The Renaissance came before the Baroque; Impressionism was in the late 1800s; Pop Art in the 1950s–60s.", `The earliest here is ${sorted[0][0]}.`],
        steps: sorted.map((m) => `${m[0]}: ${m[2]}`).concat([`Order: ${sorted.map((m) => m[0]).join(", ")}.`]), data: { ...data, names: items.map((m) => m[0]) } });
    }
    if (mode === "periodOrder") {
      const k = L(level, [3, 3, 4, 5, 6]);
      const items = r.sample(PERIODS, k);
      const sorted = items.slice().sort((a, b) => a[1] - b[1]);
      return orderQ(r, { q: "Put these periods of music history in order from **earliest to latest**.", items, key: (x) => x[1], label: (x) => x[0], hints: ["Baroque (Bach) came before Classical (Mozart), which came before Romantic (Chopin).", `The earliest here is ${sorted[0][0]}.`],
        steps: sorted.map((x) => `${x[0]}: ${x[2]}`).concat([`Order: ${sorted.map((x) => x[0]).join(", ")}.`]), data: { ...data, names: items.map((x) => x[0]) } });
    }
    if (mode === "periodTrait") {
      const pr = r.pick(PERIODS);
      data.idx = PERIODS.indexOf(pr);
      return mc(r, { q: `Which period of music history is known for **${pr[3]}**?`, correct: pr[0], wrongs: PERIODS.map((x) => x[0]), n: Math.min(n, 6), hints: ["Think of a composer whose music sounds like this.", `It covers ${pr[2]}.`], steps: [`That is the **${pr[0]}** period (${pr[2]}).`], data });
    }
    if (mode.startsWith("composer")) {
      const pool = lvPool(COMPOSERS, level, (c) => c[4], maxLv);
      const c = r.pick(pool);
      const [name, period, nat, work] = c;
      const also = c[5] || [];
      data.idx = COMPOSERS.indexOf(c);
      if (mode === "composerPeriod") {
        const wr = PERIODS.map((x) => x[0]).filter((x) => x !== period && !also.includes(x));
        return mc(r, { q: `In which period of music history did **${name}** compose?`, correct: period, wrongs: wr, n: Math.min(n, wr.length + 1), hints: [`${name} wrote ${work}.`, `Periods: Medieval, Renaissance, Baroque, Classical, Romantic, 20th century.`],
          steps: [`${name} (${work}) belongs to the **${period}** period.`].concat(also.length ? [`(${name} is sometimes linked with the ${also.join(" or ")} too, so that option is not offered.)`] : []), data });
      }
      if (mode === "composerWork") {
        const wr = COMPOSERS.filter((x) => x !== c).map((x) => x[0]);
        return mc(r, { q: `Who composed *${work}*?`, correct: name, wrongs: wr, n, hints: [`The composer worked in the ${period} period.`, `The composer was ${nat}.`], steps: [`*${work}* is by **${name}**.`], data });
      }
      const wr = [...new Set(COMPOSERS.map((x) => x[2]))].filter((x) => x !== nat && !also.includes(x) && !(x.includes("German") && nat.includes("German")));
      return mc(r, { q: `What nationality was the composer **${name}**?`, correct: nat, wrongs: wr, n, hints: [`${name} wrote ${work}.`, `The ${period} period.`], steps: [`${name} was **${nat}**.`], data });
    }
    // styles
    const pool = lvPool(STYLES, level, (s) => s[3], maxLv);
    const s = r.pick(pool);
    data.idx = STYLES.indexOf(s);
    if (mode === "styleTrait") {
      return mc(r, { q: `Which musical style is known for **${s[2]}**?`, correct: s[0], wrongs: STYLES.filter((x) => x !== s).map((x) => x[0]), n, hints: [`It comes from ${s[1]}.`], steps: [`That describes **${s[0]}**, from ${s[1]}.`], data });
    }
    if (level >= 3 && r.chance(0.5)) {
      return mc(r, { q: `Which musical style comes from **${s[1]}**?`, correct: s[0], wrongs: STYLES.filter((x) => x !== s).map((x) => x[0]), n, hints: [`It is known for ${s[2]}.`], steps: [`**${s[0]}** comes from ${s[1]}.`], data: { ...data, rev: true } });
    }
    return mc(r, { q: `Where does **${s[0]}** come from?`, correct: s[1], wrongs: STYLES.filter((x) => x !== s).map((x) => x[1]), n, hints: [`It is known for ${s[2]}.`], steps: [`${cap(s[0])} comes from **${s[1]}**.`], data });
  },
};

G["art.instrument"] = {
  lesson: (p = {}) => {
    const m = p.mode || "family";
    if (m === "howPlayed" || m === "name") return "Every instrument makes sound by making something **vibrate**.\n\nWe **blow** into a trumpet or a flute. We **hit** a drum. We **strum or pluck** a guitar's strings. We draw a **bow** across a violin's strings. We **press the keys** of a piano.\n\nListen: each instrument has its own special voice!";
    if (m === "ensemble") return "Small groups of musicians are named by how many players there are, using Latin-based words: **solo** (1), **duet** (2), **trio** (3), **quartet** (4), **quintet** (5), **sextet** (6), **septet** (7), **octet** (8), **nonet** (9).\n\n" +
      "Some groups have standard line-ups: a **string quartet** is two violins, a viola and a cello; a **brass quintet** is two trumpets, a French horn, a trombone and a tuba; a **woodwind quintet** is flute, oboe, clarinet, bassoon and, surprisingly, a French horn; a **piano trio** is piano, violin and cello.";
    return "The orchestra has four main **families**, grouped by how the sound is made.\n\n" +
      "**Strings** (violin, viola, cello, double bass, harp) vibrate strings by bowing or plucking. **Woodwinds** (flute, piccolo, clarinet, oboe, bassoon) use air: across a hole (flute) or through a single reed (clarinet, saxophone) or double reed (oboe, bassoon). **Brass** (trumpet, French horn, trombone, tuba) use buzzing lips in a cup mouthpiece. **Percussion** (timpani, snare drum, xylophone, cymbals) are struck, shaken or scraped.\n\n" +
      "**Keyboard** instruments such as the piano, organ and harpsichord are played by pressing keys. In each family, **bigger instruments sound lower**.";
  },
  gen(r, level, p = {}) {
    const mode = p.mode || "family";
    const n = nCh(level);
    if (mode === "ensemble") {
      const kindQ = r.pick(L(level, [["count"], ["count", "name"], ["count", "name", "lineup"], ["name", "lineup"], ["lineup", "name"]]));
      if (kindQ === "lineup") {
        const LU = [
          ["How many violins are in a string quartet?", 2, "A string quartet is 2 violins, 1 viola and 1 cello."],
          ["How many trumpets are in a standard brass quintet?", 2, "A brass quintet is 2 trumpets, French horn, trombone and tuba."],
          ["How many instruments in a woodwind quintet are actually brass instruments?", 1, "The French horn is a brass instrument that plays in the woodwind quintet."],
          ["How many players are in a piano trio?", 3, "Piano, violin and cello."],
          ["How many cellos are in a string quartet?", 1, "One cello, with two violins and a viola."],
        ];
        const i = r.int(0, LU.length - 1);
        return { q: LU[i][0], a: { kind: "num", value: LU[i][1] }, hints: ["Picture the standard line-up of the group.", "Count each instrument."], steps: [LU[i][2], `Answer: **${LU[i][1]}**.`], data: { mode, kindQ, i, answer: LU[i][1] } };
      }
      const [name, size] = r.pick(ENSEMBLES.slice(1, L(level, [4, 5, 7, 9, 9])));
      if (kindQ === "count") return { q: `How many musicians play in a **${name}**?`, a: { kind: "num", value: size }, hints: ["Duo/duet 2, trio 3, quartet 4...", "Look at the start of the word: quart- means four, quint- means five, sext- six, oct- eight."], steps: [`A ${name} has **${size}** players.`], data: { mode, kindQ, name, size } };
      return mc(r, { q: `What do you call a group of **${size}** musicians?`, correct: name, wrongs: ENSEMBLES.map((e) => e[0]), n, hints: ["The names come from Latin numbers.", "Quart- = 4, quint- = 5, sext- = 6, sept- = 7, oct- = 8."], steps: [`${size} players: a **${name}**.`], data: { mode, kindQ, name, size } });
    }
    if (mode === "howPlayed" || mode === "name") {
      const young = INSTRUMENTS.filter((x) => x[3]);
      const pool = mode === "name" || p.young ? young : INSTRUMENTS.filter((x) => x[6] <= L(level, [1, 1, 2, 3, 3]));
      const it = r.pick(pool);
      const pic = it[3] ? `[[img:${it[3]}]] ` : "";
      if (mode === "name") {
        return mc(r, { q: `${pic}What instrument is this?`, correct: it[0], wrongs: young.map((x) => x[0]), n: L(level, [2, 3, 3, 4, 4]), label: youngName, hints: [`You ${HOW_LABEL[it[2]]} to play it.`, `It belongs to the ${it[1]} family.`], steps: [`This is a **${youngName(it[0])}**.`], data: { mode, idx: INSTRUMENTS.indexOf(it) } });
      }
      return mc(r, { q: `${pic}How is the **${it[0]}** usually played?`, correct: HOW_LABEL[it[2]], wrongs: Object.values(HOW_LABEL), n: p.young ? L(level, [2, 3, 3, 4, 4]) : n, hints: ["What part of the instrument vibrates: a string, the air, or the instrument itself?", `The ${it[0]} is in the ${it[1]} family.`], steps: [`The ${it[0]}: ${it[7]}.`, `You **${HOW_LABEL[it[2]]}**.`], data: { mode, idx: INSTRUMENTS.indexOf(it) } });
    }
    if (mode === "reed") {
      const pool = INSTRUMENTS.filter((x) => x[4] && x[6] <= L(level, [1, 2, 2, 3, 3]));
      const it = r.pick(pool.length >= 3 ? pool : INSTRUMENTS.filter((x) => x[4]));
      const lab = { none: "no reed (air across or through a hole)", single: "a single reed", double: "a double reed" };
      return mc(r, { q: `How does the **${it[0]}** make its sound?`, correct: lab[it[4]], wrongs: Object.values(lab), n: 3, hints: ["Flutes and recorders have no reed.", "Clarinets and saxophones use one reed; oboes and bassoons use two reeds tied together."], steps: [`The ${it[0]} ${it[7]}.`, `Answer: **${lab[it[4]]}**.`], data: { mode, idx: INSTRUMENTS.indexOf(it) } });
    }
    // family
    const orch = p.set === "orchestra";
    const pool = INSTRUMENTS.filter((x) => (!orch || x[5] || x[1] === "keyboard") && x[6] <= L(level, [1, 1, 2, 3, 3]));
    const it = r.pick(pool.length >= 3 ? pool : INSTRUMENTS);
    const fams = ["strings", "woodwinds", "brass", "percussion", "keyboard"].filter((f) => f !== it[1] && !(it[8] || []).includes(f));
    if (level >= 4 && r.chance(0.4)) {
      const fam = it[1];
      const wr = INSTRUMENTS.filter((x) => x[1] !== fam && !(x[8] || []).includes(fam)).map((x) => x[0]);
      return mc(r, { q: `Which of these belongs to the **${fam}** family?`, correct: it[0], wrongs: wr, n, hints: [{ strings: "Look for something bowed or plucked.", woodwinds: "Look for something blown through a reed or across a hole.", brass: "Look for something played by buzzing the lips into a cup mouthpiece.", percussion: "Look for something struck, shaken or scraped.", keyboard: "Look for something played with keys." }[fam]], steps: [`The ${it[0]} ${it[7]}.`, `So the ${it[0]} is in the **${fam}** family.`], data: { mode, idx: INSTRUMENTS.indexOf(it), rev: true } });
    }
    return mc(r, { q: `${it[3] && level <= 2 ? `[[img:${it[3]}]] ` : ""}Which instrument family does the **${it[0]}** belong to?`, correct: it[1], wrongs: fams, n: Math.min(n, fams.length + 1), hints: ["Ask: how does it make its sound? Bowed/plucked strings, air through a reed or hole, buzzing lips, or being struck?", it[0] === "saxophone" ? "Careful: what matters is the reed, not the metal." : `The ${it[0]} ${it[7].split(";")[0]}.`], steps: [`The ${it[0]} ${it[7]}.`, `Family: **${it[1]}**.`], data: { mode, idx: INSTRUMENTS.indexOf(it) } });
  },
};

G["art.opposites"] = {
  lesson: (p = {}) => (OPP[p.dim] || OPP.pitch).lesson,
  gen(r, level, p = {}) {
    const dim = OPP[p.dim] ? p.dim : "pitch";
    const D = OPP[dim];
    const k = L(level, [2, 2, 2, 3, 3]);
    const gap = L(level, [7, 6, 5, 4, 3]);
    const askMore = level <= 2 ? r.chance(0.6) : r.chance();
    let picked = null;
    for (let t = 0; t < 200 && !picked; t++) {
      const s = r.sample(D.items, k);
      const vals = s.map((x) => x[2]).sort((a, b) => a - b);
      const ext = askMore ? vals[k - 1] : vals[0];
      const others = askMore ? vals.slice(0, k - 1) : vals.slice(1);
      if (others.every((v) => Math.abs(v - ext) >= gap)) picked = s;
    }
    if (!picked) picked = [D.items[0], D.items[D.items.length - 1]];
    const best = picked.slice().sort((a, b) => (askMore ? b[2] - a[2] : a[2] - b[2]))[0];
    const word = askMore ? D.more : D.less;
    const label = (x) => `${x[0]} ${x[1]}`;
    return mc(r, { q: `${picked.map((x) => `[[img:${x[0]}]]`).join(" ")} Which ${D.noun} is **${word}**?`, correct: best, wrongs: picked.filter((x) => x !== best), n: picked.length, label,
      hints: [dim === "pitch" ? "Small creatures often make high, squeaky sounds; big ones make low, deep sounds." : dim === "volume" ? "Imagine hearing each one from across the room." : "Imagine racing them!", `Make each sound or movement yourself and compare.`],
      steps: [`${cap(best[1])} is the ${word} one.`], data: { dim, askMore, items: picked.map((x) => [x[1], x[2]]) } });
  },
};

export const GENERATORS = G;
export const BANKS = { PAIRS, QUIZ, ORDERS, MOVEMENTS, ARTWORKS, PERIODS, COMPOSERS, STYLES, INSTRUMENTS, OPP, ENSEMBLES, HOW_LABEL };
