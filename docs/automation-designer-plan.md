# Automation Designer: research, plan and framework

Status: planning. Nothing here is built yet.

## 1. The idea in one line

A visitor describes a task they repeat by hand. Halo designs the automation live, builds it out of
light in front of them, runs a sample item through it, shows the time it saves, and lets them
download a starter n8n blueprint or send the idea to Nehal.

It is the one feature on the site that *demonstrates* the job (AI automation) instead of describing it.

## 2. What the research says

| Finding | What we take from it |
|---|---|
| n8n (AI Assistant, replacing its AI Workflow Builder) and Zapier Copilot both turn plain language into workflows, then let you refine by chat. | The pattern is familiar to anyone in automation, so a recruiter or client recognises it instantly. Our edge is not the generation itself but the **explanation**: the run-through with real sample data, the time saved, and the guardrails. |
| Zapier Copilot leaves steps it can't do as instructions for the user. | Be honest the same way: mark steps that need a human, an API key or a decision. |
| Research on LLM workflow generation (Chat2Workflow, FlowMind) models a workflow as JSON nodes + edges, and notes schema-constrained output is more valid but less flexible. | Constrain the model to a **fixed node catalog** (enum), validate in code, retry once, fall back to a template. Free-form graphs from a model break the renderer. |
| Groq supports strict `json_schema` output only on `openai/gpt-oss-20b` / `120b`; no streaming with structured output. | Use `gpt-oss-120b` with strict schema for the design call (the backend already uses gpt-oss). The UI covers the wait with Halo "thinking" and staged reveals, not token streaming. |
| Graph layout: dagre is ~25 KB and simple; elkjs is ~300 KB and handles nesting/ports. | Our graphs are small (≤ 12 nodes, at most one branch). A ~100-line layered layout of our own is enough; no dependency. |

## 3. Visitor flow

1. **Ask.** "What do you do by hand every week?" A text box plus 4 example chips
   (e.g. "Copy new orders from email into a sheet and tell the warehouse on WhatsApp").
   Any language; Arabic in, Arabic labels out.
2. **Clarify (optional, max 2 questions).** Only if something critical is missing: how many per week,
   which tool they use. Answered with chips, skippable.
3. **Design.** Halo thinks; then the workflow **builds itself out of light**: each node condenses from
   particles in order, light threads connect them. Each node shows the tool and one line of what it does.
4. **Run.** A glowing "item" (a sample email, a sample order) travels through the graph. At each node a
   small card shows the data as it changes: raw email → extracted fields → sheet row → message sent.
5. **Value.** Hours saved per week and per year, calculated in code from their volume
   (items × minutes each × share automated), plus what still needs a human.
6. **Take it.** Download a starter **n8n blueprint (.json)**, or **Send to Nehal** (reuses Halo's
   existing message flow), or tweak by chat ("add a Slack alert", "make approval manual").

## 4. Framework

### 4.1 Data model (shared contract between backend and frontend)

```
TaskSpec      { goal, trigger, inputs[], steps[], outputs[], tools[], volumePerWeek?,
                minutesPerItem?, language, missing[] }
Workflow      { title, summary, nodes[], edges[], sample, guardrails[], humanSteps[],
                roiInputs { volumePerWeek, minutesPerItem, automatedShare } }
Node          { id, catalogId, label, detail, kind: trigger|ai|logic|app|human|output,
                sampleOut }          // sampleOut = what the sample item looks like after this step
Edge          { from, to, label? }   // label only on branches ("approved", "needs review")
```

### 4.2 Node catalog (the backbone)

About 40 real building blocks, each with: id, category, name, icon, colour, and the n8n node type it
maps to. Grouped as:

- **Triggers:** new email (Gmail/Outlook), form submitted, new row in sheet, schedule, webhook,
  new WhatsApp message, file uploaded (Drive), new CRM lead.
- **AI:** extract fields, classify / route, summarise, draft reply, translate, score / rank,
  read a document (OCR), answer from documents (RAG).
- **Logic:** if / branch, filter, loop over items, wait, merge, deduplicate.
- **Apps:** Google Sheets, Airtable, Notion, CRM (HubSpot), Slack, WhatsApp, email send,
  calendar, Drive, accounting (QuickBooks/Odoo), HTTP request.
- **Human:** approval step, manual review queue.
- **Output:** report / dashboard, notification.

The model may only use catalog ids, so every node renders and every blueprint maps to a real n8n node.
The catalog lives in one JSON file, copied into the backend at build time.

### 4.3 Backend: `POST /api/automate`

```
1. guard      origin check, daily limit (5 designs / visitor / day), strip emails & phones
2. understand LLM → TaskSpec (strict json_schema)
3. clarify?   if TaskSpec.missing is critical and the visitor hasn't answered yet → return ≤2 questions
4. design     LLM → Workflow, constrained to catalog ids (strict json_schema)
5. validate   code: one trigger, DAG, all nodes reachable, ≤12 nodes, ids unique, catalog ids valid
              → on failure: one repair retry with the errors → else fall back to the closest template
6. respond    Workflow (+ ROI is computed on the client, not by the model)
```

Steps 2 and 4 can be one call if latency matters; start with two for quality and measure.
A tweak ("add a Slack alert") is the same endpoint with the previous Workflow + the change request.

### 4.4 Frontend: `src/features/automate/`

```
catalog.js     the node catalog (icons, colours, categories, n8n mapping)
layout.js      layered left→right layout (top→bottom on phones), ≤12 nodes, one branch level
LightGraph.js  the renderer: nodes condense from particles, threads draw, the sample item travels
Automate.js    the flow: ask → clarify → design → run → value → take it
roi.js         hours saved, pure function
blueprint.js   Workflow → n8n workflow JSON (nodes, positions, connections)
```

Lazy-loaded on first open, like the interview, so the site's first load doesn't change.

### 4.5 Where it lives

- Its own section, high on the page (after About): "Tell Halo what you do by hand."
- A Halo tool `design_automation`, so "can you automate X?" in the chat opens it with the text filled in.
- The "AI Automation" case study gets a "Design one yourself" button.

### 4.6 Quality and evaluation (before it goes live)

- A test set of ~25 real-sounding tasks (English and Egyptian Arabic; sales, HR, finance, clinics,
  e-commerce, logistics), plus 5 nonsense or abusive inputs.
- Measure for each: valid on first try, valid after repair, catalog-only, sensible order (human
  review before anything irreversible), time to answer.
- Target: ≥ 90% valid after repair, < 8 s to a full design, every abusive input refused politely.

### 4.7 Limits and safety

- Free Groq tier ≈ 8,000 tokens/minute: one design ≈ 2–3K tokens, so roughly 3 designs a minute
  across all visitors. Daily cap per visitor; the Upstash keys make that cap hard instead of soft.
- Nothing is stored. Emails and phone numbers are stripped before the model sees the text.
- The blueprint is labelled a **starter**: credentials and field mapping are left for the person who
  sets it up.

## 5. Build order (each step is shown to Nehal before the next)

1. **Look first.** One static workflow (hard-coded JSON) built out of light, plus the sample item
   running through it. This is the "wow" and must be right before anything else is built.
2. **Brain.** Catalog + `/api/automate` + validation + the 25-task evaluation, run from the command line.
3. **Together.** The full visitor flow in its section, ROI, Send to Nehal.
4. **Extras.** n8n blueprint download, tweak-by-chat, Halo tool, case-study button.
5. **Polish.** Phone layout, performance, Arabic labels, real-phone check.

## 6. Open decisions

- Placement: its own section (recommended) or a tab inside Halo's section.
- n8n blueprint download: in v1, or later.
- Which 4 example tasks to show by default (ideally from Nehal's real experience).

## Sources

- n8n AI Workflow Builder docs: https://docs.n8n.io/advanced-ai/ai-workflow-builder
- n8n AI Assistant docs: https://docs.n8n.io/build/ways-of-building-workflows/ai-assistant
- n8n replaces the builder with the AI Assistant (community): https://community.n8n.io/t/introducing-the-ai-assistant-the-workflow-building-agent-inside-n8n/302667?tl=en
- Zapier: generate Zaps with AI: https://help.zapier.com/hc/en-us/articles/15703650952077
- Zapier Copilot best practices: https://help.zapier.com/hc/en-us/articles/45327353705997-Best-practices-for-using-Zapier-Copilot
- Chat2Workflow benchmark: https://www.alphaxiv.org/abs/2604.19667
- FlowMind: https://arxiv.org/html/2602.11782
- Groq structured outputs: https://console.groq.com/docs/structured-outputs
- React Flow layouting guide (dagre vs elkjs): https://reactflow.dev/docs/guides/layouting
- CALM Studio ADR, ELK for auto-layout: https://calm.finos.org/calm-studio/adrs/use-elk-for-auto-layout
