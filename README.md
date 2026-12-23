# nehalalaa.com

The source of my portfolio: a site you play with instead of only reading.

**[Open it on a desktop →](https://nehalalaa.com)**

[![The home page: a name made of particles, and Halo in the corner](docs/images/home.webp)](https://nehalalaa.com)

## What's inside

| | What it does | Where to look |
|---|---|---|
| **Halo** | A furry little agent who shows visitors around, answers questions and can act on the page | [`src/features/halo`](src/features/halo) |
| **Automation studio** | Describe a task you do by hand, and Halo draws its automation on a chalkboard. Run it, break it, or export it to n8n | [`src/features/automate`](src/features/automate) |
| **The cabinet** | My prototypes in 3D. Pick one up and it runs | [`src/features/cabinet`](src/features/cabinet) |
| **Mock interview** | Upload a CV, get interviewed, get a report | [`src/features/interview`](src/features/interview) |
| **Particle engine** | 12,000 particles that turn from my name into my portrait | [`src/shared/particles.js`](src/shared/particles.js) |

[![The cabinet: one shelf of prototypes, with Halo pointing at one](docs/images/cabinet.webp)](https://nehalalaa.com)

Built with plain JavaScript, [Vite](https://vite.dev), [GSAP](https://gsap.com),
[Lenis](https://lenis.darkroom.engineering) and [three.js](https://threejs.org). No framework. The API lives in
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

- **[What I learned](docs/LESSONS.md):** a two-minute read about the things that really cost me time. Start here.
- **[How the site is built](docs/ARCHITECTURE.md):** the structure, the particles, the cabinet, Halo, performance.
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
