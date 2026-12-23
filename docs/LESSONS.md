# What I learned building this

Five problems that weren't obvious, and what solved them.

**An agent with tools will make up the input.**
Someone asked Halo, "Can you design automations?" He didn't answer. He invented a task and sent it to the
designer. A rule in the prompt is only a request, so now code compares the task with what the visitor
actually typed. If less than half of the words are theirs, it's refused.
[`fromVisitor()`](https://github.com/nehal404/portfolio-chatbot-backend/blob/main/api/_lib/agentTools.js)

**Perfect JSON can still be a broken workflow.**
The schema always came back valid, but it can't stop a loop, a step nothing leads to, or a decision with one
way out. So I treat each design as a graph and check it like one. If it fails, the model gets the exact list
of mistakes and one chance to fix them.
[`check()`](https://github.com/nehal404/portfolio-chatbot-backend/blob/main/api/design.js)

**Don't let the AI do the maths, or keep the rules.**
Ask how many hours an automation saves and it gives you a confident number from nowhere. Here it only
estimates the inputs, and code calculates. The interviewer was the same: told to ask one follow-up at most,
it drifted. Now code counts, and the model only writes the question.

**A daily AI budget breaks when visitors arrive together.**
You only know what an answer cost after it's finished, so ten people at once can all pass the same check.
Each call now reserves the most it could cost, then swaps it for the real price at the end. What's left is
split over the days until the credit renews.
[`budget.js`](https://github.com/nehal404/portfolio-chatbot-backend/blob/main/api/_lib/budget.js)

**When something leaves the shelf, its shadow has to leave too.**
The cabinet's light is painted into its textures in Blender, which is why it runs on a phone. But pick a robot
up, and a painted shadow would stay behind. So every shelf is baked twice, with its things and empty, and the page
blends to the empty one just around what you took.
[`cabinet.js`](../src/features/cabinet/cabinet.js)
