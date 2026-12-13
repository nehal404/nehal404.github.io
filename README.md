# nehalalaa.com

Personal portfolio of Nehal Alaa. A single-page site built with [Vite](https://vite.dev) and
plain JavaScript modules (no framework), deployed to GitHub Pages.

## Run it locally

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # production build into dist/
npm run preview   # serve dist/ locally
```

Requires Node 20+.

## Project layout

```
index.html               Entry HTML (meta tags, hero image preload)
src/
  main.js                Lists the sections and their order — add/remove sections here
  app/
    App.js               Page shell: navbar, mobile menu, section dots, keyboard nav,
                         lazy start/stop of each section's animation when on/off screen
    global.css           Shell styles + shared rules (section sizing, scroll snapping)
  data/                  ← ALL editable content lives here
    site.js              Name, bio, photo, social links, chatbot URL + sample questions
    projects.js          Project cards
    awards.js            Award cards
    skills.js            Skill Lake bubbles
  sections/<name>/       One folder per section: <Name>.js (markup + behaviour) + <name>.css
    about/  projects/  skills/  awards/  chatbot/
  shared/
    particles.js         Particle-name engine used by the hero
    carouselTap.js       Tap-to-pause behaviour for the auto-scrolling carousels
public/                  Copied as-is into the build
  images/profile/        Hero photo (WebP, 600w + 1100w)
  images/projects/       Project card images (WebP, ≤800px wide)
  images/awards/         Award card images (WebP, ≤480px wide)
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

## Performance notes

- The hero name is a 2D port of the original Spline scene ("final particle worked"):
  an emitter on the text surface (2s lifetime, linear fade), Fbm noise, and an attractor
  force that follows the cursor and gathers particles into a glowing ball. The Spline
  settings are listed at the top of `src/shared/particles.js`; tweak the constants there.
- It renders with WebGL (point sprites, additive blending, a cheap bloom pass) and falls
  back to canvas 2D. 12k particles cost ~2.6 ms/frame on desktop (physics ~0.8 ms, draw
  ~1.8 ms); `maxParticles` is lower on phones and on the 2D fallback.
- Animations stop when their section is off screen and respect `prefers-reduced-motion`.
- Touch handlers are passive and never call `preventDefault`, so scrolling on phones is
  never blocked by the particle effects.

## Chatbot backend

The chatbot calls a separate Vercel project (`portfolio-chatbot-backend`) that streams
answers from Groq. Its URL is in `src/data/site.js`.

## Deployment

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds the site and publishes
`dist/` to GitHub Pages. One-time setup: repo **Settings → Pages → Source → GitHub Actions**.
