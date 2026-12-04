// Social studies fact banks: Grade 12 and college (civics, political science, economics). Original text.
import { F } from "./bankfmt.js";

export const FACTS_CIVICS = {};
const add = (b) => { FACTS_CIVICS[b.key] = b; };

add(F("elections", "Elections and voting",
  "U.S. citizens aged **18** and older may vote in federal elections. Federal Election Day is the Tuesday after the first Monday in **November**. The Constitution sets minimum ages for office: **25** for the House, **30** for the Senate and **35** for President.\n\nParties pick candidates in **primary elections** or **caucuses**; the winners face off in the **general election**. Some states let voters decide laws directly by **referendum** or remove officials by **recall**.\n\nEvery 10 years the **census** counts the population, and House seats are divided among states by **apportionment**. Drawing district lines to favour one party is **gerrymandering**. In the Electoral College, most states give all their electoral votes to the statewide winner; **Maine and Nebraska** can split theirs by district.",
  "Recall the ages, dates and vocabulary of elections.",
  `The minimum age to vote in U.S. federal elections is... || 18 || 16|21|25|30 || The 26th Amendment set the age at 18 in 1971.
To be President, a person must be at least... || 35 years old || 25 years old|30 years old|18 years old|40 years old || Article II sets this requirement.
How often is the U.S. census taken? || every 10 years || every 4 years|every 2 years|every 20 years|every year || Article I requires an "enumeration" every ten years.
A person must be at least how old to serve in the U.S. Senate? || 30 || 25|35|21|40 || Senators must also have been citizens for nine years.
A person must be at least how old to serve in the House of Representatives? || 25 || 30|35|18|21 || Representatives must have been citizens for seven years.
Federal Election Day is the Tuesday after the first Monday in... || November || October|September|December|March || Congress set the date in 1845.
An election in which party members choose their candidate is a... || primary election || general election|recall|referendum|census || Primaries can be open or closed.
A vote by the people directly on a proposed law is a... || referendum || primary|caucus|filibuster|veto || Many states allow ballot measures.
Removing an elected official before their term ends by a vote of the people is a... || recall || referendum|impeachment|primary|caucus || Not every state allows recalls.
Redrawing district lines to give one party an unfair advantage is called... || gerrymandering || filibustering|apportionment|lobbying|polling || It is named after Governor Elbridge Gerry.
Dividing House seats among the states after each census is called... || apportionment || gerrymandering|caucusing|ratification|naturalization || Seats shift as populations change.
In most states, the candidate who wins the most popular votes statewide receives... || all of that state's electoral votes || half of them|none of them|one vote per county || This is called winner-take-all.
Which two states can split their electoral votes by congressional district? || Maine and Nebraska || Texas and California|Ohio and Florida|Alaska and Hawaii|Vermont and Utah || The other 48 states use winner-take-all.
A meeting where party members discuss and choose candidates, used in some states, is a... || caucus || primary|referendum|recall|convention floor vote || Iowa's caucuses were long the first contest.
Groups that try to influence lawmakers on behalf of a shared interest are called... || interest groups || political parties|juries|cabinets|courts || Their paid advocates are lobbyists.`));

add(F("checks2", "Powers and limits in practice",
  "Beyond the basic checks, many rules shape how power works. In the Senate, a **filibuster** (long debate) can block a vote unless **60** senators vote for **cloture**. The House must start all **revenue bills**, and Congress controls the **power of the purse**.\n\nThe President issues **executive orders** to direct federal agencies and makes **treaties**, which need two-thirds of the Senate. If the President does not sign a bill and Congress adjourns within 10 days (Sundays excepted), the bill dies in a **pocket veto**. The **War Powers Resolution** (1973) requires the President to notify Congress within 48 hours of sending troops into combat.\n\nIn an impeachment trial of a President, the **Chief Justice** presides and removal takes a **two-thirds** vote. The **Vice President** presides over the Senate and votes only to break ties. The line of succession runs from the Vice President to the **Speaker of the House**.",
  "Which branch holds the power, and what limits it?",
  `A filibuster is... || a tactic of long debate in the Senate to delay or block a vote || a type of presidential veto|a Supreme Court ruling|a House committee report || Senate rules allow extended debate.
How many senators must vote for cloture to end a filibuster on most legislation? || 60 || 51|67|50|100 || Cloture requires three-fifths of the Senate.
To remove an impeached official from office, the Senate needs... || a two-thirds vote || a simple majority|a unanimous vote|three-fourths of the states || Article I sets this threshold.
Who presides over the Senate during a presidential impeachment trial? || the Chief Justice of the United States || the Vice President|the Speaker of the House|the Senate majority leader|the Attorney General || Article I, Section 3 says so.
An executive order is... || a directive from the President to federal agencies || a law passed by Congress|a Supreme Court ruling|a constitutional amendment || Courts can strike down orders that exceed the President's power.
Congress's power to fund or defund government programs is often called the power of the... || purse || sword|pen|gavel|crown || Spending requires appropriations by Congress.
Who is next in line for the presidency after the Vice President? || the Speaker of the House || the Secretary of State|the Chief Justice|the Senate majority leader|the Attorney General || The Presidential Succession Act sets the order.
The Vice President's constitutional role in the Senate is to... || preside and vote only to break a tie || vote on every bill|appoint senators|write the budget || The VP is President of the Senate.
Which chamber must start all revenue (tax) bills? || the House of Representatives || the Senate|either chamber|the Treasury || Article I, Section 7 requires this.
A pocket veto happens when... || the President does not sign a bill and Congress adjourns within 10 days (Sundays excepted) || two-thirds of Congress votes no|the Supreme Court rejects a law|the President signs a bill privately || Congress cannot override a pocket veto.
The War Powers Resolution (1973) requires the President to... || notify Congress within 48 hours of sending troops into combat || declare war personally|get Supreme Court approval for any war|ask governors before deploying troops || It was passed over President Nixon's veto.
Treaties made by the President take effect only after approval by... || two-thirds of the Senate || a majority of the House|the Supreme Court|the state legislatures || The Senate gives advice and consent.`));

add(F("polsci", "Political systems",
  "Political scientists compare how countries are governed. In a **direct democracy** citizens vote on laws themselves; in a **representative democracy** (republic) they elect officials. An **oligarchy** is rule by a small group; an **autocracy** by one person. A **totalitarian** state tries to control nearly every part of life.\n\nPower can be arranged differently among levels: a **unitary** system concentrates power in the central government, a **federal** system shares it with states or provinces, and a **confederation** leaves most power with member states. A **constitutional monarch** reigns within limits set by a constitution.\n\n**Sovereignty** means supreme authority over a territory. Party systems vary: **Duverger's law** observes that single-member plurality districts tend to produce two major parties, while proportional representation supports **multiparty** systems. **Civil liberties** are freedoms protected from government interference.",
  "Who holds power, how many rule, and how is power divided?",
  `A system where citizens elect representatives to make laws for them is a... || representative democracy || direct democracy|absolute monarchy|oligarchy|anarchy || The U.S. is a representative democracy.
Government by a small group of powerful people is... || oligarchy || monarchy|direct democracy|federalism|anarchy || Oligarchy means "rule by few."
A system where citizens vote directly on laws is... || direct democracy || representative democracy|oligarchy|theocracy|confederation || Ancient Athens is the classic example.
A government that tries to control nearly every part of public and private life is... || totalitarian || federal|liberal democratic|confederal|parliamentary || Examples include Nazi Germany and Stalin's USSR.
A monarch whose powers are limited by a constitution is a... || constitutional monarch || absolute monarch|dictator|president|prime minister || The United Kingdom has one.
In a unitary system, most power rests with... || the central (national) government || the states or provinces|one city|the courts || France and Japan are unitary states.
In a confederation, most power rests with... || the member states, with a weak central government || a strong central government|one dictator|the courts || The U.S. under the Articles of Confederation is an example.
Political scientists use sovereignty to mean... || supreme authority over a territory || a type of election|a trade agreement|a court ruling || Sovereign states recognise no higher authority.
Duverger's law suggests that single-member districts with plurality voting tend to produce... || two major parties || many parties|one party|no parties || Third parties struggle to win seats.
A system with many competitive parties, common with proportional representation, is a... || multiparty system || two-party system|one-party system|no-party system || Coalition governments are common in such systems.
Civil liberties are... || freedoms protected from government interference, like speech and religion || taxes citizens owe|powers of the military|rules for elections only || In the U.S., the Bill of Rights protects many civil liberties.
A system that protects individual rights, holds free elections and limits government power is... || liberal democracy || totalitarianism|theocracy|feudalism|autocracy || "Liberal" here means protecting liberty, not a party.`));

add(F("thinkers", "Political and economic thinkers",
  "Many ideas behind modern governments and economies come from a few influential writers.\n\nAncient thinkers: **Plato** imagined philosopher-kings in *The Republic*; **Aristotle** classified governments in *Politics*; **Confucius** taught virtuous rule and harmony. Early modern: **Machiavelli** wrote practical advice for rulers in *The Prince*; **Hobbes** argued in *Leviathan* that people need a powerful sovereign to avoid constant conflict; **Locke** defended natural rights to life, liberty and property; **Montesquieu** proposed separating powers; **Rousseau** wrote of the social contract and the general will; **Mary Wollstonecraft** argued for women's rights; **Tocqueville** studied American democracy; **John Stuart Mill** defended liberty of thought.\n\nEconomists: **Adam Smith** (*The Wealth of Nations*, 1776) described the invisible hand of markets; **Karl Marx** criticised capitalism; **John Maynard Keynes** urged government spending in recessions; **Milton Friedman** emphasised free markets and money supply.",
  "Match the big idea to the thinker.",
  `Which thinker argued that people have natural rights to life, liberty and property? || John Locke || Thomas Hobbes|Niccolò Machiavelli|Karl Marx|Plato || Jefferson echoed Locke in the Declaration.
Which French thinker argued for separating government powers into branches? || Montesquieu || Rousseau|Voltaire|Tocqueville|Descartes || He wrote The Spirit of the Laws (1748).
Which economist wrote The Wealth of Nations (1776) and described the invisible hand of markets? || Adam Smith || Karl Marx|John Maynard Keynes|Milton Friedman|David Ricardo || Smith is often called the father of economics.
Who co-wrote The Communist Manifesto (1848) with Friedrich Engels? || Karl Marx || Adam Smith|Vladimir Lenin|John Locke|Jean-Jacques Rousseau || It called for workers to unite.
Who wrote The Prince, advising rulers on gaining and keeping power? || Niccolò Machiavelli || Thomas Hobbes|John Locke|Plato|Montesquieu || It was written around 1513.
Which thinker argued in Leviathan that people need a powerful sovereign to avoid constant conflict? || Thomas Hobbes || John Locke|Rousseau|Montesquieu|John Stuart Mill || Leviathan was published in 1651.
Which thinker wrote The Social Contract and argued that legitimate government follows the general will? || Jean-Jacques Rousseau || John Locke|Thomas Hobbes|Voltaire|Adam Smith || It was published in 1762.
Which economist argued that governments should increase spending during recessions to boost demand? || John Maynard Keynes || Adam Smith|Milton Friedman|Karl Marx|Friedrich Hayek || His General Theory appeared in 1936.
Which philosopher wrote The Republic, describing an ideal state ruled by philosopher-kings? || Plato || Aristotle|Socrates|Cicero|Confucius || Plato was a student of Socrates.
Which ancient Greek philosopher wrote Politics and classified governments by who rules and for whom? || Aristotle || Plato|Socrates|Homer|Herodotus || He compared many city-state constitutions.
Who wrote On Liberty (1859), defending freedom of thought and expression unless it harms others? || John Stuart Mill || John Locke|Thomas Hobbes|Edmund Burke|Adam Smith || This idea is called the harm principle.
Which French writer studied American society and wrote Democracy in America? || Alexis de Tocqueville || Montesquieu|Voltaire|Rousseau|Napoleon || He visited the U.S. in 1831-1832.
Who wrote A Vindication of the Rights of Woman (1792)? || Mary Wollstonecraft || Susan B. Anthony|Elizabeth Cady Stanton|Jane Austen|Abigail Adams || She argued for women's education.
Which economist championed free markets and the importance of the money supply, winning a Nobel Prize in 1976? || Milton Friedman || John Maynard Keynes|Karl Marx|Adam Smith|Paul Krugman || He taught at the University of Chicago.`));

add(F("macro", "Macroeconomics concepts",
  "**Macroeconomics** studies the whole economy. Its main measures are **GDP** (the value of all final goods and services produced in a year), **unemployment** and **inflation** (measured by indexes such as the **CPI**).\n\nA **recession** is a significant decline in economic activity, often summarised as two quarters of falling real GDP. **Stagflation** combines inflation with stagnant growth and high unemployment. **Deflation** is a falling price level. Unemployment can be **frictional** (between jobs), **structural** (skills mismatch) or **cyclical** (caused by recessions).\n\nGovernments respond with **fiscal policy** (taxes and spending, set by Congress and the President) and **monetary policy** (interest rates and money supply, set by the **Federal Reserve**). Spending more than tax revenue in a year creates a **budget deficit**; accumulated borrowing is the **national debt**.",
  "Is it a measure, a problem, or a policy tool?",
  `The total value of all final goods and services produced in a country in a year is... || GDP || CPI|the national debt|the trade balance|the money supply || GDP stands for gross domestic product.
In the U.S., monetary policy is carried out by the... || Federal Reserve || Congress|Treasury Department|Supreme Court|IRS || The Fed was created in 1913.
Fiscal policy means government decisions about... || taxes and spending || interest rates and money supply|court rulings|trade treaties only || Congress and the President set fiscal policy.
Two consecutive quarters of falling real GDP is a common rule-of-thumb definition of a... || recession || boom|recovery|inflation|surplus || Official U.S. recession dates use broader data.
High inflation combined with high unemployment and slow growth is called... || stagflation || deflation|recession|expansion|disinflation || The U.S. faced stagflation in the 1970s.
A general decline in the price level is... || deflation || disinflation|inflation|recession|depreciation || Disinflation means inflation is slowing but still positive.
When the government spends more than it collects in taxes in a year, it runs a... || budget deficit || budget surplus|trade deficit|balanced budget|national debt || Deficits add to the national debt.
Unemployment caused by a recession is called... || cyclical unemployment || frictional unemployment|structural unemployment|seasonal unemployment || It rises and falls with the business cycle.
Unemployment that happens when workers' skills no longer match available jobs is... || structural unemployment || cyclical unemployment|frictional unemployment|seasonal unemployment || Technology change often causes it.
Short-term unemployment while people search for or move between jobs is... || frictional unemployment || structural unemployment|cyclical unemployment|disguised unemployment || Some frictional unemployment is normal.
When the Federal Reserve wants to slow inflation, it usually... || raises interest rates || lowers interest rates|cuts income taxes|increases government spending || Higher rates reduce borrowing and spending.
The measure that tracks the price of a typical basket of consumer goods is the... || Consumer Price Index || Gross Domestic Product|Dow Jones average|unemployment rate|prime rate || The CPI is used to measure inflation.
The total of all past government deficits minus surpluses is the... || national debt || budget deficit|trade deficit|money supply|GDP || It is mostly owed to bondholders.
Aggregate demand is the total demand for... || all goods and services in an economy || one product|labour only|imports only || It includes consumption, investment, government purchases and net exports.`));

add(F("trade", "International trade",
  "Countries trade because of **comparative advantage**: each gains by specialising in what it produces at the lowest opportunity cost. An economy with no trade is in **autarky**.\n\nGovernments sometimes restrict trade, a policy called **protectionism**. Tools include **tariffs** (taxes on imports), **quotas** (limits on quantity), **embargoes** (bans), and **subsidies** to domestic producers. **Dumping** is selling exports below cost or below the home price.\n\nTrade blocs remove barriers among members: a **free-trade area** drops internal tariffs, while a **customs union** also sets a common external tariff. A country importing more than it exports has a **trade deficit**. Exchange rates matter too: when the dollar **appreciates**, U.S. exports become more expensive for foreigners. A **cartel**, like OPEC, coordinates output to influence prices.",
  "Is it a barrier, an agreement, or a trade outcome?",
  `A limit on the quantity of a good that can be imported is a... || quota || tariff|subsidy|embargo|dividend || Quotas cap the amount, not the price.
A complete ban on trade with a country is an... || embargo || quota|tariff|subsidy|exchange rate || The U.S. has long had an embargo on Cuba.
When a country imports more than it exports, it has a... || trade deficit || trade surplus|budget deficit|balanced trade|national debt || The U.S. has run trade deficits for decades.
Government payments to domestic producers to help them compete are... || subsidies || tariffs|quotas|embargoes|dividends || Farm subsidies are a common example.
Selling exports below cost or below the home-market price is called... || dumping || tariff-jumping|smuggling|hedging|outsourcing || The WTO allows anti-dumping duties.
Protecting domestic industries from foreign competition with trade barriers is... || protectionism || free trade|globalisation|laissez-faire|comparative advantage || Tariffs and quotas are protectionist tools.
The idea that countries gain by specialising in what they produce at the lowest opportunity cost is... || comparative advantage || absolute advantage|protectionism|mercantilism|autarky || David Ricardo developed the idea.
An economy that does not trade with others at all is in... || autarky || surplus|equilibrium|recession|a customs union || It must produce everything itself.
If the U.S. dollar appreciates, American exports become... || more expensive for foreign buyers || cheaper for foreign buyers|free|illegal || Foreign buyers need more of their currency per dollar.
A group of producers that agree to limit output to raise prices, like OPEC, is a... || cartel || labour union|cooperative|customs union|charity || Cartels are illegal for private firms in many countries.
A bloc whose members remove internal tariffs but keep their own policies toward outsiders is a... || free-trade area || customs union|monetary union|embargo|cartel || A customs union adds a common external tariff.
A bloc that removes internal tariffs AND sets a common external tariff is a... || customs union || free-trade area|cartel|embargo|quota system || The EU has a customs union.
The current account in the balance of payments mainly records... || trade in goods and services, plus income flows || only government debt|only gold reserves|population changes || The capital and financial accounts record asset flows.`));
