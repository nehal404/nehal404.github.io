# Lessons learned

What went wrong, or nearly did, while building [nehalalaa.com](https://nehalalaa.com), and what fixed it.
API files are in [portfolio-chatbot-backend](https://github.com/nehal404/portfolio-chatbot-backend).

## Working with AI models

**Don't let the model do the maths.**
The automation designer promises "hours saved". A model will happily invent that number, so it only
estimates the inputs, and code does the calculation.

**A strict JSON schema isn't enough.**
The schema guarantees the right shape, not a design that makes sense. `check()` in `api/design.js` also
confirms there is one trigger, no loops, and that every step can be reached. Small problems are fixed in
code. Anything bigger goes back to the model once, with the list of problems.

**Give the model a menu, not a blank page.**
It can only choose from about 40 known steps (`api/_lib/catalog.js`). That is why every design can be
drawn, and exported to n8n.

**A model with tools will invent the inputs.**
Someone asked Halo, "Do you have a tool to design automations?" Halo made up a task and sent it to the
designer. Now `fromVisitor()` in `api/_lib/agentTools.js` rejects a task unless most of its words came from the visitor.

**Put rules that matter in code, not in the prompt.**
Asked nicely to ask one follow-up question, the interviewer drifted. The order of the questions and the
one-follow-up limit now live in `api/interview.js`. In the same way, a message is only sent to me after the
visitor's latest message really says yes.

**Ask for the dialect you want.**
Arabic replies came out formal until the prompt asked for Egyptian Arabic by name.

## Living on a free tier

**Plan for "the AI is busy".**
Rate limits arrive sooner than you expect, because long prompts use up the tokens-per-minute limit. The API
falls back to a smaller model, and can take turns between several keys. If all of that fails, the studio
draws the closest of 22 ready-made designs, so a visitor never meets a dead end.

**Counters in memory aren't limits.**
On serverless, every instance has its own memory, so a daily limit kept there is only a suggestion. Use a
shared store. `api/_lib/guard.js` supports Upstash Redis.

**Your public demo is a public API.**
The site's address is visible to everyone, so each endpoint checks where a request came from and limits each
visitor. A copy of this project has no API set by default, so it can't use the owner's by accident.

**Read private files in the browser.**
CVs are opened on the visitor's own device, and emails, phone numbers and links are removed before any text is sent.

## Making it move without making it slow

**Only animate what is on screen.**
Every section has `activate()` and `deactivate()`. Demos load when they are opened and are destroyed when they are closed.

**Always have a plan B for WebGL.**
The particles fall back to canvas 2D, use fewer points on phones, stop when the tab is hidden, and stand
still for visitors who prefer reduced motion.

**Never block scrolling on phones.**
Touch handlers are passive and never call `preventDefault`. An early version did, and it got in the way of scrolling.

**Look for baked-in edges in your images.**
My portrait had a black fade in its bottom quarter. It was invisible on a black page, until light behind it
showed a box. A clean transparent cut-out fixed it.

**Not every video plays everywhere.**
`.mov`/HEVC files don't play in Chrome on many devices. Encode to H.264 MP4 with `-movflags +faststart`.

**One strange character can hide your changes.**
A raw NUL byte in a JavaScript file made git treat it as binary, so its changes stopped showing. Writing
`\u0000` instead brought them back.
