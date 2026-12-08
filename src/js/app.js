import Lenis from 'lenis';
import 'lenis/dist/lenis.css'

/* PERF (Tier 3): Swiper's JS is no longer bundled into app.js. It is loaded on demand by window.loadSwiper() (see
 * the SWIPER LOADER block below), so pages without a slider don't download, parse and execute it, and app.js gets
 * smaller for every page. The styles stay a static import: they're only ~20KB raw, and loading them late would make
 * slides stack vertically and then jump into place (layout shift) on pages that do have sliders. */
// import styles bundle
import 'swiper/css/bundle';

/* CSS */
import "../css/app.css";

/* JS */
import { animate, stagger, scroll, cubicBezier, inView, frame, time } from "motion";

/* PAGE TRANSITIONS: the Motion+ Curtains import was removed (see the PAGE TRANSITIONS note near the bottom). */


//import * as YTPlayer from 'yt-player';

/* SCRIPTS HERE */

/**
 * Alpine JS
 * Best to put it last so that all other potential JS is available
 * when components start getting initialized.
 */
import Alpine from 'alpinejs';
import collapse from '@alpinejs/collapse';
import focus from '@alpinejs/focus';
import persist from '@alpinejs/persist';


/* Lenis setup to smooth scrolling */
const lenis = new Lenis();

// Define a function to update Lenis on each frame
function update() {
  // Use motion's synced time.now() to call lenis.raf()
  lenis.raf(time.now());
}
// Subscribe the update function to motion's global frame loop
// The 'true' argument ensures it runs before other frame updates
frame.update(update, true);



/* ============================================================================
 * PAGE REVEAL ANIMATIONS
 * ----------------------------------------------------------------------------
 * Runs once per page load (page transitions are CSS view transitions between
 * normal page loads, see src/css/page-transitions.css), so it no longer needs
 * re-running after a JavaScript content swap.
 * ============================================================================ */

// Shared selectors for the section reveal animations
const revealElementSelectorList = [
  "p",
  "ul:not(.tab-list)",
  ".heading", ".btn", ".cta", ".content-image",
  ".accordion", ".icon-content", ".tab-set", ".slider-set",
  ".quote", ".content-video", ".icon-wrapper",
  ".page-header-main-photo", ".stat-ticker-group",
  ".animated", ".form-field-wrapper", ".form-btn-wrapper",
];
const revealSectionSelectorList = [".section-standard", ".section-side-media"];
const elementRevealSelectors = revealSectionSelectorList.flatMap(section => revealElementSelectorList.map(el => `.main ${section} ${el}`)).join(", ");
const backgroundRevealSelectors = ".background-wrapper, .side-media-media";

/* PERF (LCP): isInViewport() and revealAlreadyVisibleElements() originally lived in the (now removed) Curtains
 * page transitions block; initRevealAnimations() uses them on every page load. */

// Returns whether at least `amount` (0-1) of an element's height is within the viewport
function isInViewport(el, amount = 0) {
  const rect = el.getBoundingClientRect();
  if (rect.height <= 0) return false;
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
  const visibleHeight = Math.min(rect.bottom, viewportHeight) - Math.max(rect.top, 0);
  return (visibleHeight / rect.height) >= amount;
}

// Snaps already-visible elements straight to their revealed state (no animation) when the page loads,
// so only content that is still off-screen plays the scroll-triggered fade-in
function revealAlreadyVisibleElements() {
  document.querySelectorAll(backgroundRevealSelectors).forEach((el) => {
    if (isInViewport(el, 0.01)) {
      el.style.opacity = '1';
    }
  });

  document.querySelectorAll(elementRevealSelectors).forEach((el) => {
    if (isInViewport(el, 0.2)) {
      el.style.opacity = '1';
      el.style.transform = 'none';
    }
  });

  document.querySelectorAll(".repeater").forEach((repeater) => {
    if (!isInViewport(repeater, 0)) return;
    repeater.querySelectorAll('.repeater-card').forEach((card) => {
      card.style.opacity = '1';
      card.style.transform = 'none';
    });
  });
}

// Sets up the in-view reveal animations (once per page load)
function initRevealAnimations() {
  try {
    animate("body", { opacity: 1 });

    /* PERF (LCP): Pin anything already in the viewport to its visible state BEFORE adding `motion-loaded`.
     * Previously, adding `motion-loaded` (see reveal-starts.css) set opacity: 0 on all reveal targets, including
     * above-the-fold content such as the page header photo (.background-wrapper), its H1 and intro text, and the
     * first section's images. They then stayed hidden until this bundle had downloaded and run, inView() had fired
     * and the fade had played, which pushed Largest Contentful Paint back by all of that time (worst on throttled
     * mobile). The inline opacity/transform set here override the stylesheet, so in-view content never disappears.
     * Content below the fold still gets the scroll-triggered reveal as before. */
    revealAlreadyVisibleElements();

    document.body.classList.add('motion-loaded');

    inView(backgroundRevealSelectors, (element) => {
      animate(element, { opacity: 1 }, {
        duration: 0.8,
        ease: [0.3, 0.1, 0.1, 1],
      });
    }, { amount: 0.01, once: true });

    inView(elementRevealSelectors, (element) => {
      animate(element, { opacity: 1, y: 0 }, {
        duration: 0.55,
        ease: [0.3, 0.1, 0.1, 1],
        delay: 0.08,
      });
    }, { amount: 0.2, once: true });

    inView(".repeater", (repeater) => {
      const cards = Array.from(repeater.querySelectorAll('.repeater-card'));
      if (!cards.length) return;

      animate(cards, { opacity: 1, y: 0 }, {
        delay: stagger(0.15),
        duration: 0.5,
        ease: [0.3, 0.1, 0.1, 1],
      });
    }, { amount: 'some', once: true });

  } catch (error) {
    // Handle the error, perhaps by logging it or doing nothing
    console.error("Motion.dev failed to load:", error);
  }
}

initRevealAnimations();


/* ============================================================================
 * LAZY VIDEOS
 * ----------------------------------------------------------------------------
 * PERF (LCP/bandwidth): NEW BLOCK. Videos rendered with `data-lazy-video` and
 * `data-src` (instead of `src`) get their source only when they come near the
 * viewport. Why: an `autoplay` video starts downloading as soon as the page loads,
 * whatever `preload` says. That includes videos far down the page and background
 * videos whose breakpoint variant is display:none (one div per breakpoint), so
 * several large files could compete with the LCP image. The templates
 * (globalMacros.twig backgroundVideo, sectionSideMedia.twig) decide which videos
 * are lazy. Top-of-page videos keep a normal `src`. The Video Poster image shows
 * until the video has loaded.
 * display:none elements never intersect, so a hidden breakpoint variant only
 * loads if a resize actually makes it visible. Runs once per page load.
 * ============================================================================ */
let lazyVideoObserver = null;

// Swaps data-src into src and starts playback for autoplay videos
function loadLazyVideo(video) {
  if (!video.dataset.src) return;
  video.src = video.dataset.src;
  video.removeAttribute('data-src');
  video.removeAttribute('data-lazy-video');
  video.preload = 'auto';
  if (video.autoplay) {
    // play() returns a promise that rejects if autoplay is blocked; the poster just stays visible in that case
    const playPromise = video.play();
    if (playPromise) playPromise.catch(() => {});
  }
}

// Observes every lazy video currently in the DOM; safe to call more than once (observing the same element twice is a no-op)
function initLazyVideos() {
  const videos = document.querySelectorAll('video[data-lazy-video]');
  if (!videos.length) return;

  // Very old browsers without IntersectionObserver: just load everything (same as before this change)
  if (!('IntersectionObserver' in window)) {
    videos.forEach(loadLazyVideo);
    return;
  }

  if (!lazyVideoObserver) {
    lazyVideoObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        lazyVideoObserver.unobserve(entry.target);
        loadLazyVideo(entry.target);
      });
    }, { rootMargin: '200px 0px' }); // start loading a little before the video scrolls into view
  }

  videos.forEach((video) => lazyVideoObserver.observe(video));
}

initLazyVideos();
/* ============================================================================
 * END LAZY VIDEOS
 * ============================================================================ */


document.addEventListener('alpine:init', () => {
  
  Alpine.store('contentModal', {
    on: false,
    modalHtml: '',
    showLoading: false,   
  
    open(modalUrl, modalTitle) {      
      this.modalHtml='loading...'; 
      this.showLoading = true; 
      this.on = true;
            
      fetch(modalUrl, {
        method: 'GET',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
        },
      })
      .then(response => response.text())
      .then(text => {
        this.modalHtml = text
        this.showLoading = false;			   
      })
      
    },
    
    close() {
      this.on = false;
      this.modalHtml = '';
      this.showLoading = false;   
    }
  });
});


/* ============================================================================
 * SWIPER LOADER
 * ----------------------------------------------------------------------------
 * PERF (Tier 3): NEW BLOCK. Loads the Swiper bundle in its own chunk (Vite code-
 * splits the dynamic import) only when a page actually uses it. The slider
 * templates (sliderSet.twig, repeaters/largeSlider.twig, repeaters/
 * multiCardSlider.twig) call it from x-init:
 *   window.loadSwiper().then((Swiper) => { swiper = new Swiper(...) })
 * Defined BEFORE Alpine.start() because Alpine runs the sliders' x-init during
 * start. The import starts immediately on page load if a slider is in the markup, so it
 * usually finishes before Alpine reaches the slider. It is cached, so several
 * sliders share one download. window.Swiper is still set once loaded, for any
 * project code that expects the global, but such code must now wait for
 * loadSwiper() instead of assuming Swiper exists at startup.
 * ============================================================================ */
let swiperPromise = null;

window.loadSwiper = function loadSwiper() {
  if (!swiperPromise) {
    swiperPromise = import('swiper/bundle').then((module) => {
      window.Swiper = module.default;
      return module.default;
    });
  }
  return swiperPromise;
};

// Start the download straight away when the page has a slider
function preloadSwiperIfNeeded() {
  if (document.querySelector('.slider-set')) {
    window.loadSwiper();
  }
}
preloadSwiperIfNeeded();
/* ============================================================================
 * END SWIPER LOADER
 * ============================================================================ */

if (typeof window.Alpine === "undefined") {
  Alpine.plugin(collapse);
  Alpine.plugin(focus);
  Alpine.plugin(persist);
  window.Alpine = Alpine;
  // PERF (Tier 3): window.Swiper is no longer set here; window.loadSwiper() (below) sets it once Swiper has loaded
  Alpine.start();
}



/* ============================================================================
 * PAGE TRANSITIONS
 * ----------------------------------------------------------------------------
 * The Motion+ Curtains block that used to be here was removed. It intercepted
 * link clicks, fetched the next page with fetch(), swapped #main/#page-footer
 * and then re-created what a normal page load does: <head> SEO tags (SEOmatic
 * meta, canonical, JSON-LD), stylesheets and scripts, body attributes, analytics
 * page views (gtag/dataLayer/fbq), Formie's script, re-running body scripts and
 * re-initialising reveals/lazy videos/Swiper.
 * Page transitions are now CSS cross-document view transitions
 * (src/css/page-transitions.css): every link is a normal page load, so SEO tags,
 * analytics and plugin scripts just work, and nothing here is needed.
 * ============================================================================ */


/* Header height padding adjustment */
/* UNCOOMMENT IF NEEDED, USED TO SET PADDING OF MAIN ELEMENT TO HEIGHT OF HEADER WHEN HEADER IS POSITIONED FIXED. NEEDED TO ALLOW FOR NOTIFIC ATION BAR IN THOSE SCENARIOS */ 
/*
function adjustMainPadding() {
  const siteHeader = document.getElementById('site-header');
  const mainElement = document.getElementById('main');
  
  if (siteHeader && mainElement) {
    const headerHeight = siteHeader.offsetHeight;
    if (headerHeight > 0) {
      mainElement.style.setProperty('padding-top', (headerHeight - 2) + 'px', 'important');
    }
  }
}

// Make function globally available
window.adjustMainPadding = adjustMainPadding;

// Run on window resize
window.addEventListener('resize', adjustMainPadding);
*/

// Accept HMR as per: https://vitejs.dev/guide/api-hmr.html
if (import.meta.hot) {
  import.meta.hot.accept(() => {
	console.log("HMR")
  });
}

