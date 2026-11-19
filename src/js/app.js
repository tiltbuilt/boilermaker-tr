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

/* Only needed for the "CURTAINS PAGE TRANSITIONS" block near the bottom of this file. If you remove/comment out that block (e.g. to use native CSS view-transitions instead), remove this import too. */
import { curtains, wipe } from "motion-plus/curtains";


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
 * Works regardless of how page transitions are handled (Curtains, native CSS
 * view-transitions, or plain full page loads) - nothing below in the Curtains
 * block is required for this to function, so it's safe to leave in place.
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

/* PERF (LCP): isInViewport() and revealAlreadyVisibleElements() were moved up here from the CURTAINS PAGE
 * TRANSITIONS block below (code unchanged). initRevealAnimations() now uses them on every page load, so they
 * have to stay available even if the Curtains block is removed. */

// Returns whether at least `amount` (0-1) of an element's height is within the viewport
function isInViewport(el, amount = 0) {
  const rect = el.getBoundingClientRect();
  if (rect.height <= 0) return false;
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
  const visibleHeight = Math.min(rect.bottom, viewportHeight) - Math.max(rect.top, 0);
  return (visibleHeight / rect.height) >= amount;
}

// Snaps already-visible elements straight to their revealed state (no animation) right after a
// transition swap, so only content that is still off-screen plays the scroll-triggered fade-in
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

// Sets up the in-view reveal animations; re-run after every page transition since inView() only observes elements present at call time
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
 * loads if a resize actually makes it visible. Doesn't depend on the Curtains
 * block; initPageScripts() calls it again after each page transition.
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

// Start the download straight away when the page has a slider (also re-checked after Curtains transitions in initPageScripts)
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
 * CURTAINS PAGE TRANSITIONS (motion-plus)
 * ----------------------------------------------------------------------------
 * Handles AJAX-style navigation with a Curtains wipe effect. To use native CSS
 * view-transitions instead, delete/comment out this entire block along with
 * the `curtains`/`wipe` import at the top of the file - everything above this
 * block (Lenis, Alpine, reveal animations) will keep working unaffected.
 * ============================================================================ */
/* */
/* PERF (LCP): isInViewport() and revealAlreadyVisibleElements() used to live here. They moved up into the
 * PAGE REVEAL ANIMATIONS block because initRevealAnimations() now calls them on every page load. navigateTo()
 * below still calls revealAlreadyVisibleElements() as before. */

// 1. Analytics virtual tracker
function trackVirtualPageView(url) {
  const pagePath = new URL(url).pathname;
  const pageTitle = document.title;

  if (typeof gtag === "function") {
    gtag("event", "page_view", { page_title: pageTitle, page_location: window.location.href, page_path: pagePath });
  }
  if (window.dataLayer && Array.isArray(window.dataLayer)) {
    window.dataLayer.push({ event: "virtual_pageview", page_url: window.location.href, page_title: pageTitle });
  }
  if (typeof fbq === "function") {
    fbq("track", "PageView");
  }
}

// 2. Head tag parser - syncs title, SEOMatic-managed tags (meta, canonical/hreflang, JSON-LD) and stylesheets
function mergeHead(newDoc) {
  document.title = newDoc.title;

  const seoSelectors = [
    'meta[name="description"]',
    'meta[name="keywords"]',
    'meta[name="robots"]',
    'meta[property^="og:"]',
    'meta[name^="twitter:"]',
    'link[rel="canonical"]',
    'link[rel="alternate"][hreflang]',
    'script[type="application/ld+json"]',
  ].join(', ');

  document.querySelectorAll(seoSelectors).forEach(el => el.remove());
  newDoc.querySelectorAll(seoSelectors).forEach(el => {
    document.head.appendChild(el.cloneNode(true));
  });

  newDoc.querySelectorAll('link[rel="stylesheet"]').forEach(newLink => {
    const existingLink = document.querySelector(`link[href="${newLink.getAttribute('href')}"]`);
    if (!existingLink) {
      document.head.appendChild(newLink.cloneNode(true));
    }
  });

  // Copy any page-specific <style> tags in <head> that aren't already present
  newDoc.querySelectorAll('head style').forEach(newStyle => {
    const alreadyPresent = Array.from(document.querySelectorAll('head style'))
      .some(existingStyle => existingStyle.textContent === newStyle.textContent);
    if (!alreadyPresent) {
      document.head.appendChild(newStyle.cloneNode(true));
    }
  });

  // Copy any page-specific <script> tags in <head>; recreated (not cloned) so they actually execute
  newDoc.querySelectorAll('head script').forEach(newScript => {
    const src = newScript.getAttribute('src');
    const alreadyPresent = src
      ? document.querySelector(`head script[src="${src}"]`)
      : Array.from(document.querySelectorAll('head script:not([src])'))
          .some(existingScript => existingScript.textContent === newScript.textContent);
    if (alreadyPresent) return;

    const script = document.createElement('script');
    Array.from(newScript.attributes).forEach(attr => script.setAttribute(attr.name, attr.value));
    script.textContent = newScript.textContent;
    document.head.appendChild(script);
  });
}

/* FORMIE LOADER (page transitions)
 * Formie only outputs its JS on pages that render a form (form blocks or a form in the footer), which is what we
 * want on a normal page load. But its startup <script data-formie-startup> and its translations
 * (<script type="application/json" data-formie-translations>) are output at the end of <body>, outside #main and
 * #page-footer, so a Curtains transition from a page WITHOUT a form to one WITH a form never brought them over: the
 * form showed (its CSS is copied by mergeHead) but had no validation or AJAX submission, and Formie's CSRF refresh
 * for statically cached (Blitz) pages didn't run, so submissions could fail.
 * This copies them from the fetched page when it has a form:
 * - Translations: added if not already present (Formie reads any new ones when it needs them).
 * - Startup script: added once, recreated (not cloned) so it executes. On later transitions it's already loaded;
 *   Formie 4 watches the DOM itself and mounts forms added by a swap (and cleans up removed ones), so nothing else
 *   needs to be called.
 * Pages without a form never load it, same as a normal page load. */
function syncFormieAssets(newDoc) {
  if (!document.querySelector('[data-formie-form], [data-formie]')) return;

  newDoc.querySelectorAll('script[type="application/json"][data-formie-translations]').forEach(newTranslations => {
    const alreadyPresent = Array.from(document.querySelectorAll('script[data-formie-translations]'))
      .some(existing => existing.textContent === newTranslations.textContent);
    if (!alreadyPresent) {
      // JSON data scripts don't execute, so a clone is fine here
      document.body.appendChild(newTranslations.cloneNode(true));
    }
  });

  const newStartup = newDoc.querySelector('script[data-formie-startup][src]');
  if (!newStartup || document.querySelector(`script[data-formie-startup][src="${newStartup.getAttribute('src')}"]`)) return;

  const script = document.createElement('script');
  Array.from(newStartup.attributes).forEach(attr => script.setAttribute(attr.name, attr.value));
  document.body.appendChild(script);
}

// 2b. Sync all per-page <body> attributes (id, class, Alpine x-data/x-init, etc.) without touching
// body's children, so body-level nodes like the curtains overlay aren't destroyed mid-transition
function mergeBodyAttributes(newDoc) {
  const oldBody = document.body;
  const newBody = newDoc.body;

  Array.from(oldBody.attributes).forEach(attr => {
    if (!newBody.hasAttribute(attr.name)) {
      oldBody.removeAttribute(attr.name);
    }
  });

  Array.from(newBody.attributes).forEach(attr => {
    oldBody.setAttribute(attr.name, attr.value);
  });
}

// 3. Isolated Script Initialization (Runs AFTER curtain clears)
function initPageScripts() {
  // Re-run script tags injected inside the body
  document.querySelectorAll("body script").forEach((oldScript) => {
    const newScript = document.createElement("script");
    Array.from(oldScript.attributes).forEach(attr => newScript.setAttribute(attr.name, attr.value));
    newScript.appendChild(document.createTextNode(oldScript.innerHTML));
    oldScript.parentNode.replaceChild(newScript, oldScript);
  });

  // Re-arm the reveal-on-scroll animations for the newly injected markup
  initRevealAnimations();

  // PERF: Observe lazy videos in the newly injected markup (see the LAZY VIDEOS block above)
  initLazyVideos();

  // PERF (Tier 3): start loading Swiper if the newly injected page has a slider (see the SWIPER LOADER block)
  preloadSwiperIfNeeded();
}

// Initialize on initial cold page load
document.addEventListener("DOMContentLoaded", initPageScripts);

// 4. Corrected Async Routing Cycle
async function navigateTo(url, isBackNavigation = false) {
  try {
    // AWAIT ONLY THE DOM SWAP AND PACING TIMER
    await curtains(
      async () => {
        const [response] = await Promise.all([
          fetch(url),
          new Promise((resolve) => setTimeout(resolve, 350)) // Give animation processing buffer time
        ]);

        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        const html = await response.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(html, "text/html");
        
        mergeHead(doc);
        mergeBodyAttributes(doc);

        // Swap only the #main content, not the whole body, so body-level nodes
        // like the curtains overlay aren't destroyed mid-transition
        const newMain = doc.getElementById('main');
        const currentMain = document.getElementById('main');
        if (newMain && currentMain) {
          currentMain.replaceWith(newMain);
        } else {
          document.body.innerHTML = doc.body.innerHTML;
        }

        // TRANSITIONS: swap the footer too. It lives outside #main, so it used to stay as it was on the first page
        // (a page with showPageFooter off still showed it, and vice versa). #page-footer is a stable, always-present
        // container in genericPageLayout.twig, so this also handles pages with and without a footer.
        const newFooter = doc.getElementById('page-footer');
        const currentFooter = document.getElementById('page-footer');
        if (newFooter && currentFooter) {
          currentFooter.replaceWith(newFooter);
        }

        // FORMIE: bring Formie's script along if the new page has a form (see the FORMIE LOADER block above)
        syncFormieAssets(doc);

        if (!isBackNavigation) {
          window.history.pushState({}, "", url);
        }
        window.scrollTo(0, 0);

        // Content already in view once the curtain clears should appear instantly, not fade in
        revealAlreadyVisibleElements();

        trackVirtualPageView(url);
      },
      { transition: { duration: 0.4 }, effect: wipe({ direction: "left", angle: 12 }) }
    );

    // CRITICAL FIX: Trigger script hooks AFTER the curtains() promise resolves.
    // This allows the reveal timeline to run natively without blocking the stack thread.
    requestAnimationFrame(() => {
      initPageScripts();
    });

  } catch (error) {
    console.error("Transition failed, falling back to hard refresh:", error);
    window.location.href = url; 
  }
}

// 5. Unified Event Hook Listeners
document.addEventListener("click", async (e) => {
  const link = e.target.closest("a");
  if (!link || link.origin !== window.location.origin) return;
  if (link.target && link.target !== "_self") return;
  if (link.hasAttribute("download")) return;

  const currentUrlNoHash = window.location.href.split('#')[0];
  const targetUrlNoHash = link.href.split('#')[0];
  if (currentUrlNoHash === targetUrlNoHash) return;

  e.preventDefault();
  navigateTo(link.href, false);
});

window.addEventListener("popstate", () => {
  navigateTo(window.location.href, true);
});

/* ============================================================================
 * END CURTAINS PAGE TRANSITIONS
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

