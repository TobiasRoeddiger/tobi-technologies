(() => {
  'use strict';

  const {site: brand, measurementId} = document.currentScript.dataset;
  if (!brand || !/^G-[A-Z0-9]+$/.test(measurementId)) return;
  const canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) return;
  const page = new URL(canonical.href);
  // Only the canonical HTTPS origin can load Google. Preview clicks stay in this tab.
  const preview = page.protocol !== 'https:' || location.origin !== page.origin;
  const prefix = 'site' + measurementId.slice(2);
  const key = 'analytics-choice-v1:' + brand;
  const lifetime = 180 * 24 * 60 * 60 * 1000;
  let initialized = false;
  let expiryTimer;

  const panel = document.createElement('aside');
  panel.className = 'analytics-choice';
  panel.id = 'analytics-choice';
  panel.setAttribute('aria-label', 'Cookie settings');
  panel.setAttribute('aria-describedby', 'analytics-summary');
  panel.hidden = true;
  panel.innerHTML = `
    <p id="analytics-summary">We use optional cookies to understand how people use our website and make it better. Data may be processed abroad.</p>
    <div class="ac-actions">
      <button type="button" class="ac-more" aria-expanded="false" aria-controls="ac-details">Details</button>
      <button type="button" data-choice="no">Decline</button>
      <button type="button" data-choice="yes">Accept</button>
      <button type="button" class="ac-close" aria-label="Close cookie settings" hidden>
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="m4 4 12 12M4 16 16 4"/></svg>
      </button>
    </div>
    <div id="ac-details" hidden>
      ${preview ? '<p><strong>Local preview.</strong> No analytics cookies are set and nothing is sent to Google.</p>' : ''}
      <p>With your consent, TOBI Technologies UG (haftungsbeschränkt) uses Google Analytics to understand how visitors find this site, which pages they visit and which links they click. This helps us improve the site.</p>
      <p>Google Ireland Limited receives cookie identifiers, browser and device information, referral sources and usage data. Google may process this data in the US. We use analytics cookies for up to 180 days and keep advertising features off.</p>
      <p><a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">How Google uses data</a> · <a href="mailto:info@tobi-technologies.com">Contact us</a></p>
      <p>We remember your choice in this browser for 180 days. You can withdraw consent at any time using the cookie icon at the bottom left. This does not affect processing that took place before withdrawal.</p>
    </div>`;
  panel.dataset.site = brand;
  const settings = document.createElement('button');
  settings.type = 'button';
  settings.hidden = true;
  settings.setAttribute('data-cookie-settings', '');
  settings.setAttribute('aria-label', 'Cookie settings');
  settings.title = 'Cookie settings';
  settings.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M21.5 12.5A9.5 9.5 0 1 1 11.5 2.5a5 5 0 0 0 5 5 5 5 0 0 0 5 5Z"/>
      <path d="M8.2 9h.1M7.8 15h.1M13 16.5h.1M12 12h.1" stroke-width="2.5"/>
    </svg>`;
  document.body.append(settings, panel);
  const close = panel.querySelector('.ac-close');
  const more = panel.querySelector('.ac-more');
  const details = panel.querySelector('#ac-details');
  const no = panel.querySelector('[data-choice="no"]');
  const yes = panel.querySelector('[data-choice="yes"]');
  settings.setAttribute('aria-controls', panel.id);

  function readChoice() {
    try {
      const item = JSON.parse(localStorage.getItem(key));
      if (item && ['yes', 'no'].includes(item.choice) && item.expires > Date.now()) return item;
    } catch { /* No persistent storage available. */ }
    return null;
  }

  let state = null;
  let restoreFocus = false;

  function expand(value) {
    details.hidden = !value;
    more.setAttribute('aria-expanded', String(value));
    more.textContent = value ? 'Less' : 'Details';
  }

  function show(open, reopened = false) {
    expand(false);
    panel.hidden = !open;
    settings.hidden = open || !allowed();
    settings.setAttribute('aria-expanded', String(open));
    if (open) {
      restoreFocus = reopened;
      panel.scrollTop = 0;
      close.hidden = !reopened;
      no.textContent = allowed() ? 'Turn off' : 'Decline';
      yes.textContent = allowed() ? 'Keep on' : 'Accept';
      if (reopened) more.focus({ preventScroll: true });
    } else if (restoreFocus) {
      if (!settings.hidden) settings.focus({ preventScroll: true });
      restoreFocus = false;
    }
  }

  const allowed = () => state?.choice === 'yes' && state.expires > Date.now();
  function gtag() {
    window.dataLayer.push(arguments);
  }

  function enableTag() {
    window.dataLayer = window.dataLayer || [];
    window['ga-disable-' + measurementId] = false;
    if (!initialized) {
      gtag('consent', 'default', {
        analytics_storage: 'denied', ad_storage: 'denied',
        ad_user_data: 'denied', ad_personalization: 'denied'
      });
    }
    gtag('consent', 'update', {analytics_storage: 'granted'});
    if (initialized) return;
    initialized = true;
    let referrer = '';
    try { referrer = new URL(document.referrer).origin; } catch { /* Direct visit. */ }
    // New containers can fire on initialization, before the per-ID config runs.
    gtag('set', {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: page.href,
      page_referrer: referrer,
      cookie_domain: 'none',
      cookie_prefix: prefix,
      cookie_expires: Math.max(1, Math.floor((state.expires - Date.now()) / 1000)),
      cookie_update: false,
      cookie_flags: 'SameSite=Lax;Secure'
    });
    gtag('js', new Date());
    gtag('config', measurementId);
    const tag = document.createElement('script');
    tag.async = true;
    tag.referrerPolicy = 'no-referrer';
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
    document.head.append(tag);
  }

  function disableTag() {
    if (preview || !initialized) return;
    window['ga-disable-' + measurementId] = true;
    gtag('consent', 'update', {analytics_storage: 'denied'});
    for (const pair of document.cookie.split(';')) {
      const name = pair.split('=')[0].trim();
      if (name.startsWith(prefix + '_')) {
        document.cookie = name + '=; Max-Age=0; Path=/; Secure; SameSite=Lax';
      }
    }
  }

  function record(name, params = {}) {
    if (!allowed()) return;
    if (preview) {
      window.dispatchEvent(new CustomEvent('analytics-preview', {detail: {name, params}}));
      return;
    }
    if (!initialized || window['ga-disable-' + measurementId]) enableTag();
    gtag('event', name, {send_to: measurementId, ...params});
  }

  function pageView() {
    // GA4 sends the initial page_view itself. Only simulate it locally or
    // send it on a return from the browser's back/forward cache.
    if (!preview && !initialized) {
      enableTag();
      return;
    }
    record('page_view', {page: location.pathname.endsWith('/media.html') ? 'Media' : brand});
  }

  function applyChoice(choice, newVisit = false) {
    const wasAllowed = allowed();
    state = choice;
    show(!state);
    clearTimeout(expiryTimer);
    if (!allowed()) disableTag();
    else if (!wasAllowed || newVisit) pageView();
    if (state) {
      // Timers are limited to roughly 24 days. Also check long-running tabs.
      const remaining = state.expires - Date.now();
      expiryTimer = setTimeout(() => {
        if (state.expires <= Date.now()) applyChoice(readChoice());
        else applyChoice(state);
      }, Math.min(remaining, 2147483647));
    }
  }

  function save(choice) {
    const item = {choice, expires: Date.now() + lifetime};
    try {
      localStorage.setItem(key, JSON.stringify(item));
    } catch {
      try { localStorage.removeItem(key); } catch { /* Keep this choice in memory. */ }
    }
    applyChoice(item);
  }

  settings.addEventListener('click', () => show(true, true));
  more.addEventListener('click', () => expand(details.hidden));
  no.addEventListener('click', () => save('no'));
  yes.addEventListener('click', () => save('yes'));
  function dismiss() {
    if (state) show(false);
    else save('no');
  }
  close.addEventListener('click', dismiss);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden && !document.querySelector('dialog[open]')) dismiss();
  });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) applyChoice(readChoice());
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) applyChoice(readChoice(), true);
  });
  applyChoice(readChoice(), true);

  // Only fixed action labels. Never forward a raw URL, link text, form data or identifiers.
  const destinations = {
    'ring.openwearables.com': 'OpenRing',
    'open-earable.teco.edu': 'OpenEarable',
    'app.openwearables.com': 'Web app',
    'apps.apple.com': 'App Store',
    'play.google.com': 'Google Play',
    'github.com': 'GitHub',
    'discord.gg': 'Discord',
    'scholar.google.com': 'Google Scholar'
  };
  document.addEventListener('click', event => {
    if (!allowed()) return;
    const link = event.target.closest('a[href]');
    if (!link) return;
    if (link.matches('[data-call]')) return record('project_inquiry_click');
    if (link.protocol === 'mailto:') return record('contact_click');
    if (link.getAttribute('href') === '#pre-order') return record('preorder_click');
    if (link.matches('.offer-order, .offer-quote')) {
      const selected = document.querySelector('[name="package"]:checked');
      record(link.matches('.offer-order') ? 'checkout_click' : 'quote_click',
        {package: selected?.value === 'single' ? 'Single ring' : 'Developer Starter Kit'});
      return;
    }
    if (link.hostname === 'shop.openwearables.com') {
      if (link.pathname.includes('/openring-')) return record('preorder_click', {product: 'OpenRing'});
      if (link.pathname.includes('/openearable-')) return record('shop_click', {product: 'OpenEarable'});
      return record('shop_click');
    }
    if (link.origin === location.origin && link.hasAttribute('download')) {
      if (link.pathname.endsWith('.pdf')) record('file_download', {file: 'OpenRing datasheet', format: 'PDF'});
      if (link.pathname.endsWith('.step')) record('file_download', {file: 'Sizing kit', format: 'STEP'});
      return;
    }
    const destination = destinations[link.hostname];
    if (destination) record('outbound_click', {destination});
  }, true);
})();
