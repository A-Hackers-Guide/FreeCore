// Social studies (expansion) fact and sorting banks: college psychology, sociology and economics. Original text.
// F(): question || answer || wrong|wrong|wrong|wrong || why     C(): item || category || why
import { F, C } from "./bankfmt.js";

export const MORE_FACTS_C = {};
export const MORE_SORT_C = {};
const add = (b) => { (b.type === "fact" ? MORE_FACTS_C : MORE_SORT_C)[b.key] = b; };

add(F("psyMethods", "Psychology: research methods",
  "Psychology is the scientific study of behaviour and mental processes, so it relies on careful **research methods**.\n\nIn an **experiment**, the researcher changes the **independent variable** and measures the **dependent variable**. Participants are placed in conditions by **random assignment**, so groups start out similar; the **experimental group** gets the treatment and the **control group** does not. A **placebo** is a fake treatment, and in a **double-blind** study neither participants nor the researchers collecting data know who got what. A **confounding variable** is an uncontrolled factor that could explain the results.\n\n**Correlational** studies measure how strongly variables are related but cannot prove cause and effect. **Case studies** examine one person or group in depth; **naturalistic observation** watches behaviour in real settings; **surveys** ask many people questions. An **operational definition** states exactly how a variable is measured, which makes **replication** possible.\n\nEthical research requires **informed consent**, protection from harm, confidentiality and **debriefing**.",
  "Is something being manipulated, measured, or controlled?",
  `In an experiment, the variable the researcher deliberately changes is the... || independent variable || dependent variable|confounding variable|control variable that is never measured || The IV is manipulated.
In an experiment, the variable that is measured to see the effect is the... || dependent variable || independent variable|placebo|random sample || The DV depends on the IV.
Placing participants into groups by chance so the groups start out similar is called... || random assignment || random sampling|case study|naturalistic observation || It lets researchers infer cause and effect.
Choosing participants so that everyone in the population has an equal chance of being included is... || random sampling || random assignment|double-blind design|operational definition || It helps results generalise.
A study in which neither participants nor data collectors know who received the real treatment is... || double-blind || single-blind|correlational|longitudinal || It reduces expectation effects.
An inactive substance or fake treatment given to a comparison group is a... || placebo || confound|hypothesis|replication || Placebos control for expectations.
An uncontrolled factor that offers another explanation for the results is a... || confounding variable || dependent variable|operational definition|control group || Good designs remove confounds.
Which method can show that one variable CAUSES a change in another? || an experiment with random assignment || a correlational study|a case study|a survey || Only experiments control other factors.
A detailed study of one person, such as a patient with a rare brain injury, is a... || case study || experiment|survey|cross-sectional study || Case studies are rich but hard to generalise.
Watching animals or people in their natural setting without interfering is... || naturalistic observation || a laboratory experiment|a double-blind trial|a placebo study || It shows real-world behaviour.
Stating exactly how a variable will be measured (e.g., "anxiety = score on a 20-item scale") is an... || operational definition || hypothesis|theory|confound || It allows replication.
Repeating a study to see whether the results hold up is called... || replication || falsification|debriefing|sampling bias || Replication builds confidence.
Participants agreeing to take part after learning what the study involves is called... || informed consent || debriefing|deception|random assignment || It is a core ethical rule.
A correlation coefficient of −0.85 indicates a... || strong negative relationship || weak positive relationship|no relationship|perfect positive relationship || The sign shows direction; the size shows strength.`));

add(F("psyBrain", "Psychology: the brain and nervous system",
  "The nervous system is made of cells called **neurons**. **Dendrites** receive messages, the **axon** carries the signal away from the cell body, and the **myelin sheath** insulates the axon so signals travel faster. Neurons communicate across a tiny gap, the **synapse**, using chemicals called **neurotransmitters**, such as **dopamine** (reward and movement), **serotonin** (mood) and **acetylcholine** (muscle action and memory).\n\nThe **cerebral cortex** has four lobes in each hemisphere: the **frontal lobe** (planning, decisions and voluntary movement), **parietal lobe** (touch and body position), **temporal lobe** (hearing) and **occipital lobe** (vision). **Broca's area** helps produce speech and **Wernicke's area** helps understand language; for most people both are in the left hemisphere. The **corpus callosum** connects the two hemispheres.\n\nDeeper structures include the **hippocampus** (forming new memories), the **amygdala** (fear and emotion), the **hypothalamus** (hunger, thirst, body temperature) and the **cerebellum** (balance and coordination). The **medulla** in the brainstem controls heartbeat and breathing.\n\nThe **sympathetic** nervous system triggers \"fight or flight\"; the **parasympathetic** system calms the body (\"rest and digest\").",
  "Match the structure with its main job.",
  `Which part of a neuron receives messages from other neurons? || dendrites || axon terminals|myelin sheath|the synapse || Dendrites branch out like antennae.
The fatty layer that speeds signals along the axon is the... || myelin sheath || dendrite|synapse|cell nucleus || Multiple sclerosis damages myelin.
The tiny gap between two neurons is the... || synapse || axon|lobe|ventricle || Neurotransmitters cross it.
Which lobe of the brain mainly processes vision? || the occipital lobe || the frontal lobe|the temporal lobe|the parietal lobe || It is at the back of the head.
Which lobe is most involved in planning, decisions and voluntary movement? || the frontal lobe || the occipital lobe|the temporal lobe|the parietal lobe || The motor cortex is at its rear edge.
Which lobe contains the main area for hearing? || the temporal lobe || the occipital lobe|the frontal lobe|the parietal lobe || The auditory cortex is there.
Which lobe processes touch and body position? || the parietal lobe || the temporal lobe|the occipital lobe|the frontal lobe || The somatosensory cortex is there.
Which structure is essential for forming new long-term memories? || the hippocampus || the cerebellum|the medulla|the occipital lobe || Damage can cause anterograde amnesia.
Which structure is most linked to fear and emotional responses? || the amygdala || the cerebellum|Broca's area|the corpus callosum || It reacts to threats.
Which structure coordinates balance and smooth movement? || the cerebellum || the hypothalamus|the amygdala|Wernicke's area || 'Little brain' at the back.
Which brain area helps produce speech? || Broca's area || Wernicke's area|the occipital lobe|the hippocampus || Damage causes halting speech.
The band of fibres connecting the left and right hemispheres is the... || corpus callosum || cerebellum|medulla|thalamus || Split-brain surgery cuts it.
Which structure regulates hunger, thirst and body temperature? || the hypothalamus || the hippocampus|the cerebellum|the occipital lobe || It also controls the pituitary gland.
Which division of the nervous system triggers the "fight or flight" response? || sympathetic || parasympathetic|somatic|central only || It speeds heart rate and breathing.`));

add(F("psyLearning", "Psychology: learning and conditioning",
  "**Classical conditioning** was described by **Ivan Pavlov**, who noticed dogs salivating at signals that came before food. An **unconditioned stimulus** (food) naturally causes an **unconditioned response** (salivation). After a neutral stimulus (a tone) is repeatedly paired with food, it becomes a **conditioned stimulus** that triggers a **conditioned response**. If the tone keeps appearing without food, the response fades (**extinction**), though it may briefly return later (**spontaneous recovery**). In the \"Little Albert\" study, **John B. Watson** conditioned fear in an infant.\n\n**Operant conditioning**, studied by **B. F. Skinner**, links behaviour to consequences. **Reinforcement** increases a behaviour; **punishment** decreases it. **Positive** means something is added, **negative** means something is removed. Edward **Thorndike's law of effect** said behaviours followed by satisfying results become more likely.\n\n**Schedules of reinforcement** matter: a **variable-ratio** schedule (like a slot machine) produces high, steady responding that is hard to extinguish; a **fixed-interval** schedule rewards the first response after a set time.\n\n**Albert Bandura's** Bobo doll studies showed **observational learning**: children copied aggressive behaviour they watched an adult model.",
  "Classical (signals and reflexes) or operant (consequences)? Added or removed?",
  `Who first described classical conditioning in studies with dogs? || Ivan Pavlov || B. F. Skinner|Sigmund Freud|Jean Piaget || Pavlov studied digestion.
In Pavlov's studies, food that naturally causes salivation is the... || unconditioned stimulus || conditioned stimulus|conditioned response|neutral response || It works without learning.
After pairing, a tone that triggers salivation on its own is the... || conditioned stimulus || unconditioned stimulus|unconditioned response|reinforcer || It was neutral before learning.
When a conditioned response fades because the CS appears without the UCS, it is... || extinction || generalisation|spontaneous recovery|shaping || The link weakens.
Which psychologist is most associated with operant conditioning and the "Skinner box"? || B. F. Skinner || Ivan Pavlov|Carl Rogers|Abraham Maslow || He studied rats and pigeons.
Any consequence that INCREASES the likelihood of a behaviour is... || reinforcement || punishment|extinction|habituation || Reinforcement strengthens behaviour.
Which schedule of reinforcement does a slot machine use? || variable ratio || fixed interval|fixed ratio|continuous || Payouts come after an unpredictable number of plays.
Children imitating an adult who hit a Bobo doll demonstrated... || observational learning || classical conditioning|insight learning|habituation || Bandura ran these studies in the 1960s.
Thorndike's principle that rewarded behaviours are repeated is the... || law of effect || law of averages|all-or-none law|Yerkes-Dodson law || It came from his puzzle-box cats.
In the "Little Albert" study, John B. Watson conditioned an infant to fear... || a white rat || dogs only|loud music|the colour blue || A loud noise was paired with the rat.
Reinforcing closer and closer approximations of a target behaviour is called... || shaping || chaining by chance|extinction|generalisation || Animal trainers use shaping.
Responding to stimuli similar to the conditioned stimulus is... || stimulus generalisation || discrimination|extinction|spontaneous recovery || Albert also feared other furry things.
A paycheck given every two weeks follows which schedule? || fixed interval || variable ratio|fixed ratio|variable interval || The reward comes after a set time.
The sudden return of an extinguished response after a rest period is... || spontaneous recovery || shaping|generalisation|acquisition || It shows learning was not erased.`));

add(F("psyMemory", "Psychology: memory",
  "Memory involves three processes: **encoding** (getting information in), **storage** (keeping it) and **retrieval** (getting it back out).\n\nA classic model has three stages. **Sensory memory** holds an instant of what we see or hear. **Short-term memory** holds a small amount briefly — George Miller described its capacity as about **seven, plus or minus two** items (later research suggests nearer four chunks); grouping items into **chunks** helps. The active workspace is often called **working memory**. **Long-term memory** is vast and lasting.\n\nLong-term memories can be **explicit** (declarative, consciously recalled): **episodic** (personal events) and **semantic** (facts). **Implicit** memories include **procedural** skills like riding a bike.\n\nWe forget for several reasons. Hermann **Ebbinghaus** found that forgetting is fast at first, then levels off (the **forgetting curve**). **Proactive interference** is old learning disrupting new; **retroactive interference** is new learning disrupting old. Elizabeth **Loftus** showed the **misinformation effect**: misleading details after an event can distort memories. In lists, we remember first and last items best (the **serial position effect**).",
  "Which stage, which type, which kind of forgetting?",
  `The three basic memory processes, in order, are... || encoding, storage, retrieval || retrieval, encoding, storage|storage, retrieval, encoding|sensing, forgetting, dreaming || Information must get in before it can come out.
George Miller described the capacity of short-term memory as about... || seven, plus or minus two items || one item|one hundred items|unlimited items || His 1956 paper is famous; later research puts the limit nearer four chunks.
Grouping items, like remembering 1-9-4-5 as the year 1945, is called... || chunking || priming|repression|interference || Chunks expand what short-term memory holds.
Remembering your tenth birthday party is an example of... || episodic memory || procedural memory|semantic memory|sensory memory || Episodic memories are personal events.
Knowing that Paris is the capital of France is an example of... || semantic memory || episodic memory|procedural memory|iconic memory || Semantic memory holds facts.
Knowing how to ride a bicycle is an example of... || procedural (implicit) memory || episodic memory|semantic memory|sensory memory || Skills are remembered without conscious recall.
Who first measured the forgetting curve using nonsense syllables? || Hermann Ebbinghaus || Elizabeth Loftus|B. F. Skinner|Wilhelm Wundt || Forgetting is rapid at first.
When learning a new phone number makes you forget your old one, that is... || retroactive interference || proactive interference|chunking|repression || New learning disrupts old memories.
When your old locker combination keeps getting in the way of learning the new one, that is... || proactive interference || retroactive interference|anterograde amnesia|priming || Old learning disrupts new.
Elizabeth Loftus showed that misleading questions after an event can change memories. This is the... || misinformation effect || serial position effect|testing effect|spacing effect || Her car-crash studies are well known.
Remembering the first and last items of a list best is the... || serial position effect || misinformation effect|primacy of emotion|chunking effect || It combines primacy and recency effects.
Being unable to form new memories after a brain injury is... || anterograde amnesia || retrograde amnesia|infantile amnesia|proactive interference || Retrograde amnesia loses past memories.
A fill-in-the-blank test measures ___, while a multiple-choice test measures recognition. || recall || relearning|rehearsal|encoding || Recall must be retrieved without cues.
Spreading study sessions out over time instead of cramming is called... || distributed (spaced) practice || massed practice|chunking|interference || Spacing improves long-term retention.`));

add(F("psyDevelopment", "Psychology: human development",
  "Developmental psychology studies how people change across the lifespan, shaped by both **nature** (genes) and **nurture** (environment).\n\n**Jean Piaget** proposed four stages of cognitive development: **sensorimotor** (birth to about 2; babies develop **object permanence**, knowing things exist when out of sight), **preoperational** (about 2 to 7; symbolic play and **egocentrism**), **concrete operational** (about 7 to 11; logical thinking about concrete things and **conservation**) and **formal operational** (about 12 and up; abstract and hypothetical reasoning). **Lev Vygotsky** stressed social learning and the **zone of proximal development**: what a child can do with help.\n\n**Erik Erikson** described eight psychosocial stages, such as **trust vs. mistrust** in infancy and **identity vs. role confusion** in adolescence. **Harry Harlow's** studies with infant monkeys showed the importance of **contact comfort**, and **Mary Ainsworth's** \"Strange Situation\" measured attachment styles. **Lawrence Kohlberg** studied stages of moral reasoning, and **Diana Baumrind** described parenting styles such as **authoritative** (warm but firm).",
  "Which theorist, which stage, which concept?",
  `Understanding that objects still exist when out of sight is called... || object permanence || conservation|egocentrism|abstract reasoning || It develops in the sensorimotor stage.
In Piaget's theory, the first stage (birth to about 2) is the... || sensorimotor stage || preoperational stage|concrete operational stage|formal operational stage || Infants learn through senses and actions.
Understanding that pouring water into a taller glass does not change its amount is... || conservation || object permanence|egocentrism|attachment || It appears in the concrete operational stage.
A young child's difficulty seeing things from another person's viewpoint is... || egocentrism || conservation|identity crisis|object permanence || It is typical of the preoperational stage.
Abstract, hypothetical reasoning develops in Piaget's... || formal operational stage || sensorimotor stage|preoperational stage|concrete operational stage || It begins around age 12.
Who described the "zone of proximal development"? || Lev Vygotsky || Jean Piaget|Erik Erikson|Sigmund Freud || It is the gap between doing alone and doing with help.
Erikson's stage for adolescents is... || identity vs. role confusion || trust vs. mistrust|integrity vs. despair|industry vs. inferiority || Teens explore who they are.
Erikson's first stage, in infancy, is... || trust vs. mistrust || intimacy vs. isolation|generativity vs. stagnation|autonomy vs. shame || Reliable care builds trust.
Harlow's infant monkeys preferred a soft cloth "mother" to a wire one with food, showing the importance of... || contact comfort || food alone|imprinting on sounds|punishment || Comfort matters for attachment.
Who designed the "Strange Situation" to study infant attachment? || Mary Ainsworth || Diana Baumrind|Carol Gilligan|Margaret Mead || It classifies secure and insecure attachment.
Who proposed stages of moral reasoning (preconventional, conventional, postconventional)? || Lawrence Kohlberg || B. F. Skinner|Abraham Maslow|John Watson || He used moral dilemmas like the Heinz dilemma.
Diana Baumrind's warm but firm parenting style, with clear rules and explanations, is... || authoritative || authoritarian|permissive|neglectful || It is linked to many positive outcomes.
The debate over how much genes versus environment shape us is... || nature vs. nurture || id vs. ego|trust vs. mistrust|stability vs. chaos || Most traits involve both.
Substances like alcohol that can harm a developing baby before birth are... || teratogens || neurotransmitters|hormones only|antibodies || Fetal alcohol syndrome is one result.`));

add(F("psySocial", "Psychology: social psychology",
  "Social psychology studies how people think about, influence and relate to one another.\n\nSolomon **Asch** found that many people agreed with a group's obviously wrong answer about line lengths (**conformity**). Stanley **Milgram** found that many participants obeyed an authority's orders to give what they believed were painful shocks (**obedience**). Philip **Zimbardo** led the 1971 **Stanford Prison Experiment** on social roles, a study now widely criticised for its methods.\n\nThe **fundamental attribution error** is blaming others' behaviour on their personality while underestimating the situation. **Cognitive dissonance** (Leon Festinger) is discomfort when actions and beliefs conflict, which pushes people to change one of them. The **bystander effect**, studied by John Darley and Bibb Latané, is that people are less likely to help when others are present, partly due to **diffusion of responsibility**.\n\n**Groupthink** (Irving Janis) is when a desire for harmony leads a group to poor decisions. **Social facilitation** is performing simple tasks better in front of others; **social loafing** is putting in less effort in a group. The **foot-in-the-door** technique starts with a small request before a larger one.",
  "Which classic study or concept explains the behaviour?",
  `Whose experiments asked people to judge line lengths after hearing others give wrong answers? || Solomon Asch || Stanley Milgram|Philip Zimbardo|B. F. Skinner || He studied conformity.
Stanley Milgram's experiments studied... || obedience to authority || memory for words|infant attachment|visual perception || Many participants obeyed to the end.
Who led the 1971 Stanford Prison Experiment? || Philip Zimbardo || Solomon Asch|Albert Bandura|Leon Festinger || It is now heavily criticised.
Assuming a driver who cut you off is a rude person, rather than considering they may be rushing to a hospital, is... || the fundamental attribution error || cognitive dissonance|groupthink|social facilitation || We underestimate situational causes.
The discomfort of holding beliefs that conflict with our actions is... || cognitive dissonance || social loafing|the bystander effect|conformity || Leon Festinger proposed the theory.
People being less likely to help a victim when many others are present is the... || bystander effect || foot-in-the-door effect|halo effect|placebo effect || Darley and Latané studied it.
Feeling less personal duty to act because others are present is called... || diffusion of responsibility || deindividuation only|social facilitation|groupthink || It helps explain the bystander effect.
When a close-knit group's wish for agreement leads to a bad decision, it is... || groupthink || group polarisation only|social loafing|conformity to norms || Irving Janis coined the term.
Putting in less effort on a group project than you would alone is... || social loafing || social facilitation|obedience|reciprocity || Individual effort is less visible.
Performing a well-practised task better when others are watching is... || social facilitation || social loafing|deindividuation|stereotype threat || An audience boosts simple performance.
Getting someone to agree to a small request first, making a larger request more likely to succeed, is the... || foot-in-the-door technique || door-in-the-face technique|low-ball technique|mere exposure effect || Small commitments lead to bigger ones.
Favouring members of your own group over others is called... || in-group bias || out-group homogeneity|self-serving bias only|the halo effect || Even arbitrary groups show it.
An expectation that leads people to act in ways that make it come true is a... || self-fulfilling prophecy || placebo control|confirmation bias only|reciprocal determinism || Teacher expectations can have this effect.
Losing self-awareness and restraint in a crowd is called... || deindividuation || social facilitation|conformity|attribution || Anonymity makes it more likely.`));

add(F("sociology", "Sociology: key concepts and thinkers",
  "**Sociology** is the study of society, social groups and social behaviour. **Auguste Comte** coined the word. Classic thinkers include **Émile Durkheim**, who studied social facts and wrote about **anomie** (normlessness) and suicide; **Karl Marx**, who focused on **class conflict**; **Max Weber**, who wrote about **bureaucracy** and *The Protestant Ethic and the Spirit of Capitalism*; and **W. E. B. Du Bois**, who described **double consciousness**. C. Wright **Mills** urged a **sociological imagination**: seeing how personal troubles connect to public issues.\n\n**Norms** are shared rules for behaviour: **folkways** (everyday customs), **mores** (norms with moral weight) and **taboos** (strongly forbidden acts). **Socialization** is how we learn our culture through agents such as family, school, peers and media. A **status** is a social position (**ascribed** at birth or **achieved** by effort), and a **role** is the behaviour expected of it.\n\nMajor perspectives: **functionalism** (society as parts working together), **conflict theory** (inequality and competition for resources) and **symbolic interactionism** (meanings created in everyday interaction). **Stratification** ranks people by wealth, power and prestige; **social mobility** is movement between levels.",
  "Which thinker, which concept, which perspective?",
  `Who coined the word "sociology"? || Auguste Comte || Karl Marx|Sigmund Freud|Adam Smith || Comte wanted a science of society.
Durkheim's term for a breakdown of social norms, leaving people without guidance, is... || anomie || alienation|bureaucracy|double consciousness || He linked it to suicide rates.
Which thinker focused on class conflict between owners and workers? || Karl Marx || Max Weber|Auguste Comte|Herbert Spencer || Conflict theory builds on his work.
Who wrote The Protestant Ethic and the Spirit of Capitalism? || Max Weber || Émile Durkheim|Karl Marx|W. E. B. Du Bois || Weber also studied bureaucracy.
W. E. B. Du Bois's term for Black Americans' sense of always seeing themselves through the eyes of a society that looks down on them is... || double consciousness || anomie|bureaucracy|false consciousness || He wrote The Souls of Black Folk (1903).
Connecting personal troubles to larger public issues is C. Wright Mills's... || sociological imagination || social contract|invisible hand|collective unconscious || Unemployment can be both personal and structural.
Everyday customs, like shaking hands when you meet someone, are... || folkways || mores|taboos|laws only || Breaking them brings mild disapproval.
Norms with strong moral significance, such as not stealing, are... || mores || folkways|fads|values only in sport || Violations bring serious sanctions.
The lifelong process of learning the norms and values of one's culture is... || socialization || stratification|urbanization|globalization || Family is usually the first agent.
A social position gained through one's own effort, like "doctor", is an... || achieved status || ascribed status|master role|primary group || Ascribed statuses come from birth.
The perspective that sees society as parts working together to keep it stable is... || functionalism || conflict theory|symbolic interactionism|feminist theory only || Durkheim influenced it.
The perspective focused on how people create meaning through everyday interaction is... || symbolic interactionism || functionalism|conflict theory|structural determinism || George Herbert Mead influenced it.
Ranking people in a society by wealth, power and prestige is called... || social stratification || socialization|social facilitation|cultural diffusion || Class systems are a form of it.
Judging another culture by the standards of one's own is... || ethnocentrism || cultural relativism|assimilation|acculturation || Cultural relativism tries to understand cultures on their own terms.`));

add(C("reinforcement", "Reinforcement or punishment?",
  "In **operant conditioning**, consequences change behaviour. **Reinforcement** makes a behaviour **more** likely; **punishment** makes it **less** likely.\n\n**Positive** means something is **added**; **negative** means something is **taken away** (not \"bad\").\n\n- **Positive reinforcement**: add something pleasant (a treat for sitting).\n- **Negative reinforcement**: remove something unpleasant (an annoying alarm stops when you buckle your seat belt), so you do it again.\n- **Positive punishment**: add something unpleasant (extra laps for being late).\n- **Negative punishment**: remove something pleasant (losing phone time for breaking curfew).",
  "Is something added or removed? Should the behaviour go up or down?",
  ["positive reinforcement", "negative reinforcement", "positive punishment", "negative punishment"], (c) => `Select every example of **${c}**.`,
  `giving a dog a treat each time it sits on command || positive reinforcement || A pleasant treat is added to increase sitting.
praising a student for finishing homework, so she finishes it more often || positive reinforcement || Praise is added.
paying a bonus for every extra sale, so a worker sells more || positive reinforcement || Money is added to increase selling.
a car's beeping stops when the driver buckles the seat belt, so the driver buckles up sooner || negative reinforcement || An unpleasant noise is removed.
taking a pain reliever that removes a headache, making you more likely to take it next time || negative reinforcement || Pain is removed, strengthening the behaviour.
a parent stops nagging once the teen cleans the room, so the teen cleans sooner next time || negative reinforcement || Nagging is removed.
making a player run extra laps for arriving late to practice || positive punishment || Something unpleasant is added to reduce lateness.
scolding a child for hitting a sibling, so the hitting decreases || positive punishment || Scolding is added.
assigning extra chores after a rude remark, so rude remarks decrease || positive punishment || Chores are added.
taking away a teen's phone for missing curfew || negative punishment || Something pleasant is removed.
a child losing recess for throwing food at lunch || negative punishment || Recess is taken away.
removing a toddler from the play area (time-out) for biting || negative punishment || Access to play is removed.`));

add(C("unempTypes", "Types of unemployment",
  "Economists sort unemployment by its cause.\n\n**Frictional** unemployment is short-term job searching: people between jobs, new graduates looking for their first job, or someone who moved to a new city. **Structural** unemployment comes from a mismatch between workers' skills or locations and the jobs available, often after technology or industries change.\n\n**Cyclical** unemployment rises during recessions, when falling demand leads to layoffs across the economy. **Seasonal** unemployment follows predictable seasons, like ski instructors in summer.\n\nEven a healthy economy has some frictional and structural unemployment; the **natural rate of unemployment** is the rate when cyclical unemployment is zero.",
  "Is it about searching, a skills mismatch, a recession, or the time of year?",
  ["frictional", "structural", "cyclical", "seasonal"], (c) => `Select every example of **${c}** unemployment.`,
  `a recent graduate interviewing for a first job || frictional || Searching takes time.
a nurse who quit to move to another city and is looking for work there || frictional || A short search between jobs.
a worker who left one job to look for a better-paying one || frictional || Voluntary job search.
a typesetter whose skills are no longer needed after printing became digital || structural || Technology made the skill obsolete.
coal miners laid off as the region's mines close permanently and new jobs need different skills || structural || A long-term industry change.
a factory worker replaced by robots who lacks training for the new jobs || structural || A skills mismatch.
autoworkers laid off because people buy fewer cars during a recession || cyclical || Demand fell with the business cycle.
construction workers losing jobs when a nationwide downturn halts building || cyclical || Recessions cut demand.
retail staff cut across many stores as the whole economy contracts || cyclical || Economy-wide slump.
a ski instructor out of work in summer || seasonal || The job depends on the season.
a lifeguard at an outdoor pool without work in winter || seasonal || Pools close in cold months.
farm workers without work after the harvest ends || seasonal || Harvest work is seasonal.`));
