# Short usability test

[עברית](usability-test.he.md)

One hour, one person, three tasks. The goal is to see where a real person gets stuck, not to hear whether they like the design.

## Before you start

- **Who:** someone who manages a household's money and has not seen the app. A partner, a friend, a parent.
- **On what:** the demo household (`npm run demo`), not your real data. That way nobody is embarrassed by the numbers.
- **Where:** the device they normally use. If they are a phone person, on the phone.
- **The one rule:** do not help. Do not explain, point, or say "almost". If they ask "where do I click?", answer "what would you try?".
- Ask them to think out loud: "say what you are looking for and what you expect to happen".

## The first five seconds

Open the home page, count five seconds, and close the screen. Ask:

1. How much money is there?
2. What is the first thing you would do here?
3. What else do you remember from the screen?

Write the answers down word for word. If they remember the colourful board and not the balance, that is a finding.

## Three tasks

Give one at a time, in exactly this wording, and wait.

| # | The task | What counts as success |
|---|---|---|
| 1 | "How much money will you have left by the end of the month?" | Found a number and can say what it means |
| 2 | "How much did you spend on food this month?" | Reached the food category total |
| 3 | "You bought a coffee for 18 shekels in cash. Add it." | The transaction appears in the list |

For each task write down:

- **Did it work?** Yes / yes after hesitating / no.
- **How long?** Roughly. Over a minute for a simple task is a finding.
- **Where did they click first?** Even if it was the wrong place. That is where they expected to find it.
- **What did they say?** Especially "wait", "huh", "I did not understand", "I thought that...".

## Closing questions

1. What was the least clear?
2. If you had to explain to a friend what this app does, what would you say?
3. Was there anything you looked for and did not find?
4. Is there anything on the home screen you did not understand the purpose of?

Do not ask "did you like it?" or "what would you change in the design?". The answers to those questions are polite and useless.

## What to do with the results

- **Something two out of three people got stuck on** gets fixed before anything else.
- **Something nobody touched and nobody mentioned** is a candidate to be removed from the home screen.
- **Something only one person commented on** gets written down and you move on.

Three people are enough to find most of the big problems. After each round of fixes, repeat the test with new people.
