// Hand-written maths lessons. See engine/curriculum.js (UNIT_LESSONS / SKILL_LESSONS).
// Lessons are written with String.raw so TeX backslashes stay single; a literal dollar sign is \$.
const r = String.raw;

export const UNIT_LESSONS = {
  "prek|counting": r`# Big idea
We count to find **how many**. We can count toys, fingers and dots. We can see small groups fast, like dots on a dice.

# Key words
- **Count**: say one number for each thing.
- **How many**: the last number you say.
- **More**: the group with extra things.

# Worked example
How many stars? There are 4 stars.
1. Touch the first star. Say 1.
2. Touch the next star. Say 2.
3. Touch the next stars. Say 3, 4.
4. The last number is 4. There are **4** stars.

# Tip
Touch each thing one time. Do not skip one. Do not count one twice.`,
  "prek|number": r`# Big idea
Numbers go in order: 1, 2, 3, 4, 5... Each number is **one more** than the number before it.

# Key words
- **Just after**: the next number when you count.
- **One more**: add one thing to the group.

# Worked example
What number comes just after 6?
1. Start at 6.
2. Count on one: 6... 7.
3. The number just after 6 is **7**.

# Tip
Say the numbers out loud from 1. Stop when you pass the number. The next one you say is the answer.`,
  "prek|operations": r`# Big idea
We can **put together** two groups. We can **take away** some things. Then we count to see how many.

# Key words
- **Put together**: join two groups.
- **Take away**: some things go away.
- **Left**: the things that stay.

# Worked example
You have 3 balls. You get 2 more. How many now?
1. Count the first group: 1, 2, 3.
2. Keep counting the new balls: 4, 5.
3. There are **5** balls. We write $3 + 2 = 5$.

# Tip
When you take away, cover or cross out the ones that go. Count only the ones that stay.`,
  "prek|measurement": r`# Big idea
We can look at things and say which is **longer** or **shorter**. We can also name coins, like a penny.

# Key words
- **Longer**: goes farther.
- **Shorter**: does not go as far.
- **Coin**: a small piece of money.

# Worked example
A red pencil and a blue pencil. Which is longer?
1. Put the ends side by side, at the same start.
2. Look at the other ends.
3. The blue pencil goes farther. The **blue** pencil is longer.

# Tip
Always line up the starts. If the starts are not even, you can be fooled.`,
  "prek|geometry": r`# Big idea
Shapes are all around us. A circle is round. A square has 4 sides the same. We also say where things are: left, right or between.

# Key words
- **Circle**: round, with no corners.
- **Triangle**: 3 sides and 3 corners.
- **Between**: in the middle of two things.

# Worked example
Name this shape: it has 3 sides and 3 corners.
1. Count the sides: 1, 2, 3.
2. Count the corners: 1, 2, 3.
3. A shape with 3 sides is a **triangle**.

# Tip
A shape can be big or small. It can be turned. A triangle is still a triangle.`,
  "prek|data": r`# Big idea
We can **sort** things into groups that are alike. Then we count each group. We can also find the one that does not belong.

# Key words
- **Sort**: put things that match together.
- **Group**: things that go together.
- **Does not belong**: not like the others.

# Worked example
Apple, apple, car, apple. Which one does not belong?
1. Look at each thing.
2. Three are apples. One is a car.
3. The **car** does not belong.

# Tip
Ask: how are they the same? Color, shape or kind. The odd one is different.`,
  "prek|algebra": r`# Big idea
A **pattern** repeats again and again. If we find the part that repeats, we can say what comes next.

# Key words
- **Pattern**: things in an order that repeats.
- **Next**: what comes after.

# Worked example
Red, blue, red, blue, red, ... What comes next?
1. Say it out loud: red, blue, red, blue, red.
2. The part that repeats is red, blue.
3. After red comes **blue**.

# Tip
Clap or say the pattern. Your voice will help you hear what comes next.`,
  "k|counting": r`# Big idea
We count to find how many, up to 20 and more. We count on to 100, count back from 10, and count by tens. We use words like first and second to say order.

# Key words
- **Count on**: start at a number and keep going.
- **Count back**: say the numbers going down.
- **Ordinal**: a word for order, like first, second, third.

# Worked example
Count by tens from 10 to 50.
1. Start at 10.
2. Add one ten each time: 20, 30, 40.
3. The next ten is 50.
4. We said **10, 20, 30, 40, 50**.

# Tip
For big groups, move each thing as you count it. Then you will not count it twice.`,
  "k|number": r`# Big idea
Numbers have an order. We find the number **before**, **after** or **between**. We tell which number is **greater**. Teen numbers are **ten and some more**.

# Key words
- **Before**: one less.
- **After**: one more.
- **Greater**: more.

# Worked example
Show 16 as ten and some more.
1. Make one full group of 10.
2. Count on from 10 to 16: 11, 12, 13, 14, 15, 16.
3. That is 6 more.
4. So **16 is 10 and 6**.

# Tip
In a teen number, the 1 means one ten. The other digit tells the extra ones.`,
  "k|operations": r`# Big idea
**Adding** puts groups together. **Subtracting** takes some away. We learn facts to 5 and find the pairs that make 10.

# Key words
- **Plus** ($+$): put together.
- **Minus** ($-$): take away.
- **Partners of ten**: two numbers that make 10, like 7 and 3.

# Worked example
Ann has 6 grapes. She eats 2. How many are left?
1. Show 6 grapes.
2. Cross out 2.
3. Count the rest: 1, 2, 3, 4.
4. There are **4** left. We write $6 - 2 = 4$.

# Tip
Use a ten-frame for partners of ten. Count the full boxes, then the empty boxes.`,
  "k|measurement": r`# Big idea
We compare things by length. One thing can be **longer**, **shorter** or the **same** length as another.

# Key words
- **Longer**: reaches farther.
- **Shorter**: does not reach as far.
- **Same**: both ends match.

# Worked example
A rope is 6 blocks long. A ribbon is 4 blocks long. Which is longer?
1. Line them up at the same start.
2. The rope covers 6 blocks. The ribbon covers 4 blocks.
3. 6 is more than 4.
4. The **rope** is longer.

# Tip
Start both things at the same line. Then look only at the far ends.`,
  "k|geometry": r`# Big idea
**Flat** shapes, like squares, lie on paper. **Solid** shapes, like a ball or a box, can be held. We count sides and use position words like above and below.

# Key words
- **Side**: a straight edge of a flat shape.
- **Solid**: a shape you can hold, like a cube.
- **Above / below**: over / under.

# Worked example
How many sides does a hexagon have?
1. Put your finger on one side. Say 1.
2. Go around: 2, 3, 4, 5, 6.
3. You are back at the start.
4. A hexagon has **6** sides.

# Tip
Mark the side you start on. Then you know when to stop.`,
  "k|data": r`# Big idea
We **sort** things into groups, **count** each group, and **compare** to find which group has more.

# Key words
- **Sort**: put alike things together.
- **Most**: the biggest group.
- **Fewest**: the smallest group.

# Worked example
There are 5 red blocks and 3 blue blocks. Which color has more?
1. Sort the blocks by color.
2. Count red: 5. Count blue: 3.
3. 5 is more than 3.
4. **Red** has more blocks.

# Tip
Put the groups in two rows, side by side. The longer row has more.`,
  "k|algebra": r`# Big idea
A **repeating pattern** has a part that comes again and again. Find that part to tell what comes next.

# Key words
- **Pattern**: an order that repeats.
- **Core**: the part that repeats.

# Worked example
Circle, square, square, circle, square, square, circle, ... What comes next?
1. Find the core: circle, square, square.
2. The last one shown is circle.
3. After circle comes square.
4. Next is **square**.

# Tip
Put a line after each core. Every part should look the same.`,
  "1|counting": r`# Big idea
We count on and back all the way to 120. We also **skip count** by 2s and by 5s, which is a fast way to count big groups.

# Key words
- **Count on**: keep going up from a number.
- **Count back**: go down one at a time.
- **Skip count**: count by the same jump each time.

# Worked example
Count back from 103. Say four numbers.
1. Start at 103.
2. One less is 102.
3. Then 101, then 100.
4. The numbers are **103, 102, 101, 100**.

# Tip
When counting back past a hundred, the tens and ones go 00 and then 99. So 100 then 99, not "100, 90".`,
  "1|number": r`# Big idea
A two-digit number is made of **tens and ones**. Knowing this helps us read numbers to 120, compare them, find 10 more or 10 less, and place them on a number line.

# Key words
- **Tens**: groups of ten.
- **Ones**: the leftover single things.
- **Greater than** ($>$): more than.

# Worked example
Which is greater, 47 or 52?
1. 47 has 4 tens. 52 has 5 tens.
2. 5 tens is more than 4 tens.
3. So 52 is greater: $52 > 47$.

# Tip
For 10 more or 10 less, only the tens digit changes. 36 → 46 (10 more) and 26 (10 less).`,
  "1|operations": r`# Big idea
We learn addition and subtraction facts to 20 and smart ways to find them: doubles, near doubles, making a ten and fact families. Then we use them in word problems and with bigger numbers.

# Key words
- **Sum**: the answer to an addition.
- **Difference**: the answer to a subtraction.
- **Fact family**: facts that use the same three numbers.

# Worked example
Find $8 + 5$ by making a ten.
1. 8 needs 2 more to make 10.
2. Break 5 into 2 and 3.
3. $8 + 2 = 10$.
4. $10 + 3 = 13$. So $8 + 5 = 13$.

# Tip
Check a subtraction with addition. If $13 - 5 = 8$, then $8 + 5$ must be 13.`,
  "1|fractions": r`# Big idea
We can cut a whole into **equal parts**. Two equal parts are **halves**. Four equal parts are **fourths**.

# Key words
- **Equal parts**: parts that are the same size.
- **Half**: one of 2 equal parts.
- **Fourth**: one of 4 equal parts (also called a quarter).

# Worked example
A pizza is cut into 4 equal slices. What is one slice called?
1. Check that the slices are the same size. Yes.
2. Count the parts: 4.
3. One of 4 equal parts is **one fourth**.

# Tip
Parts must be equal. A shape cut into 2 parts of different sizes is not cut in halves.`,
  "1|measurement": r`# Big idea
We tell time to the hour and half hour, order things by length, measure with a ruler in centimeters, and count coins.

# Key words
- **Hour hand**: the short hand on a clock.
- **Minute hand**: the long hand.
- **Cent** (¢): the unit for coins. A penny is 1¢, a nickel 5¢, a dime 10¢.

# Worked example
How much are 2 dimes, 1 nickel and 3 pennies?
1. Count the dimes by tens: 10, 20.
2. Add the nickel: 25.
3. Count on the pennies: 26, 27, 28.
4. The total is **28¢**.

# Tip
Count the coins worth the most first. Then count on with the smaller ones.`,
  "1|geometry": r`# Big idea
We name more flat shapes, like hexagons and trapezoids, and count their **corners** and sides.

# Key words
- **Corner**: where two sides meet (also called a vertex).
- **Hexagon**: a shape with 6 sides.
- **Trapezoid**: a 4-sided shape with one pair of sides that go the same way.

# Worked example
How many corners does a pentagon have?
1. Start at one corner. Say 1.
2. Go around: 2, 3, 4, 5.
3. A pentagon has **5** corners.

# Tip
A flat shape with straight sides has the same number of corners as sides.`,
  "1|data": r`# Big idea
A **picture graph** and **tally marks** help us count and compare groups quickly.

# Key words
- **Tally mark**: a line for each thing. Four lines with one line across make 5.
- **Picture graph**: rows of pictures that show how many.

# Worked example
A tally chart for apples shows one bundle of five and 3 single marks. How many apples?
1. The bundle of five lines with a slash shows 5.
2. Count on the single lines: 6, 7, 8.
3. There are **8** apples.

# Tip
Count bundles by 5s first: 5, 10, 15... Then count on the single marks.`,
  "2|counting": r`# Big idea
We skip count by 5s, 10s and 100s to 1000. We can count by 10s from any number, not just from 0.

# Key words
- **Skip count**: count by jumps of the same size.
- **Hundreds**: groups of 100.

# Worked example
Count by 10s from 47. Say five numbers.
1. Start at 47.
2. Add one ten each time. Only the tens digit goes up.
3. 47, 57, 67, 77, 87.
4. The numbers are **47, 57, 67, 77, 87**.

# Tip
When counting by 10s, the ones digit stays the same. When counting by 100s, the tens and ones stay the same.`,
  "2|number": r`# Big idea
Three-digit numbers are built from **hundreds, tens and ones**. Knowing place value helps us write numbers in expanded form, read their names, compare and order them, and find 10 or 100 more or less.

# Key words
- **Place value**: what a digit is worth because of where it is.
- **Expanded form**: a number written as the sum of its parts.
- **Compare**: decide which is greater or less.

# Worked example
Write 608 in expanded form and compare it with 680.
1. 608 has 6 hundreds, 0 tens, 8 ones: $600 + 8$.
2. 680 has 6 hundreds, 8 tens, 0 ones: $600 + 80$.
3. The hundreds are the same, so look at the tens: 0 tens < 8 tens.
4. So $608 < 680$.

# Tip
A zero holds a place. 608 and 68 are very different numbers.`,
  "2|operations": r`# Big idea
We add and subtract within 100 and then 1000, with and without **regrouping**. We also start getting ready for multiplication with even and odd numbers, equal groups and arrays.

# Key words
- **Regroup**: trade 10 ones for 1 ten (or 1 ten for 10 ones).
- **Even**: can be split into two equal groups.
- **Array**: objects in equal rows.

# Worked example
Find $52 - 27$.
1. Ones: 2 is less than 7, so regroup. 52 becomes 4 tens and 12 ones.
2. Ones: $12 - 7 = 5$.
3. Tens: $4 - 2 = 2$.
4. The answer is **25**.

# Tip
Check by adding back: $25 + 27 = 52$. If you get the first number, you are right.`,
  "2|fractions": r`# Big idea
We split shapes into 2, 3 or 4 **equal parts**: halves, thirds and fourths. The more equal parts, the smaller each part is.

# Key words
- **Half**: one of 2 equal parts.
- **Third**: one of 3 equal parts.
- **Fourth**: one of 4 equal parts.

# Worked example
A rectangle is cut into 3 equal parts and 1 part is shaded. What is shaded?
1. Check the parts are equal. Yes.
2. There are 3 parts, so each is a third.
3. 1 part is shaded: **one third** is shaded.

# Tip
One third of a sandwich is smaller than one half of the same sandwich. More parts means smaller parts.`,
  "2|measurement": r`# Big idea
We tell time to 5 minutes and quarter hours, count coins and bills, measure in centimeters and inches, estimate, and solve length word problems.

# Key words
- **Quarter past**: 15 minutes after the hour.
- **Quarter** (coin): 25¢.
- **Inch / centimeter**: units of length.

# Worked example
What time is it when the hour hand is just past 4 and the minute hand points to 7?
1. The hour hand has passed 4, so the hour is 4.
2. Count by 5s for the minute hand: 5, 10, 15, 20, 25, 30, 35.
3. The time is **4:35**.

# Tip
Line up the end of the object with the 0 mark on the ruler, not the edge of the ruler.`,
  "2|geometry": r`# Big idea
We describe shapes by their **attributes**: how many sides, corners (angles), faces, edges and vertices they have.

# Key words
- **Face**: a flat side of a solid.
- **Edge**: where two faces meet.
- **Vertex**: a corner point (plural: vertices).

# Worked example
How many faces, edges and vertices does a cube have?
1. Faces: top, bottom and 4 around: 6.
2. Edges: 4 on top, 4 on the bottom, 4 going up: 12.
3. Vertices: 4 on top, 4 on the bottom: 8.
4. A cube has **6 faces, 12 edges and 8 vertices**.

# Tip
Count in layers (top, middle, bottom) so you do not miss or repeat any.`,
  "2|data": r`# Big idea
Bar graphs and picture graphs show data so we can compare groups. A **key** tells how many each picture stands for.

# Key words
- **Bar graph**: bars whose length shows how many.
- **Key**: tells the value of one picture.
- **Data**: information we collect.

# Worked example
In a picture graph, each star = 2 books. Sam has 4 stars. How many books?
1. Each star stands for 2 books.
2. Count by 2s for 4 stars: 2, 4, 6, 8.
3. Sam has **8** books.

# Tip
Always read the key first. A picture may stand for more than 1.`,
  "2|algebra": r`# Big idea
A **number pattern** follows a rule, like "add 5" or "subtract 10". Find the rule, then use it to find the next numbers.

# Key words
- **Rule**: what you do to get from one number to the next.
- **Term**: one number in the pattern.

# Worked example
15, 20, 25, 30, ... What are the next two numbers?
1. $20 - 15 = 5$ and $25 - 20 = 5$. The rule is add 5.
2. $30 + 5 = 35$.
3. $35 + 5 = 40$.
4. The next numbers are **35 and 40**.

# Tip
Check the rule on every pair, not just the first two numbers.`,
  "2|mental": r`# Big idea
Mental maths means working in your head using friendly numbers. We double and halve, add numbers near a ten or hundred, and find what makes 100.

# Key words
- **Double**: add a number to itself.
- **Half**: split into 2 equal parts.
- **Complement to 100**: the number that adds with another to make 100.

# Worked example
Find $46 + 29$ in your head.
1. 29 is close to 30. Add 30 instead: $46 + 30 = 76$.
2. You added 1 too many.
3. Take 1 away: $76 - 1 = 75$.
4. So $46 + 29 = 75$.

# Tip
For complements to 100, the ones make 10 and the tens make 9. For 37: 3 tens + 6 tens = 9 tens, 7 + 3 = 10, so 63.`,
  "3|number": r`# Big idea
**Rounding** turns a number into a nearby friendly number. We round to the nearest 10 or 100 and use rounded numbers to **estimate** sums and differences, which helps us check if an exact answer makes sense.

# Key words
- **Round**: change a number to the closest ten, hundred and so on.
- **Estimate**: a close answer, not an exact one.
- **Halfway**: a number ending in 5 (or 50) rounds **up**.

# Worked example
Estimate $478 + 219$ by rounding to the nearest hundred.
1. 478 is between 400 and 500. The tens digit is 7, so it rounds up to 500.
2. 219 is between 200 and 300. The tens digit is 1, so it rounds down to 200.
3. $500 + 200 = 700$.
4. The estimate is **700**. (The exact sum, 697, is very close.)

# Tip
Look only at the digit just to the right of the place you are rounding to. 5 or more rounds up; 4 or less rounds down.`,
  "3|operations": r`# Big idea
This unit builds **multiplication and division facts** up to 12, the properties that make them easier, and multiplying by multiples of 10. We also add and subtract within 1,000 and solve one- and two-step word problems.

# Key words
- **Product**: the answer to a multiplication.
- **Quotient**: the answer to a division.
- **Commutative property**: $a \times b = b \times a$, the order does not change the product.

# Worked example
A teacher has 6 boxes with 8 crayons in each. She gives away 15 crayons. How many are left?
1. Find the total: $6 \times 8 = 48$ crayons.
2. Take away the ones given away: $48 - 15 = 33$.
3. There are **33** crayons left.

# Tip
Use a fact you know to find one you don't: $7 \times 8$ is $7 \times 4$ doubled, $28 + 28 = 56$. Division is the reverse: $56 \div 8 = 7$.`,
  "3|fractions": r`# Big idea
A **fraction** names equal parts of a whole. We place fractions on a number line, find fractions that are equal, see whole numbers as fractions, and compare fractions that share a top or bottom number.

# Key words
- **Numerator**: the top number, how many parts we have.
- **Denominator**: the bottom number, how many equal parts make the whole.
- **Unit fraction**: one part, like $\frac{1}{4}$.

# Worked example
Which is greater, $\frac{3}{8}$ or $\frac{3}{5}$?
1. The numerators are the same: 3 parts each.
2. Fifths are bigger than eighths, because the whole is cut into fewer parts.
3. 3 big parts are more than 3 small parts.
4. So $\frac{3}{5} > \frac{3}{8}$.

# Tip
Same denominator: compare the numerators. Same numerator: the **smaller** denominator is the bigger fraction.`,
  "3|measurement": r`# Big idea
**Area** is how much surface a shape covers; **perimeter** is the distance around it. We also tell time to the minute, find elapsed time, and solve problems with mass (grams, kilograms) and liquid volume (liters).

# Key words
- **Area**: the number of unit squares that cover a shape.
- **Perimeter**: the total length of all the sides.
- **Elapsed time**: how much time passes.

# Worked example
A rug is 7 feet long and 3 feet wide. Find its area and perimeter.
1. Area: $7 \times 3 = 21$ square feet.
2. Perimeter: add all four sides, $7 + 3 + 7 + 3 = 20$ feet.
3. The area is **21 square feet** and the perimeter is **20 feet**.

# Tip
Area is in **square** units; perimeter is in plain units. For an L-shape, split it into two rectangles and add their areas.`,
  "3|geometry": r`# Big idea
A **quadrilateral** is any shape with 4 straight sides. We sort quadrilaterals by their sides and angles: squares, rectangles, rhombuses, parallelograms and trapezoids.

# Key words
- **Parallel**: always the same distance apart, never meeting.
- **Right angle**: a square corner.
- **Rhombus**: 4 equal sides.

# Worked example
A shape has 4 sides, 4 right angles, and opposite sides equal, but its sides are not all the same length. What is it?
1. 4 sides, so it is a quadrilateral.
2. 4 right angles means it is a rectangle or a square.
3. The sides are not all equal, so it is not a square.
4. It is a **rectangle**.

# Tip
A square is a special rectangle **and** a special rhombus. One shape can have more than one name.`,
  "3|data": r`# Big idea
**Scaled** graphs use one picture or one grid line to stand for more than one item. Line plots show measurements, including halves and quarters of an inch.

# Key words
- **Scale**: the amount each step or picture stands for.
- **Key**: shows the value of one picture.
- **Line plot**: a number line with an X for each data value.

# Worked example
In a pictograph, each picture = 4 students. Soccer has 6 pictures and swimming has 4. How many more chose soccer?
1. Soccer: $6 \times 4 = 24$ students.
2. Swimming: $4 \times 4 = 16$ students.
3. $24 - 16 = 8$.
4. **8** more students chose soccer.

# Tip
Read the key or scale first. A half picture stands for half of the key's value.`,
  "3|algebra": r`# Big idea
Multiplication and division are linked, so we can find an unknown number in an equation by using a related fact. Input/output tables follow one rule for every row.

# Key words
- **Unknown**: the missing number, often shown as a box or a letter.
- **Related facts**: $6 \times 7 = 42$, $42 \div 7 = 6$ and so on.
- **Rule**: what is done to each input to get its output.

# Worked example
Solve $7 \times \blank = 56$.
1. Think: 7 times what makes 56?
2. Use division: $56 \div 7 = 8$.
3. Check: $7 \times 8 = 56$. Yes.
4. The unknown is **8**.

# Tip
In a table, test your rule on **every** row before you use it.`,
  "3|mental": r`# Big idea
Quick recall of all multiplication facts up to $12 \times 12$ and the matching division facts makes later maths much easier. We also learn shortcuts: subtracting by **compensation** and finding what makes 1000.

# Key words
- **Fact fluency**: knowing a fact quickly without counting.
- **Compensation**: change a number to make it easy, then fix the answer.

# Worked example
Find $83 - 29$ in your head.
1. 29 is 1 less than 30. Subtract 30: $83 - 30 = 53$.
2. You took away 1 too many.
3. Add it back: $53 + 1 = 54$.
4. So $83 - 29 = 54$.

# Tip
For complements to 1000, the hundreds and tens each make 9 and the ones make 10: for 365, the answer is 635.`,
  "4|number": r`# Big idea
Place value goes up to millions. Each place is worth **10 times** the place to its right. We write numbers in standard, expanded and word form, compare them, round them to any place, and estimate.

# Key words
- **Period**: a group of three places (ones, thousands, millions), separated by commas.
- **Expanded form**: 4,205 = 4,000 + 200 + 5.
- **Round**: replace with the nearest ten, hundred, thousand and so on.

# Worked example
Round 368,529 to the nearest ten thousand.
1. The ten-thousands digit is 6 (in 368,529).
2. Look one place to the right: the thousands digit is 8.
3. 8 is 5 or more, so round up: 6 ten-thousands becomes 7.
4. Write zeros after: **370,000**.

# Tip
To compare, line the numbers up by place value. More digits means a bigger whole number; if the digit count is equal, compare from the left.`,
  "4|operations": r`# Big idea
We add and subtract multi-digit numbers, multiply up to 4 digits by 1 digit and 2 digits by 2 digits, and divide with and without remainders. Word problems ask us to choose the operation and decide what a remainder means.

# Key words
- **Partial products**: the pieces you get when you multiply by each place separately.
- **Remainder**: what is left over after dividing into equal groups.
- **Times as many**: a multiplicative comparison.

# Worked example
Find $34 \times 27$.
1. Split 27 into $20 + 7$.
2. $34 \times 20 = 680$.
3. $34 \times 7 = 238$.
4. Add: $680 + 238 = 918$. So $34 \times 27 = 918$.

# Tip
Estimate first: $30 \times 30 = 900$, so 918 is reasonable. With remainders, ask whether to round up (enough buses), drop it, or report it.`,
  "4|fractions": r`# Big idea
We find **equivalent fractions**, compare fractions with different denominators, add and subtract fractions and mixed numbers with like denominators, multiply a fraction by a whole number, and connect tenths and hundredths to decimals.

# Key words
- **Equivalent fractions**: different names for the same amount, like $\frac{1}{2} = \frac{3}{6}$.
- **Mixed number**: a whole number and a fraction, like $2\frac{1}{4}$.
- **Common denominator**: a shared bottom number.

# Worked example
Which is greater, $\frac{2}{3}$ or $\frac{3}{5}$?
1. Use the common denominator 15.
2. $\frac{2}{3} = \frac{10}{15}$ (multiply top and bottom by 5).
3. $\frac{3}{5} = \frac{9}{15}$ (multiply top and bottom by 3).
4. $10 > 9$, so $\frac{2}{3} > \frac{3}{5}$.

# Tip
When adding like fractions, add the numerators only: $\frac{2}{8} + \frac{3}{8} = \frac{5}{8}$, not $\frac{5}{16}$.`,
  "4|measurement": r`# Big idea
We use area and perimeter formulas with bigger numbers, work backward to find a missing side, convert between units (feet and inches, hours and minutes, kilograms and grams), and make change with money.

# Key words
- **Area of a rectangle**: length × width.
- **Perimeter of a rectangle**: $2 \times (\text{length} + \text{width})$.
- **Convert**: change to a different unit for the same amount.

# Worked example
A garden has an area of 72 square feet and a length of 9 feet. Find its width and perimeter.
1. Area = length × width, so width $= 72 \div 9 = 8$ feet.
2. Perimeter $= 2 \times (9 + 8) = 2 \times 17$.
3. $2 \times 17 = 34$.
4. The width is **8 feet** and the perimeter is **34 feet**.

# Tip
When converting from a bigger unit to a smaller one, you get more of them: 3 feet = 36 inches, so multiply.`,
  "4|geometry": r`# Big idea
We classify and measure **angles** in degrees, add angles and find missing ones, recognize parallel and perpendicular lines, classify triangles, and find lines of symmetry.

# Key words
- **Acute / right / obtuse**: less than $90^{\circ}$ / exactly $90^{\circ}$ / between $90^{\circ}$ and $180^{\circ}$.
- **Perpendicular**: meeting at a right angle.
- **Line of symmetry**: a fold line where both halves match.

# Worked example
Two angles together make a straight line. One is $128^{\circ}$. Find the other.
1. A straight line measures $180^{\circ}$.
2. The angles add to 180.
3. $180 - 128 = 52$.
4. The other angle is $52^{\circ}$.

# Tip
When using a protractor, start from the ray that sits on 0. Check: an acute angle must read less than 90.`,
  "4|data": r`# Big idea
A **line plot** with fractions shows measurements to the nearest half, quarter or eighth. We read it to find totals, differences and the most common value.

# Key words
- **Line plot**: a number line with an X above it for each measurement.
- **Data value**: one measurement.

# Worked example
Plant heights on a line plot are $1\frac{1}{4}$, $1\frac{3}{4}$, $2\frac{3}{4}$ and $2\frac{3}{4}$ inches. How much taller is the tallest than the shortest?
1. Tallest: $2\frac{3}{4}$. Shortest: $1\frac{1}{4}$.
2. Subtract the wholes: $2 - 1 = 1$.
3. Subtract the fractions: $\frac{3}{4} - \frac{1}{4} = \frac{2}{4} = \frac{1}{2}$.
4. The difference is $1\frac{1}{2}$ inches.

# Tip
Count the X's carefully: two X's above one number means that value appears twice.`,
  "4|algebra": r`# Big idea
Patterns follow rules. We extend number patterns and find outputs for input/output tables with **two-step** rules, like "multiply by 2, then add 1".

# Key words
- **Rule**: the steps that turn each input into its output.
- **Two-step rule**: two operations done in order.

# Worked example
The rule is "multiply by 2, then add 1". Find the outputs for inputs 5 and 7.
1. Input 5: $5 \times 2 = 10$, then $10 + 1 = 11$.
2. Input 7: $7 \times 2 = 14$, then $14 + 1 = 15$.
3. The outputs are **11** and **15**.

# Tip
Do the steps in the order given. "Add 1, then multiply by 2" gives a different answer: $(5 + 1) \times 2 = 12$.`,
  "4|numtheory": r`# Big idea
**Factors** are numbers that multiply to make a number; **multiples** are what you get when you multiply it by 1, 2, 3 and so on. A **prime** number has exactly two factors; a **composite** number has more.

# Key words
- **Factor pair**: two numbers whose product is the number.
- **Multiple**: a number in its skip-counting list.
- **Prime**: only 1 and itself as factors.

# Worked example
List the factor pairs of 36. Is 36 prime or composite?
1. Try 1, 2, 3, and so on: $1 \times 36$, $2 \times 18$, $3 \times 12$, $4 \times 9$, $6 \times 6$.
2. 5 does not divide 36. After 6 the pairs repeat, so stop.
3. 36 has more than two factors, so it is **composite**.

# Tip
1 is neither prime nor composite. 2 is the only even prime.`,
  "4|mental": r`# Big idea
Multiplying by 9 or 99 is easy if you multiply by 10 or 100 first and then subtract one copy of the number.

# Key words
- **Compensation**: use a friendly number, then adjust.
- $9 = 10 - 1$ and $99 = 100 - 1$.

# Worked example
Find $9 \times 64$ in your head.
1. Multiply by 10: $64 \times 10 = 640$.
2. That is one 64 too many.
3. Subtract: $640 - 64 = 576$.
4. So $9 \times 64 = 576$.

# Tip
Check with digit sums: the digits of any multiple of 9 add to a multiple of 9. $5 + 7 + 6 = 18$, so 576 passes.`,
  "5|number": r`# Big idea
Decimal places continue the place-value pattern to the right: tenths, hundredths, thousandths. Each place is $\frac{1}{10}$ of the place to its left, which is why multiplying or dividing by 10, 100 or 1000 shifts digits.

# Key words
- **Thousandths**: the third place after the decimal point.
- **Power of 10**: 10, 100, 1000 ... (also written $10^{1}, 10^{2}, 10^{3}$).
- **Expanded form**: $2.46 = 2 + 0.4 + 0.06$.

# Worked example
Find $3.47 \times 100$ and $52.6 \div 1000$.
1. $\times 100$ moves every digit 2 places to the left: $3.47 \to 347$.
2. $\div 1000$ moves every digit 3 places to the right.
3. $52.6 \to 0.0526$ (fill empty places with zeros).
4. Answers: **347** and **0.0526**.

# Tip
The number of zeros in the power of 10 tells how many places to shift. Multiplying makes the number bigger; dividing makes it smaller.`,
  "5|operations": r`# Big idea
We multiply multi-digit whole numbers, divide by 2-digit divisors, and solve multi-step word problems with the right operations in the right order.

# Key words
- **Divisor**: the number you divide by.
- **Dividend**: the number being divided.
- **Estimate**: use rounded numbers to predict each digit.

# Worked example
Find $896 \div 28$.
1. Estimate: 28 is about 30, and $90 \div 30 = 3$, so try 3 tens.
2. $28 \times 30 = 840$. Subtract: $896 - 840 = 56$.
3. $56 \div 28 = 2$.
4. $30 + 2 = 32$. So $896 \div 28 = 32$.

# Tip
Check by multiplying: $28 \times 32 = 896$. If your trial digit gives too much, lower it by 1.`,
  "5|fractions": r`# Big idea
This unit covers all four operations with decimals and fractions. We compare, order and round decimals; add, subtract, multiply and divide them; simplify and order fractions; add and subtract unlike fractions and mixed numbers; multiply fractions; and divide unit fractions and whole numbers.

# Key words
- **Unlike denominators**: different bottom numbers.
- **Simplify**: divide top and bottom by a common factor.
- **Least common denominator**: the smallest shared denominator.

# Worked example
Find $\frac{2}{3} + \frac{3}{4}$.
1. A common denominator of 3 and 4 is 12.
2. $\frac{2}{3} = \frac{8}{12}$ and $\frac{3}{4} = \frac{9}{12}$.
3. Add: $\frac{8}{12} + \frac{9}{12} = \frac{17}{12}$.
4. As a mixed number: $1\frac{5}{12}$.

# Tip
For decimals, line up the points when adding or subtracting, but count decimal places when multiplying: $0.3 \times 0.2 = 0.06$.`,
  "5|measurement": r`# Big idea
**Volume** is how much space a solid fills, measured in cubic units. We count unit cubes, use $V = l \times w \times h$, convert units (including decimals), and solve multi-step money problems.

# Key words
- **Volume**: the number of unit cubes that fill a solid.
- **Cubic unit**: a cube 1 unit on each side, like $\text{cm}^{3}$.
- **Metric conversion**: 1 m = 100 cm, 1 kg = 1000 g, 1 L = 1000 mL.

# Worked example
A box is 6 cm long, 4 cm wide and 3 cm high. Find its volume.
1. Bottom layer: $6 \times 4 = 24$ cubes.
2. There are 3 layers.
3. $24 \times 3 = 72$.
4. The volume is $72 \text{ cm}^{3}$.

# Tip
To convert 2.5 m to centimeters, multiply by 100: 250 cm. Bigger unit to smaller unit means multiply.`,
  "5|geometry": r`# Big idea
The **coordinate plane** uses ordered pairs $(x, y)$ to name points. We plot and read points and count distances along grid lines. We also sort quadrilaterals into families by their properties.

# Key words
- **Ordered pair**: $(x, y)$; go across $x$, then up $y$.
- **Origin**: the point $(0, 0)$.
- **Parallelogram**: two pairs of parallel sides.

# Worked example
How far apart are $(2, 3)$ and $(2, 8)$ along grid lines?
1. The $x$-coordinates are the same, so the points are on one vertical line.
2. Subtract the $y$-coordinates: $8 - 3 = 5$.
3. The distance is **5 units**.

# Tip
Across first, then up: $(4, 1)$ and $(1, 4)$ are different points.`,
  "5|data": r`# Big idea
Line plots with fractions let us find **totals** and **fair shares**: add all the values, then divide equally.

# Key words
- **Total**: the sum of all data values.
- **Fair share**: what each gets if the total is split equally.

# Worked example
Four beakers hold $\frac{1}{2}$, $\frac{1}{4}$, $\frac{3}{4}$ and $\frac{1}{2}$ liter. If the water is shared equally, how much is in each?
1. Use fourths: $\frac{2}{4} + \frac{1}{4} + \frac{3}{4} + \frac{2}{4} = \frac{8}{4}$.
2. $\frac{8}{4} = 2$ liters in total.
3. Share among 4: $2 \div 4 = \frac{1}{2}$.
4. Each beaker gets $\frac{1}{2}$ liter.

# Tip
Multiply each value by its number of X's before adding, so repeated values are not missed.`,
  "5|algebra": r`# Big idea
The **order of operations** tells everyone to work an expression the same way. We write expressions from words, interpret them without calculating, and describe patterns with rules.

# Key words
- **Expression**: numbers and operation signs, with no equals sign.
- **Order of operations**: brackets first, then $\times$ and $\div$ (left to right), then $+$ and $-$ (left to right).

# Worked example
Evaluate $3 \times (8 + 4) - 10 \div 2$.
1. Brackets: $8 + 4 = 12$.
2. Multiply: $3 \times 12 = 36$.
3. Divide: $10 \div 2 = 5$.
4. Subtract: $36 - 5 = 31$.

# Tip
"Three times the sum of 8 and 4" is written $3 \times (8 + 4)$. The brackets keep the sum together.`,
  "5|mental": r`# Big idea
Mental shortcuts make multiplying fast: shift digits for 10, 100 and 1000; use halves and quarters for 5 and 25; and use a digit-adding trick for 11.

# Key words
- $5 = 10 \div 2$ and $25 = 100 \div 4$.
- **Times 11 (two digits)**: write the digits apart and put their sum between.

# Worked example
Find $11 \times 43$.
1. Write the outer digits: 4 _ 3.
2. Add them: $4 + 3 = 7$.
3. Put 7 in the middle: 473.
4. So $11 \times 43 = 473$.

# Tip
If the middle sum is 10 or more, carry the 1: $11 \times 68$: $6 + 8 = 14$, so 6 becomes 7, giving 748.`,
  "6|number": r`# Big idea
The **greatest common factor** (GCF) and **least common multiple** (LCM) answer two kinds of questions: "split into the largest equal groups" (GCF) and "when do two cycles line up?" (LCM).

# Key words
- **GCF**: the largest number that divides two numbers exactly.
- **LCM**: the smallest number that is a multiple of both.
- **Common factor**: a factor shared by both numbers.

# Worked example
24 pencils and 36 erasers are packed into identical kits with nothing left over. What is the greatest number of kits?
1. Factors of 24: 1, 2, 3, 4, 6, 8, 12, 24.
2. Factors of 36: 1, 2, 3, 4, 6, 9, 12, 18, 36.
3. The greatest common factor is 12.
4. **12 kits**, each with $24 \div 12 = 2$ pencils and $36 \div 12 = 3$ erasers.

# Tip
"Largest equal groups" points to the GCF; "next time together" or "smallest amount both fit into" points to the LCM.`,
  "6|operations": r`# Big idea
We divide multi-digit numbers fluently with the standard algorithm and recognize **perfect squares**, numbers made by multiplying a whole number by itself.

# Key words
- **Long division**: divide, multiply, subtract, bring down, repeat.
- **Perfect square**: $n \times n$, such as $49 = 7 \times 7$.

# Worked example
Find $7848 \div 24$.
1. 24 into 78: 3 times ($72$). Subtract: $78 - 72 = 6$. Bring down 4: 64.
2. 24 into 64: 2 times ($48$). Subtract: $64 - 48 = 16$. Bring down 8: 168.
3. 24 into 168: 7 times ($168$). Remainder 0.
4. The quotient is **327**.

# Tip
Check: $24 \times 327 = 7848$. Perfect squares to know: 1, 4, 9, 16, 25, 36, 49, 64, 81, 100, 121, 144.`,
  "6|fractions": r`# Big idea
We finish the four operations with fractions by learning to **divide fractions**, and we become fluent with all decimal operations.

# Key words
- **Reciprocal**: the fraction flipped, so $\frac{3}{4}$ becomes $\frac{4}{3}$.
- **Divide by a fraction**: multiply by its reciprocal.

# Worked example
How many $\frac{1}{8}$-cup scoops are in $\frac{3}{4}$ cup? Find $\frac{3}{4} \div \frac{1}{8}$.
1. Keep the first fraction: $\frac{3}{4}$.
2. Change $\div$ to $\times$ and flip the second: $\frac{8}{1}$.
3. $\frac{3}{4} \times \frac{8}{1} = \frac{24}{4}$.
4. $\frac{24}{4} = 6$. There are **6** scoops.

# Tip
Check by multiplying back: $6 \times \frac{1}{8} = \frac{6}{8} = \frac{3}{4}$. For decimal division, move both decimal points the same number of places so the divisor is a whole number.`,
  "6|measurement": r`# Big idea
Temperature can be measured in degrees **Celsius** or **Fahrenheit**. Formulas let us convert between them.

# Key words
- **Fahrenheit from Celsius**: $F = \frac{9}{5}C + 32$.
- **Celsius from Fahrenheit**: $C = \frac{5}{9}(F - 32)$.
- Water freezes at $0^{\circ}\text{C} = 32^{\circ}\text{F}$ and boils at $100^{\circ}\text{C} = 212^{\circ}\text{F}$.

# Worked example
Convert $25^{\circ}\text{C}$ to Fahrenheit.
1. Multiply by $\frac{9}{5}$: $25 \times 9 = 225$, and $225 \div 5 = 45$.
2. Add 32: $45 + 32 = 77$.
3. $25^{\circ}\text{C} = 77^{\circ}\text{F}$.

# Tip
Going to Fahrenheit, multiply first, then add 32. Going to Celsius, subtract 32 first, then multiply by $\frac{5}{9}$.`,
  "6|geometry": r`# Big idea
We find areas of triangles, parallelograms, trapezoids and composite shapes, measure distances on the coordinate plane, and find volume with fractional edges and surface area using nets.

# Key words
- **Triangle area**: $A = \frac{1}{2}bh$.
- **Composite figure**: a shape made of simpler shapes.
- **Surface area**: the total area of all faces of a solid.

# Worked example
A shape is a rectangle 8 m by 5 m with a triangle on top whose base is 8 m and height is 3 m. Find its area.
1. Rectangle: $8 \times 5 = 40 \text{ m}^{2}$.
2. Triangle: $\frac{1}{2} \times 8 \times 3 = 12 \text{ m}^{2}$.
3. Add: $40 + 12 = 52$.
4. The area is $52 \text{ m}^{2}$.

# Tip
The height must be **perpendicular** to the base, not a slanted side.`,
  "6|data": r`# Big idea
Statistics describes data with a **center** (mean, median, mode) and a **spread** (range, interquartile range, mean absolute deviation). Dot plots, histograms and box plots show the shape of the data.

# Key words
- **Mean**: sum ÷ number of values.
- **Median**: the middle value when the data are in order.
- **Range**: maximum − minimum.

# Worked example
Find the mean, median, mode and range of 3, 7, 7, 9, 14.
1. Mean: $3 + 7 + 7 + 9 + 14 = 40$, and $40 \div 5 = 8$.
2. Median: the data are in order; the middle (3rd) value is 7.
3. Mode: 7 appears most often.
4. Range: $14 - 3 = 11$.

# Tip
Always order the data before finding the median or quartiles. With an even count, the median is the mean of the two middle values.`,
  "6|algebra": r`# Big idea
Algebra uses **variables** to stand for numbers. We evaluate powers and expressions, write expressions from words, use the distributive property and like terms to make equivalent expressions, and solve one-step equations and inequalities.

# Key words
- **Variable**: a letter standing for a number.
- **Like terms**: terms with the same variable part, like $3x$ and $5x$.
- **Inverse operation**: the operation that undoes another.

# Worked example
Solve $4x = 52$.
1. $x$ is multiplied by 4.
2. Undo it by dividing both sides by 4: $x = 52 \div 4$.
3. $x = 13$.
4. Check: $4 \times 13 = 52$. Yes.

# Tip
Whatever you do to one side of an equation, do to the other side too. In expressions, $3x$ means $3 \times x$, and $x^{2}$ means $x \times x$, not $2x$.`,
  "6|ratios": r`# Big idea
A **ratio** compares two amounts. We simplify ratios, build equivalent ratios with tables and tape diagrams, find **unit rates** and the best buy, and work with **percents**, which are ratios out of 100.

# Key words
- **Ratio**: a comparison like $3 : 2$.
- **Unit rate**: the amount for 1 unit, like cost per ounce.
- **Percent**: per hundred; $40\% = \frac{40}{100}$.

# Worked example
A 12-ounce bottle costs \$3.00 and a 20-ounce bottle costs \$4.40. Which is the better buy?
1. 12-ounce: $3.00 \div 12 = 0.25$, so 25 cents per ounce.
2. 20-ounce: $4.40 \div 20 = 0.22$, so 22 cents per ounce.
3. 22 cents is less than 25 cents.
4. The **20-ounce** bottle is the better buy.

# Tip
Keep the order of a ratio: "3 cats to 2 dogs" is $3 : 2$, not $2 : 3$.`,
  "6|integers": r`# Big idea
Numbers can be negative. Every number has an **opposite** the same distance from 0, and **absolute value** is that distance. We compare, order and plot rational numbers and reflect points across the axes.

# Key words
- **Opposite**: $-5$ is the opposite of $5$.
- **Absolute value**: distance from 0, so $|-7| = 7$.
- **Quadrant**: one of four regions of the coordinate plane.

# Worked example
Which is greater, $-3$ or $-8$? Then reflect $(3, -2)$ across the $x$-axis.
1. On a number line, $-3$ is to the right of $-8$.
2. Farther right means greater, so $-3 > -8$.
3. Reflecting across the $x$-axis keeps $x$ and changes the sign of $y$.
4. $(3, -2)$ becomes $(3, 2)$.

# Tip
A "bigger-looking" negative is smaller: $-8 < -3$. Absolute value is never negative.`,
  "6|numtheory": r`# Big idea
Every whole number greater than 1 is either prime or a product of primes. **Prime factorisation** writes it as that product and makes GCF and LCM quick. Divisibility rules let us test factors fast.

# Key words
- **Prime factorisation**: writing a number as a product of primes, like $60 = 2^{2} \times 3 \times 5$.
- **Divisible**: divides with no remainder.

# Worked example
Find the prime factorisation of 60.
1. $60 = 2 \times 30$.
2. $30 = 2 \times 15$.
3. $15 = 3 \times 5$, and 3 and 5 are prime.
4. So $60 = 2 \times 2 \times 3 \times 5 = 2^{2} \times 3 \times 5$.

# Tip
Divisibility rules: by 3 if the digit sum is divisible by 3; by 5 if it ends in 0 or 5; by 9 if the digit sum is divisible by 9.`,
  "6|finance": r`# Big idea
A **budget** plans how money will be used. Percents tell what share of income goes to each part. Unit prices help us choose the best buy.

# Key words
- **Income**: money received.
- **Budget category**: a part of the plan, such as food or savings.
- **Unit price**: price for one unit.

# Worked example
A family's monthly income is \$2,400. They plan 30% for housing. How much is that?
1. Write 30% as a decimal: 0.30.
2. Multiply: $0.30 \times 2400 = 720$.
3. They budget **\$720** for housing.

# Tip
All the percents in a full budget should add to 100%. Check: the dollar amounts should add to the total income.`,
  "6|mental": r`# Big idea
Benchmark percents (10%, 25%, 50% and others) are quick to find in your head and can be combined to make other percents.

# Key words
- $50\%$ = half. $25\%$ = a quarter. $10\%$ = divide by 10.
- $1\%$ = divide by 100.

# Worked example
Find $15\%$ of 60.
1. $10\%$ of 60 is $60 \div 10 = 6$.
2. $5\%$ is half of $10\%$: $6 \div 2 = 3$.
3. $15\% = 10\% + 5\%$, so $6 + 3 = 9$.

# Tip
$75\% = 50\% + 25\%$ and $20\% = 2 \times 10\%$. Build harder percents from easy ones.`,
  "7|fractions": r`# Big idea
Every fraction can be written as a decimal by dividing the numerator by the denominator. The decimal either **terminates** (ends) or **repeats** a pattern forever.

# Key words
- **Terminating decimal**: stops, like $0.375$.
- **Repeating decimal**: a block of digits repeats, like $0.\overline{6} = 0.666\ldots$
- A simplified fraction terminates only if its denominator has no prime factors other than 2 and 5.

# Worked example
Write $\frac{3}{8}$ as a decimal. Does it terminate?
1. Divide $3 \div 8$: 30 ÷ 8 = 3 remainder 6.
2. 60 ÷ 8 = 7 remainder 4; 40 ÷ 8 = 5 remainder 0.
3. The remainder is 0, so the division stops: $0.375$.
4. It **terminates** (and $8 = 2^{3}$ confirms it).

# Tip
For $\frac{1}{3}$, $\frac{2}{11}$ and so on, the remainders start repeating, so the digits repeat too.`,
  "7|measurement": r`# Big idea
We convert between metric and customary units using conversion factors, and convert **area and volume** units, where the factor is squared or cubed.

# Key words
- **Conversion factor**: a fraction equal to 1, like $\frac{3 \text{ ft}}{1 \text{ yd}}$.
- $1 \text{ in} = 2.54 \text{ cm}$; $1 \text{ mi} \approx 1.61 \text{ km}$.
- $1 \text{ yd}^{2} = 9 \text{ ft}^{2}$ because $3 \times 3 = 9$.

# Worked example
A room is 4 yd by 3 yd. What is its area in square feet?
1. Area in square yards: $4 \times 3 = 12 \text{ yd}^{2}$.
2. Each square yard is $3 \text{ ft} \times 3 \text{ ft} = 9 \text{ ft}^{2}$.
3. $12 \times 9 = 108$.
4. The area is $108 \text{ ft}^{2}$.

# Tip
Don't multiply area by 3 for yards to feet: square units need the factor twice, cubic units three times ($1 \text{ yd}^{3} = 27 \text{ ft}^{3}$).`,
  "7|geometry": r`# Big idea
This unit covers scale drawings, angle relationships (complementary, supplementary, vertical, adjacent), circles (circumference and area, exact and approximate), and volume and surface area of prisms.

# Key words
- **Circumference**: $C = 2\pi r = \pi d$.
- **Area of a circle**: $A = \pi r^{2}$.
- **Supplementary**: adding to $180^{\circ}$.

# Worked example
A circle has radius 6 cm. Find its circumference and area, using $\pi \approx 3.14$.
1. $C = 2 \times \pi \times 6 = 12\pi$.
2. $12 \times 3.14 = 37.68$, so $C \approx 37.68$ cm.
3. $A = \pi \times 6^{2} = 36\pi$.
4. $36 \times 3.14 = 113.04$, so $A \approx 113.04 \text{ cm}^{2}$.

# Tip
Read carefully: if the diameter is given, halve it before using $\pi r^{2}$. Leave answers "in terms of $\pi$" when asked, like $36\pi$.`,
  "7|data": r`# Big idea
We use random samples to make predictions about populations and compare groups with mean and MAD. **Probability** measures how likely an event is, from 0 (impossible) to 1 (certain), for single and compound events.

# Key words
- **Probability**: $P(\text{event}) = \dfrac{\text{favorable outcomes}}{\text{total outcomes}}$ when outcomes are equally likely.
- **Complement**: $P(\text{not } A) = 1 - P(A)$.
- **Sample space**: the list of all possible outcomes.

# Worked example
A bag has 3 red, 5 blue and 2 green marbles. Find $P(\text{blue})$ and $P(\text{not green})$.
1. Total marbles: $3 + 5 + 2 = 10$.
2. $P(\text{blue}) = \frac{5}{10} = \frac{1}{2}$.
3. $P(\text{green}) = \frac{2}{10}$, so $P(\text{not green}) = 1 - \frac{2}{10} = \frac{8}{10} = \frac{4}{5}$.

# Tip
Experimental probability (from trials) gets closer to the theoretical probability as the number of trials grows.`,
  "7|algebra": r`# Big idea
We work with expressions that include negatives, factor out a GCF, and solve **two-step equations and inequalities**, including word problems and graphing solutions on a number line.

# Key words
- **Two-step equation**: needs two inverse operations, like $3x + 4 = 19$.
- **Inequality**: uses $<, >, \le, \ge$.
- **Flip rule**: multiplying or dividing an inequality by a negative reverses the sign.

# Worked example
A gym charges a \$25 sign-up fee plus \$8 per visit. Maya paid \$81. How many visits?
1. Equation: $25 + 8v = 81$.
2. Subtract 25 from both sides: $8v = 56$.
3. Divide both sides by 8: $v = 7$.
4. Check: $25 + 8 \times 7 = 25 + 56 = 81$. Maya made **7** visits.

# Tip
Undo addition or subtraction first, then multiplication or division. For $-2x > 6$, dividing by $-2$ gives $x < -3$.`,
  "7|ratios": r`# Big idea
In a **proportional relationship**, $y = kx$: the ratio $\frac{y}{x}$ is always the same constant $k$. We find $k$ from tables, graphs and words, solve proportion problems, and work with percent increase, decrease and error.

# Key words
- **Constant of proportionality** $k$: the unit rate $\frac{y}{x}$.
- **Percent change**: $\dfrac{\text{amount of change}}{\text{original}} \times 100\%$.
- A proportional graph is a straight line through the origin.

# Worked example
A price rises from \$40 to \$50. What is the percent increase?
1. Amount of change: $50 - 40 = 10$.
2. Divide by the **original**: $\frac{10}{40} = 0.25$.
3. Convert to a percent: $0.25 = 25\%$.
4. The price increased by **25%**.

# Tip
Always divide by the original amount, not the new one. $\frac{10}{50}$ would wrongly give 20%.`,
  "7|integers": r`# Big idea
We add, subtract, multiply and divide **integers** and other rational numbers, use the order of operations with negatives, and solve real-world problems with them.

# Key words
- **Subtracting a negative**: same as adding, $a - (-b) = a + b$.
- **Sign rules**: same signs multiply or divide to positive; different signs give negative.
- **Rational number**: any number that can be written as a fraction.

# Worked example
Evaluate $-3 \times (4 - 9) + (-10) \div 2$.
1. Brackets: $4 - 9 = -5$.
2. Multiply: $-3 \times (-5) = 15$.
3. Divide: $(-10) \div 2 = -5$.
4. Add: $15 + (-5) = 10$.

# Tip
For adding integers with different signs, subtract the absolute values and keep the sign of the number with the larger absolute value: $-8 + 5 = -3$.`,
  "7|discrete": r`# Big idea
**Sets** are collections of items. Venn diagrams show how sets overlap, and the **fundamental counting principle** counts choices by multiplying.

# Key words
- **Union** ($A \cup B$): items in $A$ or $B$ or both.
- **Intersection** ($A \cap B$): items in both.
- **Counting principle**: $m$ choices then $n$ choices give $m \times n$ outcomes.

# Worked example
Of 30 students, 18 play soccer, 12 play basketball and 5 play both. How many play neither?
1. Soccer only: $18 - 5 = 13$.
2. Basketball only: $12 - 5 = 7$.
3. At least one sport: $13 + 7 + 5 = 25$.
4. Neither: $30 - 25 = 5$ students.

# Tip
Fill in the overlap of a Venn diagram first, then the "only" parts. Otherwise the overlap gets counted twice.`,
  "7|numtheory": r`# Big idea
**Clock arithmetic** works with remainders: after reaching 12 on a clock, the count starts again. Remainders answer questions about repeating cycles.

# Key words
- **Remainder**: what is left after dividing.
- **Cycle**: a pattern that repeats after a fixed number of steps.

# Worked example
It is 9 o'clock. What time will the clock show 50 hours from now?
1. The clock repeats every 12 hours.
2. $50 \div 12 = 4$ remainder 2 (since $4 \times 12 = 48$).
3. The 4 full cycles change nothing; only 2 hours matter.
4. $9 + 2 = 11$, so it will show **11 o'clock**.

# Tip
For days of the week, use cycles of 7: 100 days after a Monday is 2 days later ($100 = 14 \times 7 + 2$), a Wednesday.`,
  "7|finance": r`# Big idea
Percents run everyday money: **discounts** lower a price, **sales tax**, **tips** and **markups** raise it, and **simple interest** grows savings or loans.

# Key words
- **Discount**: an amount taken off the price.
- **Sales tax**: a percent added to the price.
- **Simple interest**: $I = Prt$ (principal × rate × time in years).

# Worked example
A \$80 jacket is 25% off, then 6% sales tax is added. What is the total?
1. Discount: $0.25 \times 80 = 20$, so the sale price is $80 - 20 = 60$.
2. Tax: $0.06 \times 60 = 3.60$.
3. Total: $60 + 3.60 = 63.60$.
4. The jacket costs **\$63.60**.

# Tip
Apply the discount first, then tax on the sale price. For simple interest, write the rate as a decimal: 4% = 0.04.`,
  "7|mental": r`# Big idea
There is a neat shortcut for squaring any number that ends in 5.

# Key words
- **Square**: a number times itself, $n^{2}$.
- **Rule**: for a number "$a$5", multiply $a$ by $a + 1$, then write 25 after it.

# Worked example
Find $35^{2}$.
1. The tens part is 3.
2. Multiply 3 by the next number: $3 \times 4 = 12$.
3. Write 25 after it: 1225.
4. So $35^{2} = 1225$.

# Tip
It works because $(10a + 5)^{2} = 100a(a + 1) + 25$. Try $85^{2}$: $8 \times 9 = 72$, so 7,225.`,
  "8|number": r`# Big idea
**Scientific notation** writes very large or very small numbers as a number from 1 to less than 10 times a power of 10. It makes comparing and calculating with such numbers easy.

# Key words
- **Scientific notation**: $a \times 10^{n}$ with $1 \le a < 10$.
- **Positive exponent**: a big number; **negative exponent**: a small number.

# Worked example
Find $(3 \times 10^{4}) \times (4 \times 10^{5})$ in scientific notation.
1. Multiply the numbers: $3 \times 4 = 12$.
2. Multiply the powers by adding exponents: $10^{4} \times 10^{5} = 10^{9}$.
3. $12 \times 10^{9}$ is not in proper form, since 12 is 10 or more.
4. $12 = 1.2 \times 10^{1}$, so the answer is $1.2 \times 10^{10}$.

# Tip
To compare, look at the exponents first; only if they match do you compare the front numbers.`,
  "8|measurement": r`# Big idea
A **rate** can be converted to other units by multiplying by conversion factors so that unwanted units cancel.

# Key words
- **Rate**: a ratio of two different units, like miles per hour.
- **Conversion factor**: a fraction equal to 1, such as $\frac{5280 \text{ ft}}{1 \text{ mi}}$.

# Worked example
Convert 60 miles per hour to feet per second.
1. Miles to feet: $60 \times 5280 = 316800$ feet per hour.
2. Hours to seconds: 1 hour $= 3600$ seconds.
3. $316800 \div 3600 = 88$.
4. 60 mi/h $= 88$ ft/s.

# Tip
Write the units in every step. If a unit does not cancel, the factor is upside down.`,
  "8|geometry": r`# Big idea
The **Pythagorean theorem** finds missing sides and distances in right triangles. We also study transformations (translations, reflections, rotations, dilations), angle facts for triangles and parallel lines, and volumes of cylinders, cones and spheres.

# Key words
- **Hypotenuse**: the longest side of a right triangle, opposite the right angle.
- **Pythagorean theorem**: $a^{2} + b^{2} = c^{2}$.
- **Dilation**: a resize by a scale factor.

# Worked example
A right triangle has legs 9 and 12. Find the hypotenuse.
1. $a^{2} + b^{2} = c^{2}$: $9^{2} + 12^{2} = c^{2}$.
2. $81 + 144 = 225$.
3. $c = \sqrt{225} = 15$.
4. The hypotenuse is **15**.

# Tip
Only $c$ is the hypotenuse. For a missing leg, subtract: $b^{2} = c^{2} - a^{2}$.`,
  "8|data": r`# Big idea
**Scatter plots** show how two variables are related. A line of best fit summarizes the trend and its slope tells the rate of change. Two-way tables organize data about two categories and give relative frequencies.

# Key words
- **Positive association**: as one variable increases, the other tends to increase.
- **Line of best fit**: a line close to most of the points.
- **Relative frequency**: a count divided by a total.

# Worked example
A trend line for test scores is $y = 2.5x + 40$, where $x$ is hours studied. Predict the score for 8 hours.
1. Substitute $x = 8$: $y = 2.5 \times 8 + 40$.
2. $2.5 \times 8 = 20$.
3. $20 + 40 = 60$.
4. The predicted score is **60**.

# Tip
The slope (2.5 here) means each extra hour adds about 2.5 points. Predictions far outside the data range are unreliable.`,
  "8|algebra": r`# Big idea
This is a big unit with four threads: **exponent rules**, solving **multi-step linear equations**, **functions** and their slope and intercept, and **systems** of two linear equations.

# Key words
- **Slope**: $m = \dfrac{y_2 - y_1}{x_2 - x_1}$, the rate of change.
- **Slope-intercept form**: $y = mx + b$.
- **System**: two equations solved together; the solution makes both true.

# Worked example
Solve the system $y = 2x + 1$ and $x + y = 10$.
1. Substitute $2x + 1$ for $y$: $x + (2x + 1) = 10$.
2. Combine: $3x + 1 = 10$, so $3x = 9$ and $x = 3$.
3. Find $y$: $y = 2 \times 3 + 1 = 7$.
4. The solution is $(3, 7)$. Check: $3 + 7 = 10$.

# Tip
Exponent rules: multiply powers by adding exponents ($x^{3} \cdot x^{4} = x^{7}$); a power of a power multiplies them ($(x^{2})^{3} = x^{6}$); $x^{0} = 1$.`,
  "8|integers": r`# Big idea
**Rational** numbers can be written as fractions (including repeating decimals). **Irrational** numbers, like $\sqrt{2}$ and $\pi$, cannot. We estimate square roots, find square and cube roots, and convert repeating decimals to fractions.

# Key words
- **Square root**: $\sqrt{49} = 7$ because $7^{2} = 49$.
- **Cube root**: $\sqrt[3]{64} = 4$ because $4^{3} = 64$.
- **Irrational**: a decimal that never ends and never repeats.

# Worked example
Between which two whole numbers is $\sqrt{50}$, and which is it closer to?
1. Perfect squares near 50: $7^{2} = 49$ and $8^{2} = 64$.
2. $49 < 50 < 64$, so $7 < \sqrt{50} < 8$.
3. 50 is much closer to 49 than to 64.
4. $\sqrt{50}$ is a little more than 7 (about 7.07).

# Tip
$\sqrt{50}$ is irrational because 50 is not a perfect square. $\sqrt{49}$ is rational.`,
  "8|discrete": r`# Big idea
Logic studies **statements** that are true or false, joined by "and", "or" and "if... then". We also write numbers in **binary** (base 2), the language of computers.

# Key words
- **Conditional**: "if $p$, then $q$"; its **contrapositive** "if not $q$, then not $p$" has the same truth value.
- **Binary place values**: 1, 2, 4, 8, 16, 32...

# Worked example
Convert the binary number 1011 to decimal.
1. Label places from the right: 1, 2, 4, 8.
2. The digits are 1 (8s), 0 (4s), 1 (2s), 1 (1s).
3. $8 + 0 + 2 + 1 = 11$.
4. $1011_2 = 11$.

# Tip
"$p$ and $q$" is true only when both are true; "$p$ or $q$" is true when at least one is true.`,
  "8|numtheory": r`# Big idea
Prime factorisation unlocks many number puzzles: counting divisors, finding patterns in the last digits of powers, and recognizing squares, cubes, primes and perfect numbers.

# Key words
- **Number of divisors**: if $n = p^{a} q^{b}$, it has $(a + 1)(b + 1)$ divisors.
- **Last-digit cycle**: the last digits of powers repeat, e.g. powers of 7 end in 7, 9, 3, 1, ...
- **Perfect number**: equals the sum of its divisors other than itself (6 = 1 + 2 + 3).

# Worked example
How many divisors does 72 have?
1. Factor: $72 = 8 \times 9 = 2^{3} \times 3^{2}$.
2. Add 1 to each exponent: $3 + 1 = 4$ and $2 + 1 = 3$.
3. Multiply: $4 \times 3 = 12$.
4. 72 has **12** divisors.

# Tip
For the last digit of $7^{23}$: the cycle length is 4 and $23 \div 4$ leaves remainder 3, so use the 3rd term of 7, 9, 3, 1: the last digit is 3.`,
  "8|finance": r`# Big idea
**Gross pay** is what you earn before deductions; **net pay** is what you take home. Businesses compare costs and revenue to find **profit** and the **break-even** point.

# Key words
- **Deductions**: taxes and other amounts taken from pay.
- **Profit**: revenue − cost.
- **Break-even**: the point where revenue equals cost (profit is 0).

# Worked example
A stand has \$200 of fixed costs. Each item costs \$3 to make and sells for \$8. How many must be sold to break even?
1. Profit per item: $8 - 3 = 5$ dollars.
2. The fixed costs must be covered: $5n = 200$.
3. $n = 200 \div 5 = 40$.
4. The stand breaks even at **40 items**.

# Tip
Check: revenue $40 \times 8 = 320$; cost $200 + 40 \times 3 = 320$. Equal, so profit is 0.`,
  "9|data": r`# Big idea
Scatter plots of two variables can show a **correlation**. A line of fit models the trend and lets us make predictions, but a correlation alone does not prove that one variable causes the other.

# Key words
- **Correlation coefficient** $r$: a number from $-1$ to $1$; close to $\pm 1$ means a strong linear relationship.
- **Line of fit**: a line $y = mx + b$ that follows the trend.
- **Causation**: one variable directly changes the other.

# Worked example
The line of fit for cups of cocoa sold ($y$) against outdoor temperature in °F ($x$) is $y = -0.8x + 60$. Predict sales at $40^{\circ}$F.
1. Substitute $x = 40$: $y = -0.8 \times 40 + 60$.
2. $-0.8 \times 40 = -32$.
3. $-32 + 60 = 28$.
4. The model predicts about **28 cups**.

# Tip
A negative slope means a negative correlation. Ice cream sales and sunburns are correlated, but both are caused by hot weather, not by each other.`,
  "9|algebra": r`# Big idea
Algebra 1 covers several big threads: solving **linear equations and inequalities** (including absolute value), **lines and functions**, **systems**, **exponents and polynomials**, **factoring**, **quadratics**, **radicals**, and **exponential functions and sequences**. Each thread is about writing a relationship as an equation and solving it step by step.

# Key words
- **Quadratic equation**: $ax^{2} + bx + c = 0$.
- **Quadratic formula**: $x = \dfrac{-b \pm \sqrt{b^{2} - 4ac}}{2a}$.
- **Discriminant**: $b^{2} - 4ac$; it tells how many real solutions there are.

# Worked example
Solve $2x^{2} + 3x - 2 = 0$.
1. Identify $a = 2$, $b = 3$, $c = -2$.
2. Discriminant: $3^{2} - 4(2)(-2) = 9 + 16 = 25$.
3. $x = \dfrac{-3 \pm \sqrt{25}}{2 \cdot 2} = \dfrac{-3 \pm 5}{4}$.
4. $x = \frac{2}{4} = \frac{1}{2}$ or $x = \frac{-8}{4} = -2$.

# Tip
Check by factoring when you can: $(2x - 1)(x + 2) = 0$ gives the same roots. With inequalities, flip the sign when you multiply or divide by a negative.`,
  "9|finance": r`# Big idea
**Depreciation** is the loss of value over time, like a car worth less each year. With a constant percent loss, the value follows an exponential decay model.

# Key words
- **Depreciation rate**: the percent of value lost each year.
- **Decay model**: $V = P(1 - r)^{t}$.
- **Straight-line depreciation**: the same dollar amount lost each year.

# Worked example
A car bought for \$20,000 loses 15% of its value each year. What is it worth after 2 years?
1. Each year it keeps $100\% - 15\% = 85\%$, so multiply by 0.85.
2. $V = 20000 \times 0.85^{2}$.
3. $0.85^{2} = 0.7225$.
4. $20000 \times 0.7225 = 14450$. The car is worth **\$14,450**.

# Tip
Don't subtract 15% twice from the original (that gives \$14,000). The second year's loss is 15% of the already lower value.`,
  "10|geometry": r`# Big idea
Geometry builds a system of facts: angle relationships, triangle congruence and similarity, coordinate geometry, polygons, circles, right-triangle shortcuts, volume and surface area, and transformations. Proofs connect each fact to reasons.

# Key words
- **Midpoint**: $\left(\dfrac{x_1 + x_2}{2}, \dfrac{y_1 + y_2}{2}\right)$.
- **Distance formula**: $d = \sqrt{(x_2 - x_1)^{2} + (y_2 - y_1)^{2}}$.
- **Similar**: same shape, proportional sides.

# Worked example
For $A(-1, 2)$ and $B(5, 10)$, find the midpoint and the length of $\overline{AB}$.
1. Midpoint: $\left(\frac{-1 + 5}{2}, \frac{2 + 10}{2}\right) = (2, 6)$.
2. Differences: $5 - (-1) = 6$ and $10 - 2 = 8$.
3. $d = \sqrt{6^{2} + 8^{2}} = \sqrt{36 + 64} = \sqrt{100}$.
4. $AB = 10$.

# Tip
The interior angles of an $n$-sided polygon add to $(n - 2) \times 180^{\circ}$: a hexagon has $720^{\circ}$.`,
  "10|data": r`# Big idea
We measure spread with **variance** and **standard deviation**, compare values with **z-scores**, and find probabilities with two-way tables, the addition and multiplication rules, and areas (geometric probability).

# Key words
- **Standard deviation** $\sigma$: the typical distance of values from the mean.
- **z-score**: $z = \dfrac{x - \mu}{\sigma}$, how many standard deviations a value is from the mean.
- **Addition rule**: $P(A \text{ or } B) = P(A) + P(B) - P(A \text{ and } B)$.

# Worked example
Test scores have mean 70 and standard deviation 8. What is the z-score of 86?
1. Subtract the mean: $86 - 70 = 16$.
2. Divide by the standard deviation: $16 \div 8 = 2$.
3. $z = 2$: the score is **2 standard deviations above** the mean.

# Tip
A negative z-score means below the mean. For independent events, $P(A \text{ and } B) = P(A) \cdot P(B)$.`,
  "10|algebra": r`# Big idea
This unit reviews the key vocabulary of Algebra 1 and Geometry. Knowing exactly what a word means helps you read problems correctly.

# Key words
- **Function**: each input has exactly one output.
- **Polynomial**: a sum of terms like $3x^{2}$; a **trinomial** has three terms.
- **Congruent**: same shape and same size. **Similar**: same shape, possibly a different size.
- **Hypotenuse**: the side opposite the right angle.

# Worked example
Name the expression $4x^{2} - 7x + 1$ by degree and number of terms.
1. Count the terms: $4x^{2}$, $-7x$, $1$. That is 3 terms, so it is a **trinomial**.
2. The highest power of $x$ is 2, so the degree is 2: it is **quadratic**.
3. It is a **quadratic trinomial**.

# Tip
When two words seem close (congruent vs similar, perpendicular vs parallel), ask what exactly is required: equal size? a right angle?`,
  "10|trig": r`# Big idea
In a right triangle, the ratios of sides depend only on the angle. **Sine, cosine and tangent** let us find a missing side from an angle, or a missing angle from two sides (using inverse trig).

# Key words
- $\sin \theta = \dfrac{\text{opposite}}{\text{hypotenuse}}$, $\cos \theta = \dfrac{\text{adjacent}}{\text{hypotenuse}}$, $\tan \theta = \dfrac{\text{opposite}}{\text{adjacent}}$.
- **Inverse trig**: $\theta = \sin^{-1}(\text{ratio})$ finds the angle.

# Worked example
A right triangle has a $35^{\circ}$ angle and a hypotenuse of 20. Find the side opposite the angle.
1. Opposite and hypotenuse are involved, so use sine.
2. $\sin 35^{\circ} = \dfrac{x}{20}$.
3. $x = 20 \sin 35^{\circ} \approx 20 \times 0.5736$.
4. $x \approx 11.47$.

# Tip
Make sure your calculator is in **degree** mode. Label the sides from the angle's point of view before choosing a ratio.`,
  "10|finance": r`# Big idea
**Inflation** is the general rise in prices over time. A constant inflation rate means prices grow exponentially, so the same money buys less each year.

# Key words
- **Inflation rate**: the yearly percent increase in prices.
- **Growth model**: $\text{future price} = \text{price} \times (1 + r)^{t}$.
- **Purchasing power**: how much a sum of money can buy.

# Worked example
An item costs \$50 today. With 4% inflation per year, what will it cost in 2 years?
1. Each year, multiply by $1 + 0.04 = 1.04$.
2. Price $= 50 \times 1.04^{2}$.
3. $1.04^{2} = 1.0816$.
4. $50 \times 1.0816 = 54.08$. It will cost about **\$54.08**.

# Tip
Two years of 4% is more than 8% in total (here 8.16%), because the second increase applies to the higher price.`,
  "11|data": r`# Big idea
We count outcomes with **permutations** (order matters) and **combinations** (order does not), use them for probabilities, test whether events are independent, apply the 68-95-99.7 rule for normal data, and find **expected value**.

# Key words
- **Combinations**: $\binom{n}{r} = \dfrac{n!}{r!(n - r)!}$.
- **Independent**: $P(A \text{ and } B) = P(A) \cdot P(B)$.
- **Expected value**: the long-run average, $\sum x \cdot P(x)$.

# Worked example
A game costs \$3 to play. You win \$10 with probability $\frac{1}{5}$; otherwise you win nothing. What is the expected value of playing?
1. Expected winnings: $10 \times \frac{1}{5} + 0 \times \frac{4}{5} = 2$.
2. Subtract the cost: $2 - 3 = -1$.
3. The expected value is **minus \$1** per game: on average you lose a dollar each time.

# Tip
Choosing a 3-person committee from 8 people is a combination: $\binom{8}{3} = 56$. Electing a president, vice president and secretary is a permutation: $8 \times 7 \times 6 = 336$.`,
  "11|algebra": r`# Big idea
Algebra 2 extends algebra to **complex numbers**, **polynomial** and **rational** functions, radical equations, function composition, inverses and transformations, **logarithms** and exponential equations, **series**, **matrices**, and circles.

# Key words
- **Imaginary unit**: $i = \sqrt{-1}$, so $i^{2} = -1$.
- **Logarithm**: $\log_b x = y$ means $b^{y} = x$.
- **Inverse function**: undoes the original function.

# Worked example
Multiply $(2 + 3i)(1 - 4i)$.
1. Expand: $2 \cdot 1 + 2(-4i) + 3i \cdot 1 + 3i(-4i)$.
2. $= 2 - 8i + 3i - 12i^{2}$.
3. Replace $i^{2}$ with $-1$: $-12i^{2} = 12$.
4. Combine: $2 + 12 - 5i = 14 - 5i$.

# Tip
Always simplify $i^{2} = -1$ at the end. For logs, rewrite in exponential form when stuck: $\log_2 32 = 5$ because $2^{5} = 32$.`,
  "11|finance": r`# Big idea
**Compound interest** earns interest on earlier interest, so savings (and debts) grow faster than with simple interest. Credit cards charge compound interest on unpaid balances.

# Key words
- **Compound interest**: $A = P\left(1 + \dfrac{r}{n}\right)^{nt}$.
- **APR**: annual percentage rate.
- **Minimum payment**: the smallest amount a card requires each month.

# Worked example
\$1,000 is invested at 5% interest compounded once a year. What is it worth after 3 years?
1. $A = 1000(1 + 0.05)^{3}$.
2. $1.05^{3} = 1.157625$.
3. $1000 \times 1.157625 = 1157.625$.
4. Round to cents: **\$1,157.63**.

# Tip
Monthly compounding uses $n = 12$: divide the rate by 12 and multiply the years by 12. Paying only the minimum on a card makes the balance shrink very slowly.`,
  "12|data": r`# Big idea
We use the **sample standard deviation**, normal distribution percentages, counting methods and the **binomial distribution** to describe data and calculate probabilities.

# Key words
- **Sample standard deviation**: $s = \sqrt{\dfrac{\sum (x - \overline{x})^{2}}{n - 1}}$.
- **Binomial probability**: $P(X = k) = \binom{n}{k} p^{k} (1 - p)^{n - k}$.
- **Trial**: one repetition with two outcomes, success or failure.

# Worked example
A fair coin is tossed 4 times. What is the probability of exactly 2 heads?
1. $n = 4$, $k = 2$, $p = 0.5$.
2. $\binom{4}{2} = 6$.
3. $p^{2}(1 - p)^{2} = 0.25 \times 0.25 = 0.0625$.
4. $P(X = 2) = 6 \times 0.0625 = 0.375$.

# Tip
The binomial model needs a fixed number of independent trials with the same success probability each time.`,
  "12|trig": r`# Big idea
Precalculus extends trigonometry beyond right triangles: radians and the unit circle, graphs of sinusoids, identities and equations, the laws of sines and cosines, vectors, polar form, conic sections, parametric equations, and a first look at limits and asymptotes.

# Key words
- **Radian**: $180^{\circ} = \pi$ radians.
- **Law of cosines**: $c^{2} = a^{2} + b^{2} - 2ab\cos C$.
- **Unit circle**: $(\cos \theta, \sin \theta)$ for any angle $\theta$.

# Worked example
A triangle has sides $a = 5$ and $b = 7$ with included angle $C = 60^{\circ}$. Find side $c$.
1. $c^{2} = 5^{2} + 7^{2} - 2(5)(7)\cos 60^{\circ}$.
2. $\cos 60^{\circ} = \frac{1}{2}$, so $2(5)(7)\cdot\frac{1}{2} = 35$.
3. $c^{2} = 25 + 49 - 35 = 39$.
4. $c = \sqrt{39} \approx 6.24$.

# Tip
Use the law of cosines for two sides and the included angle (or three sides); use the law of sines when you know an angle and its opposite side.`,
  "12|finance": r`# Big idea
Money can grow by **continuous compounding** ($A = Pe^{rt}$) or by making **regular deposits** into an account that earns interest (an annuity).

# Key words
- **Continuous compounding**: $A = Pe^{rt}$, where $e \approx 2.71828$.
- **Future value of regular deposits**: $FV = d \cdot \dfrac{(1 + i)^{n} - 1}{i}$, with deposit $d$, rate per period $i$ and $n$ deposits.

# Worked example
\$100 is deposited at the end of every month into an account paying 6% a year, compounded monthly. How much is there after 12 months?
1. Monthly rate: $i = 0.06 \div 12 = 0.005$; $n = 12$.
2. $(1.005)^{12} \approx 1.0616778$.
3. $\dfrac{1.0616778 - 1}{0.005} \approx 12.33556$.
4. $FV \approx 100 \times 12.33556 \approx 1233.56$, about **\$1,233.56**.

# Tip
Of that \$1,233.56, only \$1,200 was deposited; the extra \$33.56 is interest. Keep many decimal places until the last step.`,
  "college|measurement": r`# Big idea
**Dimensional analysis** converts units by multiplying by fractions equal to 1, arranged so unwanted units cancel. It also checks whether a formula's units make sense.

# Key words
- **Unit factor**: a fraction like $\dfrac{1000 \text{ m}}{1 \text{ km}}$, equal to 1.
- **Cancel**: a unit on the top and bottom divides out.

# Worked example
Convert 72 km/h to meters per second.
1. Write $72 \dfrac{\text{km}}{\text{h}} \times \dfrac{1000 \text{ m}}{1 \text{ km}} \times \dfrac{1 \text{ h}}{3600 \text{ s}}$.
2. km and h cancel, leaving m/s.
3. $72 \times 1000 = 72000$, and $72000 \div 3600 = 20$.
4. 72 km/h $= 20$ m/s.

# Tip
If the final units are not what you want, a factor is upside down. For squared units, use the factor twice.`,
  "college|data": r`# Big idea
Statistics for college covers regression and correlation, sampling distributions and the Central Limit Theorem, confidence intervals, hypothesis tests (z, t, chi-square), Bayes' theorem, and common distributions (normal, Poisson).

# Key words
- **Standard error**: $\dfrac{\sigma}{\sqrt{n}}$, the spread of the sample mean.
- **Confidence interval**: estimate $\pm$ (critical value)(standard error).
- **p-value**: the probability of results at least this extreme if the null hypothesis is true.

# Worked example
A sample of $n = 100$ has mean $\overline{x} = 50$ and the population standard deviation is $\sigma = 10$. Build a 95% confidence interval for the mean.
1. Standard error: $\dfrac{10}{\sqrt{100}} = 1$.
2. For 95%, the critical value is $z = 1.96$.
3. Margin of error: $1.96 \times 1 = 1.96$.
4. Interval: $50 \pm 1.96$, that is $(48.04, 51.96)$.

# Tip
A 95% interval does not mean a 95% chance the true mean is inside this particular interval; it describes how often the method captures it.`,
  "college|calculus": r`# Big idea
Calculus studies change. **Limits** define continuity and the **derivative** (instantaneous rate of change). **Integrals** add up accumulated change and areas. The course extends to series, differential equations and functions of several variables.

# Key words
- **Derivative**: $f'(x)$, the slope of the tangent line; power rule $\frac{d}{dx} x^{n} = nx^{n - 1}$.
- **Antiderivative**: a function whose derivative is the given one.
- **Fundamental Theorem**: $\int_{a}^{b} f(x)\,dx = F(b) - F(a)$, where $F' = f$.

# Worked example
Evaluate $\int_{0}^{2} (3x^{2} + 1)\,dx$.
1. Find an antiderivative: $F(x) = x^{3} + x$.
2. $F(2) = 8 + 2 = 10$.
3. $F(0) = 0$.
4. $\int_{0}^{2} (3x^{2} + 1)\,dx = 10 - 0 = 10$.

# Tip
Check an antiderivative by differentiating it: $\frac{d}{dx}(x^{3} + x) = 3x^{2} + 1$. For indefinite integrals, remember $+ C$.`,
  "college|discrete": r`# Big idea
Discrete mathematics studies countable structures: sets and logic, counting techniques, recurrence relations, number bases, relations and functions, graphs and trees, and the growth rates of algorithms.

# Key words
- **Inclusion-exclusion**: $|A \cup B| = |A| + |B| - |A \cap B|$.
- **Graph**: vertices joined by edges; the **handshake lemma** says degrees sum to twice the number of edges.
- **Recurrence**: a sequence defined from earlier terms.

# Worked example
How many integers from 1 to 100 are divisible by 2 or 3?
1. Divisible by 2: $100 \div 2 = 50$.
2. Divisible by 3: 33 (since $3 \times 33 = 99$).
3. Divisible by both, i.e. by 6: 16 (since $6 \times 16 = 96$).
4. $50 + 33 - 16 = 67$.

# Tip
When "or" appears in a counting problem, look for an overlap that would be counted twice.`,
  "college|linalg": r`# Big idea
Linear algebra studies vectors, matrices and linear transformations: operations, determinants and inverses, solving systems by row reduction, rank and independence, projections, and eigenvalues and eigenvectors.

# Key words
- **Determinant**: for $\mat{a,b;c,d}$, $\det = ad - bc$; nonzero means the matrix is invertible.
- **Eigenvalue**: a number $\lambda$ with $A\vec{v} = \lambda \vec{v}$ for some nonzero $\vec{v}$.
- **Characteristic equation**: $\det(A - \lambda I) = 0$.

# Worked example
Find the eigenvalues of $A = \mat{2,1;1,2}$.
1. $A - \lambda I = \mat{2 - \lambda,1;1,2 - \lambda}$.
2. Determinant: $(2 - \lambda)^{2} - 1 = 0$.
3. Expand: $\lambda^{2} - 4\lambda + 3 = 0$, so $(\lambda - 1)(\lambda - 3) = 0$.
4. The eigenvalues are $\lambda = 1$ and $\lambda = 3$.

# Tip
Check: the eigenvalues add to the trace ($2 + 2 = 4$) and multiply to the determinant ($4 - 1 = 3$).`,
  "college|numtheory": r`# Big idea
Number theory studies divisibility and remainders. The **Euclidean algorithm** finds GCDs, modular arithmetic works with remainders, and theorems by Fermat and Euler power modern cryptography such as RSA.

# Key words
- **Congruence**: $a \equiv b \quad (\text{mod } n)$ means $n$ divides $a - b$.
- **Modular inverse**: $a^{-1}$ with $a \cdot a^{-1} \equiv 1 \quad (\text{mod } n)$; exists when $\text{gcd}(a, n) = 1$.
- **Euler's totient** $\phi(n)$: how many numbers from 1 to $n$ are coprime to $n$.

# Worked example
Find $\text{gcd}(252, 198)$ with the Euclidean algorithm.
1. $252 = 1 \times 198 + 54$.
2. $198 = 3 \times 54 + 36$.
3. $54 = 1 \times 36 + 18$.
4. $36 = 2 \times 18 + 0$. The last nonzero remainder is **18**.

# Tip
Running the steps backward (the extended algorithm) writes the GCD as a combination of the two numbers, which gives modular inverses.`,
  "college|finance": r`# Big idea
A standard loan is repaid with equal monthly payments. Each payment covers that month's interest and pays down part of the balance. The **total interest** is everything paid minus the amount borrowed.

# Key words
- **Payment formula**: $M = \dfrac{Pi}{1 - (1 + i)^{-n}}$, with principal $P$, monthly rate $i$ and $n$ payments.
- **Amortization**: paying off a loan gradually.

# Worked example
Find the monthly payment on a \$10,000 loan at 6% a year for 3 years, and the total interest.
1. $i = 0.06 \div 12 = 0.005$ and $n = 36$.
2. $(1.005)^{-36} \approx 0.835645$, so the denominator is $1 - 0.835645 = 0.164355$.
3. $M = \dfrac{10000 \times 0.005}{0.164355} \approx 304.22$ dollars.
4. Total paid: $36 \times 304.22 = 10951.92$; total interest $\approx$ **\$951.92**.

# Tip
A longer loan lowers the monthly payment but raises the total interest.`,
};

export const SKILL_LESSONS = {
  "pk-fingers": r`Our fingers help us count. One hand has **5** fingers. Two hands have **10** fingers.

When one whole hand is up, you know it is 5. You do not need to count it.

# Example
How many fingers? One whole hand and 2 more fingers are up.
1. The whole hand is 5.
2. Count on the other fingers: 6, 7.
3. There are **7** fingers.

# Tip
Start at 5 for a full hand. Then count on.`,
  "pk-add-pics-5": r`**Putting together** means we join two groups. Then we find how many there are **in all**.

Count the first group. Then keep counting the second group. The last number you say is how many in all.

# Example
1 duck is in the pond. 3 more ducks come. How many ducks in all?
1. Count the first duck: 1.
2. Keep counting the new ducks: 2, 3, 4.
3. There are **4** ducks in all.
4. We write $1 + 3 = 4$.

# Tip
The plus sign $+$ means put together.`,
  "pk-take-away-5": r`**Taking away** means some things go. We find how many are **left**.

Cross out the ones that go away. Then count the ones that stay.

# Example
There are 4 cookies. You eat 1. How many are left?
1. Show 4 cookies.
2. Cross out 1 cookie.
3. Count the rest: 1, 2, 3.
4. There are **3** cookies left. We write $4 - 1 = 3$.

# Tip
The minus sign $-$ means take away. Count only the ones that are not crossed out.`,
  "k-teen": r`The numbers 11 to 19 are called **teen numbers**. Each one is **one ten and some more ones**.

The 1 at the front means one group of ten. The second digit tells how many extra ones.

# Example
Show 17 as ten and some more.
1. Fill a ten-frame with 10 dots.
2. Count on from 10 to 17: 11, 12, 13, 14, 15, 16, 17.
3. That is 7 more dots.
4. So 17 is **10 and 7**. We can write $10 + 7 = 17$.

# Tip
In 14, the 4 means 4 ones. In 19, the 9 means 9 ones. The 1 is always one ten.`,
  "k-add-pics-10": r`**Adding** means putting groups together to find how many **in all**.

Count the first group. Then keep counting with the second group. The last number you say is the total.

# Example
4 red balls and 3 blue balls. How many balls in all?
1. Count the red balls: 1, 2, 3, 4.
2. Keep counting the blue balls: 5, 6, 7.
3. There are **7** balls in all.
4. We write $4 + 3 = 7$.

# Tip
You can start with the bigger group. Say 4, then count on 5, 6, 7.`,
  "k-sub-pics-10": r`**Taking away** (subtracting) means some things leave the group. We find how many are **left**.

Cross out the ones that go away. Then count the ones still there.

# Example
8 birds sit on a fence. 3 fly away. How many are left?
1. Show 8 birds.
2. Cross out 3 birds.
3. Count the birds not crossed out: 1, 2, 3, 4, 5.
4. There are **5** birds left. We write $8 - 3 = 5$.

# Tip
The answer is always fewer than you started with when you take away.`,
  "g1-near-doubles": r`A **near double** is an addition where the two numbers are next to each other, like $8 + 9$. Use a doubles fact you know, then add or take away one.

# Example
Find $8 + 9$.
1. A double you know: $8 + 8 = 16$.
2. 9 is one more than 8.
3. So the answer is one more than 16: $16 + 1 = 17$.
4. $8 + 9 = 17$.

You can also go down: $9 + 9 = 18$, and 8 is one less than 9, so $18 - 1 = 17$. Both ways give the same answer.

# Tip
Use the smaller double and add 1, or the bigger double and take away 1. Never add 2.`,
  "g3-mult-tens": r`To multiply a one-digit number by a multiple of 10 (like 20, 40 or 70), use a basic fact and think in **tens**.

$6 \times 40$ means 6 groups of 4 tens. That is 24 tens, and 24 tens is 240.

# Example
Find $9 \times 80$.
1. Use the basic fact: $9 \times 8 = 72$.
2. 80 is 8 tens, so the product is 72 tens.
3. 72 tens $= 720$.
4. $9 \times 80 = 720$.

# Tip
Shortcut: multiply the non-zero digits, then write the zero. Careful when the fact already ends in 0: $5 \times 40$ is $20$ tens $= 200$, which has two zeros.`,
  "g4-number-forms": r`A number can be written in three forms.

- **Standard form** uses digits: 305,062.
- **Expanded form** shows the value of each digit as a sum: 300,000 + 5,000 + 60 + 2. Places holding a 0 are left out.
- **Word form** uses words: three hundred five thousand, sixty-two.

# Example
Write 47,019 in expanded form and word form.
1. Find each digit's value: 4 ten-thousands = 40,000; 7 thousands = 7,000; 0 hundreds; 1 ten = 10; 9 ones = 9.
2. Expanded form: 40,000 + 7,000 + 10 + 9.
3. Read the thousands period, then the rest: forty-seven thousand, nineteen.

# Tip
The comma separates the thousands period. Say the number before the comma, then "thousand", then the rest. Never say "and" for a whole number.`,
  "g5-dec-add": r`To add decimals, **line up the decimal points** so that tenths are under tenths and hundredths are under hundredths. Fill empty places with zeros.

Then add as with whole numbers and bring the decimal point straight down.

# Example
Find $12.6 + 3.75$.
1. Write $12.6$ as $12.60$ so both numbers have two decimal places.
2. Line up the points: $12.60 + 3.75$.
3. Add hundredths: $0 + 5 = 5$. Tenths: $6 + 7 = 13$, write 3 and carry 1. Ones: $2 + 3 + 1 = 6$. Tens: 1.
4. $12.6 + 3.75 = 16.35$.

# Tip
Estimate to check: $13 + 4 = 17$, close to 16.35. Do not line up the last digits; line up the points.`,
  "g5-dec-sub": r`To subtract decimals, line up the decimal points and write zeros so both numbers have the same number of decimal places. Then subtract as with whole numbers, regrouping as needed.

# Example
Find $8.2 - 3.57$.
1. Write $8.2$ as $8.20$.
2. Hundredths: 0 is less than 7, so regroup a tenth: $10 - 7 = 3$. The tenths digit becomes 1.
3. Tenths: 1 is less than 5, so regroup a one: $11 - 5 = 6$. The ones digit becomes 7.
4. Ones: $7 - 3 = 4$. The answer is $4.63$.

# Tip
Check by adding: $4.63 + 3.57 = 8.20$. A whole number has a hidden decimal point at its end: $5 = 5.00$.`,
  "g6-best-buy": r`To find the **better buy**, compare **unit prices**: divide each total price by the number of items (or ounces, pounds and so on). The offer with the **smallest** price per unit is the better deal.

# Example
Which is the better buy: 3 juice boxes for \$2.40 or 5 juice boxes for \$3.75?
1. Work in cents: \$2.40 is 240 cents and \$3.75 is 375 cents.
2. 3-pack: $240 \div 3 = 80$ cents each.
3. 5-pack: $375 \div 5 = 75$ cents each.
4. 75 cents is less, so the **5-pack** is the better buy.

# Tip
Make sure both unit prices use the same unit (per item, per ounce). Working in cents avoids long decimals.`,
  "g6-percent-of": r`To find a **percent of a number**, change the percent to a decimal (or fraction) and multiply.

$p\%$ of $n$ $= \dfrac{p}{100} \times n$.

For example, $35\%$ of 80 is $0.35 \times 80 = 28$.

# Example
Find $15\%$ of 240.
1. Change the percent to a decimal: $15\% = 0.15$.
2. Multiply: $0.15 \times 240$.
3. $0.1 \times 240 = 24$ and $0.05 \times 240 = 12$.
4. $24 + 12 = 36$. So $15\%$ of 240 is **36**.

# Tip
Check with a benchmark: $10\%$ of 240 is 24 and $20\%$ is 48, so $15\%$ must be between them.`,
  "g6-percent-what": r`To find **what percent** one number is of another, divide the part by the whole and multiply by 100.

$\text{percent} = \dfrac{\text{part}}{\text{whole}} \times 100$.

For example, 18 out of 24 is $\frac{18}{24} = 0.75$, which is $75\%$.

# Example
A player makes 9 of 40 shots. What percent did she make?
1. The part is 9 and the whole is 40.
2. Divide: $9 \div 40 = 0.225$.
3. Multiply by 100: $0.225 \times 100 = 22.5$.
4. She made $22.5\%$ of her shots.

# Tip
The whole is the number after "of" or "out of". If the part is bigger than the whole, the percent is over 100%.`,
  "g6-numberline-read": r`To read a point on a number line:

1. Find the labeled numbers on either side of the point.
2. Work out what each small tick is worth: the gap between two labels ÷ the number of spaces between them.
3. Count ticks from a label.

Left of 0, the values are negative and get smaller as you move left.

# Example
A number line has labels $-4$ and $0$ with 4 equal spaces between them. A point is 3 ticks to the left of 0. What is its value?
1. Gap between labels: $0 - (-4) = 4$.
2. Each tick: $4 \div 4 = 1$.
3. Moving 3 ticks left from 0 subtracts $3 \times 1 = 3$.
4. The point is at $-3$.

# Tip
Count spaces, not tick marks. Five ticks from one label to the next make only 4 spaces.`,
  "g6-distributive": r`The **distributive property** says $a(b + c) = ab + ac$: the number outside the brackets multiplies **every** term inside. It also works with subtraction: $a(b - c) = ab - ac$.

# Example
Simplify $5(2x - 3) + 4x$.
1. Multiply 5 by each term inside: $5 \times 2x = 10x$ and $5 \times 3 = 15$.
2. So $5(2x - 3) = 10x - 15$.
3. Add the rest: $10x - 15 + 4x$.
4. Combine like terms: $14x - 15$.

# Tip
The most common mistake is multiplying only the first term: $5(2x - 3)$ is not $10x - 3$. Draw arrows from the outside number to each term.`,
  "g6-area-parallelogram": r`A **parallelogram** can be cut and rearranged into a rectangle, so its area is $A = bh$: base times **perpendicular height** (not the slanted side). To find a missing base, use $b = A \div h$.

# Example
A parallelogram has a base of 12 cm, a slanted side of 9 cm and a height of 7 cm. Find its area.
1. The height is the perpendicular distance: 7 cm. The 9 cm side is not needed.
2. $A = b \times h = 12 \times 7$.
3. $A = 84 \text{ cm}^{2}$.

Working backward: if a parallelogram has area $60 \text{ cm}^{2}$ and height 5 cm, its base is $60 \div 5 = 12$ cm.

# Tip
The height meets the base at a right angle. It may be drawn as a dashed line, sometimes outside the shape.`,
  "g6-area-trapezoid": r`A **trapezoid** has two parallel sides, the bases $b_1$ and $b_2$. Its area is the average of the bases times the height:

$A = \dfrac{b_1 + b_2}{2} \cdot h$.

# Example
A trapezoid has bases 8 m and 14 m and a height of 5 m. Find its area.
1. Add the bases: $8 + 14 = 22$.
2. Average them: $22 \div 2 = 11$.
3. Multiply by the height: $11 \times 5 = 55$.
4. The area is $55 \text{ m}^{2}$.

# Tip
The height is the perpendicular distance between the two parallel sides, not a slanted leg. Two copies of a trapezoid make a parallelogram, which is why the formula has a half.`,
  "g6-mean": r`The **mean** (average) shares the total equally: add all the values, then divide by how many values there are.

$\text{mean} = \dfrac{\text{sum of values}}{\text{number of values}}$.

# Example
Find the mean of 12, 15, 9, 20 and 14.
1. Add the values: $12 + 15 + 9 + 20 + 14 = 70$.
2. Count the values: there are 5.
3. Divide: $70 \div 5 = 14$.
4. The mean is **14**.

# Tip
The mean must lie between the smallest and largest values. Count every value, including zeros and repeated values.`,
  "g6-mode-range": r`The **mode** is the value that appears most often. A data set can have no mode, one mode, or several modes.

The **range** measures spread: $\text{range} = \text{maximum} - \text{minimum}$.

# Example
Find the mode and range of 6, 9, 4, 9, 12, 4, 9.
1. Order the data: 4, 4, 6, 9, 9, 9, 12.
2. 9 appears three times, more than any other value. The mode is **9**.
3. Maximum 12, minimum 4.
4. Range: $12 - 4 = 8$.

# Tip
Ordering the data first makes repeats easy to spot. The range is a single number, not "4 to 12".`,
  "g6-boxplot-summary": r`A box plot is built from the **five-number summary**. Order the data, then find:

minimum, $Q_1$ (median of the lower half), median, $Q_3$ (median of the upper half), maximum.

With an odd number of values, leave the median out of both halves.

# Example
Find the five-number summary of 8, 3, 12, 5, 15, 7, 10.
1. Order: 3, 5, 7, 8, 10, 12, 15. Minimum 3, maximum 15.
2. Median (4th of 7 values): 8.
3. Lower half 3, 5, 7: $Q_1 = 5$. Upper half 10, 12, 15: $Q_3 = 12$.
4. Summary: **3, 5, 8, 12, 15**.

# Tip
The interquartile range is $Q_3 - Q_1$; here $12 - 5 = 7$. With an even number of values, split the data exactly in half.`,
  "g7-prop-equation": r`A proportional relationship can be written as an **equation** $y = kx$, where $k$ is the constant of proportionality.

1. Find $k = \dfrac{y}{x}$ from any pair.
2. Write $y = kx$ with that number in place of $k$.
3. Check with another pair.

# Example
A table shows $x$: 2, 5, 8 and $y$: 7, 17.5, 28. Write an equation.
1. From the first pair: $k = \frac{7}{2} = 3.5$.
2. Equation: $y = 3.5x$.
3. Check: $3.5 \times 5 = 17.5$ and $3.5 \times 8 = 28$. Both match.

# Tip
Always divide $y$ by $x$, not $x$ by $y$. If the ratios are not all equal, the relationship is not proportional.`,
  "g7-tip": r`A **tip** is a percent of the bill given for service. Total paid = bill + tip.

A quick mental method: find $10\%$ by moving the decimal point one place left, then build the percent you want ($15\% = 10\% + 5\%$, $20\% = 2 \times 10\%$).

# Example
The bill is \$46. Find a 15% tip and the total.
1. $10\%$ of 46 is 4.60.
2. $5\%$ is half of that: 2.30.
3. Tip: $4.60 + 2.30 = 6.90$, so \$6.90.
4. Total: $46 + 6.90 = 52.90$, so \$52.90.

# Tip
Exact method: multiply by the decimal, $46 \times 0.15 = 6.90$. A shortcut for the total is $46 \times 1.15 = 52.90$.`,
  "g7-complementary": r`Two angles are **complementary** if they add up to $90^{\circ}$; together they make a right angle. To find the complement of an angle, subtract it from 90. The complement of $34^{\circ}$ is $90^{\circ} - 34^{\circ} = 56^{\circ}$.

# Example
Two complementary angles measure $2x^{\circ}$ and $(x + 15)^{\circ}$. Find both angles.
1. They add to 90: $2x + x + 15 = 90$.
2. Combine: $3x + 15 = 90$, so $3x = 75$.
3. $x = 25$.
4. The angles are $2 \times 25 = 50^{\circ}$ and $25 + 15 = 40^{\circ}$. Check: $50 + 40 = 90$.

# Tip
Complementary means 90 and supplementary means 180. Memory aid: C comes before S, and 90 comes before 180.`,
  "g7-supplementary": r`Two angles are **supplementary** if they add up to $180^{\circ}$; together they make a straight line. Angles side by side on a straight line form a **linear pair** and are supplementary. The supplement of $112^{\circ}$ is $180^{\circ} - 112^{\circ} = 68^{\circ}$.

# Example
Two supplementary angles measure $(3x + 20)^{\circ}$ and $(2x + 10)^{\circ}$. Find both.
1. They add to 180: $3x + 20 + 2x + 10 = 180$.
2. Combine: $5x + 30 = 180$, so $5x = 150$.
3. $x = 30$.
4. The angles are $3(30) + 20 = 110^{\circ}$ and $2(30) + 10 = 70^{\circ}$. Check: $110 + 70 = 180$.

# Tip
Find $x$ first, then remember to substitute it back to get the angles the question asks for.`,
  "g7-adjacent": r`**Adjacent angles** share a vertex and a side but do not overlap. Their measures add: if $\angle AOB$ and $\angle BOC$ are adjacent, then $\angle AOC = \angle AOB + \angle BOC$. So a missing part is the whole angle minus the known part.

# Example
$\angle AOC = 85^{\circ}$ is split by ray $OB$ into two adjacent angles. $\angle AOB = 37^{\circ}$. Find $\angle BOC$.
1. The parts add to the whole: $\angle AOB + \angle BOC = \angle AOC$.
2. $37 + \angle BOC = 85$.
3. $\angle BOC = 85 - 37 = 48$.
4. $\angle BOC = 48^{\circ}$.

# Tip
The shared side is the ray in the middle. Name each angle with the vertex letter in the middle, like $\angle AOB$.`,
  "g7-circle-area": r`The **area of a circle** is $A = \pi r^{2}$: square the radius, then multiply by $\pi$ (about 3.14).

If you are given the diameter, halve it first. For example, $d = 10$ gives $r = 5$, so $A \approx 3.14 \times 25 = 78.5$.

# Example
Find the area of a circle with diameter 8 cm. Use $\pi \approx 3.14$.
1. Radius: $8 \div 2 = 4$ cm.
2. Square it: $4^{2} = 16$.
3. Multiply by $\pi$: $3.14 \times 16 = 50.24$.
4. $A \approx 50.24 \text{ cm}^{2}$.

# Tip
Square the radius before multiplying by $\pi$: $\pi r^{2}$ is not $(2\pi r)$ and not $(\pi r)^{2}$. Area is in square units.`,
  "g7-circle-exact": r`An answer **in terms of pi** (using the symbol $\pi$) keeps $\pi$ as a symbol instead of using a decimal. It is exact.

- $C = 2\pi r$: radius 7 gives $C = 14\pi$.
- $A = \pi r^{2}$: radius 7 gives $A = 49\pi$.

# Example
A circle has diameter 12 m. Find its circumference and area in terms of $\pi$.
1. Radius: $12 \div 2 = 6$ m.
2. Circumference: $C = 2\pi(6) = 12\pi$ m.
3. Area: $A = \pi(6)^{2} = 36\pi \text{ m}^{2}$.

Type answers like 12pi or 12π.

# Tip
Do all the number work, then attach $\pi$ at the end. Do not multiply by 3.14 when the question asks for an exact answer.`,
  "g7-circle-reverse": r`You can work backward from a circumference or an area:

- From $C$: $d = \dfrac{C}{\pi}$, and $r = \dfrac{d}{2}$.
- From $A$: $r^{2} = \dfrac{A}{\pi}$, so $r = \sqrt{A \div \pi}$.

For example, if $C = 18\pi$, then $d = 18$ and $r = 9$.

# Example
A circle has area $64\pi \text{ cm}^{2}$. Find its radius and diameter.
1. $A = \pi r^{2}$, so $\pi r^{2} = 64\pi$.
2. Divide both sides by $\pi$: $r^{2} = 64$.
3. Take the square root: $r = 8$ cm.
4. Diameter: $d = 2 \times 8 = 16$ cm.

# Tip
From an area, remember the square root step. From a circumference, remember to halve the diameter if the radius is asked for.`,
  "g7-prob-complement": r`The **complement** of an event is "the event does not happen". An event and its complement cover every outcome, so their probabilities always add to 1:

$P(\text{not } A) = 1 - P(A)$.

For example, if $P(\text{rain}) = 0.3$, then $P(\text{no rain}) = 0.7$.

# Example
A fair number cube is rolled. What is the probability of **not** rolling a 6?
1. $P(6) = \frac{1}{6}$.
2. $P(\text{not } 6) = 1 - \frac{1}{6}$.
3. $1 = \frac{6}{6}$, so $\frac{6}{6} - \frac{1}{6} = \frac{5}{6}$.

# Tip
Use the complement when "not" or "at least one" appears: it is often faster than counting all the other outcomes directly.`,
  "g7-sample-space": r`The **sample space** is the set of all possible outcomes. A list, a table or a tree diagram shows them.

**Counting principle:** if one choice has $m$ options and another has $n$, together there are $m \times n$ outcomes. With more choices, keep multiplying.

# Example
You flip a coin and roll a number cube. How many outcomes are there? What is $P(\text{heads and an even number})$?
1. The coin has 2 outcomes and the cube has 6.
2. Total: $2 \times 6 = 12$ outcomes (H1, H2, ..., T6).
3. Favorable outcomes: H2, H4, H6, which is 3.
4. $P = \frac{3}{12} = \frac{1}{4}$.

# Tip
With 3 shirts, 2 pairs of pants and 4 hats, there are $3 \times 2 \times 4 = 24$ outfits. Multiply; do not add.`,
  "g7-prob-predict": r`To **predict** how often an event will happen, multiply its probability by the number of trials:

$\text{expected count} = P(\text{event}) \times \text{trials}$.

For example, rolling a number cube 120 times, expect about $\frac{1}{6} \times 120 = 20$ fours.

# Example
A spinner has 4 equal sections, one of them red. If you spin 80 times, about how many times will it land on red?
1. $P(\text{red}) = \frac{1}{4}$.
2. Multiply by the number of spins: $\frac{1}{4} \times 80$.
3. $80 \div 4 = 20$.
4. Expect about **20** reds.

# Tip
A prediction is an estimate. The actual count will usually be close, but not exactly equal.`,
  "g8-line-two-points": r`To write the equation of a line through two points:

1. Slope: $m = \dfrac{y_2 - y_1}{x_2 - x_1}$.
2. Intercept: substitute either point into $y = mx + b$ and solve for $b$.
3. Write $y = mx + b$, then check with the other point.

# Example
Find the equation of the line through $(1, 5)$ and $(3, 9)$.
1. $m = \dfrac{9 - 5}{3 - 1} = \dfrac{4}{2} = 2$.
2. Substitute $(1, 5)$: $5 = 2(1) + b$, so $b = 3$.
3. Equation: $y = 2x + 3$.
4. Check $(3, 9)$: $2(3) + 3 = 9$. Correct.

# Tip
Subtract in the same order on top and bottom. Mixing the order flips the sign of the slope.`,
  "g8-line-table": r`A linear table gives you everything for $y = mx + b$:

- slope $m$ = change in $y$ ÷ change in $x$;
- intercept $b$ = the $y$-value at $x = 0$ (work backward with the slope if $x = 0$ is not shown).

# Example
A table shows $x$: 1, 2, 3, 4 and $y$: 5, 8, 11, 14. Write the equation.
1. Each time $x$ goes up 1, $y$ goes up 3, so $m = 3$.
2. Step back from $x = 1$ to $x = 0$: $y = 5 - 3 = 2$, so $b = 2$.
3. Equation: $y = 3x + 2$.
4. Check $x = 4$: $3(4) + 2 = 14$. Correct.

# Tip
If $x$ jumps by more than 1, divide: a change of 6 in $y$ over a change of 2 in $x$ is a slope of 3.`,
  "g8-line-graph": r`To write the equation of a graphed line, read the **y-intercept** where the line crosses the $y$-axis, and the **slope** as rise over run between two grid points. Then write $y = mx + b$.

# Example
A line crosses the $y$-axis at $(0, -1)$ and passes through $(2, 3)$. Write its equation.
1. The y-intercept is $b = -1$.
2. From $(0, -1)$ to $(2, 3)$: rise $3 - (-1) = 4$, run $2 - 0 = 2$.
3. Slope: $m = \frac{4}{2} = 2$.
4. Equation: $y = 2x - 1$.

# Tip
A line falling from left to right has a negative slope. Pick points where the line crosses grid corners exactly.`,
  "g8-system-graph": r`The solution of a system of two equations is the point where the two graphs **intersect**. Read its coordinates from the grid, then check it in both equations; the point must make both true.

# Example
Solve by graphing: $y = x + 1$ and $y = -x + 5$.
1. Graph $y = x + 1$: intercept 1, slope 1.
2. Graph $y = -x + 5$: intercept 5, slope $-1$.
3. The lines cross at $(2, 3)$.
4. Check: $2 + 1 = 3$ and $-2 + 5 = 3$. The solution is $(2, 3)$.

# Tip
Parallel lines (same slope, different intercepts) never meet: no solution. The same line twice gives infinitely many solutions.`,
  "g8-distance-points": r`The **distance** between two points is the hypotenuse of a right triangle whose legs are the horizontal and vertical gaps between them.

$d = \sqrt{(x_2 - x_1)^{2} + (y_2 - y_1)^{2}}$.

# Example
Find the distance between $(-2, 1)$ and $(4, 9)$.
1. Horizontal leg: $4 - (-2) = 6$.
2. Vertical leg: $9 - 1 = 8$.
3. $d = \sqrt{6^{2} + 8^{2}} = \sqrt{36 + 64} = \sqrt{100}$.
4. $d = 10$.

# Tip
Squaring makes the order of subtraction not matter, but watch the signs: $4 - (-2)$ is 6, not 2.`,
  "g8-triangle-sum": r`The three interior angles of any triangle add up to $180^{\circ}$. To find a missing angle, subtract the other two from 180. If the angles are given as expressions, add them, set the sum equal to 180, and solve.

# Example
A triangle has angles $x^{\circ}$, $2x^{\circ}$ and $3x^{\circ}$. Find each angle.
1. Add them: $x + 2x + 3x = 6x$.
2. Set equal to 180: $6x = 180$.
3. $x = 30$.
4. The angles are $30^{\circ}$, $60^{\circ}$ and $90^{\circ}$. Check: $30 + 60 + 90 = 180$.

With numbers: angles of $48^{\circ}$ and $67^{\circ}$ leave $180 - 48 - 67 = 65^{\circ}$.

# Tip
A triangle can have at most one right or obtuse angle, since the other two must share what is left.`,
  "g8-exterior-angle": r`An **exterior angle** of a triangle is formed by extending one side. It equals the **sum of the two remote (non-adjacent) interior angles**. It also forms a linear pair with the interior angle next to it, so those two add to $180^{\circ}$.

# Example
A triangle has interior angles of $40^{\circ}$ and $75^{\circ}$. Find the exterior angle at the third vertex.
1. The two given angles are the remote interior angles.
2. Exterior angle $= 40 + 75 = 115^{\circ}$.
3. Check: the third interior angle is $180 - 40 - 75 = 65^{\circ}$.
4. $115 + 65 = 180$, a linear pair. Correct.

# Tip
Do not add the interior angle right next to the exterior angle; use the two that are far from it.`,
  "g8-volume-cylinder": r`A **cylinder** is like a prism with a circular base, so its volume is base area times height: $V = \pi r^{2} h$.

Square the radius, multiply by the height, then keep $\pi$ (exact answer) or multiply by 3.14 (approximate answer).

# Example
Find the volume of a cylinder with radius 3 cm and height 10 cm.
1. Square the radius: $3^{2} = 9$.
2. Multiply by the height: $9 \times 10 = 90$.
3. Exact: $V = 90\pi \text{ cm}^{3}$.
4. Approximate: $90 \times 3.14 = 282.6 \text{ cm}^{3}$.

# Tip
If the diameter is given, halve it first. Volume is in cubic units.`,
  "g8-volume-cone": r`A **cone** holds exactly one third of a cylinder with the same base and height:

$V = \frac{1}{3}\pi r^{2} h$.

Work out $r^{2} h$, divide by 3, and attach $\pi$.

# Example
Find the volume of a cone with radius 3 in and height 8 in.
1. $r^{2} = 9$.
2. $r^{2} h = 9 \times 8 = 72$.
3. Divide by 3: $72 \div 3 = 24$.
4. $V = 24\pi \text{ in}^{3} \approx 75.36 \text{ in}^{3}$ (using 3.14).

# Tip
Use the vertical height from the tip to the center of the base, not the slanted side.`,
  "g8-volume-sphere": r`The volume of a **sphere** of radius $r$ is $V = \frac{4}{3}\pi r^{3}$.

Cube the radius, multiply by 4, divide by 3, and attach $\pi$. If the diameter is given, halve it first.

# Example
Find the volume of a ball with diameter 12 cm.
1. Radius: $12 \div 2 = 6$ cm.
2. Cube it: $6^{3} = 216$.
3. Multiply by 4: $864$. Divide by 3: $288$.
4. $V = 288\pi \text{ cm}^{3} \approx 904.32 \text{ cm}^{3}$.

# Tip
$r^{3}$ means $r \times r \times r$, not $3r$. For $r = 3$: $27 \times 4 \div 3 = 36$, so $V = 36\pi$.`,
  "g8-surface-cylinder": r`Unroll a **cylinder** and you get two circles and a rectangle. The rectangle's width is the circle's circumference, and its height is the cylinder's height.

$SA = 2\pi r^{2} + 2\pi r h$.

# Example
Find the surface area of a cylinder with radius 2 m and height 7 m.
1. Two circles: $2\pi(2)^{2} = 8\pi$.
2. The rectangle: $2\pi(2)(7) = 28\pi$.
3. Add: $8\pi + 28\pi = 36\pi \text{ m}^{2}$.
4. Approximately $36 \times 3.14 = 113.04 \text{ m}^{2}$.

# Tip
An open can (no lid) has only one circle: $\pi r^{2} + 2\pi r h$. Read the question for "open" or "closed".`,
  "g8-best-fit-predict": r`A **line of best fit** (trend line) passes close to most points of a scatter plot. Its equation $y = mx + b$ lets you **predict**: substitute an $x$-value and calculate $y$. Predictions are most reliable inside the range of the data.

# Example
A trend line for plant height in cm ($y$) after $x$ weeks is $y = 1.5x + 4$. Predict the height after 10 weeks.
1. Substitute $x = 10$: $y = 1.5(10) + 4$.
2. $1.5 \times 10 = 15$.
3. $15 + 4 = 19$.
4. The predicted height is about **19 cm**.

# Tip
The slope is the predicted change per unit of $x$ (here 1.5 cm per week). Predicting 100 weeks ahead would be far outside the data and unreliable.`,
  "a1-domain-range": r`The **domain** of a relation is the set of all its inputs ($x$-values). The **range** is the set of all its outputs ($y$-values). List each value once, even if it appears several times, usually from least to greatest.

# Example
Find the domain and range of $\{(2, 5), (-1, 3), (4, 5), (2, 7)\}$.
1. The $x$-values are 2, $-1$, 4, 2.
2. Domain: $\{-1, 2, 4\}$ (2 is listed once).
3. The $y$-values are 5, 3, 5, 7.
4. Range: $\{3, 5, 7\}$.

# Tip
Domain goes with $x$ (inputs), range goes with $y$ (outputs). For a graph, read the domain left to right and the range bottom to top.`,
  "a1-poly-divide-monomial": r`To divide a polynomial by a monomial, divide **each term** separately. For each term, divide the coefficients and subtract the exponents of the same variable.

For example, $\dfrac{6x^{3} + 9x^{2}}{3x} = \dfrac{6x^{3}}{3x} + \dfrac{9x^{2}}{3x} = 2x^{2} + 3x$.

# Example
Simplify $\dfrac{12x^{4} - 8x^{3} + 4x^{2}}{4x^{2}}$.
1. First term: $\dfrac{12x^{4}}{4x^{2}} = 3x^{2}$.
2. Second term: $\dfrac{-8x^{3}}{4x^{2}} = -2x$.
3. Third term: $\dfrac{4x^{2}}{4x^{2}} = 1$.
4. Answer: $3x^{2} - 2x + 1$.

# Tip
A term that divides to 1 does not disappear; keep the 1. Check by multiplying back: $4x^{2}(3x^{2} - 2x + 1)$.`,
  "a2-factor-theorem": r`The **Factor Theorem**: $x - c$ is a factor of $f(x)$ exactly when $f(c) = 0$. So to test a factor, substitute $c$; to find an unknown coefficient, set $f(c) = 0$ and solve.

# Example
Is $x - 3$ a factor of $f(x) = x^{3} - 2x^{2} - 5x + 6$?
1. Substitute $x = 3$: $f(3) = 27 - 18 - 15 + 6$.
2. $27 - 18 = 9$, $9 - 15 = -6$, $-6 + 6 = 0$.
3. $f(3) = 0$, so **yes**, $x - 3$ is a factor.

Finding a coefficient: if $x - 2$ is a factor of $x^{3} + kx - 4$, then $f(2) = 0$: $8 + 2k - 4 = 0$, so $k = -2$.

# Tip
For the factor $x + 4$, test $c = -4$, because $x + 4 = x - (-4)$.`,
  "a2-series-geometric": r`The sum of the first $n$ terms of a geometric sequence with first term $a_{1}$ and common ratio $r \ne 1$ is

$S_{n} = a_{1} \cdot \dfrac{1 - r^{n}}{1 - r}$.

For a handful of terms you can just add them, but the formula is far quicker for long sums.

# Example
Find the sum of the first 6 terms of $3 + 6 + 12 + \cdots$
1. $a_{1} = 3$ and $r = 6 \div 3 = 2$; $n = 6$.
2. $r^{6} = 64$.
3. $S_{6} = 3 \cdot \dfrac{1 - 64}{1 - 2} = 3 \cdot \dfrac{-63}{-1} = 189$.
4. Check by adding: $3 + 6 + 12 + 24 + 48 + 96 = 189$.

# Tip
Find $r$ by dividing a term by the one before it. If $r$ is negative, keep its sign when raising to the power $n$.`,
  "mm-times-5-25": r`Two quick tricks:

- **Times 5**: multiply by 10, then halve. $5 \times 46 = 460 \div 2 = 230$.
- **Times 25**: multiply by 100, then divide by 4 (halve twice). $25 \times 36 = 3600 \div 4 = 900$.

These work because $5 = 10 \div 2$ and $25 = 100 \div 4$.

# Example
Find $25 \times 48$.
1. Multiply by 100: $4800$.
2. Halve: $2400$.
3. Halve again: $1200$.
4. $25 \times 48 = 1200$.

# Tip
For an even number times 5, you can halve first: $5 \times 46 = 10 \times 23 = 230$.`,
  "mm-times-9": r`**Times 9**: multiply by 10, then subtract the number once, because $9 = 10 - 1$. For example, $9 \times 47 = 470 - 47 = 423$.

The same idea works for 99, because $99 = 100 - 1$: multiply by 100, then subtract the number once.

# Example
Find $99 \times 23$.
1. Multiply by 100: $2300$.
2. Subtract one 23: $2300 - 23$.
3. $2300 - 23 = 2277$.
4. $99 \times 23 = 2277$.

# Tip
Check a times-9 answer: its digits add to a multiple of 9. For 423: $4 + 2 + 3 = 9$.`,
};
