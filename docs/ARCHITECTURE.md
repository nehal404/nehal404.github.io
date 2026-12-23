# How the site is built

Personal portfolio of Nehal Alaa. A single-page site built with [Vite](https://vite.dev) and
plain JavaScript modules (no framework), deployed to GitHub Pages. Motion uses
[GSAP](https://gsap.com) (ScrollTrigger, SplitText) and [Lenis](https://lenis.darkroom.engineering)
for smooth scrolling.

## Design direction

"Light out of the dark", after [Igloo Inc](https://igloo.inc) and [OHZI](https://ohzi.io):

- **Black page, monochrome light.** All colour comes from white light: particles, glow,
  opacity steps. No brand colours, no gradients.
- **Few words, set large.** One idea per screen. Statements in Geist; one accent word per
  statement in Instrument Serif italic (write it as `*word*` in `src/data/site.js`).
- **HUD labels.** Small uppercase Geist Mono for labels, indexes and status.
- **Light tells the story.** One particle field lives behind the whole page and changes
  form as you scroll: the name (hero) → the portrait (About) → drifting dust (the rest).
- **Motion with a reason.** Text reveals once on scroll; nothing loops except the light.

All tokens (colours, fonts, type scale, spacing, easing, buttons, labels) are in
`src/app/tokens.css`. New sections should use them, not new values.

## Project layout

```
index.html               Entry HTML (meta tags)
src/
  main.js                Lists the sections and their order — add/remove sections here
  app/
    App.js               Page shell: navbar, mobile menu, section index, keyboard nav,
                         lazy start/stop of each section's animation when on/off screen
    tokens.css           Design tokens + shared primitives (.label, .btn, .serif-accent)
    global.css           Shell styles + shared rules (page, nav, section sizing)
    scroll.js            Lenis smooth scroll wired to GSAP; exports gsap/ScrollTrigger/SplitText
    stage.js             The page-wide particle field and which form it takes where
  data/                  ← ALL editable content lives here
    site.js              Name, hero line, About statement/bio/numbers, photo, links, chatbot
    projects.js          Selected work: one entry per case study (problem, built, results, stack, links)
    journey.js           Experience + education timeline (most recent first; type work/study/research)
    awards.js            Every award and stage: the list under the cabinet, and the one-pager
    skills.js            Toolkit (the Skill Lake): tools by purpose, each with the projects it was used in
    automate.js          Automation studio: heading, intro, example tasks, Halo's "thinking" lines
  sections/<name>/       One folder per section: <Name>.js (markup + behaviour) + <name>.css
    home/  about/  studio/  projects/  cabinet/  journey/  skills/  chatbot/
  features/
    halo/                Halo: the avatar, the corner companion, moments, stickers, the one-pager
    interview/           The mock interview (inside the AI Recruitment Automation case study)
    automate/            The automation studio's chalkboard: Halo sketches a workflow (v1 tangle →
                         v2 critique → v3), lights it, walks through it, runs a sample, lets you
                         break it, writes the hours saved, exports n8n JSON. Loaded on first view.
                         strings.js holds its English + Egyptian Arabic lines; Arabic designs
                         are drawn right to left.
  shared/
    particles.js         Particle engine (shapes: text, image, ambient dust; morphing)
lab/                     Dev-only test pages (not built): lab/automate.html?api=<backend> runs the
                         chalkboard against any backend deployment
docs/                    Design notes (automation-designer-plan.md)
public/                  Copied as-is into the build
  images/profile/        Portrait cutout (transparent WebP, 600w + 1100w)
  images/projects/       Case-study images (WebP ≤800px wide, or SVG); also the hover preview
  cabinet/               The cabinet's baked models, photos and clips, one models folder per shelf
  videos/                Project videos (H.264 MP4)
  CNAME                  Custom domain for GitHub Pages
.github/workflows/deploy.yml   Builds and deploys on every push to main
```

### Section contract

Every section module exports `mount(container)`. It renders into `container` and may
return `{ activate, deactivate, destroy }`. `App.js` calls `activate()` when the section
scrolls into view and `deactivate()` when it leaves, so animations only run while visible.
To add a section: create `src/sections/<name>/`, then add it to the list in `src/main.js`.

## Updating content

- **Text / links / cards:** edit the files in `src/data/`. No other file needs to change.
- **New image:** convert to WebP and resize before adding (keeps the site fast), e.g.
  ```bash
  magick input.jpg -resize '800x>' -quality 78 public/images/projects/name.webp
  ```
- **New video:** encode to H.264 MP4 (plays on every browser; `.mov`/HEVC does not play in Chrome on many devices):
  ```bash
  ffmpeg -i input.mov -vf "scale='min(1280,iw)':-2" -c:v libx264 -crf 26 -preset slow \
    -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 96k public/videos/name.mp4
  ```

### The particle stage

`src/app/stage.js` puts one fixed canvas behind the page (`z-index: -1`; the page colour is
on `<html>` only, so nothing paints over it) and gives `ParticleField` an ordered list of
shapes. Scroll sets a progress value between them: 0 = name, 1 = portrait, 2 = dust.
Between two shapes, new particles are born on the old form and fly to the new one.

- To give a section its own form, add a slot element to it, add a shape to the list in
  `stage.js` (`textShape`, `imageShape` or `ambientShape`) and a ScrollTrigger for the
  transition.
- Particles live in document coordinates, so a form scrolls with its section.
- Extra layers (`field.addLayer`) draw alongside the shapes. `depthCloud` is the slowly
  turning 3D cloud behind the portrait: real 3D points, perspective-projected, tilted by
  the cursor, drawn in three depth tiers (near = bigger and brighter).
- The portrait photo must have a clean transparent background. The original export had
  a black fade baked into its bottom quarter, which showed as a box once light was
  behind it; re-export from a clean cutout if the photo changes.

### The cabinet

`src/sections/cabinet` is the section, `src/features/cabinet` the 3D (three.js, loaded only when it comes near).

- A tall page with the shelves pinned to the screen: scrolling moves down the cabinet, one shelf per screen.
- `content.js` holds the words, `cabinet.js` the camera, shelves and cards, `devices.js` and `devices2.js` what each device does.
- Light and shadow were computed once in Blender and arrive as small textures, so nothing casts light in the browser.
  Each shelf is its own download (about 1 MB), fetched when the visitor gets near it.
- The `agent:open-project` event picks a prototype up by its title (`PROTOTYPES` in `src/data/projects.js`).
- Halo shows visitors it's interactive (`src/features/halo/cabinetHints.js`): he flies to something at random, points, makes it
  move and says one word. He stops explaining what the visitor has already done by hand.
- YouTube loads only after a click. Without WebGL, the section shows the same stories as text.

### Project demos

A case study in Selected work can have a small interactive demo ("Try it").

- Each demo is one module, `src/demos/<id>.js` (plus an optional `<id>.css` with classes
  prefixed `<id>-`). It exports `mount(root, { reducedMotion })` and returns
  `{ destroy() }`. Shared controls and panels live in `src/demos/demos.css`.
- A project opts in with `demo: { id, title, note }` in `src/data/projects.js`.
- Demos are code-split: a demo's file loads only when its case study opens, and it is
  destroyed when the case study closes. Animation loops run only while on screen.
- All demos run in the browser on sample or simulated data and say so in their caption;
  none of them calls an API. Current set: workflow (AI Automation), particles,
  recruitment.

## Performance notes

- The name is a 2D port of the original Spline scene ("final particle worked"): an
  emitter on the text surface (2s lifetime, linear fade), Fbm noise, and an attractor
  force that follows the cursor and gathers particles into a glowing ball. The Spline
  settings are listed at the top of `src/shared/particles.js`; tweak the constants there.
- The portrait is an aura: particles are born only on the photo's silhouette and drift
  outward. The real photo sits in front of the particle layer (which is behind the
  page), so the light frames the face and never covers it. `imageShape` can also draw a
  whole picture in light (luminance-weighted) by lowering `rim`.
- It renders with WebGL (point sprites, additive blending, a cheap bloom pass) and falls
  back to canvas 2D. 12k particles cost ~2.6 ms/frame on desktop (physics ~0.8 ms, draw
  ~1.8 ms); `maxParticles` is lower on phones and on the 2D fallback.
- The field pauses when the tab is hidden; with `prefers-reduced-motion` it draws still
  frames, Lenis is off and text appears without animation.
- Touch handlers are passive and never call `preventDefault`, so scrolling on phones is
  never blocked by the particle effects.

## The agent (chat) and the mock interview

`src/sections/chatbot` is the chat panel:

- **Ask Halo:** streams answers from the backend's `/api/chat`.

The **mock interview** lives in the AI Recruitment Automation case study: `src/demos/hiring.js` gives that demo two tabs, "Score candidates" and
"Get interviewed" (`src/features/interview`, loaded on first use). The visitor uploads a CV
(PDF via pdf.js, DOCX via fflate, TXT, or paste, all read in the browser); emails, phone
numbers and links are stripped. The backend's `/api/interview` predicts three job profiles
with a weighted score, runs a five-question interview, and returns a
rubric report. Sample CVs in `samples.js` are fictional. Any `<a href="#interview">`, Halo's
menu and Halo's `start_mock_interview` tool open that tab.

The backend is a separate Vercel project (`portfolio-chatbot-backend`; see its README).
Its base URL is in `src/data/site.js`. To test against a preview deployment, put
`VITE_AGENT_API=https://<preview-url>` in `.env.development.local` (git-ignored; dev only).

### Halo, the agent

The chat in the Halo section (id `chatbot`) is **Halo**. Besides answering, it can open a project
(`agent:open-project` event, handled in `src/sections/projects/Projects.js`), show a fit
card for a role, prepare or send a message to Nehal (after the visitor confirms), start
the mock interview, and take a task to the automation studio (`design_automation` fires an
`agent:design` event that `src/sections/studio/Studio.js` turns into a design). Tool calls arrive in the stream (`9:` call, `a:` result) and are
rendered by `runTool()` in `src/sections/chatbot/Chatbot.js`. To add a tool: define it in
the backend's `api/_lib/agentTools.js`, then add a branch in `runTool()`.

Halo's face is `src/features/halo/HaloAvatar.js`: a creature of glowing white fur. The fur
(~1,300 tapered strands with spring physics, blended additively) is drawn with WebGL; the
eyes, mouth and sparkles sit on a 2D canvas on top. It has moods (idle, listening, thinking,
speaking, happy, error, surprised, curious, sleepy, dizzy, shy, angry) shown with brows,
lids, head tilt, mouth shapes and the fur itself, and it reports gestures: boop, double
boop, pet, hug (long press), stretch/release/snap (dragging the fur), spin, shake, stare.

It has two little stick arms. They are drawn on a canvas *under* the fur, so they grow out
of it at the sides; a hand that touches the face is drawn again on top so its fingers show.
Each mood has a pose in `handPose()`: it scratches its head when thinking, a finger on its
chin when curious, combs its fur when bored (after ~15 s with no pointer movement), yanks
its own fur out at the sides when angry, waves both hands when happy, rubs an eye when
sleepy, facepalms on errors. Hands can comb, pull or push the fur strands they touch.
`gesture('wave' | 'point', ms)` plays a short gesture on top of the mood.

Left alone for ~25 s, dust starts settling on its fur (`dusty` event at half). Blowing into
the microphone (`blow.js`, only after the visitor clicks "Blow", nothing is recorded or
sent), shaking the cursor over it, or petting it makes it sneeze the dust off (`sneeze`).

Seasons and moments live in `haloMoments.js`: a lantern in Ramadan and a gold party hat on
Eid (both from the browser's Hijri calendar), a party hat at New Year, a scarf in winter,
a flower in spring, sunglasses in summer, a leaf in autumn. Preview one with
`?halo=ramadan` (or eid, newyear, winter, spring, summer, autumn, none) in the URL.

`src/features/halo/HaloMind.js` is its personality: the speech/thought bubble next to it,
lines typed out while the mouth moves, thoughts while an answer loads, idle nudges that
alternate between "ask this" (with a button) and play challenges ("stretch my fur, gently!"),
and reactions to gestures, typing, tools and errors. Pull the fur too far and it gets angry.
To add a line or challenge, edit the lists in that file.

`src/features/halo/HaloCompanion.js` is Halo as a guide around the whole site: a small Halo in
the bottom-right corner on every section between the hero and the chat. It introduces each
section once, comments when a case study is opened, opens a menu when booped (tour, ask,
interview me, hide), and runs the 60-second guided tour: it scrolls, opens the best case
studies and narrates each stop. Scrolling by hand pauses the tour. Edit INTROS, ON_PROJECT
and TOUR in that file to change what it says.

It also reacts to where the visitor is (a nod over projects and the timeline, delight over
awards, a hello over the social links, yawns late at night), peeks out from behind the
hero name when it's hovered (drawn under the particle canvas so the letters cover it, with
an invisible hit area on top for clicks), and offers the recruiter fast lane after three case studies:
`onePager.js` builds Nehal on one printable page from `src/data`, optionally tailored to a
pasted job description (keyword matching, no API). `haloStickers.js` renders the sticker
pack (eight moods, captured from the live avatar with `snapshot()`).

Other Halo touches: the loading screen is pure CSS inside `index.html` (it only fades in if
loading takes more than ~0.35s); `public/404.html` is a static "lost Halo" page that GitHub
Pages serves for unknown URLs; and `src/features/interview/haloCard.js` draws the shareable
"Interviewed by Halo" card (1200×630 PNG) after a mock interview. The chat sets its state (`idle`, `listening`, `thinking`, `speaking`, `happy`,
`error`) and calls `pulse()` for each streamed chunk; it only animates while the section
is on screen.


## Deployment

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds the site and publishes
`dist/` to GitHub Pages. One-time setup: repo **Settings → Pages → Source → GitHub Actions**.
