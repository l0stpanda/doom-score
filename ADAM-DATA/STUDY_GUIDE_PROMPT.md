# Claude Code prompt: offline study edition (Golden onsite prep)

Decided by Adam (Nov 20): separate copy folder; everything in question-first test format (attempt myself → reveal answer → reveal why).

```
We're building an offline study edition of this project for my Golden onsite:
a 30-min demo where engineers question my design, plus two 45-min technical
interviews (format unknown). I fly tomorrow and will study in airplane mode
with NO AI, so everything must run and read offline. CLAUDE.md rules apply:
post a plan (file list + question count per file) and wait for my OK.

SETUP
- Work only in a fresh clone at C:\Users\AdamR\Projects\golden-analytics-study,
  branch `study-guide`. Never modify the original repo. Never push.
- Don't change app behavior or source files. All material goes in /study.

THE FORMAT (applies to every file in /study, no exceptions)
Everything is a test. No section is a prose explanation to read passively.
Each item looks exactly like this:

  ### Q12 · [type] · [difficulty 1–3]
  The question. If it needs the code, say which file to open (no line
  numbers in the question, so finding it is part of the work).

  <details><summary>Hint</summary>
  A nudge that narrows where to look or what to think about. Not the answer.
  </details>

  <details><summary>Answer</summary>
  The answer, as I'd say it out loud in an interview (2–5 sentences).
  </details>

  <details><summary>Why</summary>
  The reasoning behind the answer: the evidence (file:line), the concept
  underneath it, and the tradeoff or alternative I rejected. This is where
  the teaching lives. If a follow-up question is likely, name it here.
  </details>

Question types (label each): RECALL, EXPLAIN, TRACE (follow data through
files), PREDICT (predict an outcome, then run it to check), EDIT (change code
by hand; Why includes the exact diff), DEFEND (an engineer's pushback; Answer
is my response, Why gives the strongest counterpoint and how to hold or
concede), DESIGN (open-ended "how would you…").

Scaffolding: since I'm learning from the questions, order each file from
easy to hard. Early questions should be answerable by opening one file;
later ones combine several. Each file starts with at most 3 lines saying
what it covers and which source files to have open. Nothing more before Q1.

WHAT I MUST BE ABLE TO DO AFTER STUDYING
1. Run a 30-min demo and give the "why" behind every major choice.
2. Open any file cold and say what it does, why it exists, what it connects to.
3. Trace the Sci-Fi / Bianca Thompson example from raw xlsx to the rendered
   card, file by file, function by function.
4. Answer hard engineer questions: architecture, the AI boundary (structured
   output, digit rejection, fallbacks, prompt injection via column names, key
   handling, cost), stats rigor (thresholds, false positives/negatives, eval
   sample size), testing, generality to new datasets, performance at scale.
5. Make small changes by hand without AI.

CONTENTS (/study), in priority order — finish each before starting the next
00_START_HERE.md   How to run the app, tests, and build offline; how to use
                   the format; how to log misses. (Only file that's not Q&A.)
01_ARCHITECTURE.md Questions that make me rebuild the system map: which file
                   does X, what calls what. Final question: "draw the whole
                   flow" with the plain-text diagram as the Answer.
02_TRACE_SCIFI.md  The Sci-Fi example as a chain of TRACE questions, one
                   step per question, xlsx → card.
03_AI_LAYER.md     Every AI call: what's sent, what returns, how it's
                   validated, what happens on failure / with no key.
04_FILES/          One file per source file: 4–8 questions each (purpose,
                   key lines, React/TS concepts it uses, likely engineer Qs).
05_DEFEND.md       DEFEND questions for every decision in DECISIONS.md.
06_TESTING.md      What each suite guards, how to run it, what's NOT tested;
                   include PREDICT items.
07_REACT_TS.md     Reading-level React/TS, every question built on code from
                   this repo (props, state, hooks, types, effects).
08_DRILLS.md       8–12 EDIT/PREDICT drills, easy → hard (change a threshold,
                   add a simple check, find a planted bug). Solutions in the
                   Answer/Why blocks, including the exact diff.
09_DEMO.md         Questions that build my 30-min run-of-show ("what do you
                   click to show X", "what if the API is down at Golden");
                   the final Answer is the full timed runsheet.
10_MOCK_DEMO.md    40+ mixed questions in the order an engineer would ask
                   them, no hints. Use as the final exam.
WEAK_SPOTS.md      Same format: gotcha questions about dead code, things
                   that can't be justified from the code, places where docs
                   and code disagree.
MISSES.md          Empty table (file · Q# · what I got wrong · retry date)
                   for me to fill in.

WRITING RULES
- Teach at reading-literacy level: enough to explain and defend, not to write
  from memory.
- Every factual claim about the code (in Answer/Why) cites file:line, checked
  against the actual code. If DECISIONS.md or AI_LOG.md disagrees with the
  code, the code wins; turn the mismatch into a WEAK_SPOTS question.
- Answers must be ones I can say: plain words, no jargon I haven't been
  asked about earlier.
- Nothing may depend on the internet. Explain any outside concept in Why.
- Plain-text diagrams only (no Mermaid).

VERIFY BEFORE YOU REPORT DONE
- Run the app with no API key; confirm every AI_LAYER answer about fallback
  behavior matches what actually happens.
- Search the code for external URLs (fonts, CDNs, analytics) that would fail
  offline; report them.
- npm test passes; npm run build && npm run preview works.
- Actually perform every PREDICT and EDIT item, confirm the Answer is right,
  then revert. git status must be clean except /study.
- Spot-check 10 random file:line citations.
- Write PREFLIGHT.md: everything I must do on wifi before I leave.
- Report: question count per file, anything you couldn't verify.
```

## Before leaving wifi
- `npm install` run in the copy
- Open one /study file in VS Code preview (Ctrl+Shift+V) and confirm the <details> blocks collapse
- Drop INTERVIEW_PREP, INTERVIEW_SIM, and INTERVIEW_ONE_PAGER into the study folder
