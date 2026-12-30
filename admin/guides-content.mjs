// The words of the search guides (guides/*.html). Edit here, then run:
//   node admin/build-guides.mjs && python3 admin/build-guide-images.py
// Worked examples are computed by KYF's own goal and loan sums, so a page never disagrees with the app.
export const UPDATED = "2026-12-30";

export function guides({ goals, loan, inr, lakh }) {
  const college = goals.computeGoal({ targetYear: 2039, baseTargetINR: 2000000, inflationCategory: "EDUCATION", manualSavedINR: 0, status: "ACTIVE" }, 0, { baseYear: 2027 });
  const waits = [12, 9, 6].map((years) => ({ years, c: goals.computeGoal({ targetYear: 2027 + years, baseTargetINR: 2000000 * Math.pow(1.09, 12 - years), inflationCategory: "EDUCATION", manualSavedINR: 0, status: "ACTIVE" }, 0, { baseYear: 2027 }) }));
  const plain = loan.schedule({ principal: 5000000, ratePct: 8.65, months: 240 });
  const faster = loan.schedule({ principal: 5000000, ratePct: 8.65, months: 240, extraMonthly: 5000 });
  const cmp = loan.compare({ price: 1200000, down: 300000, ratePct: 9.5, years: 5, earnPct: 7 });
  const table = (head, rows) => `<div class="table-wrap"><table class="cols-${head.length}"><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${head[i].replace(/"/g, "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

  return [
    {
      slug: "monthly-saving-for-a-goal", door: "Goals", accent: "#2f7d4f",
      title: "How Much Should You Save Each Month for a Goal?",
      desc: "Work out the monthly SIP for college, a home or retirement: put inflation on the cost first, then spread it over the years left. Worked example.",
      h1: "How much should you save each month for a goal?",
      hook: "A ₹20 lakh course today is not a ₹20 lakh goal.",
      card: `₹20 lakh college fee today. About ${lakh(college.futureCost)} in 12 years.`,
      lede: "Start with what it costs today, raise it for inflation, take away what you already have, and only then divide it into months.",
      body: `
<h2>Four steps</h2>
<ol>
<li><strong>Price it in today's money.</strong> Fees plus living costs, or the down payment plus registration.</li>
<li><strong>Raise it for inflation.</strong> Future cost = today's cost × (1 + inflation)<sup>years</sup>.</li>
<li><strong>Subtract what is already set aside</strong>, grown to the same year.</li>
<li><strong>Turn the gap into a monthly SIP</strong> using a return that suits the time you have.</li>
</ol>
<h2>Worked example: college in 12 years</h2>
<p>A course costs <strong>₹20 lakh</strong> today. Fees are assumed to rise 9% a year, investments to earn 11.5% a year, and nothing is saved yet.</p>
${table(["What", "Amount"], [["Cost today", "₹20 lakh"], ["Cost in 12 years", lakh(college.futureCost)], ["Monthly SIP needed", inr(college.sip)]])}
<h2>What waiting costs</h2>
<p>Same course, same target year, different start:</p>
${table(["Years left when you start", "Monthly SIP"], waits.map((w) => [`${w.years} years`, inr(w.c.sip)]))}
<div class="callout warn">These rates are planning assumptions, not forecasts. Returns are not guaranteed. Change the rates to ones you believe.</div>
<h2>Match the money to the time left</h2>
<p>KYF starts from a simple rule of thumb that you can override:</p>
${table(["Time left", "Starting mix", "Return assumed"], [["Up to 3 years", "Debt and arbitrage", "6.5%"], ["4 to 7 years", "40% equity, 50% debt, 10% gold", "9%"], ["More than 7 years", "70% equity, 20% debt, 10% gold", "11.5%"]])}`,
      tool: { href: "goals.html", label: "Work out my own goal" },
      more: [["portfolio.html?add=mf", "Add the money you already have"]],
      faq: [
        ["Which inflation rate should I use?", "Use the one that fits the goal. KYF starts with 5.4% for general costs, 9% for education and 11.5% for medical costs, and lets you set your own."],
        ["What if the monthly amount is more than I can save?", "Move the date later, reduce the target, or put essential goals first. An honest smaller plan beats one you abandon."]
      ]
    },
    {
      slug: "family-net-worth", door: "Portfolio", accent: "#1f7a6c",
      title: "How to Calculate Your Family's Net Worth in India",
      desc: "List what your family owns (bank, FD, mutual funds, EPF, gold, property), subtract what you owe, and see where the money really is. With an example.",
      h1: "How to calculate your family's net worth",
      hook: "Your money is in seven places. What does it add up to?",
      card: "Everything you own, minus everything you owe. One honest number.",
      lede: "Net worth is what your family owns minus what it owes. The sum is easy. Finding everything is the real work.",
      body: `
<h2>What to count</h2>
${table(["You own", "Where to find today's value"], [["Savings accounts and FDs", "Bank app or passbook"], ["Mutual funds", "Consolidated statement from CAMS, KFintech or MFCentral"], ["Shares", "Demat or broker holdings file"], ["EPF, PPF, NPS", "Passbook or account statement"], ["Gold", "Grams you hold × today's rate"], ["Property", "A realistic selling price, not the asking price"]])}
<p><strong>You owe:</strong> home, car, education and personal loans, unpaid card bills, and money borrowed from family.</p>
<h2>Example</h2>
${table(["Item", "Amount"], [["Bank and FDs", "₹8 lakh"], ["Mutual funds", "₹12 lakh"], ["EPF and PPF", "₹13 lakh"], ["Gold", "₹6 lakh"], ["Flat", "₹60 lakh"], ["<strong>Total owned</strong>", "<strong>₹99 lakh</strong>"], ["Home, car and card dues", "₹38.5 lakh"], ["<strong>Net worth</strong>", "<strong>₹60.5 lakh</strong>"]])}
<h2>Three questions the number should answer</h2>
<ul>
<li><strong>How much can you actually use?</strong> In the example, the flat you live in is ₹60 lakh of the ₹99 lakh.</li>
<li><strong>Is too much in one place?</strong> One share, one bank or one kind of asset.</li>
<li><strong>What is each rupee for?</strong> Money with no goal tends to get spent or forgotten.</li>
</ul>
<div class="callout">Insurance cover is not part of net worth. Keep a separate list of policies, renewal dates and nominees.</div>`,
      tool: { href: "portfolio.html", label: "Add my first holding" },
      more: [["goals.html", "Give the money a goal"]],
      faq: [
        ["Should I include the house I live in?", "Yes in total net worth, but also look at the figure without it, because you cannot spend it without moving."],
        ["How often should I check?", "Once or twice a year is enough for most families, and after a big change such as a new loan or a house purchase."]
      ]
    },
    {
      slug: "compare-your-returns-with-a-benchmark", door: "Markets", accent: "#a86b12",
      title: "Is Your Return Good? XIRR, CAGR and Benchmarks",
      desc: "Compare your investment return fairly: use XIRR for SIPs, pick a matching benchmark over the same dates, and subtract inflation. Plain examples.",
      h1: "Is your return actually good?",
      hook: "“My fund gave 12%.” Compared with what?",
      card: "12% return with 6% inflation is about 5.7% real.",
      lede: "A return means little on its own. Measure it properly, compare like with like, then see what is left after inflation.",
      body: `
<h2>1. Use the right measure</h2>
${table(["You invested", "Use", "Why"], [["One amount, once", "CAGR", "The steady yearly rate from start value to end value"], ["SIPs, top-ups or withdrawals", "XIRR", "It allows for the date of every payment"]])}
<p>₹1 lakh becoming ₹1.5 lakh in 3 years is a 50% gain, but a CAGR of about 14.5% a year.</p>
<h2>2. Pick a benchmark that matches</h2>
<ul>
<li>A large-company fund belongs next to a large-cap index such as the Nifty 50, not next to gold or an FD.</li>
<li>Compare over the same start and end dates.</li>
<li>For mutual funds, use the <em>Total Return Index</em> (TRI), which includes dividends. SEBI has required funds to <a href="https://www.sebi.gov.in/legal/circulars/jan-2018/benchmarking-of-scheme-s-performance-to-total-return-index_37273.html" rel="noopener">benchmark against TRI</a> since February 2018. A plain price index leaves dividends out, so it is an easier bar to clear.</li>
</ul>
<h2>3. Take out inflation</h2>
<p>Real return = (1 + your return) ÷ (1 + inflation) − 1. A 12% return with 6% inflation is about <strong>5.7%</strong>, not 6%. Tax and costs reduce it further.</p>
<h2>4. Look at more than one window</h2>
<p>One month is noise. Check 1 year and longer before drawing a conclusion, and remember that last year's leader is often not next year's.</p>`,
      tool: { href: "market-performance.html", label: "See where markets stand" },
      more: [["learn.html?term=xirr", "What is XIRR?"], ["portfolio.html", "Compare with my own holdings"]],
      faq: [
        ["Why is my XIRR different from the fund's published return?", "The published figure assumes one investment over a fixed period. Yours depends on the dates and amounts you actually put in."],
        ["Should I switch if my fund trails the index for a year?", "One year alone is a weak signal. Look at longer periods, costs and whether the fund still does the job you chose it for."]
      ]
    },
    {
      slug: "big-money-decisions", door: "Big decisions", accent: "#a4475a",
      title: "Home, Car, Wedding: Questions Before You Spend Big",
      desc: "Thinking of a home, car, wedding, studies abroad or a career break? Questions to ask yourself and your family first, then how to test the numbers.",
      h1: "A home, a car, a wedding: what are you really deciding?",
      hook: "Before “Can we afford it?”, ask “What will we give up?”",
      card: "Home, car, wedding, studies: the questions to ask before the numbers.",
      lede: "Big decisions rarely arrive as a sum on paper. They arrive as a relative's advice, a festival offer, a friend who has just booked, or a date that suddenly feels close. Before the calculator, give yourself time to think.",
      body: `
<h2>A home</h2>
<p>For many of us a house is proof of having arrived, and parents often say so. It can also tie you to one city and one EMI for twenty years.</p>
<ul>
<li>Are you buying a place to live, an investment, or peace of mind for the family? Would the same flat serve all three?</li>
<li>Where do you expect to work and live in seven years?</li>
<li>If one income stopped for six months, what would happen to the EMI?</li>
<li>What would the down payment have done for you if it stayed invested and you rented?</li>
</ul>
<h2>A car</h2>
<p>The showroom talks about the EMI. The car costs more than that: fuel, insurance, service, parking and the value it loses.</p>
<ul>
<li>How many days a month will you really drive it?</li>
<li>Is the bigger model for your family's need, or for how it looks outside the office?</li>
<li>Would a used car or cabs do the same job for some more years?</li>
</ul>
<h2>A wedding</h2>
<p>Few expenses carry as much feeling. Two families, many expectations and a date that does not move.</p>
<ul>
<li>Which parts will you still remember with joy after ten years?</li>
<li>Who is paying, and has each side said so openly?</li>
<li>Is the gold a gift, a saving, or a custom you have not discussed?</li>
<li>Would the couple rather keep part of this money to start their life?</li>
</ul>
<h2>Studies, especially abroad</h2>
<ul>
<li>What does the course lead to, and what do recent students actually earn?</li>
<li>Who repays the loan if the job takes a year to come?</li>
<li>Are parents dipping into retirement money? A student can borrow for college; it is far harder to borrow for old age.</li>
</ul>
<h2>A career break or your own business</h2>
<ul>
<li>How many months can the household run without your salary?</li>
<li>What would make you stop, and by which date?</li>
<li>What health cover remains once the office policy ends?</li>
</ul>
<h2>Five questions for any of them</h2>
<ol>
<li>What happens if we wait one year?</li>
<li>Which other goal moves back if we say yes?</li>
<li>Can we undo it, and at what cost?</li>
<li>Whose decision is this, ours or someone else's expectation?</li>
<li>Would we still choose it if nobody else came to know?</li>
</ol>
<div class="callout">Write your answers down and let your spouse or family answer separately. Where the answers differ is the conversation worth having.</div>
<h2>Then test the numbers</h2>
<p>Suppose something costs ₹12 lakh. You could pay it all now, or pay ₹3 lakh, borrow ₹9 lakh at 9.5% for 5 years and leave the rest earning 7% before tax.</p>
${table(["What", "Amount"], [["Monthly EMI", inr(cmp.emi)], ["Total interest", inr(cmp.totalInterest)], ["Paying cash leaves you better off by about", inr(Math.abs(cmp.edge))]])}
<p>For a long loan, small extra payments matter. On ₹50 lakh at 8.65% for 20 years, ₹5,000 extra a month clears it ${plain.months - faster.months} months sooner and saves about ${lakh(plain.totalInterest - faster.totalInterest)}, if the rate stays the same.</p>
<p>Under <a href="https://website.rbi.org.in/documents/d/rbi/circularonforeclosurecharges02072025-1-" rel="noopener">RBI's 2025 directions</a>, lenders covered by them may not levy prepayment charges on floating-rate loans to individuals for non-business purposes, sanctioned or renewed on or after 1 January 2026. For other loans, check your agreement.</p>`,
      tool: { href: "loans.html?tool=compare&cp=1200000&cd=300000&cr=9.5&cy=5&ce=7", label: "Try cash vs loan with your numbers" },
      more: [["goals.html", "See which goal would move"], ["guides/carpet-area-vs-super-built-up.html", "Buying a flat? Check the carpet area"], ["loans.html?tool=schedule", "See a loan month by month"]],
      faq: [
        ["How do we decide when the family disagrees?", "Separate the need from the wish, put a figure on each, and agree which other goals must not be touched. Disagreement about priorities is easier to settle than disagreement about one purchase."],
        ["Is taking a loan always a bad idea?", "No. It depends on the loan rate, what your money would earn after tax, how secure your income is and how much cash you need within reach."]
      ]
    },
    {
      slug: "carpet-area-vs-super-built-up", door: "Big decisions", accent: "#a4475a",
      title: "Carpet vs Super Built-Up Area: Real Price per Sq Ft",
      desc: "A flat quoted on super built-up area costs more per usable square foot than it looks. See the RERA carpet area meaning and work out the real rate.",
      h1: "Carpet area vs super built-up area: what are you paying per square foot?",
      hook: "“₹8,000 per sq ft” can really be ₹11,556.",
      card: "Quoted ₹8,000 per sq ft. Real cost per usable sq ft: ₹11,556.",
      lede: "Compare flats on the space you can actually use. A rate on super built-up area spreads the price over lobbies, lifts and stairs too.",
      body: `
<h2>Three measurements</h2>
${table(["Term", "What it covers"], [["RERA carpet area", "Usable floor area inside the flat, including internal partition walls. Excludes external walls, service shafts, and exclusive balcony, verandah and open terrace."], ["Built-up area", "Carpet area plus walls and, commonly, balconies"], ["Super built-up area", "Built-up area plus your share of common spaces"]])}
<p>The carpet area definition is in section 2(k) of the Real Estate (Regulation and Development) Act, 2016, quoted in this <a href="https://haryanarera.gov.in/regulations/Sale_of_ApartmentsFloors_in_a_Real_Estate_Project_on_the_basis_of_Carpet_Area.pdf" rel="noopener">Haryana RERA document</a>.</p>
<h2>Worked example</h2>
<p>A flat has 1,000 sq ft of carpet area with 35% loading, and is quoted at ₹8,000 per sq ft of super built-up area.</p>
${table(["Step", "Figure"], [["Super built-up area: 1,000 × 1.35", "1,350 sq ft"], ["Price: 1,350 × ₹8,000", "₹1.08 crore"], ["Rate per carpet sq ft", "₹10,800"], ["With 7% for stamp duty and registration", "₹11,556"]])}
<div class="callout warn">Stamp duty and registration differ by state and buyer. 7% is a planning figure; check your state's rate. GST (where it applies), parking, maintenance deposits and interiors are extra.</div>
<h2>Ask before you book</h2>
<ul>
<li>What is the RERA carpet area, in writing?</li>
<li>Is the project registered on the state RERA website, and do the areas there match?</li>
<li>What is the all-in price, divided by carpet area?</li>
</ul>`,
      tool: { href: "real-estate-calculator.html?carpet=1000&loading=35&quote=8000", label: "Check your builder's quote" },
      more: [["loans.html?tool=schedule", "Work out the home loan"]],
      faq: [
        ["What is loading?", "The extra area added on top of carpet area to arrive at super built-up area, shown as a percentage. It varies from project to project."],
        ["Can I check my builder's quote?", "Yes. Type the rate and say whether it is on super built-up or carpet area. The KYF calculator sets it beside the National Housing Bank RESIDEX city carpet rate."]
      ]
    },
    {
      slug: "money-words-explained", door: "Learn", accent: "#4a5a66",
      title: "Financial Literacy: Why Money Words Matter",
      desc: "Financial literacy begins with vocabulary. Why words like XIRR, real return and expense ratio change the questions you ask, with 10 explained simply.",
      h1: "Financial literacy begins with the words",
      hook: "You cannot question what you cannot name.",
      card: "Financial literacy starts with knowing what the words mean.",
      lede: "Many of us can use UPI in seconds, yet go quiet when someone says “XIRR” or “real return”. That silence costs money, because a word you do not understand is a question you will not ask.",
      body: `
<h2>Why vocabulary matters</h2>
<p>Schooling and a good salary do not automatically teach money. The National Centre for Financial Education's <a href="https://old.ncfe.org.in/images/pdfs/ExecSumm_.pdf" rel="noopener">2019 survey</a> measured financial literacy in India at 27%.</p>
<ul>
<li><strong>Words decide what you notice.</strong> Once you know “expense ratio”, you start looking for the fee.</li>
<li><strong>Words protect you.</strong> “Guaranteed”, “assured” and “returns” can be arranged to sound like more than they promise.</li>
<li><strong>Words let a family talk.</strong> Parents, spouse and children can discuss money only when they mean the same thing.</li>
<li><strong>Words build confidence.</strong> You can hear advice, ask for the reason and still decide for yourself.</li>
</ul>
<h2>Ten words to start with</h2>
${table(["Word", "Plain meaning", "The question it helps you ask"], [
        ["SIP", "A fixed amount invested on a set date, usually monthly", "Where is this money actually going each month?"],
        ["NAV", "The price of one unit of a mutual fund", "Am I wrongly treating a low NAV as cheap?"],
        ["CAGR", "The steady yearly rate from a start value to an end value", "Is this a yearly figure or a total gain?"],
        ["XIRR", "Yearly return allowing for the date of each payment", "What did my own money really earn?"],
        ["Expense ratio", "The yearly fee a fund takes from your money", "What am I paying, every year?"],
        ["Direct plan", "The version of a fund without distributor commission", "Is someone earning from my choice?"],
        ["Inflation", "Prices rising over time", "What will this cost when I need it?"],
        ["Real return", "Return after removing inflation", "Is my money buying more, or only counting higher?"],
        ["EMI", "The fixed monthly loan payment", "How much in total, not only per month?"],
        ["Carpet area", "The usable floor area inside a flat", "What space am I paying for?"]])}
<h2>Make it a habit</h2>
<p>Learn one word a week. Use it once at home, on a real statement, loan offer or policy. A word sticks when it answers a question about your own money.</p>`,
      tool: { href: "learn.html", label: "Learn a money word" },
      more: [["learn.html?term=compounding", "Compounding"], ["learn.html?term=emergency_fund", "Emergency fund"], ["learn.html?term=term_insurance", "Term insurance"]],
      faq: [
        ["What is financial literacy?", "It is knowing enough about money to understand your choices, ask sound questions and act on them: budgeting, saving, borrowing, insurance and investing."],
        ["Do I need to enter my details to use Learn?", "No. You can read every word without entering anything. If you have added a goal, some examples use your own numbers, on your device."]
      ]
    },
    {
      slug: "money-discipline", door: "Cadence", accent: "#4b4e9a",
      title: "Money Discipline: The Rhythm Behind Your Goals",
      desc: "Financial well-being comes from habits repeated on time. Build a monthly, quarterly and yearly rhythm that keeps your family's goals moving.",
      h1: "Money discipline: the rhythm that gets you to your goals",
      hook: "A goal is a wish until it has a rhythm.",
      card: "Every month, quarter and year: small steps, done on time.",
      lede: "Most of us know what we should do with money. The hard part is doing it again next month, and the month after, when there is a wedding to attend, a school fee due and a sale on your phone. Cadence is about that repetition.",
      body: `
<h2>Why discipline beats a burst of effort</h2>
<p>One enthusiastic weekend can open accounts and start SIPs. It cannot keep them running for fifteen years. Goals are reached by small actions that happen on time, whether or not you feel like it, and whatever the market did this week.</p>
<h2>A rhythm to start from</h2>
${table(["When", "What you do", "What it protects"], [
  ["Salary day", "Move money for goals first, spend from what remains", "The goals themselves"],
  ["Every month", "Look at what went out, clear card dues in full", "You from costly debt"],
  ["Every quarter", "Check each goal: on track, behind or changed?", "Against drifting unnoticed"],
  ["Every year", "Raise SIPs with income, rebalance, review insurance and nominees", "Your family and your plan"],
  ["When life changes", "A job, a child, a loan, a loss: redo the plan", "Against following an old plan"]])}
<h2>Make it easy to keep</h2>
<ul>
<li><strong>Automate what you can.</strong> A standing instruction needs no willpower.</li>
<li><strong>Tie each habit to a goal.</strong> “Riya's college” is harder to skip than “SIP 2”.</li>
<li><strong>Keep the list short.</strong> Three habits done for a year are worth more than twenty planned.</li>
<li><strong>Fix a date with the family.</strong> A first Sunday, or around Diwali and the new financial year.</li>
<li><strong>Restart without guilt.</strong> A missed month is a gap, not the end. Do the next one.</li>
</ul>
<h2>Where Cadence in KYF helps</h2>
<p>Pick routines or write your own, choose how often each returns (monthly to yearly), set dates, tick them off and link them to your goals and the KYF tools.</p>`,
      tool: { href: "cadence.html", label: "Set my money rhythm" },
      more: [["goals.html", "Name the goals first"], ["portfolio.html", "Add what I already have"]],
      faq: [
        ["How much time does money discipline take?", "Setting up takes the longest. After that, a few minutes a month and a longer sitting once or twice a year cover most households."],
        ["My income is irregular. Can I still do this?", "Yes. Set aside a share of each payment when it arrives, and keep a larger emergency fund for lean months."]
      ]
    }
  ];
}
