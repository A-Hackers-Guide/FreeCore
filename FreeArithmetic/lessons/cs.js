// Hand-written computer science lessons. See engine/curriculum.js (UNIT_LESSONS / SKILL_LESSONS).
// Lessons are written with String.raw so TeX backslashes stay single.
const r = String.raw;

export const UNIT_LESSONS = {
  // ---------------------------------------------------------------- Pre-K
  "prek|thinking": r`# Big idea
Thinking like a computer scientist means noticing **order**, **patterns** and **groups**. Things happen first, next and last. Patterns repeat. Things that are alike can go in the same group.

[[img:🧩]]

# Key words
- **First, next, last**: the order things happen in.
- **Pattern**: something that repeats, like red, blue, red, blue.
- **Group**: things that belong together.
- **Different**: not the same as the others.

# Worked example
What comes next? 🔴 🔵 🔴 🔵 🔴 ...
1. Say the colours out loud: red, blue, red, blue, red.
2. Find the part that repeats: red, blue.
3. After red comes blue.
4. The answer is 🔵 blue!

# Tip
Make patterns with toys or snacks: car, block, car, block. Ask a grown-up to make one too, and guess what comes next.`,

  "prek|algorithms": r`# Big idea
An **algorithm** is a list of steps to get something done. A robot follows steps one at a time. We can count the steps, and we can put things in order from small to big.

[[img:🤖]]

# Key words
- **Step**: one small move.
- **Robot**: a machine that follows steps.
- **Smallest**: the littlest one.
- **Biggest**: the largest one.

# Worked example
A robot walks to a cookie. It moves 1, 2, 3 squares. How many steps?
1. Point to the robot.
2. Count each square it moves: 1, 2, 3.
3. Stop at the cookie.
4. The robot took **3 steps**.

# Tip
Line up three of your toys from smallest to biggest. Find the smallest one first, then the next, then the biggest.`,

  "prek|coding": r`# Big idea
**Coding** means telling a computer or robot what to do. Arrows can show which way to go. A **rule** says what to do when something happens. **Repeat** means do it again.

[[img:➡️]]

# Key words
- **Arrow**: shows which way to move.
- **Rule**: if this happens, do that.
- **Repeat**: do the same thing again.

# Worked example
The robot is here: 🤖 ⬜ ⬜ ⭐. Which arrow helps it reach the star?
1. Look where the star is. It is to the right.
2. The arrow must point right: ➡️.
3. Move 1, 2, 3 squares to the right.
4. The robot reaches the star with ➡️!

# Tip
Play "robot" with a grown-up. Say "step forward, step forward, turn". Use a rule too: if I clap, you jump!`,

  "prek|data": r`# Big idea
A light can be **on** or **off**. Computers use on and off to store everything! We can count how many lights are on.

[[img:💡]]

# Key words
- **On**: the light is shining.
- **Off**: the light is dark.
- **Count**: say how many.

# Worked example
Look at these lights: 💡 ⚫ 💡 💡. How many are on?
1. Point to each light, one at a time.
2. The shining ones are on: first, third and fourth.
3. Count them: 1, 2, 3.
4. **3 lights** are on.

# Tip
With a grown-up, flick a lamp on and off. Say "on!" and "off!". Computers have tiny switches that do this very, very fast.`,

  "prek|systems": r`# Big idea
A computer has **parts**. We look at the **screen**. We type on the **keyboard**. We point and click with the **mouse**. Many machines need **electricity** to work.

[[img:🖥️]]

# Key words
- **Screen**: where we see pictures and words.
- **Keyboard**: buttons with letters for typing.
- **Mouse**: a small tool to point and click.
- **Electricity**: power from a plug or a battery.

# Worked example
Which one needs electricity: a lamp or a spoon?
1. Think about the lamp. It plugs into the wall.
2. Think about the spoon. It works with just your hand.
3. The lamp needs power to light up.
4. The **lamp** uses electricity.

# Tip
Never touch plugs or sockets. Ask a grown-up to help with anything that plugs in.`,

  "prek|citizenship": r`# Big idea
The internet can be fun. We stay safe by using it **with a grown-up**. If something feels scary or strange, we tell a grown-up straight away.

[[img:🧑‍🧒]]

# Key words
- **Online**: using the internet on a tablet or computer.
- **Grown-up**: a parent, teacher or helper you trust.
- **Tell**: say what happened.

# Worked example
A game pops up a message asking for your name. What should you do?
1. Stop and do not type anything.
2. Show the screen to your grown-up.
3. Let the grown-up decide what to do.
4. Good job: you **asked a grown-up first**!

# Tip
Make a family rule: we use tablets in the living room, where a grown-up can see and help.`,

  // ---------------------------------------------------------------- K
  "k|thinking": r`# Big idea
Computer scientists break jobs into **steps** and put them in the right **order**. They spot **patterns** that repeat or grow. They **debug**: find the step that is missing or wrong. They sort things into **groups**.

[[img:🧩]]

# Key words
- **Steps**: small actions, done in order.
- **Pattern**: something that repeats or grows.
- **Debug**: find and fix a mistake.
- **Sort**: put things into groups.

# Worked example
Brushing teeth: put toothpaste on the brush, brush your teeth, rinse. Which step is missing at the start?
1. Read the steps in order.
2. Ask: can you put on toothpaste right away?
3. No! First you need to pick up the toothbrush.
4. The missing first step is **pick up the toothbrush**.

# Tip
When steps go wrong, do not give up. Read them one at a time and ask, "Does this step make sense here?"`,

  "k|algorithms": r`# Big idea
An **algorithm** is a set of steps in order. A robot on a grid can move **across** and **up**. We count the moves. We can also put things in **size order**.

[[img:🤖]]

# Key words
- **Grid**: rows and columns of squares.
- **Across**: moving sideways.
- **Up**: moving toward the top.
- **Size order**: from smallest to biggest.

# Worked example
A robot must go 3 squares across and 2 squares up to reach a flag. How many moves?
1. Count the moves across: 1, 2, 3.
2. Count the moves up: 1, 2.
3. Add them: 3 and 2 more make 5.
4. The robot needs **5 moves**.

# Tip
To put things in size order, find the smallest first. Then find the smallest of what is left, and keep going.`,

  "k|coding": r`# Big idea
A **program** is a list of instructions for a computer. A **loop** repeats instructions, like "clap 3 times". A rule with **if... otherwise...** chooses what to do.

[[img:🔁]]

# Key words
- **Program**: instructions a computer follows.
- **Loop**: repeat some steps.
- **If**: do this when something is true.
- **Otherwise**: do this when it is not true.

# Worked example
The program says: **repeat 3 times: clap, stomp**. How many claps?
1. The loop runs 3 times.
2. Each time there is 1 clap and 1 stomp.
3. Count the claps: 1, 2, 3.
4. There are **3 claps** (and 3 stomps).

# Tip
Try a rule at home: if the music is on, dance; otherwise, freeze! That is an if... otherwise... rule.`,

  "k|systems": r`# Big idea
A computer has **parts** that do different jobs. We use different **tools** for different jobs too, like a camera for photos or a tablet for drawing.

[[img:⌨️]]

# Key words
- **Screen**: shows pictures and words.
- **Keyboard**: for typing letters.
- **Mouse**: for pointing and clicking.
- **Speaker**: makes sounds.
- **Tool**: a thing that helps us do a job.

# Worked example
You want to hear a song. Which part helps?
1. The screen shows things, so it is for seeing.
2. The keyboard is for typing.
3. The speaker makes sounds.
4. So the **speaker** helps you hear the song.

# Tip
Ask yourself, "What is the job?" Then pick the part or tool made for that job.`,

  "k|citizenship": r`# Big idea
Some things about you are **private**: your full name, your address, your school and your **password**. We keep them secret online and share only with trusted grown-ups.

[[img:🔒]]

# Key words
- **Private**: only for you and your family.
- **Password**: a secret word that opens your account.
- **Share**: let someone else see or have something.

# Worked example
Someone in a game asks, "Where do you live?" What should you do?
1. Your address is private.
2. Do not answer.
3. Tell a grown-up you trust.
4. The right choice is to **keep it private and tell a grown-up**.

# Tip
A password is like a toothbrush: do not share it with friends!`,

  // ---------------------------------------------------------------- Grade 1
  "1|thinking": r`# Big idea
Computers need steps in exactly the **right order**. A computer cannot guess a missing step. Computer scientists also spot **patterns**, like lights that flash in a repeating way, and notice the **odd one out**.

[[img:🧩]]

# Key words
- **Sequence**: steps in order.
- **Missing step**: a step that was left out.
- **Pattern**: something that repeats.
- **Odd one out**: the one that does not match.

# Worked example
To print a picture: click Print, open the picture, pick the printer. Put the steps in order.
1. You must see the picture before printing, so **open the picture** first.
2. Then you start printing: **click Print**.
3. Last, choose where to send it: **pick the printer**.
4. Order: open, click Print, pick the printer.

# Tip
Act the steps out in your head. If you get stuck, a step is in the wrong place or missing.`,

  "1|algorithms": r`# Big idea
A robot follows a **program** step by step. Walls block its way, so we plan a path around them. **Sorting** puts number cards in order, smallest to biggest.

[[img:🤖]]

# Key words
- **Path**: the way the robot travels.
- **Wall**: a square the robot cannot enter.
- **Sort**: put things in order.

# Worked example
Sort these cards from smallest to biggest: 7, 2, 9, 4.
1. Find the smallest: 2.
2. Find the smallest of what is left (7, 9, 4): 4.
3. Next smallest of 7 and 9: 7.
4. Last is 9.
5. The sorted cards are **2, 4, 7, 9**.

# Tip
For robot puzzles, trace the path with your finger, one square for each step. Check you never land on a wall.`,

  "1|coding": r`# Big idea
In a program, **repeat blocks** run steps again and again. **Events** start code when something happens, like a button being pressed. We trace a program to see where the robot stops.

[[img:🔁]]

# Key words
- **Repeat block**: runs the steps inside it a number of times.
- **Event**: something that happens, like a click.
- **Trace**: follow each step to see what happens.

# Worked example
A robot starts on 2 on a number track. The program says **repeat 3 times: hop forward 2**. Where does it stop?
1. First hop: 2 to 4.
2. Second hop: 4 to 6.
3. Third hop: 6 to 8.
4. The robot stops on **8**.

# Tip
For events, ask: "What has to happen first?" Code under "when the button is pressed" waits until the button is pressed.`,

  "1|data": r`# Big idea
Computers store everything as **0s and 1s**. A dot card can be face up (1) or face down (0). Pictures on a screen are made of tiny squares called **pixels**. We can show data in a **bar chart**.

[[img:⚫]]

# Key words
- **Binary**: using only 0 and 1.
- **Dot cards**: cards with 1, 2, 4 and 8 dots.
- **Pixel**: one tiny square of a picture.
- **Bar chart**: a picture where taller bars mean more.

# Worked example
Cards with 4, 2 and 1 dots. The 4 and 1 cards are face up, the 2 card is face down. How many dots show?
1. The 4 card is up: 4 dots.
2. The 2 card is down: 0 dots.
3. The 1 card is up: 1 dot.
4. Add them: $4 + 1 = 5$ dots.

# Tip
In binary this is written 101. Each card is double the one to its right.`,

  "1|citizenship": r`# Big idea
Be **kind** online, just like in real life. Real people read what you write. Smart habits matter too: take breaks from screens, sleep well, and play outside.

[[img:💬]]

# Key words
- **Kind**: friendly and caring.
- **Online**: using the internet.
- **Screen time**: time spent on tablets, phones or computers.
- **Healthy habit**: something good you do often.

# Worked example
A friend shares a drawing online. What is a kind reply?
1. Think: how would I feel if this were my drawing?
2. A mean comment would hurt.
3. A kind comment would make them happy.
4. A kind reply is **"Great colours! I like it."**

# Tip
Before you post, ask: Is it true? Is it kind? Would I say it face to face?`,

  // ---------------------------------------------------------------- Grade 2
  "2|thinking": r`# Big idea
An **algorithm** is a set of exact steps that solves a problem. Longer algorithms still work the same way: each step must come in the right **sequence**. Learning the words computer scientists use helps you explain your thinking.

[[img:📋]]

# Key words
- **Algorithm**: exact steps to solve a problem.
- **Sequence**: the order of the steps.
- **Bug**: a mistake in a program.
- **Program**: an algorithm written for a computer.

# Worked example
Order these steps to plant a seed: water it, fill a pot with soil, put the seed in, dig a small hole.
1. You need soil before anything else: **fill a pot with soil**.
2. Make room for the seed: **dig a small hole**.
3. **Put the seed in** and cover it.
4. Last, **water it**.

# Tip
Look for clue words like "before" and "after". Also ask, "What does this step need to be done first?"`,

  "2|algorithms": r`# Big idea
When a program does not work, we **debug** it: find the exact step that goes wrong and fix it. Sorting words into **ABC order** is another algorithm: compare the first letters, and if they match, compare the next letters.

[[img:🐞]]

# Key words
- **Debug**: find and fix mistakes.
- **Bug**: the wrong step.
- **Alphabetical order**: ABC order.

# Worked example
Put in ABC order: sun, sea, cat.
1. Look at first letters: s, s, c. **c** comes first, so cat is first.
2. sun and sea both start with s. Look at the second letters: u and e.
3. **e** comes before u, so sea comes before sun.
4. The order is **cat, sea, sun**.

# Tip
To debug a robot program, trace it one step at a time. The first step where the robot goes the wrong way is the bug.`,

  "2|coding": r`# Big idea
**Loops** repeat code. A loop inside another loop is a **nested loop**. **Conditionals** choose what to do: *if, else if, else*. **Events** run code when something happens, like a point being scored.

[[img:🔁]]

# Key words
- **Loop**: repeats steps a set number of times.
- **Nested loop**: a loop inside a loop.
- **Conditional**: an if-rule that makes a choice.
- **Event**: something that triggers code.

# Worked example
How many stars does this draw?
> repeat 3 times
> repeat 4 times
> draw a star
1. The inner loop draws 4 stars each time it runs.
2. The outer loop runs the inner loop 3 times.
3. Total: $3 \times 4 = 12$.
4. It draws **12 stars**.

# Tip
With *if, else if, else*, check the rules from the top. Only the **first** rule that is true runs.`,

  "2|data": r`# Big idea
**Data** is information we collect, like the pets in a class. We can show it in a **table** or a **bar chart**. Computers store data, even pictures, as **0s and 1s**. With 3 bits we can count from 0 to 7.

[[img:📊]]

# Key words
- **Data**: facts and information.
- **Table**: rows and columns of data.
- **Bit**: one 0 or 1.
- **Binary**: counting with place values 4, 2, 1.

# Worked example
What number is binary **110**?
1. The places are worth 4, 2 and 1.
2. A 1 means "count it", a 0 means "skip it".
3. 4 is on, 2 is on, 1 is off.
4. $4 + 2 = 6$, so 110 is **6**.

# Tip
In a black-and-white picture, 1 can mean a black square and 0 a white square. Read the rows from left to right to draw it.`,

  "2|systems": r`# Big idea
**Input devices** put information into a computer. **Output devices** give information back to us. **Hardware** is the parts you can touch. **Software** is the programs that tell the hardware what to do.

[[img:🖨️]]

# Key words
- **Input**: information going in, from a keyboard, mouse, microphone or camera.
- **Output**: information coming out, through a screen, speaker or printer.
- **Hardware**: physical parts.
- **Software**: programs and apps.

# Worked example
Is a microphone an input or an output device?
1. Ask: does it send information **into** the computer or **out** to us?
2. A microphone picks up your voice.
3. Your voice goes into the computer.
4. So a microphone is an **input** device.

# Tip
If you can hold it in your hand, it is hardware. If it runs on the screen, like a game or a drawing app, it is software.`,

  "2|citizenship": r`# Big idea
Everything you do online leaves a trail called a **digital footprint**: posts, photos, comments and searches. It can last a long time and others may see it, so think before you share.

[[img:👣]]

# Key words
- **Digital footprint**: the trail of what you do online.
- **Post**: something you share online.
- **Permanent**: lasting for a long time.

# Worked example
Should you post a photo that shows your school's name and your house number?
1. Who might see it? Maybe strangers.
2. What does it show? Private information about where you are.
3. Could it be copied and kept? Yes.
4. So **do not post it**. Ask a grown-up first.

# Tip
Imagine your teacher, your grandma and a stranger all seeing your post. If that feels wrong, do not share it.`,

  // ---------------------------------------------------------------- Grade 3
  "3|thinking": r`# Big idea
Big problems become easier with four tools. **Decomposition** breaks a problem into smaller parts. **Pattern recognition** spots what repeats. **Abstraction** keeps only the important details. A **flowchart** shows an algorithm as boxes joined by arrows.

[[img:🗺️]]

# Key words
- **Decomposition**: breaking a big problem into small ones.
- **Abstraction**: ignoring details that do not matter.
- **Flowchart**: a diagram of steps and decisions.
- **Decision**: a diamond in a flowchart with a yes/no question.

# Worked example
A flowchart: Start, then "Is it raining?" If yes, take an umbrella. If no, wear a cap. Then walk to school. It is raining. What do you take?
1. Start at the Start oval.
2. Answer the diamond question: is it raining? Yes.
3. Follow the yes arrow: take an umbrella.
4. Answer: **an umbrella**.

# Tip
A subway map is a great abstraction: it shows stops and lines, but not every street.`,

  "3|algorithms": r`# Big idea
There is often more than one path to a goal. The **shortest path** uses the fewest moves. On a grid without walls, the fewest moves is the steps across plus the steps up or down.

[[img:🧭]]

# Key words
- **Path**: a route from start to goal.
- **Shortest path**: the route with the fewest moves.
- **Obstacle**: a wall or square you cannot cross.

# Worked example
The robot must go 4 squares right and 3 squares down. There are no walls. What is the fewest number of moves?
1. It must move right 4 times, no matter what.
2. It must move down 3 times, no matter what.
3. Any extra move would need to be undone later.
4. Fewest moves: $4 + 3 = 7$.

# Tip
When there are walls, the path may need a detour. Count the moves of a few routes and pick the smallest number.`,

  "3|coding": r`# Big idea
A **variable** is a named box that holds a value. In our pseudocode, *set x to 5* puts 5 in the box, and *change x by 2* adds 2. A **for loop** like *for i from 1 to 4* runs once for each value of i, including both ends.

[[img:📦]]

# Key words
- **Variable**: a named box for a value.
- **Set**: put a new value in, throwing the old one away.
- **Loop variable**: the variable that counts the passes.
- **Swap**: exchange two values, using a spare box.

# Worked example
What is said at the end?
> set total to 0
> for i from 1 to 3
> change total by i
> end for
> say total
1. Start: total = 0.
2. i = 1: total = 1.
3. i = 2: total = 3.
4. i = 3: total = 6. It says **6**.

# Tip
To swap a and b, use a spare: set t to a, set a to b, set b to t.`,

  "3|data": r`# Big idea
In **binary**, each place is worth double the one to its right: 16, 8, 4, 2, 1. Pictures are grids of **pixels**, and long runs of the same colour can be written as **run lengths**. A **shift cipher** hides a message by moving each letter along the alphabet. A **database** finds records that match rules joined by AND.

[[img:🔢]]

# Key words
- **Bit**: one binary digit, 0 or 1.
- **Pixel**: one square of a picture.
- **Run length**: how many same-colour pixels come in a row.
- **Cipher**: a secret way to write a message.

# Worked example
What is binary **10110** in decimal?
1. Write the place values: 16, 8, 4, 2, 1.
2. Line up the bits: 1, 0, 1, 1, 0.
3. Add the places with a 1: $16 + 4 + 2$.
4. The answer is **22**.

# Tip
For a shift of 3, A becomes D and X wraps around to A. With AND, a record must match **both** rules.`,

  "3|systems": r`# Big idea
The **internet** is a huge network that joins computers all over the world. **Programs** tell a computer what to do. A **driver** is a small program that helps the computer talk to a device, like a printer.

[[img:🌐]]

# Key words
- **Network**: computers joined so they can share information.
- **Internet**: the worldwide network of networks.
- **Program**: a set of instructions the computer runs.
- **Driver**: software that lets the computer control a device.

# Worked example
A new printer is plugged in, but nothing prints. What might be missing?
1. The printer is hardware, and it has power.
2. The computer needs to know how to talk to this printer.
3. That job belongs to a special program.
4. The missing piece is probably the printer **driver**.

# Tip
The internet is the roads; websites and video calls are things that travel on those roads.`,

  "3|citizenship": r`# Big idea
Being kind online is part of being a good **digital citizen**. Sometimes people are mean online; that is called **cyberbullying**. An **upstander** helps instead of just watching.

[[img:🦸]]

# Key words
- **Digital citizen**: someone who uses technology safely and kindly.
- **Cyberbullying**: being mean to someone again and again online.
- **Upstander**: a person who helps and speaks up.
- **Bystander**: a person who only watches.

# Worked example
In a group chat, some kids keep teasing a classmate. What can an upstander do?
1. Do not join in or share the mean messages.
2. Send a kind message to the person being teased.
3. Tell a trusted adult and show them what happened.
4. An upstander **supports the person and tells an adult**.

# Tip
You can block and report people who are unkind. Save the messages so an adult can see them.`,

  // ---------------------------------------------------------------- Grade 4
  "4|thinking": r`# Big idea
A **flowchart** can loop: an arrow goes back to an earlier box, so steps repeat until a question's answer changes. The diamond **decision** box decides whether to go round again or move on.

[[img:🔄]]

# Key words
- **Loop**: repeating part of an algorithm.
- **Decision**: a yes/no question in a diamond.
- **Terminator**: the Start and End ovals.
- **Process**: a rectangle that does an action.

# Worked example
Start with n = 1. Box: "double n". Diamond: "Is n more than 20?" No goes back to "double n". Yes goes to End. What is n at the end?
1. Double: n = 2. Not more than 20, loop.
2. n = 4, then 8, then 16. Still not more than 20.
3. Double again: n = 32. Now it is more than 20.
4. The flowchart ends with **n = 32**.

# Tip
Keep a small table of the variable each time you pass the diamond. Stop as soon as the answer changes.`,

  "4|algorithms": r`# Big idea
Some robots have a **heading**: the direction they face. *forward* moves one square that way. *turn left* and *turn right* spin a quarter turn **without moving**. Track two things: the square and the heading.

[[img:🧭]]

# Key words
- **Heading**: the direction the robot faces.
- **Quarter turn**: a 90 degree turn.
- **Trace**: follow the program step by step.

# Worked example
The robot faces up (north). Program: turn right, forward, forward, turn left, forward. Where does it end up, and which way does it face?
1. Turn right: now facing right (east). It has not moved.
2. Forward twice: 2 squares right.
3. Turn left: now facing up again.
4. Forward: 1 square up.
5. It ends **2 right and 1 up** from the start, facing up.

# Tip
Turning right four times brings you back to where you were facing. Two turns make you face the opposite way.`,

  "4|coding": r`# Big idea
**If-then-else** runs one block of code when a condition is true and another when it is false. Loops can sit inside loops. A **list** stores many values in order; in this unit, positions start at **1**.

[[img:📝]]

# Key words
- **Condition**: a test that is true or false, like x > 5.
- **else**: the code that runs when the condition is false.
- **List**: values stored in order.
- **Position**: where an item sits in the list.

# Worked example
> set x to 7
> if x > 10 then
> say "big"
> else
> say "small"
> end if
1. x holds 7.
2. Test the condition: is 7 > 10? No, it is false.
3. Skip the "then" part and run the "else" part.
4. It says **small**.

# Tip
In the list [4, 9, 2], position 1 is 4 and position 3 is 2. To rotate values a, b, c, save one in a spare box first so nothing is lost.`,

  "4|data": r`# Big idea
To turn a decimal number into **binary**, take away the biggest place values that fit (16, 8, 4, 2, 1). **Run-length encoding** shrinks data by writing "5 white" instead of five white squares. A **Caesar cipher** shifts letters. A **parity bit** helps spot errors.

[[img:🔐]]

# Key words
- **Byte**: 8 bits.
- **Encrypt**: scramble a message so others cannot read it.
- **Run-length encoding**: storing a count and a value.
- **Parity bit**: an extra bit that makes the number of 1s even.

# Worked example
Write 13 in binary.
1. Place values: 8, 4, 2, 1. 8 fits: $13 - 8 = 5$. Write 1.
2. 4 fits into 5: $5 - 4 = 1$. Write 1.
3. 2 does not fit into 1. Write 0.
4. 1 fits: $1 - 1 = 0$. Write 1.
5. 13 is **1101**.

# Tip
With even parity, if a received code has an odd number of 1s, a bit was flipped on the way.`,

  "4|systems": r`# Big idea
**Software** is programs; an **app** is a program for one job. Your work is saved in **files**. A **network** joins computers. A **server** is a computer that provides things to others, and **the cloud** means servers you reach over the internet.

[[img:☁️]]

# Key words
- **App**: a program made for a task, like drawing.
- **File**: saved data with a name, like story.txt.
- **Server**: a computer that sends data or services to others.
- **Cloud**: storage and programs on servers far away.

# Worked example
You save a story to cloud storage at school, then open it at home. Where was the story kept?
1. It was not on the school computer's own drive.
2. It went over the internet to a server.
3. At home, your device asked that server for the file.
4. The story was kept **on a server in the cloud**.

# Tip
A file's ending (like .png or .mp3) tells you what kind of data it holds, such as a picture or music.`,

  "4|citizenship": r`# Big idea
A **strong password** is long, hard to guess, and used for only one account. Mixing words, numbers and symbols helps. Never share passwords with friends, and log out on shared computers.

[[img:🔑]]

# Key words
- **Password**: a secret that proves who you are.
- **Strong**: long and hard to guess.
- **Account**: your space in an app or website.
- **Log out**: sign out so others cannot use your account.

# Worked example
Which password is strongest: "fluffy", "123456", or "Purple-Tiger-Jumps-42"?
1. "123456" is one of the most common passwords. Very weak.
2. "fluffy" is a short word, maybe a pet name. Easy to guess.
3. "Purple-Tiger-Jumps-42" is long, mixes words, symbols and numbers.
4. The strongest is **Purple-Tiger-Jumps-42**.

# Tip
Do not use your name, birthday or pet's name. A silly sentence of random words is easy to remember and hard to guess.`,

  // ---------------------------------------------------------------- Grade 5
  "5|thinking": r`# Big idea
Some flowcharts **loop until done**: they repeat a step and check a condition each time. The loop stops only when the condition says so. This is how computers repeat tasks without writing the same step many times.

[[img:🔄]]

# Key words
- **Loop**: steps that repeat.
- **Condition**: a yes/no test.
- **Counter**: a variable that counts the passes.
- **Terminate**: stop.

# Worked example
Start: n = 50, count = 0. Box: "n = n - 12, add 1 to count". Diamond: "Is n less than 0?" No goes back to the box. What is count at the end?
1. Pass 1: n = 38, count = 1. Not below 0.
2. Pass 2: n = 26, count = 2. Pass 3: n = 14, count = 3.
3. Pass 4: n = 2, count = 4. Pass 5: n = -10, count = 5.
4. Now n is below 0, so it stops: **count = 5**.

# Tip
Every loop needs something that changes, or it would never stop.`,

  "5|algorithms": r`# Big idea
**Linear search** checks items one at a time from the start until it finds the target or runs out. If the target is the 5th item, it takes 5 checks. If it is not there, every item is checked.

[[img:🔍]]

# Key words
- **Search**: look for a target value.
- **Target**: the value you are looking for.
- **Comparison**: one check of an item against the target.
- **Worst case**: the most checks it could take.

# Worked example
List: 8, 3, 12, 5, 9, 1. How many checks to find 9 with linear search?
1. Check 8: no (1). Check 3: no (2).
2. Check 12: no (3). Check 5: no (4).
3. Check 9: yes! That is check 5.
4. It takes **5 checks**.

# Tip
For a value that is not in a list of 6 items, linear search makes all 6 checks before giving up. It works even when the list is not sorted.`,

  "5|coding": r`# Big idea
In Python, **x = 5** stores 5 in x. A **repeat-while** loop keeps going as long as its condition is true and checks it **before** each pass. To find how many times a loop runs, trace it in a table.

[[img:🐍]]

# Key words
- **Assignment**: x = x + 3 works out the right side using the old x, then stores it.
- **While loop**: repeats while a condition is true.
- **Trace table**: a table of values after each step.
- **Iteration**: one pass through a loop.

# Worked example
How many times does this loop run?
> set x to 1
> repeat while x < 20
> set x to x × 3
1. Check 1 < 20: yes. Pass 1: x = 3.
2. Check 3 < 20: yes. Pass 2: x = 9.
3. Check 9 < 20: yes. Pass 3: x = 27.
4. Check 27 < 20: no, stop. It runs **3 times**.

# Tip
In Python, the line a = b copies b's value into a. Changing b later does not change a.`,

  "5|data": r`# Big idea
Computers turn everything into numbers. Text uses codes like **ASCII** (A = 65). Images store each pixel's colour in bits. Ciphers can be undone by **shifting back**. Error checks such as **Hamming distance** count how many bits differ.

[[img:🔤]]

# Key words
- **ASCII**: a code that gives each character a number.
- **Decrypt**: turn a secret message back into plain text.
- **Bits per pixel**: how many bits store one pixel's colour.
- **Hamming distance**: the number of positions where two codes differ.

# Worked example
Decrypt "KHOOR" made with a Caesar shift of 3.
1. To decrypt, shift each letter **back** 3.
2. K becomes H, H becomes E.
3. O becomes L, O becomes L.
4. R becomes O.
5. The message is **HELLO**.

# Tip
Image size in bits = width × height × bits per pixel. With OR in a database query, a record needs to match only one rule; with AND, it must match both.`,

  "5|systems": r`# Big idea
On the internet, messages are split into small **packets** that travel separately and are put back together in order. **Artificial intelligence** (AI) is software that learns patterns from data to make predictions. Many **pioneers** built the ideas behind today's computers.

[[img:📦]]

# Key words
- **Packet**: a small piece of a message, with an address and a number.
- **Artificial intelligence**: computers doing tasks that seem to need thinking.
- **Data**: examples the AI learns from.
- **Pioneer**: one of the first people to do something.

# Worked example
A 2,000-character message is sent in packets of 500 characters. How many packets?
1. Each packet carries 500 characters.
2. Divide: $2000 \div 500 = 4$.
3. Each packet is numbered 1 to 4 so the receiver can put them in order.
4. The message needs **4 packets**.

# Tip
If a size does not divide exactly, round **up**: the last packet carries the leftover characters.`,

  "5|citizenship": r`# Big idea
**Phishing** is a trick message that pretends to be from someone you trust so you will click a bad link or give away private information. Spot the warning signs before you click.

[[img:🎣]]

# Key words
- **Phishing**: a fake message trying to steal information.
- **Link**: text you click to go to a web page.
- **Urgent**: pushing you to act right now.
- **Sender**: who the message is from.

# Worked example
A message says: "Your game account will be DELETED today! Click here and type your password to save it." Is it phishing?
1. It is urgent and scary, a common trick.
2. It asks for your password. Real companies do not ask for that in a message.
3. The link may lead to a fake site.
4. Yes, it is **phishing**. Do not click; tell an adult.

# Tip
Check the sender's address carefully. Misspellings, odd links and "act now!" are big warning signs.`,

  "5|theory": r`# Big idea
**Boolean logic** works with true and false. **AND** is true only if both parts are true. **OR** is true if at least one part is true. **NOT** flips true and false. A **decision tree** asks yes/no questions to reach an answer.

[[img:🌳]]

# Key words
- **Boolean**: a value that is true or false.
- **AND**: both must be true.
- **OR**: at least one must be true.
- **NOT**: the opposite.
- **Decision tree**: a branching chart of questions.

# Worked example
Is this true or false? (5 > 3) AND NOT (2 > 4)
1. 5 > 3 is true.
2. 2 > 4 is false, so NOT (2 > 4) is true.
3. true AND true is true.
4. The answer is **true**.

# Tip
In a decision tree, start at the top question and follow one branch at a time until you reach a leaf: that is the answer.`,

  // ---------------------------------------------------------------- Grade 6
  "6|thinking": r`# Big idea
Any algorithm can be drawn as a **flowchart** using standard shapes. Ovals start and end, rectangles do actions, diamonds make decisions, and parallelograms show input and output. Tracing a flowchart is just like tracing code.

[[img:🗺️]]

# Key words
- **Process**: a rectangle that does a calculation.
- **Decision**: a diamond with yes and no arrows.
- **Input/output**: a parallelogram that reads or shows data.
- **Trace**: follow the arrows, updating variables.

# Worked example
Input n = 7. Decision: "Is n even?" Yes: n = n ÷ 2. No: n = 3n + 1. Then output n. What is output?
1. Input n = 7.
2. Is 7 even? No.
3. Follow the no arrow: $n = 3 \times 7 + 1 = 22$.
4. Output **22**.

# Tip
At each diamond, write down the answer you chose. It makes tracing long flowcharts much easier to check.`,

  "6|algorithms": r`# Big idea
**Binary search** finds a value in a **sorted** list by checking the middle and throwing away half each time. **Bubble sort** walks through a list, swapping neighbours that are in the wrong order; after one pass the biggest value ends at the end.

[[img:🔍]]

# Key words
- **Sorted**: in order, smallest to biggest.
- **Middle**: position (low + high) ÷ 2, rounded down.
- **Pass**: one trip along the list.
- **Swap**: exchange two neighbours.

# Worked example
Do one pass of bubble sort on 5, 1, 4, 2.
1. Compare 5 and 1: swap. List: 1, 5, 4, 2.
2. Compare 5 and 4: swap. List: 1, 4, 5, 2.
3. Compare 5 and 2: swap. List: 1, 4, 2, 5.
4. After one pass: **1, 4, 2, 5**. The 5 has bubbled to the end.

# Tip
Binary search halves the list each time, so 1,000 items need only about 10 comparisons.`,

  "6|coding": r`# Big idea
Python is a popular text language. **range(a, b)** counts from a up to but **not including** b. **if / elif / else** runs only the first true branch. Lists and strings start at **index 0**. Every value has a **type**: int, float, str or bool.

[[img:🐍]]

# Key words
- **int**: whole number, like 7.
- **float**: decimal number, like 2.5.
- **str**: text, like "cat".
- **bool**: True or False.
- **Index**: a position, starting at 0.

# Worked example
What does this print?
> total = 0
> for i in range(1, 5):
> total = total + i
> print(total)
1. range(1, 5) gives 1, 2, 3, 4 (not 5).
2. Add them: total goes 1, 3, 6, 10.
3. The print runs once, after the loop.
4. It prints **10**.

# Tip
Off-by-one errors are common. range(5) runs 5 times, with i = 0 to 4. In s = "robot", s[0] is "r" and s[1:3] is "ob".`,

  "6|data": r`# Big idea
With **n bits** you can make $2^n$ patterns. Storage is measured in **bytes** (8 bits), kilobytes, megabytes and gigabytes. Screen colours mix **red, green and blue**, each from 0 to 255. **Check digits** catch typing mistakes. Computers sort text by character codes.

[[img:🎨]]

# Key words
- **Byte**: 8 bits.
- **KB, MB, GB**: about a thousand, a million and a billion bytes.
- **RGB**: red, green, blue light values.
- **Check digit**: an extra digit calculated from the others.

# Worked example
How many different patterns can 5 bits make?
1. Each bit has 2 choices: 0 or 1.
2. Multiply the choices: $2 \times 2 \times 2 \times 2 \times 2$.
3. That is $2^5 = 32$.
4. 5 bits make **32 patterns** (the numbers 0 to 31).

# Tip
RGB (255, 0, 0) is pure red, (0, 0, 0) is black and (255, 255, 255) is white. In character codes, uppercase letters come before lowercase, so "Zoo" sorts before "apple".`,

  "6|citizenship": r`# Big idea
Each extra character makes a password much harder to guess: the number of possibilities **multiplies**. Online, we also give **credit** to creators, respect **licences**, and check that sources are **reliable**.

[[img:🔑]]

# Key words
- **Possible passwords**: choices per character, multiplied once per character.
- **Licence**: the rules for how you may use someone's work.
- **Credit**: naming who made something.
- **Reliable source**: information you can trust, from experts with evidence.

# Worked example
A PIN has 4 digits, each 0 to 9. How many PINs are possible?
1. Each position has 10 choices.
2. There are 4 positions.
3. Multiply: $10 \times 10 \times 10 \times 10 = 10^4$.
4. There are **10,000** possible PINs.

# Tip
Length beats complexity: 26 lowercase letters over 12 characters gives far more options than 62 mixed characters over 6. Check a fact on two or more trusted sources before you use it.`,

  "6|theory": r`# Big idea
**Machine learning** lets a computer learn patterns from **examples** instead of being given every rule. It is trained on labelled data, then makes predictions about new data. More and better examples usually give better predictions.

[[img:🤖]]

# Key words
- **Training data**: examples the computer learns from.
- **Label**: the right answer attached to an example.
- **Model**: what the computer has learned.
- **Prediction**: the model's guess for new data.

# Worked example
A model learns from photos labelled "cat" or "dog". It has only seen photos of white cats. What might go wrong?
1. The model learns patterns from its examples.
2. Every cat it saw was white.
3. It may think "white" means "cat".
4. It could get a **black cat wrong**: its training data was not varied enough.

# Tip
A model is only as good as its data. Ask: were the examples varied, fair and correctly labelled?`,

  // ---------------------------------------------------------------- Grade 7
  "7|thinking": r`# Big idea
Computer science has its own precise vocabulary. Knowing words like **algorithm**, **variable**, **iteration** and **abstraction** helps you read code, explain ideas and solve problems clearly.

[[img:📖]]

# Key words
- **Algorithm**: a finite, exact sequence of steps that solves a problem.
- **Iteration**: repeating steps, using a loop.
- **Selection**: choosing a path with if/else.
- **Abstraction**: hiding detail to focus on what matters.
- **Function**: a named, reusable block of code.

# Worked example
Which word fits: "A program checks whether a score is above 50 and prints Pass or Fail."
1. The program makes a choice between two paths.
2. Repeating would be iteration, but nothing repeats here.
3. Choosing between paths with if/else is called selection.
4. The word is **selection**.

# Tip
Sequence, selection and iteration are the three building blocks of every algorithm. Try to spot all three in any program you read.`,

  "7|algorithms": r`# Big idea
**Selection sort** finds the smallest remaining item and swaps it into place, one pass at a time. A **stack** is last in, first out: you **push** onto the top and **pop** from the top. **Binary search** checks the middle index, mid = (low + high) // 2.

[[img:📚]]

# Key words
- **Pass**: one round of the sort.
- **Stack**: a pile where the last item added is the first removed (LIFO).
- **Push / pop**: add to / remove from the top.
- **Index**: a position, starting at 0.

# Worked example
Start with an empty stack. push 4, push 7, pop, push 2, push 9, pop. What is on top now?
1. push 4: [4]. push 7: [4, 7].
2. pop removes 7: [4].
3. push 2: [4, 2]. push 9: [4, 2, 9].
4. pop removes 9: [4, 2].
5. The top is **2**.

# Tip
In binary search with low = 0 and high = 9, the first index checked is 9 // 2 = 4. If the target is bigger, set low = 5.`,

  "7|coding": r`# Big idea
A **function** packages code under a name; **return** sends a value back to the caller. A **while** loop repeats while its condition is true, and choosing < or <= changes how many times it runs. Python strings and lists have handy tools: indexing, slicing, len() and list methods.

[[img:🐍]]

# Key words
- **Parameter**: a variable that receives a value passed in.
- **return**: sends a result back from a function.
- **Slice**: s[a:b] takes from index a up to, not including, b.
- **Method**: a function attached to a value, like nums.append(5).

# Worked example
What does this print?
> def f(x):
> return 2 × x + 1
> print(f(f(3)))
1. Work from the inside: f(3) = 2 × 3 + 1 = 7.
2. Now f(7) = 2 × 7 + 1 = 15.
3. print shows that value.
4. It prints **15**.

# Tip
s[::-1] reverses a string, and "ab" times 3 gives "ababab". With while i < 5 starting at 0, the loop runs 5 times; with i <= 5 it runs 6.`,

  "7|data": r`# Big idea
**Hexadecimal** (base 16) uses digits 0-9 and A-F, and each hex digit stands for exactly 4 bits. **SQL** asks questions of a database. **Bitwise** operators combine binary numbers bit by bit. **Weighted check digits** multiply digits by weights to catch more errors.

[[img:🔣]]

# Key words
- **Hexadecimal**: base 16; A = 10, B = 11, ... F = 15.
- **SQL**: a language for querying databases.
- **WHERE**: keeps only rows that match a condition.
- **XOR**: 1 when the two bits are different.

# Worked example
Convert hex **2F** to decimal.
1. The places are worth 16 and 1.
2. The 2 is in the 16s place: $2 \times 16 = 32$.
3. F means 15 in the 1s place: 15.
4. Add: $32 + 15 = 47$.

# Tip
For bitwise AND, OR and XOR, line the numbers up and work one column at a time. An image file size in bits is width × height × bits per pixel; divide by 8 for bytes.`,

  "7|systems": r`# Big idea
The **operating system** (OS) is the main software that runs a computer. It manages memory, files, devices and running programs, and it gives you a user interface. Apps ask the OS for what they need instead of controlling the hardware directly.

[[img:🖥️]]

# Key words
- **Operating system**: software that manages the computer's hardware and programs.
- **Process**: a program that is running.
- **Memory management**: giving each process its own part of RAM.
- **File system**: how files and folders are organised on storage.

# Worked example
You run a music app and a browser at the same time with one CPU core. How can both seem to run at once?
1. The CPU core can do only one thing at a time.
2. The OS gives each process a tiny slice of time.
3. It switches between them many times a second.
4. They **share the CPU in turns**, so both seem to run together.

# Tip
When you save a file, the app asks the OS, and the OS decides where on the drive the data goes.`,

  "7|citizenship": r`# Big idea
**Malware** is harmful software, such as viruses, worms and ransomware. A **firewall** blocks unwanted network traffic. **Two-factor authentication** (2FA) asks for a second proof, like a code from your phone, so a stolen password alone is not enough.

[[img:🛡️]]

# Key words
- **Malware**: software designed to cause harm.
- **Ransomware**: malware that locks files and demands payment.
- **Firewall**: a filter that allows or blocks network traffic.
- **2FA**: two different proofs of identity.

# Worked example
An attacker learns your password. Your account uses 2FA with codes from your phone app. Can they log in?
1. Factor one: the password. The attacker has it.
2. Factor two: a code from your phone, which only you have.
3. Without the code, the login fails.
4. **No**: 2FA stops them.

# Tip
Keep your software updated: updates fix security holes that malware uses. Only install apps from trusted sources.`,

  "7|theory": r`# Big idea
A **truth table** lists every combination of inputs and the output of a logic expression. A **nearest-neighbour classifier** labels a new point with the label of the closest known example.

[[img:📋]]

# Key words
- **Truth table**: all input combinations and their outputs.
- **AND, OR, NOT**: the basic logic operations.
- **Classifier**: a model that sorts data into groups.
- **Distance**: how far apart two points are.

# Worked example
Complete the truth table for A OR (NOT B), for A = 0, B = 1.
1. NOT B: B is 1, so NOT B is 0.
2. A OR 0: A is 0, so 0 OR 0.
3. OR needs at least one 1. There is none.
4. The output is **0**.

# Tip
With 2 inputs a truth table has 4 rows; with 3 inputs it has 8. Each new input doubles the rows. For nearest neighbour, compute the distance to every known point and pick the smallest.`,

  // ---------------------------------------------------------------- Grade 8
  "8|thinking": r`# Big idea
Precise words help you describe how programs and computers work. Terms like **debugging**, **decomposition**, **compiler** and **protocol** have exact meanings in computer science.

[[img:📖]]

# Key words
- **Compiler**: translates a whole program into machine code before it runs.
- **Interpreter**: runs a program line by line.
- **Protocol**: an agreed set of rules for communication.
- **Debugging**: finding and fixing errors.
- **Syntax error**: code that breaks the language's grammar rules.

# Worked example
A program runs but gives the wrong answer. What kind of error is it?
1. A syntax error stops the program from running at all. This one runs.
2. A runtime error crashes it partway. This one does not crash.
3. Running fine but giving a wrong result is a mistake in the logic.
4. It is a **logic error**.

# Tip
Make your own flashcards: term on one side, a one-line meaning plus an example on the other.`,

  "8|algorithms": r`# Big idea
**Insertion sort** takes each item and slides it into place among the items already sorted. **Euclid's algorithm** finds the GCD by replacing (a, b) with (b, a mod b) until b is 0. A **stack** checks brackets match. **Merging** combines two sorted lists by repeatedly taking the smaller front item.

[[img:⚙️]]

# Key words
- **GCD**: the greatest common divisor.
- **mod**: the remainder after division.
- **Merge**: join two sorted lists into one sorted list.
- **Stack**: last in, first out.

# Worked example
Find GCD(48, 18) with Euclid's algorithm.
1. 48 mod 18 = 12. The pair becomes (18, 12).
2. 18 mod 12 = 6. The pair becomes (12, 6).
3. 12 mod 6 = 0. The pair becomes (6, 0).
4. b is 0, so the GCD is **6**.

# Tip
For brackets, push every opener. Each closer must match the opener on top of the stack, and the stack must be empty at the end.`,

  "8|coding": r`# Big idea
In JavaScript, a **for loop** has three parts: start, condition and update, as in for (let i = 0; i < 5; i++). **Nested loops** run the inner loop fully for every pass of the outer loop. **console.log** prints a line each time it runs.

[[img:📜]]

# Key words
- **let**: declares a variable.
- **i++**: adds 1 to i.
- **Condition**: the loop runs while it is true.
- **Nested loop**: a loop inside another loop.

# Worked example
List every output.
> for (let i = 1; i <= 3; i++) {
> console.log(i × 10);
> }
1. i = 1: is 1 <= 3? Yes. Print 10.
2. i = 2: print 20.
3. i = 3: print 30.
4. i = 4: the condition is false, so stop. Outputs: **10, 20, 30**.

# Tip
If the outer loop runs a times and the inner loop runs b times, the inner body runs $a \times b$ times in total.`,

  "8|data": r`# Big idea
Data has many forms. **Hex colour codes** like #FF8000 give red, green and blue as two hex digits each. **RLE** helps only when data has long runs. **SQL** can filter with AND/OR and sort with ORDER BY. **Sound** is stored as samples. A **bit shift** left doubles a number; a shift right halves it.

[[img:🎵]]

# Key words
- **Sample rate**: samples per second, in hertz.
- **Bit depth**: bits per sample.
- **ORDER BY / LIMIT**: sort rows, then keep only the first few.
- **Shift left**: move every bit one place left, multiplying by 2.

# Worked example
How many bits does 10 seconds of mono sound need at 8,000 samples per second and 16-bit depth?
1. Samples = 8,000 × 10 = 80,000.
2. Each sample uses 16 bits.
3. Bits = 80,000 × 16 = 1,280,000.
4. That is **1,280,000 bits** (160,000 bytes).

# Tip
To crack a Caesar cipher, try all 25 shifts, or look for the most common letter: in English it is usually E.`,

  "8|systems": r`# Big idea
Every device on the internet has an **IP address**. IPv4 addresses are four numbers from 0 to 255. **DNS** turns names into IP addresses, **TCP** delivers data reliably, and **HTTPS** encrypts web traffic. All of it is built from billions of tiny **transistors**.

[[img:🌐]]

# Key words
- **IP address**: a device's address on a network, like 192.168.1.20.
- **DNS**: the internet's phone book, from names to IP addresses.
- **TCP**: makes sure packets arrive complete and in order.
- **HTTPS**: secure, encrypted web browsing.
- **Transistor**: a tiny electronic switch.

# Worked example
Is 192.168.300.4 a valid IPv4 address?
1. A valid IPv4 address has 4 parts.
2. Each part must be from 0 to 255.
3. Check: 192 OK, 168 OK, 300 is too big.
4. It is **not valid**.

# Tip
Each part is one byte (8 bits), which is why the largest value is 255.`,

  "8|theory": r`# Big idea
**Logic gates** are tiny circuits that do AND, OR and NOT on bits; joined together they can do any calculation. In machine learning, **accuracy** is the share of predictions that are right. Models learn from **training data** and are checked on separate **test data**. **Bias** in data leads to unfair results.

[[img:🔌]]

# Key words
- **Logic gate**: a circuit that outputs 0 or 1 from its inputs.
- **Accuracy**: correct predictions ÷ all predictions.
- **Test data**: examples kept back to check the model.
- **Bias**: a skew that makes a model unfair or wrong for some groups.

# Worked example
A model makes 200 predictions and 170 are right. What is its accuracy?
1. Accuracy = correct ÷ total.
2. $170 \div 200 = 0.85$.
3. As a percentage: $0.85 \times 100 = 85$.
4. Accuracy is **85%**.

# Tip
Never test on the training data: a model can memorise its examples and look better than it really is.`,

  // ---------------------------------------------------------------- Grade 9
  "9|thinking": r`# Big idea
High school computer science uses formal terms. Knowing **recursion**, **complexity**, **data structure** and **encryption** lets you discuss solutions precisely and read technical writing.

[[img:📖]]

# Key words
- **Recursion**: a function that calls itself on a smaller problem.
- **Base case**: the stopping point of a recursion.
- **Data structure**: a way of organising data, like a list, stack or queue.
- **Time complexity**: how running time grows with input size.
- **Encryption**: scrambling data so only the right key can read it.

# Worked example
Which data structure fits "a printer handles jobs in the order they arrive"?
1. First job in should be the first job out.
2. A stack is last in, first out. Wrong order.
3. A queue is first in, first out.
4. The answer is a **queue**.

# Tip
For each new term, learn one real example. "Stack: the undo button" is easier to remember than a definition alone.`,

  "9|algorithms": r`# Big idea
**Big-O** describes how an algorithm's work grows as the input size n grows. One loop over n items is $O(n)$; a loop inside a loop is $O(n^2)$; halving each time is $O(\log n)$. **Queues** are first in, first out, and **linked lists** chain nodes together with pointers.

[[img:📈]]

# Key words
- **Big-O**: the growth rate of the work, ignoring constants.
- **Worst case**: the input that makes the algorithm work hardest.
- **Queue**: enqueue at the back, dequeue from the front.
- **Linked list**: nodes that each store a value and the next node's address.

# Worked example
An $O(n^2)$ algorithm takes 4 seconds for 1,000 items. About how long for 3,000?
1. The input grows by a factor of 3.
2. For $O(n^2)$, time grows by the square of that factor.
3. $3^2 = 9$, so the time is multiplied by 9.
4. $4 \times 9 =$ about **36 seconds**.

# Tip
Worst-case linear search on n items: n checks. Worst-case binary search: about $\log_2 n$ checks, so 1,024 items need about 10 (11 at most).`,

  "9|coding": r`# Big idea
A **recursive** function calls itself on a smaller input until it reaches a **base case**. To trace it, write each call on its own line, then work back up as each call returns. **Debugging** means reading code carefully to find where it goes wrong.

[[img:🪆]]

# Key words
- **Recursive call**: the function calling itself.
- **Base case**: the input where it stops and returns directly.
- **Call stack**: the list of calls waiting to finish.
- **Bug**: an error in code, such as an off-by-one mistake.

# Worked example
> def fact(n):
> if n <= 1: return 1
> return n × fact(n - 1)
What is fact(4)?
1. fact(4) = 4 × fact(3).
2. fact(3) = 3 × fact(2), and fact(2) = 2 × fact(1).
3. fact(1) hits the base case and returns 1.
4. Work back up: 2 × 1 = 2, 3 × 2 = 6, 4 × 6 = **24**.

# Tip
When hunting a bug, check the edges: loop bounds, the first and last items, and empty inputs.`,

  "9|data": r`# Big idea
Binary converts easily to other bases: group 4 bits for **hex** and 3 bits for **octal**. **Binary addition** carries a 1 when a column sums to 2. **Bit masks** use AND, OR, XOR and NOT to read or change chosen bits. **SQL aggregates** summarise columns, and the **Vigenère cipher** shifts letters by a repeating keyword.

[[img:🔢]]

# Key words
- **Octal**: base 8.
- **Carry**: 1 + 1 = 10 in binary, so write 0 and carry 1.
- **Mask**: a bit pattern used to pick out bits.
- **Aggregate**: SUM, MAX, MIN, AVG, COUNT.

# Worked example
Convert binary **10111010** to hex.
1. Split into groups of 4 from the right: 1011 and 1010.
2. 1011 = 8 + 2 + 1 = 11, which is B.
3. 1010 = 8 + 2 = 10, which is A.
4. The hex value is **BA**.

# Tip
AND with a mask keeps the bits where the mask has 1s; OR sets them to 1; XOR flips them. In Vigenère, key letter A shifts by 0, B by 1, and so on.`,

  "9|citizenship": r`# Big idea
**Encryption** scrambles data so only someone with the key can read it. **Hashing** turns data into a fixed-size fingerprint that cannot be reversed, so sites store password hashes, not passwords. **Digital signatures** prove who sent a message. Password strength is measured in **bits of entropy**.

[[img:🔐]]

# Key words
- **Encryption**: reversible scrambling with a key.
- **Hash**: a one-way fingerprint of data.
- **Digital signature**: proof of who signed and that nothing changed.
- **Entropy**: $\log_2$ of the number of possible passwords.

# Worked example
A password is 8 characters, each chosen at random from 64 symbols. How many bits of entropy?
1. Each character gives $\log_2 64 = 6$ bits.
2. There are 8 characters.
3. $8 \times 6 = 48$.
4. The entropy is **48 bits**.

# Tip
Each extra bit doubles the guesses an attacker needs. Common attacks include phishing, brute force and malware; defences include long passphrases, 2FA and updates.`,

  // ---------------------------------------------------------------- Grade 10
  "10|thinking": r`# Big idea
Advanced topics need advanced vocabulary. Terms such as **graph**, **traversal**, **divide and conquer** and **protocol stack** describe big ideas in a few words.

[[img:📖]]

# Key words
- **Graph**: nodes (vertices) joined by edges.
- **Traversal**: visiting every node in a structure in a set order.
- **Divide and conquer**: split a problem, solve the parts, combine the results.
- **Pointer**: a value that stores the address of another value.
- **Heuristic**: a rule of thumb that is usually good, but not guaranteed best.

# Worked example
Merge sort splits a list in half, sorts each half, then merges them. Which strategy is this?
1. It breaks the problem into smaller pieces of the same kind.
2. It solves each piece (recursively).
3. It combines the solved pieces into one answer.
4. That is **divide and conquer**.

# Tip
Connect each term to an algorithm you know: traversal to BFS and DFS, divide and conquer to merge sort and quicksort.`,

  "10|algorithms": r`# Big idea
**BFS** explores a graph level by level using a queue; **DFS** goes as deep as possible first using a stack or recursion. Trees can be traversed **pre-order**, **in-order** or **post-order**. **Quicksort** partitions around a pivot, **merge sort** merges sorted halves, and linked lists insert or delete by changing pointers.

[[img:🌳]]

# Key words
- **BFS**: breadth-first search, nearest nodes first.
- **DFS**: depth-first search, one branch to the end first.
- **Pivot**: the value quicksort partitions around.
- **In-order**: left subtree, node, right subtree.

# Worked example
Tree: root A with children B (left) and C (right); B has children D and E. Give the pre-order traversal.
1. Pre-order means node, then left, then right.
2. Visit A. Go left to B and visit it.
3. From B, visit D, then E.
4. Back to A's right: visit C.
5. Pre-order: **A, B, D, E, C**.

# Tip
For BFS and DFS, follow the tie-break rule given (often alphabetical) and never revisit a node already seen.`,

  "10|coding": r`# Big idea
JavaScript **functions** take parameters and **return** values. A recursive function can call itself more than once, so the number of calls can grow fast. Count calls by drawing a **call tree**.

[[img:🌲]]

# Key words
- **function**: declares a reusable block, like function add(a, b) { return a + b; }.
- **Argument**: the actual value passed in.
- **Call tree**: a diagram with one node per function call.
- **Base case**: where recursion stops.

# Worked example
> function f(n) {
> if (n <= 1) return 1;
> return f(n - 1) + f(n - 2);
> }
How many calls does f(3) make, counting f(3) itself?
1. f(3) calls f(2) and f(1).
2. f(2) calls f(1) and f(0).
3. f(1), f(1) and f(0) are base cases with no more calls.
4. Count: f(3), f(2), f(1), f(1), f(0) = **5 calls**.

# Tip
Two recursive calls per step makes the call count grow roughly exponentially. Storing answers you have already found (memoisation) fixes this.`,

  "10|data": r`# Big idea
**XOR encryption** combines each bit of a message with a key bit; XOR with the same key again restores the message. **GROUP BY** gathers rows into groups for aggregates, and **HAVING** filters those groups. Any base works like decimal: each place is a power of the base.

[[img:🔢]]

# Key words
- **XOR**: 1 if the bits differ, 0 if they match.
- **GROUP BY**: one result row per group.
- **HAVING**: a condition on groups, used after GROUP BY.
- **Base**: how many digits a number system uses.

# Worked example
Convert 212 in base 3 to decimal.
1. Place values in base 3: 9, 3, 1.
2. $2 \times 9 = 18$.
3. $1 \times 3 = 3$ and $2 \times 1 = 2$.
4. Add: $18 + 3 + 2 = 23$.

# Tip
WHERE filters rows before grouping; HAVING filters groups after. To convert decimal into a base, divide repeatedly and read the remainders from bottom to top.`,

  "10|systems": r`# Big idea
Download time = file size ÷ speed, but watch the units: speeds are in **megabits** per second, sizes in **megabytes**, and 1 byte = 8 bits. Inside the **CPU**, the control unit, ALU and registers run the **fetch-decode-execute** cycle.

[[img:⚡]]

# Key words
- **Mbps**: megabits per second.
- **ALU**: the arithmetic logic unit, which does calculations.
- **Register**: a tiny, very fast store inside the CPU.
- **Fetch-decode-execute**: get an instruction, work out what it means, do it.

# Worked example
How long does a 50 MB file take on a 20 Mbps connection?
1. Convert size to megabits: $50 \times 8 = 400$ megabits.
2. Divide by speed: $400 \div 20 = 20$.
3. The units are seconds.
4. It takes **20 seconds**.

# Tip
The program counter holds the address of the next instruction, so after each fetch it moves on to the next one.`,

  "10|citizenship": r`# Big idea
AI systems raise ethical questions. **Bias** in training data can lead to unfair decisions. AI can threaten **privacy** by collecting and combining personal data. **Deepfakes** are realistic fake images, audio or video made with AI.

[[img:⚖️]]

# Key words
- **Algorithmic bias**: unfair results caused by skewed data or design.
- **Privacy**: control over your personal information.
- **Deepfake**: AI-generated media that imitates a real person.
- **Transparency**: being open about how a system makes decisions.

# Worked example
A hiring model was trained on past hires, who were mostly from one group. What might happen?
1. The model learns patterns from past decisions.
2. Those decisions favoured one group.
3. It may score applicants from other groups lower, even if they are qualified.
4. The result is **biased, unfair hiring**: the data needs fixing and the model needs testing for fairness.

# Tip
Before trusting shocking media, check its source and look for confirmation from reliable outlets.`,

  "10|theory": r`# Big idea
A circuit's **truth table** is found by working through its gates for every input combination. **Machine learning** models learn by adjusting parameters to reduce error on training data, then are judged on unseen test data.

[[img:🔌]]

# Key words
- **NAND**: NOT of AND; 0 only when both inputs are 1.
- **XOR**: 1 when the inputs differ.
- **Overfitting**: learning the training data too closely, so new data goes wrong.
- **Feature**: an input measurement the model uses.

# Worked example
Circuit: X = (A AND B) OR (NOT C). Find X when A = 1, B = 0, C = 0.
1. A AND B = 1 AND 0 = 0.
2. NOT C = NOT 0 = 1.
3. 0 OR 1 = 1.
4. X = **1**.

# Tip
With n inputs, the table has $2^n$ rows. List the inputs in binary counting order (000, 001, 010, ...) so no row is missed.`,

  // ---------------------------------------------------------------- Grade 11
  "11|thinking": r`# Big idea
Upper-level computer science combines maths, hardware and software. Precise terms such as **two's complement**, **subnet**, **hash function** and **Boolean algebra** make complex ideas exact.

[[img:📖]]

# Key words
- **Two's complement**: the usual way to store negative integers.
- **Subnet**: a smaller network inside a larger one.
- **Hash function**: maps data to a fixed-size value or table index.
- **Boolean algebra**: rules for simplifying logic expressions.
- **Open source**: software whose source code anyone may read and share.

# Worked example
Which term matches "a function that turns a key into a position in a table"?
1. The output is a position in a table, so it is not encryption.
2. It is not reversible in general and needs no key.
3. It maps keys to table indexes for fast lookup.
4. It is a **hash function**.

# Tip
Group terms by topic (data, networks, logic, ethics). Seeing how they connect helps you remember them.`,

  "11|algorithms": r`# Big idea
A **hash table** stores keys at positions given by a hash function; with **linear probing**, a collision moves on to the next free slot. In a **binary search tree** (BST), left subtrees hold smaller keys and right subtrees hold larger ones, so search follows one path down.

[[img:🌳]]

# Key words
- **Collision**: two keys hash to the same slot.
- **Linear probing**: try the next slot, wrapping around at the end.
- **BST**: a binary tree with left < node < right.
- **In-order successor**: the next larger key.

# Worked example
Table size 7, hash h(k) = k mod 7. Insert 10, then 17. Where does 17 go?
1. 10 mod 7 = 3, so 10 goes in slot 3.
2. 17 mod 7 = 3: a collision with 10.
3. Linear probing tries slot 4, which is empty.
4. 17 goes in **slot 4**.

# Tip
To delete a BST node with two children, replace it with its in-order successor: the smallest key in its right subtree.`,

  "11|coding": r`# Big idea
Finding bugs in JavaScript means reading code carefully and testing edge cases. Common bugs include **off-by-one** loop bounds, using = instead of ===, forgetting to return, and starting an accumulator at the wrong value.

[[img:🐞]]

# Key words
- **Off-by-one error**: a loop that runs once too many or too few times.
- **===**: strict equality, comparing value and type.
- **Edge case**: an unusual input, like an empty array.
- **Accumulator**: a variable that builds up a result.

# Worked example
This should add up every item in arr, but it skips one. Where is the bug?
> let sum = 0;
> for (let i = 1; i < arr.length; i++) {
> sum += arr[i];
> }
1. Arrays in JavaScript start at index 0.
2. The loop starts at i = 1.
3. So arr[0] is never added.
4. The bug is **let i = 1**; it should be let i = 0.

# Tip
Test with a tiny input, such as [5], where you know the answer. Many bugs show up straight away.`,

  "11|data": r`# Big idea
**Two's complement** stores negative numbers: in 8 bits the leftmost bit is worth $-128$. To negate a number, **flip all the bits and add 1**. **UTF-8** stores Unicode characters in 1 to 4 bytes. **Vigenère** decryption shifts each letter back by its key letter.

[[img:➖]]

# Key words
- **Sign bit**: the leftmost bit; 1 means negative.
- **Two's complement**: flip the bits, then add 1.
- **Unicode**: a number (code point) for every character.
- **UTF-8**: a variable-length encoding of Unicode.

# Worked example
What decimal value is the 8-bit two's complement number **11111010**?
1. The leftmost bit is worth $-128$.
2. The other 1 bits are worth 64, 32, 16, 8 and 2, which add to 122.
3. Add them: $-128 + 122 = -6$.
4. The value is **−6**.

# Tip
Check with the flip-and-add-1 rule: 11111010 flips to 00000101, plus 1 is 00000110 = 6, so the original was $-6$. ASCII characters use just 1 byte in UTF-8.`,

  "11|systems": r`# Big idea
An IPv4 network such as 192.168.1.0/24 uses the first 24 bits for the network and the rest for **hosts**. The **network** and **broadcast** addresses are reserved. CPU time = instructions × CPI ÷ clock rate. Network **protocols** are arranged in layers and use **ports**.

[[img:🖧]]

# Key words
- **Prefix length**: the /n part, the number of network bits.
- **Broadcast address**: all host bits set to 1.
- **CPI**: average clock cycles per instruction.
- **Port**: a number that identifies a service, like 443 for HTTPS.

# Worked example
How many usable host addresses are in a /26 network?
1. Host bits = $32 - 26 = 6$.
2. Addresses = $2^6 = 64$.
3. Subtract the network and broadcast addresses: $64 - 2$.
4. There are **62** usable hosts.

# Tip
A 2 GHz CPU runs 2 billion cycles each second. A program of $4 \times 10^9$ instructions at CPI 1.5 takes $6 \times 10^9$ cycles, which is 3 seconds.`,

  "11|citizenship": r`# Big idea
**Copyright** protects creative work automatically. **Open-source** licences let others use, change and share code under stated conditions. Short PINs are quick to **brute force**. Collecting data fairly needs **informed consent**, and algorithms should be tested for **fairness**.

[[img:⚖️]]

# Key words
- **Copyright**: the creator's legal right to control copies.
- **Open source**: code published with a licence allowing reuse.
- **Brute force**: trying every possible combination.
- **Consent**: clear permission given knowingly.

# Worked example
A 6-digit PIN is attacked at 1,000 guesses per second. What is the longest it could take?
1. Possible PINs: $10^6$, which is 1,000,000.
2. Worst case: the PIN is the last one tried.
3. Time = 1,000,000 ÷ 1,000 = 1,000 seconds.
4. At most **1,000 seconds**, about 17 minutes.

# Tip
Limiting wrong attempts (lockouts) defeats brute force far better than making PINs slightly longer.`,

  "11|theory": r`# Big idea
**Boolean laws** let you simplify logic expressions, like algebra. Two expressions are **equivalent** if they give the same output for every input. A **perceptron** is a simple artificial neuron: it adds weighted inputs plus a bias and fires if the total passes a threshold.

[[img:🧠]]

# Key words
- **De Morgan's laws**: NOT (A AND B) = NOT A OR NOT B, and NOT (A OR B) = NOT A AND NOT B.
- **Absorption**: A OR (A AND B) = A.
- **Weight**: how strongly an input counts.
- **Bias**: a constant added before the threshold.

# Worked example
Simplify A AND (A OR B).
1. If A is 0, the whole AND is 0.
2. If A is 1, then A OR B is 1, so the result is 1 AND 1 = 1.
3. The result always equals A.
4. A AND (A OR B) = **A** (the absorption law).

# Tip
To test if two expressions are equivalent, build both truth tables. One row that differs proves they are not.`,

  // ---------------------------------------------------------------- Grade 12
  "12|thinking": r`# Big idea
Senior computer science links theory to practice. Words like **automaton**, **graph algorithm**, **transaction** and **scheduling** name ideas that power real systems, from search engines to banks.

[[img:📖]]

# Key words
- **Finite automaton**: a machine with states that reads input one symbol at a time.
- **Weighted graph**: a graph whose edges have costs.
- **Transaction**: a group of database steps that all happen or none do.
- **Heap**: a tree where each parent is no larger than its children (min-heap).
- **Regular expression**: a pattern that describes a set of strings.

# Worked example
A bank moves money between two accounts. The system crashes after taking it out but before putting it in. Which idea prevents lost money?
1. The two steps must succeed or fail together.
2. A group of steps treated as one unit is a transaction.
3. If it cannot finish, it is rolled back.
4. The idea is an **atomic transaction**.

# Tip
When you meet a term, ask: what problem does this idea solve? That makes definitions stick.`,

  "12|algorithms": r`# Big idea
**Dijkstra's algorithm** finds shortest weighted routes by always finalising the closest unvisited node. **BFS** finds the fewest hops. A **min-heap** keeps the smallest item at the root. **Minimum spanning trees** connect all nodes at least total cost. **Topological order** lists tasks so each comes after its prerequisites. **Chaining** stores colliding hash keys in a list.

[[img:🗺️]]

# Key words
- **Shortest path**: the route with the lowest total weight.
- **Sift up / sift down**: restoring heap order after insert or remove.
- **Spanning tree**: edges that connect every node with no cycles.
- **Topological sort**: an order that respects every arrow in a DAG.

# Worked example
Edges: A-B 4, A-C 1, C-B 2, B-D 5, C-D 8. What is the shortest distance from A to D?
1. Start at A: C is 1, B is 4.
2. Finalise C (1). Via C, B is 1 + 2 = 3, better than 4. D is 1 + 8 = 9.
3. Finalise B (3). Via B, D is 3 + 5 = 8, better than 9.
4. Finalise D: the shortest distance is **8** (A, C, B, D).

# Tip
For a minimum spanning tree with Kruskal's method, add the cheapest edges first, skipping any edge that would make a cycle.`,

  "12|coding": r`# Big idea
Classic **list algorithms** in Python include finding a maximum, counting matches, reversing, filtering and running totals. Each is a loop with a variable that remembers what you have seen so far.

[[img:🐍]]

# Key words
- **Accumulator**: builds a result, like a total or a count.
- **Filter**: keep only the items that pass a test.
- **Running maximum**: the biggest value seen so far.
- **In place**: changing the list itself instead of making a new one.

# Worked example
What does this print?
> nums = [4, 9, 2, 9, 5]
> best = nums[0]
> for x in nums:
> if x > best: best = x
> print(best)
1. best starts as 4.
2. x = 9: 9 > 4, so best = 9.
3. x = 2, 9, 5: none is greater than 9, so best stays 9.
4. It prints **9**.

# Tip
Trace with a table: one row per pass, one column per variable. Watch for strict > versus >=, which can change which item is chosen.`,

  "12|data": r`# Big idea
Fixed-size numbers can **overflow**: in 8-bit two's complement the range is $-128$ to 127. **Huffman coding** compresses data by giving shorter codes to common symbols. Relational databases use **keys** to link tables, **joins** to combine them, and **transactions** to keep data consistent.

[[img:🗜️]]

# Key words
- **Overflow**: a result too large or small to fit in the bits available.
- **Prefix-free code**: no code is the start of another.
- **Primary key**: a column that uniquely identifies each row.
- **Foreign key**: a column that refers to a key in another table.

# Worked example
In 8-bit two's complement, what is 100 + 50?
1. The true sum is 150.
2. The largest value that fits is 127, so this overflows.
3. Wrap around: $150 - 256 = -106$.
4. The 8-bit result is **−106**.

# Tip
Overflow can happen when adding two numbers with the same sign; adding a positive and a negative never overflows. In Huffman coding, merge the two smallest frequencies repeatedly to build the tree.`,

  "12|systems": r`# Big idea
**Software engineering** practices such as version control, testing, code review and iterative development help teams build reliable software. **CPU scheduling** decides which process runs next: **FCFS** runs them in arrival order; **SJF** picks the shortest job first, which lowers the average waiting time.

[[img:🛠️]]

# Key words
- **Version control**: tracks every change to the code.
- **Unit test**: checks one small piece of code.
- **Waiting time**: time spent ready but not running.
- **Burst time**: how long a process needs the CPU.

# Worked example
Jobs arrive together with bursts P1 = 6, P2 = 2, P3 = 4. Find the average waiting time with SJF.
1. Order by burst: P2 (2), P3 (4), P1 (6).
2. Waits: P2 = 0, P3 = 2, P1 = 2 + 4 = 6.
3. Total waiting = 0 + 2 + 6 = 8.
4. Average = $8 \div 3 \approx$ **2.67**.

# Tip
With FCFS in the order P1, P2, P3, the waits are 0, 6 and 8, an average of about 4.67. Short jobs stuck behind long ones is called the convoy effect.`,

  "12|citizenship": r`# Big idea
**RSA** is public-key encryption built on **modular arithmetic**. Anyone can encrypt with the public key (e, n); only the holder of the private key d can decrypt. Its security rests on how hard it is to factor a huge n back into its two primes.

[[img:🔐]]

# Key words
- **mod**: the remainder after division; 17 mod 5 = 2.
- **Public key**: shared openly, used to encrypt.
- **Private key**: kept secret, used to decrypt.
- **Modular inverse**: the number d where e × d mod φ = 1.

# Worked example
Toy RSA: p = 3, q = 11, so n = 33 and φ = (3 − 1) × (11 − 1) = 20. With e = 3, encrypt m = 4.
1. Compute $4^3 = 64$.
2. 64 mod 33 = 31.
3. The ciphertext is c = **31**.
4. Check: d = 7, since 3 × 7 = 21 and 21 mod 20 = 1. Decrypting gives 31 to the power 7, mod 33 = 4. It works!

# Tip
Reduce mod n after every multiplication so numbers stay small. Real RSA uses primes hundreds of digits long.`,

  "12|theory": r`# Big idea
A **finite automaton** reads a string one symbol at a time, moving between states, and **accepts** if it ends in an accepting state. **Regular expressions** describe the same kinds of patterns. In machine learning, **precision** and **recall** measure a classifier, and **k-means** groups unlabelled data around k centres.

[[img:⚙️]]

# Key words
- **Accepting state**: a state where ending means "accept".
- **Precision**: true positives ÷ everything predicted positive.
- **Recall**: true positives ÷ everything actually positive.
- **Centroid**: the mean point of a cluster.

# Worked example
A spam filter flags 50 emails; 40 really are spam. There were 80 spam emails in total. Find precision and recall.
1. True positives = 40.
2. Precision = $40 \div 50 = 0.8$.
3. Recall = $40 \div 80 = 0.5$.
4. Precision is **80%**, recall is **50%**.

# Tip
For an automaton, track the current state symbol by symbol; only the state after the last symbol decides accept or reject.`,

  // ---------------------------------------------------------------- College
  "college|thinking": r`# Big idea
University computer science uses formal language to make claims you can prove. Words like **asymptotic**, **decidable**, **deadlock** and **amortised** have precise technical meanings.

[[img:🎓]]

# Key words
- **Asymptotic**: describing behaviour as input size grows without bound.
- **Decidable**: some algorithm always halts with the right yes/no answer.
- **NP**: problems whose solutions can be checked in polynomial time.
- **Deadlock**: processes each waiting for a resource another holds.
- **Amortised cost**: average cost per operation over a long sequence.

# Worked example
Appending to a dynamic array is usually instant, but sometimes copies everything to a bigger array. Which term describes its average cost?
1. Most appends cost $O(1)$.
2. An occasional resize costs $O(n)$.
3. Doubling the size each time spreads that cost over many appends.
4. It is $O(1)$ **amortised** per append.

# Tip
When a definition has a formula, learn the formula and one small example side by side.`,

  "college|algorithms": r`# Big idea
**Asymptotic complexity** compares algorithms by growth rate: big-O is an upper bound, big-Omega (Ω) a lower bound, and big-Theta (Θ) a tight bound. **Hashing** gives expected $O(1)$ lookup, but collisions must be handled by chaining or open addressing, and the **load factor** affects speed.

[[img:📈]]

# Key words
- **Load factor**: $\alpha = n \div m$, keys per table slot.
- **Open addressing**: collisions probe for another slot.
- **Dominant term**: the fastest-growing part of a cost formula.
- **Master theorem**: solves recurrences like $T(n) = aT(n/b) + f(n)$.

# Worked example
What is the tight bound of $T(n) = 3n^2 + 20n \log n + 500$?
1. Compare the terms as n grows: $n^2$ grows faster than $n \log n$ and the constant.
2. Keep the dominant term: $3n^2$.
3. Drop the constant factor 3.
4. T(n) is **Θ(n²)**.

# Tip
Merge sort's recurrence $T(n) = 2T(n/2) + n$ gives Θ(n log n). Hash tables stay fast if you resize when $\alpha$ gets large.`,

  "college|coding": r`# Big idea
**Recursion** in JavaScript solves a problem by calling the same function on smaller inputs. Every recursive function needs a **base case** and progress toward it, or it overflows the call stack.

[[img:🪆]]

# Key words
- **Base case**: returns without recursing.
- **Recursive case**: reduces the problem and calls itself.
- **Call stack**: frames of calls still waiting to finish.
- **Stack overflow**: too many nested calls for the memory available.

# Worked example
> function sumDigits(n) {
> if (n < 10) return n;
> return (n % 10) + sumDigits(Math.floor(n / 10));
> }
What is sumDigits(472)?
1. 472: last digit 2, plus sumDigits(47).
2. 47: last digit 7, plus sumDigits(4).
3. 4 < 10, so the base case returns 4.
4. Unwind: 7 + 4 = 11, then 2 + 11 = **13**.

# Tip
Write the result of each call on its own line, deepest call at the bottom, then add back up.`,

  "college|data": r`# Big idea
To give N different values unique codes, you need the smallest n with $2^n \ge N$. That is $\log_2 N$ rounded up to a whole number of bits. The biggest unsigned number in n bits is $2^n - 1$.

[[img:🔢]]

# Key words
- **Bit**: a binary digit, 0 or 1.
- **Pattern**: one arrangement of bits; n bits give $2^n$.
- **Ceiling**: round up to the next whole number.
- **Unsigned**: whole numbers from 0 upward only.

# Worked example
How many bits are needed to give each of 200 students a unique ID?
1. Try powers of 2: $2^7 = 128$, which is fewer than 200.
2. $2^8 = 256$, which is at least 200.
3. So 7 bits are too few and 8 bits are enough.
4. You need **8 bits**.

# Tip
Exact powers are a trap: 256 values fit in 8 bits (0 to 255), but 257 values need 9.`,

  "college|systems": r`# Big idea
Operating systems and hardware share time and memory. **Round Robin** gives each process a fixed time **quantum** in turn. **Caches** cut average memory time: AMAT = hit time + miss rate × miss penalty. **Page replacement** (FIFO, LRU) picks which page to evict. **Pipelining** overlaps instructions. **Threads** share a process's memory, and **deadlock** can occur when they wait in a cycle.

[[img:⚙️]]

# Key words
- **Quantum**: the time slice in Round Robin.
- **Page fault**: a needed page is not in memory.
- **LRU**: evict the least recently used page.
- **Deadlock**: a cycle of processes waiting on each other.

# Worked example
A cache has a 2 ns hit time, a 5% miss rate and a 100 ns miss penalty. Find the AMAT.
1. AMAT = hit time + miss rate × miss penalty.
2. Miss part: $0.05 \times 100 = 5$ ns.
3. Add the hit time: $2 + 5 = 7$.
4. AMAT = **7 ns**.

# Tip
An ideal k-stage pipeline runs n instructions in k + n − 1 cycles instead of k × n.`,

  "college|citizenship": r`# Big idea
**Diffie-Hellman** lets two people agree on a shared secret over a public channel. They agree on a prime p and base g in public; each picks a private number, sends g to that power mod p, and combines what they receive with their own secret.

[[img:🤝]]

# Key words
- **Public parameters**: p and g, known to everyone.
- **Private exponent**: each person's secret number.
- **Shared secret**: the key both sides end up with.
- **Discrete logarithm**: the hard problem of recovering an exponent.

# Worked example
p = 23, g = 5. Alice picks a = 6, Bob picks b = 15. Find the shared secret.
1. Alice sends A = $5^6$ mod 23 = 8. Bob sends B = $5^{15}$ mod 23 = 19.
2. Alice computes $19^6$ mod 23 = 2.
3. Bob computes $8^{15}$ mod 23 = 2.
4. The shared secret is **2**.

# Tip
Reduce mod p after each multiplication. Diffie-Hellman alone does not prove who you are talking to, so real systems add signatures.`,

  "college|theory": r`# Big idea
**Automata** and **regular expressions** describe regular languages. A **DFA** has exactly one move for each state and symbol. A **Turing machine** adds an unbounded tape and can compute anything computable, yet some problems, like the **halting problem**, are undecidable. **Boolean algebra** and **universal gates** (NAND, NOR) underlie every circuit.

[[img:♾️]]

# Key words
- **DFA**: deterministic finite automaton.
- **Regular expression**: union (|), concatenation and repetition (star).
- **Undecidable**: no algorithm solves every instance.
- **Universal gate**: a gate that can build all others.

# Worked example
A DFA over {0, 1} has states E (start, accepting) and O. Reading 1 switches state; reading 0 stays. Does it accept 1011?
1. Start in E. Read 1: go to O.
2. Read 0: stay in O. Read 1: go to E.
3. Read 1: go to O.
4. It ends in O, which is not accepting: **reject** (1011 has an odd number of 1s).

# Tip
NOT A equals A NAND A, so NAND alone can build NOT, AND and OR.`,
};

export const SKILL_LESSONS = {};
