import './global.css';

const NAV_ICONS = `
  <a href="https://github.com/nehal404/" target="_blank" rel="noopener" class="github-icon" title="GitHub">
    <svg width="28" height="28" viewBox="0 0 28 28" fill="currentColor"><path d="M12 2C6.477 2 2 6.484 2 12.021c0 4.418 2.865 8.167 6.839 9.489.5.092.682-.217.682-.483 0-.237-.009-.868-.014-1.703-2.782.605-3.369-1.342-3.369-1.342-.454-1.155-1.11-1.463-1.11-1.463-.908-.62.069-.608.069-.608 1.004.07 1.532 1.032 1.532 1.032.892 1.53 2.341 1.088 2.91.833.091-.647.35-1.088.636-1.339-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.254-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.025A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.295 2.748-1.025 2.748-1.025.546 1.378.202 2.396.1 2.65.64.7 1.028 1.595 1.028 2.688 0 3.847-2.337 4.695-4.566 4.944.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.579.688.481C19.137 20.184 22 16.437 22 12.021 22 6.484 17.523 2 12 2z"/></svg>
  </a>
  <a href="https://www.linkedin.com/in/nehalalaa/" target="_blank" rel="noopener" class="linkedin-icon" title="LinkedIn">
    <svg width="28" height="28" viewBox="0 0 28 28" fill="currentColor"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
  </a>
  <a href="mailto:nehalalaa030@gmail.com" class="gmail-icon" title="Gmail">
    <svg width="28" height="28" viewBox="0 0 28 28" fill="currentColor"><path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 2v.01L12 13 4 6.01V6h16zm0 12H4V8l8 5 8-5v10z"/></svg>
  </a>
`;

/**
 * App shell: renders the nav/loading-overlay/scroll-indicator chrome and mounts every
 * section module into <main>. Replaces the old iframe + postMessage plumbing in
 * legacy/js/script.js — there is now exactly one DOM and one set of listeners, which is
 * also what fixes the "hamburger.contains is null" crash that used to fire from inside
 * every child iframe.
 */
export class App {
  /**
   * @param {{id:string, label:string, module: {mount:(el:HTMLElement)=>any}}[]} sections
   */
  constructor(sections) {
    this.sectionDefs = sections;
    this.currentSection = sections[0].id;
    this.isMenuOpen = false;
    this.controllers = new Map(); // id -> { activate, deactivate }

    this._buildShell();
    this._mountSections();
    this._bindEvents();
    this._observeActivation();
    this._hideLoadingSoon();
  }

  _buildShell() {
    document.body.insertAdjacentHTML('afterbegin', `
      <div class="loading-overlay" id="loadingOverlay">
        <div class="loading-text">Loading Portfolio...</div>
      </div>
      <div class="nav-overlay" id="navOverlay"></div>
      <nav class="navbar" id="navbar">
        <div class="nav-content" id="navContent">
          <div class="hamburger" id="hamburger"><span></span><span></span><span></span></div>
          <ul class="nav-links" id="navLinks">
            ${this.sectionDefs
              .map(
                (s, i) =>
                  `<li><a href="#${s.id}" data-section="${s.id}" class="nav-link${i === 0 ? ' active' : ''}">${s.label}</a></li>`
              )
              .join('')}
          </ul>
          <div class="social-links">${NAV_ICONS}</div>
        </div>
      </nav>
      <div class="scroll-indicator" id="scrollIndicator">
        ${this.sectionDefs
          .map((s, i) => `<div class="scroll-dot${i === 0 ? ' active' : ''}" data-section="${s.id}"></div>`)
          .join('')}
      </div>
    `);

    this.loadingOverlay = document.getElementById('loadingOverlay');
    this.navOverlay = document.getElementById('navOverlay');
    this.navbar = document.getElementById('navbar');
    this.navContent = document.getElementById('navContent');
    this.hamburger = document.getElementById('hamburger');
    this.navLinksContainer = document.getElementById('navLinks');
    this.navLinks = document.querySelectorAll('.nav-link');
    this.scrollDots = document.querySelectorAll('.scroll-dot');

    this.main = document.querySelector('main#app') || document.createElement('main');
    this.main.id = 'app';
    if (!this.main.isConnected) document.body.appendChild(this.main);
  }

  _mountSections() {
    this.sectionDefs.forEach((def, i) => {
      const section = document.createElement('section');
      section.id = `${def.id}-section`;
      section.className = 'section';

      const container = document.createElement('div');
      container.className = `${def.id}-section-inner`;
      section.appendChild(container);
      this.main.appendChild(section);

      if (i < this.sectionDefs.length - 1) {
        this.main.appendChild(Object.assign(document.createElement('div'), { className: 'section-divider' }));
      }

      const controller = def.module.mount(container);
      if (controller) this.controllers.set(def.id, controller);
    });
  }

  _bindEvents() {
    this.hamburger.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleMobileMenu();
    });

    this.navOverlay.addEventListener('click', () => this.closeMobileMenu());

    document.addEventListener('click', (e) => {
      if (this.isMenuOpen && !this.navbar.contains(e.target)) {
        this.closeMobileMenu();
      }
    });

    this.navLinks.forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        this.scrollToSection(e.currentTarget.dataset.section);
        this.closeMobileMenu();
      });
    });

    this.scrollDots.forEach((dot) => {
      dot.addEventListener('click', () => {
        this.scrollToSection(dot.dataset.section);
        this.closeMobileMenu();
      });
    });

    let scrollTimeout;
    window.addEventListener('scroll', () => {
      this.updateNavbarOnScroll();
      if (this.isMenuOpen) this.closeMobileMenu();
      clearTimeout(scrollTimeout);
      scrollTimeout = setTimeout(() => this.updateActiveSection(), 100);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isMenuOpen) {
        this.closeMobileMenu();
        return;
      }
      if (this.isMenuOpen) return;

      const ids = this.sectionDefs.map((s) => s.id);
      switch (e.key) {
        case 'ArrowDown':
        case ' ':
          e.preventDefault();
          this.scrollToRelative(1);
          break;
        case 'ArrowUp':
          e.preventDefault();
          this.scrollToRelative(-1);
          break;
        default: {
          const n = Number(e.key);
          if (Number.isInteger(n) && n >= 1 && n <= ids.length) {
            this.scrollToSection(ids[n - 1]);
          }
        }
      }
    });

    let wheelTimeout;
    window.addEventListener(
      'wheel',
      (e) => {
        if (this.isMenuOpen || window.innerWidth <= 425) return;
        clearTimeout(wheelTimeout);
        wheelTimeout = setTimeout(() => {
          if (Math.abs(e.deltaY) > 50) this.scrollToRelative(e.deltaY > 0 ? 1 : -1);
        }, 150);
      },
      { passive: true }
    );

    window.addEventListener('resize', () => {
      if (window.innerWidth > 425 && this.isMenuOpen) this.closeMobileMenu();
    });
  }

  // Lazily activate/deactivate a section's heavy work (canvas animation loops) as it
  // scrolls in/out of view — the closest equivalent of the old loading="lazy" iframes,
  // without needing iframes to get it.
  _observeActivation() {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const id = entry.target.id.replace('-section', '');
          const controller = this.controllers.get(id);
          if (!controller) return;
          if (entry.isIntersecting) controller.activate?.();
          else controller.deactivate?.();
        });
      },
      { threshold: 0.1 }
    );

    this.sectionDefs.forEach((def) => {
      const el = document.getElementById(`${def.id}-section`);
      if (el) observer.observe(el);
    });
  }

  _hideLoadingSoon() {
    // No iframes to wait on anymore — everything mounts synchronously, so a short fixed
    // delay (matching the old "first frame ready" feel) is enough.
    requestAnimationFrame(() => {
      setTimeout(() => this.loadingOverlay.classList.add('hidden'), 250);
    });
  }

  toggleMobileMenu() {
    this.isMenuOpen = !this.isMenuOpen;
    this.hamburger.classList.toggle('active', this.isMenuOpen);
    this.navLinksContainer.classList.toggle('active', this.isMenuOpen);
    this.navOverlay.classList.toggle('active', this.isMenuOpen);
    this.navContent.classList.toggle('menu-open', this.isMenuOpen);
    document.body.style.overflow = this.isMenuOpen ? 'hidden' : '';
  }

  closeMobileMenu() {
    if (!this.isMenuOpen) return;
    this.isMenuOpen = false;
    this.hamburger.classList.remove('active');
    this.navLinksContainer.classList.remove('active');
    this.navOverlay.classList.remove('active');
    this.navContent.classList.remove('menu-open');
    document.body.style.overflow = '';
  }

  scrollToSection(sectionId) {
    const element = document.getElementById(`${sectionId}-section`);
    if (!element) return;
    element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    this.currentSection = sectionId;
    this.updateActiveStates();
  }

  scrollToRelative(delta) {
    const ids = this.sectionDefs.map((s) => s.id);
    const idx = ids.indexOf(this.currentSection);
    const next = idx + delta;
    if (next >= 0 && next < ids.length) this.scrollToSection(ids[next]);
  }

  updateActiveSection() {
    const scrollPosition = window.scrollY + window.innerHeight / 2;
    for (const def of this.sectionDefs) {
      const element = document.getElementById(`${def.id}-section`);
      if (!element) continue;
      const rect = element.getBoundingClientRect();
      const elementTop = rect.top + window.scrollY;
      const elementBottom = elementTop + rect.height;
      if (scrollPosition >= elementTop && scrollPosition <= elementBottom) {
        if (this.currentSection !== def.id) {
          this.currentSection = def.id;
          this.updateActiveStates();
        }
        break;
      }
    }
  }

  updateActiveStates() {
    this.navLinks.forEach((link) => {
      link.classList.toggle('active', link.dataset.section === this.currentSection);
    });
    this.scrollDots.forEach((dot) => {
      dot.classList.toggle('active', dot.dataset.section === this.currentSection);
    });
  }

  updateNavbarOnScroll() {
    this.navbar.classList.toggle('scrolled', window.scrollY > 50);
  }
}
