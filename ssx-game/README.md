# SSX: Classroom Share Market Game

A live share market game for Year 9–10. The teacher runs it on the projector, and students trade on their own devices. Six NZ industries, cryptic news, real economic indicators, and an explanation behind every price move.

**First time?** Follow [SETUP.md](SETUP.md).

## How a round works

1. **News drops (Market Insights).** Headlines from made-up NZ news outlets, plus key stats: OCR, inflation, NZ dollar, oil and consumer confidence, and sometimes an industry figure. Some headlines are honest hints, some are hidden hints, some are **misleading** (they sound bad but turn out good, or the other way round), some are false leads and some are just noise. Rumours can set up *next* round's story.
2. **Timed trading.** Students buy and sell, and predict the top riser for a bonus. Trading locks when the timer ends. Orders are processed by the teacher's screen, so nobody can wait for the result and then trade.
3. **Reveal.** The event hits and prices move. Each industry shows *why* it moved, split into:
   - **News:** the main event plus a second, smaller story some rounds
   - **Economy:** Reserve Bank decisions (surprises move prices more than expected decisions do), inflation surprises, NZ dollar, oil and confidence
   - **Investors:** bargain hunting after falls, money rotating out of sluggish sectors into strong ones, profit-taking and momentum after big jumps
   - **Trading:** everyday noise
   
   Then a **News check** shows which headlines were real clues and which were traps.

## Teaching moments

| | Quick game | Full lesson | Multi-lesson |
|---|---|---|---|
| Rounds / starting trading time | 6 / 45s | 10 / 75s | 20 / 120s |
| Concept cards | up to 3 | 1 per round | up to 2 per round |
| Pause-and-discuss prompts | 1 | about every 3rd round + key moments | every round |
| Trade journal | off | off | on |

Trading time can be set anywhere from 15 seconds to 5 minutes with the slider, and changed between rounds. Everything else is under **More settings**. Students also see concept cards when they first pay a fee or put too many eggs in one basket. At the end they get a personal debrief: how they did against a buy-and-hold investor, their best and worst industries, fees vs dividends, and reflection questions.

## Other mechanics

- **Brokerage fees:** none, low or standard
- **Dividends:** Energy, Agriculture, Transport and others pay out every few rounds. Technology pays none (growth vs income)
- **Diversification score and risk meter** on every student's portfolio
- **Live top 5** during the game, and the whole class at the end, with a CSV download

## Changing the content

Everything students read is in `source/js/content.js`: events, headlines, rumours, concept cards and discussion questions. The three pages are built from the `source` folder, so after editing content run `python3 source/build.py` (needs Node and esbuild), or just ask Claude to rebuild them.

## Files

```
index.html          landing page (student / teacher)
teacher.html        teacher control room (projector)
student.html        student trading screen
config.js           your Firebase settings (the only file you edit)
database.rules.json security rules to paste into Firebase
source/             editable source code + build.py
```

The three pages are self-contained, so they also open straight from your computer in Demo mode.

All companies, headlines and figures are fictional.
