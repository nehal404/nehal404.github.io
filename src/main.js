import { App } from './app/App.js';
import { createStage } from './app/stage.js';
import * as Home from './sections/home/Home.js';
import * as About from './sections/about/About.js';
import * as Studio from './sections/studio/Studio.js';
import * as Projects from './sections/projects/Projects.js';
import * as Cabinet from './sections/cabinet/Cabinet.js';
import * as Journey from './sections/journey/Journey.js';
import * as Skills from './sections/skills/Skills.js';
import * as Chatbot from './sections/chatbot/Chatbot.js';
import { createHaloCompanion } from './features/halo/HaloCompanion.js';
import { initVisits } from './shared/visits.js';

const SECTIONS = [
  { id: 'home', label: 'Home', module: Home },
  { id: 'about', label: 'About', module: About },
  { id: 'studio', label: 'Studio', module: Studio },
  { id: 'projects', label: 'Projects', module: Projects },
  { id: 'cabinet', label: 'Cabinet', module: Cabinet },
  { id: 'journey', label: 'Journey', module: Journey },
  { id: 'skills', label: 'Skills', module: Skills },
  { id: 'chatbot', label: 'Halo', module: Chatbot },
];

document.addEventListener('DOMContentLoaded', () => {
  window.portfolioApp = new App(SECTIONS);
  window.particleStage = createStage();
  window.haloGuide = createHaloCompanion(window.portfolioApp);
  initVisits(window.portfolioApp);

  // The Halo loading screen (index.html) leaves once the fonts, and so the name, are ready.
  const loader = document.getElementById('halo-loader');
  (document.fonts?.ready || Promise.resolve()).then(() => {
    loader?.classList.add('is-done');
    setTimeout(() => loader?.remove(), 700);
  });
});
