#!/usr/bin/env python3
"""Writes docs/social-posts.md and checks each X post fits in 280 characters (a link counts as 23)."""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'https://vividnova.com/kyf/guides/'
# date, page, WhatsApp, X, LinkedIn
P = [
 ('Tue 5 Jan 2027', 'money-discipline', 'New year resolutions about money usually fade by February. A simple rhythm for salary day, month, quarter and year that is easier to keep.', 'A goal is a wish until it has a rhythm.\n\nMoney discipline for salary day, month, quarter and year:', 'Knowing what to do with money is rarely the problem. Doing it again next month is. A simple rhythm that ties each habit to a family goal.'),
 ('Tue 12 Jan 2027', 'monthly-saving-for-a-goal', 'A ₹20 lakh college course today can be about ₹56 lakh in 12 years, if fees rise 9% a year. This shows what to save each month.', '₹20 lakh course today ≈ ₹56 lakh in 12 years, if fees rise 9% a year.\n\nHow to turn that into a monthly figure:', 'Planning from today’s price is the quiet mistake in family goals. At an assumed 9% fee inflation, a ₹20 lakh course becomes about ₹56 lakh in 12 years. Here is the four-step sum.'),
 ('Tue 19 Jan 2027', 'family-net-worth', 'Bank, FDs, mutual funds, EPF, gold, the flat, minus the loans. Do you know your family’s one number? A simple way to work it out.', 'Your money is in seven places. What does it add up to?\n\nHow to work out your family’s net worth:', 'Net worth is simple arithmetic. The hard part is finding everything: old FDs, EPF, gold, a forgotten folio. A short guide, with a worked example.'),
 ('Tue 26 Jan 2027', 'money-words-explained', 'UPI in seconds, but quiet when someone says XIRR? Financial literacy starts with the words. 10 of them, in plain English.', 'You cannot question what you cannot name.\n\nWhy money vocabulary matters, with 10 words to start:', 'A word you do not understand is a question you will not ask. Why vocabulary sits at the base of financial literacy, and ten words to begin with.'),
 ('Tue 2 Feb 2027', 'compare-your-returns-with-a-benchmark', '“My fund gave 12%.” Is that good? Depends what you compare it with, and what inflation took. A short, clear guide.', '12% return, 6% inflation: your real return is about 5.7%.\n\nHow to judge a return fairly:', 'A return on its own says little. Use XIRR for SIPs, compare against a total return index over the same dates, then take out inflation.'),
 ('Tue 9 Feb 2027', 'big-money-decisions', 'Home, car, wedding, studies abroad... before the EMI calculator, a few questions worth asking at the dining table.', 'Before “Can we afford it?”, ask “What will we give up?”\n\nQuestions for a home, car, wedding and more:', 'Big money decisions are often made on momentum: an offer, a date, an expectation. These questions make room to think first, then test the numbers.'),
 ('Tue 16 Feb 2027', 'carpet-area-vs-super-built-up', 'Flat hunting? “₹8,000 per sq ft” on super built-up can work out to ₹11,556 per usable sq ft. Check before you book.', '“₹8,000 per sq ft” can really be ₹11,556 per usable sq ft.\n\nCarpet vs super built-up, with the sum:', 'Compare flats on carpet area, not on the headline rate. With 35% loading and 7% for stamp duty and registration, ₹8,000 becomes ₹11,556 per usable sq ft.'),
 ('Tue 23 Feb 2027', '', 'Short money guides for families: goals, net worth, loans, home buying and a yearly checklist. Pick the one on your mind.', 'What is on your mind about money today?\n\nShort, plain guides for families:', 'We wrote a short guide for each of the six ways into KYF. Free to read, no sign-up.'),
]
out = ['# KYF social posts', '', 'Post only after the guide pages are live. Each link carries `?src=` so the visit counter shows which channel brought readers.',
       'The picture appears by itself from the page. X handle: @vividalerts.', '']
for date, slug, wa, x, li in P:
    url = BASE + (slug + '.html' if slug else '')
    assert len(x) + 24 <= 280, slug
    out += [f'## {date}: {slug or "all guides"}', '', '**WhatsApp**', '```', f'{wa}\n{url}?src=whatsapp', '```',
            '**X**', '```', f'{x}\n{url}?src=x', '```', '**LinkedIn**', '```', f'{li}\n\n{url}?src=linkedin', '```', '']
out += ['## After February', '',
 '- March: re-share the money discipline guide (new financial year) and the net worth guide.',
 '- April: re-share the goals guide, when many people revise their SIPs.',
 '- Then one post a week, led by whichever guide the counter shows people actually open.', '',
 '## To bring in more readers', '',
 '1. Add the site to Google Search Console and submit `https://vividnova.com/kyf/sitemap.xml`. Without this, search can take much longer to find the pages.',
 '2. Add `robots.txt` at the domain root (the `deshvenkateshblr.github.io` repo) with a `Sitemap:` line, and link to the guides from the vividnova.com home page.',
 '3. After four weeks, compare `came-from/*`, `guide-cta/*` and `guide-share/*` in GoatCounter. Write more on what gets opened.',
 '4. Next engagement idea: a monthly “where markets stand” page built from the data the app already updates.',
 '5. Next sharing idea: a result card from Goals that shows percentage funded, never rupee amounts.', '']
open(os.path.join(ROOT, 'docs/social-posts.md'), 'w', encoding='utf-8').write('\n'.join(out))
print('ok')
