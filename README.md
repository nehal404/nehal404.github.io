# nehalalaa.com

The source of my portfolio: a site you play with instead of only reading.

**[Open it on a desktop →](https://nehalalaa.com)**

[![The home page: a name made of particles, and Halo in the corner](docs/images/home.webp)](https://nehalalaa.com)

## What's inside

| | What it does | Where to look |
|---|---|---|
| **Halo** | A furry little agent who guides visitors, answers questions and can act on the page | [`src/features/halo`](src/features/halo) |
| **Automation studio** | Describe a task you do by hand; Halo sketches the workflow on a chalkboard, runs a sample, lets you break it, and exports it for n8n | [`src/features/automate`](src/features/automate) |
| **Mock interview** | Upload a CV, get interviewed, receive a rubric report | [`src/features/interview`](src/features/interview) |
| **Particle engine** | 12,000 WebGL particles that turn from a name into a portrait | [`src/shared/particles.js`](src/shared/particles.js) |
| **The cabinet** | Prototypes in 3D on shelves: pick one up and it runs. Baked in Blender, drawn with three.js | [`src/features/cabinet`](src/features/cabinet) |
| **Project demos** | A small interactive demo for each case study | [`src/demos`](src/demos) |

It is plain JavaScript modules with [Vite](https://vite.dev), [GSAP](https://gsap.com) and
[Lenis](https://lenis.darkroom.engineering). No framework. The API lives in
[portfolio-chatbot-backend](https://github.com/nehal404/portfolio-chatbot-backend).

## Run it

You need Node 20 or newer.

```bash
git clone https://github.com/nehal404/nehal404.github.io.git
cd nehal404.github.io
npm install
npm run dev        # http://localhost:5173
```

The site runs on its own. The chat, the interview and live designs need an API: deploy
[the backend](https://github.com/nehal404/portfolio-chatbot-backend), copy `.env.example` to
`.env.development.local`, and put your address in it.

## Make it yours

1. Replace everything in [`src/data`](src/data). All the words, projects and links live there.
2. Replace the pictures, videos and 3D models in [`public`](public), and delete `public/CNAME`.
3. In `src/data/site.js`, change `LIVE` to your domain and the address next to it to your own API.
4. Push to `main`. [The workflow](.github/workflows/deploy.yml) publishes to GitHub Pages
   (Settings → Pages → Source → GitHub Actions).

## Learn from it

- **[Lessons learned](docs/LESSONS.md):** the problems I ran into, and what fixed them. Start here.
- **[How the site is built](docs/ARCHITECTURE.md):** the structure, the particle stage, Halo, performance.
- **[The automation designer's plan](docs/automation-designer-plan.md):** research and design notes from before I built it.

Found a bug, or used something here? [Open an issue](https://github.com/nehal404/nehal404.github.io/issues). I'd love to see it.

## Licence

The **code** is under the [MIT licence](LICENSE): use it, change it, learn from it, and keep the copyright notice.

These are **not** covered, so please don't reuse them:

- my name, photos, videos, awards and certificates (`public/images`, `public/cabinet`)
- my story, CV and project texts (`src/data`, `src/features/cabinet/content.js`)
- Halo's name and look. Learn from the code, then make a creature of your own.
- the candidate-scoring demo (`src/demos/recruitment.js`)

Fonts and libraries keep their own licences.

Made by [Nehal Alaa](https://nehalalaa.com).
