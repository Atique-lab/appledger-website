import { trackEvent } from './analytics.js';
import { initHeroScene } from './scene3d.js';

function initIstClock() {
  const el = document.getElementById('ist-clock');
  if (!el) return;

  function render() {
    try {
      const formatted = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date());
      el.textContent = `${formatted} IST`;
    } catch {
      el.textContent = 'IST';
    }
  }

  render();
  window.setInterval(render, 15000);
}

function initMonolithParallax() {
  const frame = document.getElementById('hero-monolith');
  if (!frame) return;

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  if (prefersReduced || !finePointer) return;

  let tx = 0;
  let ty = 0;
  let cx = 0;
  let cy = 0;
  let mx = 50;
  let my = 28;
  let active = false;
  let rafId = 0;

  function tick() {
    cx += (tx - cx) * 0.08;
    cy += (ty - cy) * 0.08;
    frame.style.transform = `perspective(1100px) rotateY(${cx.toFixed(3)}deg) rotateX(${(-cy).toFixed(3)}deg)`;
    frame.style.setProperty('--mx', `${mx.toFixed(1)}%`);
    frame.style.setProperty('--my', `${my.toFixed(1)}%`);

    if (active || Math.abs(tx - cx) > 0.01 || Math.abs(ty - cy) > 0.01) {
      rafId = window.requestAnimationFrame(tick);
    } else {
      rafId = 0;
    }
  }

  window.addEventListener(
    'pointermove',
    (e) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      const nx = (e.clientX / w - 0.5) * 2;
      const ny = (e.clientY / h - 0.5) * 2;
      tx = nx * 4.2;
      ty = ny * 3.4;
      mx = Math.max(10, Math.min(90, (e.clientX / w) * 100));
      my = Math.max(8, Math.min(92, (e.clientY / h) * 100));
      active = true;
      if (!rafId) rafId = window.requestAnimationFrame(tick);
    },
    { passive: true }
  );

  window.addEventListener(
    'pointerleave',
    () => {
      tx = 0;
      ty = 0;
      active = false;
    },
    { passive: true }
  );
}

function initMobileDrawer() {
  const toggleBtn = document.getElementById('nav-toggle');
  const drawer = document.getElementById('mobile-drawer');
  if (!toggleBtn || !drawer) return;

  function setDrawerOpen(open) {
    toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      drawer.hidden = false;
      requestAnimationFrame(() => drawer.classList.add('is-open'));
    } else {
      drawer.classList.remove('is-open');
      drawer.hidden = true;
    }
  }

  toggleBtn.addEventListener('click', () => {
    setDrawerOpen(toggleBtn.getAttribute('aria-expanded') !== 'true');
  });

  drawer.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => setDrawerOpen(false));
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && toggleBtn.getAttribute('aria-expanded') === 'true') {
      setDrawerOpen(false);
      toggleBtn.focus();
    }
  });

  window.addEventListener(
    'resize',
    () => {
      if (window.innerWidth >= 768 && !drawer.hidden) {
        setDrawerOpen(false);
      }
    },
    { passive: true }
  );
}

function initCapabilitiesIndex() {
  const items = Array.from(document.querySelectorAll('.cap-item'));
  if (!items.length) return;

  function activate(targetItem) {
    const key = targetItem.getAttribute('data-cap') || 'unknown';
    items.forEach((item) => {
      const open = item === targetItem;
      const btn = item.querySelector('.cap-trigger');
      const panel = item.querySelector('.cap-panel');
      item.classList.toggle('is-open', open);
      if (btn) {
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.setAttribute('aria-selected', open ? 'true' : 'false');
      }
      if (panel) {
        panel.hidden = !open;
      }
    });
    trackEvent('capability_selected_index', { key });
  }

  items.forEach((item) => {
    const btn = item.querySelector('.cap-trigger');
    if (!btn) return;
    btn.addEventListener('click', () => activate(item));
  });
}

function formatDuration(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '';
  const total = Math.round(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function initReelsPlayer() {
  const cards = Array.from(document.querySelectorAll('[data-reel-card]'));
  const allVideos = cards.map((c) => c.querySelector('.reel-video')).filter(Boolean);
  if (!cards.length) return;

  const lightbox = document.getElementById('reel-lightbox');
  const lightboxTitle = document.getElementById('lightbox-title');
  const lightboxSlot = document.getElementById('lightbox-slot');
  let expandedState = null;

  function pauseOthers(activeVideo) {
    allVideos.forEach((vid) => {
      if (vid !== activeVideo && !vid.paused) {
        vid.pause();
      }
    });
  }

  function syncCardState(card, video) {
    const playing = !video.paused && !video.ended;
    const toggleBtn = card.querySelector('[data-reel-toggle]');
    const muteBtn = card.querySelector('[data-reel-mute]');
    const featLabel = card.querySelector('[data-feature-play-label]');
    card.classList.toggle('is-playing', playing);
    card.classList.toggle('is-unmuted', !video.muted);
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    }
    if (featLabel) {
      featLabel.textContent = playing ? 'Pause video' : 'Play video';
    }
    if (muteBtn) {
      muteBtn.hidden = !playing;
      muteBtn.setAttribute('aria-label', video.muted ? 'Unmute video' : 'Mute video');
    }
  }

  function closeLightbox() {
    if (!expandedState || !lightbox) return;
    const { video, parent, nextSibling, opener } = expandedState;
    video.controls = false;
    video.pause();
    parent.insertBefore(video, nextSibling);
    lightbox.classList.remove('is-landscape');
    lightbox.hidden = true;
    expandedState = null;
    if (opener && typeof opener.focus === 'function') {
      opener.focus();
    }
  }

  if (lightbox) {
    lightbox.querySelectorAll('[data-lightbox-close]').forEach((el) => {
      el.addEventListener('click', closeLightbox);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !lightbox.hidden) {
        closeLightbox();
      }
    });
  }

  cards.forEach((card, idx) => {
    const video = card.querySelector('.reel-video');
    const frame = card.querySelector('.reel-frame');
    const toggleBtn = card.querySelector('[data-reel-toggle]');
    const muteBtn = card.querySelector('[data-reel-mute]');
    const expandBtn = card.querySelector('[data-reel-expand]');
    const durEl = card.querySelector('[data-reel-time]');
    const bar = card.querySelector('.reel-progress-bar');
    if (!video || !frame) return;

    function updateMeta() {
      if (durEl && Number.isFinite(video.duration) && video.duration > 0) {
        durEl.textContent = formatDuration(video.duration);
      }
    }

    video.addEventListener('loadedmetadata', updateMeta);
    if (video.readyState >= 1) updateMeta();

    video.addEventListener('play', () => {
      pauseOthers(video);
      syncCardState(card, video);
      trackEvent('reel_played_strip', { index: idx + 1 });
    });

    video.addEventListener('pause', () => {
      syncCardState(card, video);
    });

    video.addEventListener('timeupdate', () => {
      if (bar && Number.isFinite(video.duration) && video.duration > 0) {
        const ratio = Math.min(1, Math.max(0, video.currentTime / video.duration));
        bar.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }
    });

    async function togglePlayback() {
      if (video.paused) {
        pauseOthers(video);
        try {
          await video.play();
        } catch {
          video.muted = true;
          try {
            await video.play();
          } catch {
            // Browser blocked autoplay without interaction
          }
        }
      } else {
        video.pause();
      }
    }

    frame.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      togglePlayback();
    });

    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        if (video.paused) {
          video.muted = false;
        }
        togglePlayback();
      });
    }

    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        video.muted = !video.muted;
        syncCardState(card, video);
      });
    }

    const featPlayBtn = card.querySelector('[data-feature-play]');
    if (featPlayBtn) {
      featPlayBtn.addEventListener('click', () => {
        if (video.paused) {
          video.muted = false;
        }
        togglePlayback();
      });
    }

    if (expandBtn && lightbox && lightboxSlot) {
      expandBtn.addEventListener('click', async () => {
        if (expandedState) closeLightbox();
        pauseOthers(video);
        expandedState = {
          video,
          parent: video.parentNode,
          nextSibling: video.nextSibling,
          opener: expandBtn,
        };
        if (lightboxTitle) {
          lightboxTitle.textContent = video.getAttribute('data-reel-title') || `Reel 0${idx + 1}`;
        }
        const isLandscape = video.getAttribute('data-aspect') === 'landscape';
        lightbox.classList.toggle('is-landscape', isLandscape);
        video.controls = true;
        video.muted = false;
        lightboxSlot.appendChild(video);
        lightbox.hidden = false;
        try {
          await video.play();
        } catch {
          video.muted = true;
        }
        const closeBtn = document.getElementById('lightbox-close');
        if (closeBtn) closeBtn.focus();
        trackEvent('reel_expanded_lightbox', { index: idx + 1 });
      });
    }
  });
}

const TASTE_MODES = {
  editorial: {
    url: 'yourbrand.com / editorial',
    logo: 'YOUR BRAND',
    tag: 'Quiet Luxury · Custom Grid',
    title: 'Shaped around your audience, never a stock clone.',
    cta: 'Book a call →',
  },
  product: {
    url: 'yourbrand.com / launch',
    logo: 'NOVA LAB',
    tag: 'High-Contrast · Fast Launch',
    title: 'Sharp product pages wired to real APIs.',
    cta: 'Explore specs →',
  },
  corporate: {
    url: 'yourbrand.com / advisory',
    logo: 'MERIDIAN',
    tag: 'Clear Trust · Structured Flow',
    title: 'Calm B2B clarity that wins serious inquiries.',
    cta: 'Request scope →',
  },
};

const PIPE_STAGES = {
  ingest: {
    badge: 'STAGE 01 / 04',
    title: 'Structured Multi-Sheet Intake',
    desc: 'Standardizes daily inputs from regional branches into one normalized master tab before any calculation touches them.',
    head: ['UNIT_KEY', 'STATUS', 'OUTPUT'],
    rows: [
      ['CTR-014', 'MAPPED', 'Row linked'],
      ['CTR-128', 'MAPPED', 'Row linked'],
      ['CTR-309', 'MAPPED', 'Row linked'],
    ],
    chips: ['/ Clean Lookup Keys', '/ Standardized Dates', '/ Protected Headers'],
  },
  validate: {
    badge: 'STAGE 02 / 04',
    title: 'Duplicate & Schema Guardrails',
    desc: 'Catches missing IDs, wrong formats, and duplicate entries automatically so dirty data never corrupts monthly numbers.',
    head: ['RECORD_ID', 'CHECK', 'RESULT'],
    rows: [
      ['REC-4021', 'PASSED', 'Valid key'],
      ['REC-4022', 'FLAGGED', 'Duplicate held'],
      ['REC-4023', 'PASSED', 'Valid key'],
    ],
    chips: ['/ Drop-Down Rules', '/ Duplicate Flags', '/ Error Highlighting'],
  },
  automate: {
    badge: 'STAGE 03 / 04',
    title: 'Apps Script Scheduled Triggers',
    desc: 'Replaces hours of manual copy-paste with time-driven Google Apps Script syncs, incentive math, and automated onboarding docs.',
    head: ['JOB_NAME', 'SCHEDULE', 'RUNTIME'],
    rows: [
      ['sync_regions', 'DAILY 08:00', 'Complete'],
      ['calc_incentive', 'WEEKLY MON', '35 reps + 2 leads'],
      ['build_summary', 'ON CHANGE', 'Synced'],
    ],
    chips: ['/ Google Apps Script', '/ Timed Triggers', '/ Agreement Templates'],
  },
  report: {
    badge: 'STAGE 04 / 04',
    title: 'Executive MIS & Pivot Dashboards',
    desc: 'Turns 10,000+ validated rows into clean rollups, Excel pivots, and payout summaries built for quick decisions.',
    head: ['REGION_GROUP', 'COVERAGE', 'VIEW'],
    rows: [
      ['North / West', '190+ units', 'Ready'],
      ['South / East', '150+ units', 'Ready'],
      ['Intl (GCC)', '30+ units', 'Ready'],
    ],
    chips: ['/ Excel Pivots', '/ Live Rollups', '/ Audit-Ready Views'],
  },
};

function initShowcaseExplorers() {
  const webPane = document.getElementById('web-specimen');
  if (webPane) {
    const btns = Array.from(webPane.querySelectorAll('[data-taste-btn]'));
    const urlEl = document.getElementById('spec-url');
    const logoEl = document.getElementById('spec-logo');
    const tagEl = document.getElementById('spec-tag');
    const titleEl = document.getElementById('spec-title');
    const ctaEl = document.getElementById('spec-cta');

    btns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-taste-btn') || 'editorial';
        const data = TASTE_MODES[key];
        if (!data) return;
        webPane.setAttribute('data-taste', key);
        btns.forEach((b) => {
          const act = b === btn;
          b.classList.toggle('is-active', act);
          b.setAttribute('aria-selected', act ? 'true' : 'false');
        });
        if (urlEl) urlEl.textContent = data.url;
        if (logoEl) logoEl.textContent = data.logo;
        if (tagEl) tagEl.textContent = data.tag;
        if (titleEl) titleEl.textContent = data.title;
        if (ctaEl) ctaEl.textContent = data.cta;
        trackEvent('specimen_switched_web', { taste: key });
      });
    });
  }

  const pipeBtns = Array.from(document.querySelectorAll('[data-pipe-btn]'));
  if (pipeBtns.length) {
    const badgeEl = document.getElementById('pipe-badge');
    const titleEl = document.getElementById('pipe-title');
    const descEl = document.getElementById('pipe-desc');
    const headEl = document.getElementById('pipe-head');
    const rEls = [
      document.getElementById('pipe-r1'),
      document.getElementById('pipe-r2'),
      document.getElementById('pipe-r3'),
    ];
    const chipsEl = document.getElementById('pipe-chips');

    pipeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-pipe-btn') || 'ingest';
        const st = PIPE_STAGES[key];
        if (!st) return;
        pipeBtns.forEach((b) => {
          const act = b === btn;
          b.classList.toggle('is-active', act);
          b.setAttribute('aria-selected', act ? 'true' : 'false');
        });
        if (badgeEl) badgeEl.textContent = st.badge;
        if (titleEl) titleEl.textContent = st.title;
        if (descEl) descEl.textContent = st.desc;
        if (headEl) {
          headEl.textContent = '';
          st.head.forEach((txt) => {
            const s = document.createElement('span');
            s.textContent = txt;
            headEl.appendChild(s);
          });
        }
        rEls.forEach((rowEl, i) => {
          if (!rowEl || !st.rows[i]) return;
          rowEl.textContent = '';
          const [c0, c1, c2] = st.rows[i];
          const s0 = document.createElement('span');
          s0.className = 'mono';
          s0.textContent = c0;
          const s1 = document.createElement('span');
          s1.className = 'pipe-tag';
          s1.textContent = c1;
          const s2 = document.createElement('span');
          s2.textContent = c2;
          rowEl.append(s0, s1, s2);
        });
        if (chipsEl) {
          chipsEl.textContent = '';
          st.chips.forEach((chip) => {
            const s = document.createElement('span');
            s.textContent = chip;
            chipsEl.appendChild(s);
          });
        }
        trackEvent('pipeline_selected_data', { stage: key });
      });
    });
  }
}

function initFloatingDock() {
  const dock = document.getElementById('floating-dock');
  const header = document.getElementById('site-header');
  const hero = document.getElementById('top');
  const form = document.getElementById('contact-form');
  if (!dock || !hero || !('IntersectionObserver' in window)) return;

  let heroVisible = true;
  let formVisible = false;

  function syncDock() {
    dock.classList.toggle('is-visible', !heroVisible && !formVisible);
    if (header) header.classList.toggle('is-scrolled', !heroVisible);
  }

  const heroObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        heroVisible = entry.isIntersecting;
      }
      syncDock();
    },
    { threshold: 0.25 }
  );
  heroObserver.observe(hero);

  if (form) {
    const formObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          formVisible = entry.isIntersecting;
        }
        syncDock();
      },
      { threshold: 0.35 }
    );
    formObserver.observe(form);
  }

  const dockLinks = Array.from(dock.querySelectorAll('[data-dock-target]'));
  const secObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          const id = entry.target.id;
          dockLinks.forEach((a) => {
            a.classList.toggle('is-active', a.getAttribute('data-dock-target') === id);
          });
        }
      }
    },
    { rootMargin: '-35% 0px -45% 0px' }
  );

  ['work-web', 'work-data', 'work-motion', 'contact'].forEach((id) => {
    const sec = document.getElementById(id);
    if (sec) secObserver.observe(sec);
  });
}

function initCtaTelemetry() {
  document.querySelectorAll('[data-track-cta]').forEach((el) => {
    el.addEventListener('click', () => {
      const ctx = el.getAttribute('data-track-cta') || 'page';
      trackEvent(`cta_clicked_${ctx}`, { context: ctx });
    });
  });
}

function initContactForm() {
  const form = document.getElementById('contact-form');
  const statusEl = document.getElementById('form-status');
  const submitBtn = document.getElementById('submit-btn');
  const submitLabel = submitBtn?.querySelector('.submit-label');
  if (!form || !statusEl || !submitBtn) return;

  function clearErrors() {
    form.querySelectorAll('.field-err').forEach((node) => {
      node.textContent = '';
    });
    form.querySelectorAll('[aria-invalid]').forEach((node) => {
      node.removeAttribute('aria-invalid');
    });
    statusEl.hidden = true;
    statusEl.className = 'form-status';
    statusEl.textContent = '';
  }

  const ALLOWED_FIELDS = new Set(['name', 'email', 'phone', 'service', 'budget', 'message']);
  const SERVICE_LABELS = {
    web_development: 'Custom Website',
    data_automation: 'Data & Automation',
    social_motion: 'Social Media & Motion Reels',
    full_stack_retainer: 'Combined / Ongoing Support',
  };

  function showFieldError(field, msg) {
    if (!ALLOWED_FIELDS.has(field)) return;
    const errNode = form.querySelector(`[data-err-for="${field}"]`);
    const input = form.querySelector(`[name="${field}"]`);
    if (errNode) errNode.textContent = msg;
    if (input) input.setAttribute('aria-invalid', 'true');
  }

  function buildDirectLinks(payload, inquiryId) {
    const label = SERVICE_LABELS[payload.service] || payload.service;
    const summaryLines = [
      `Hi A. Rahman, inquiry ref ${inquiryId}`,
      `Name: ${payload.name}`,
      `Email: ${payload.email}`,
      `Need: ${label}`,
      payload.budget ? `Budget: ${payload.budget}` : null,
      payload.phone ? `Phone: ${payload.phone}` : null,
      `Brief: ${payload.message}`,
    ].filter(Boolean);
    const bodyText = summaryLines.join('\n');

    const row = document.createElement('div');
    row.className = 'form-status-actions';

    const waLink = document.createElement('a');
    waLink.className = 'form-status-link';
    waLink.href = `https://wa.me/918799783853?text=${encodeURIComponent(bodyText)}`;
    waLink.target = '_blank';
    waLink.rel = 'noopener noreferrer';
    waLink.textContent = 'Send copy on WhatsApp ->';

    const mailLink = document.createElement('a');
    mailLink.className = 'form-status-link';
    mailLink.href = `mailto:shaikhatique693@gmail.com?subject=${encodeURIComponent(`Project Inquiry (${label}) - ${inquiryId}`)}&body=${encodeURIComponent(bodyText)}`;
    mailLink.textContent = 'Open in email app ->';

    row.append(waLink, mailLink);
    return row;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();

    const fd = new FormData(form);
    const payload = {
      name: String(fd.get('name') || '').trim(),
      email: String(fd.get('email') || '').trim(),
      phone: String(fd.get('phone') || '').trim() || undefined,
      service: String(fd.get('service') || 'web_development').trim(),
      budget: String(fd.get('budget') || '').trim() || undefined,
      message: String(fd.get('message') || '').trim(),
      website: String(fd.get('website') || '').trim() || undefined,
    };

    let hasClientErr = false;
    if (payload.name.length < 2 || payload.name.length > 80) {
      showFieldError('name', 'Please enter your name (2 to 80 characters).');
      hasClientErr = true;
    }
    if (
      payload.email.length > 120 ||
      payload.email.includes('..') ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(payload.email)
    ) {
      showFieldError('email', 'Please enter a valid email address.');
      hasClientErr = true;
    }
    if (payload.phone) {
      const digits = payload.phone.replace(/\D/g, '').length;
      if (!/^[0-9+\-\s()]{7,20}$/.test(payload.phone) || digits < 7) {
        showFieldError('phone', 'Enter a valid phone number (7 to 20 digits/symbols).');
        hasClientErr = true;
      }
    }
    if (payload.budget && payload.budget.length > 60) {
      showFieldError('budget', 'Keep the budget note under 60 characters.');
      hasClientErr = true;
    }
    if (payload.message.length < 10 || payload.message.length > 1500) {
      showFieldError('message', 'Share a project note between 10 and 1500 characters.');
      hasClientErr = true;
    }
    if (hasClientErr) {
      statusEl.className = 'form-status is-err';
      statusEl.textContent = 'Check the highlighted fields and try sending again.';
      statusEl.hidden = false;
      const firstInvalid = form.querySelector('[aria-invalid="true"]');
      if (firstInvalid && typeof firstInvalid.focus === 'function') firstInvalid.focus();
      return;
    }

    submitBtn.disabled = true;
    if (submitLabel) submitLabel.textContent = 'Sending...';

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const apiFields = data?.error?.details?.fields || data?.error?.fields;
        if (Array.isArray(apiFields)) {
          apiFields.forEach((f) => {
            if (f?.field && f?.message) showFieldError(f.field, f.message);
          });
        }
        statusEl.className = 'form-status is-err';
        if (res.status === 429) {
          const retry = res.headers.get('retry-after') || '60';
          statusEl.textContent = `Too many requests. Please wait ${retry} seconds or message +91 87997 83853 directly on WhatsApp.`;
        } else {
          statusEl.textContent =
            data?.error?.message ||
            'Could not submit right now. Reach out directly on WhatsApp at +91 87997 83853.';
        }
        statusEl.hidden = false;
        trackEvent('inquiry_failed_contact', { status: res.status });
        return;
      }

      const inquiryId = data?.data?.inquiry_id || data?.inquiry_id || 'received';
      const delivery = data?.data?.delivery || 'logged_only';
      statusEl.className = 'form-status is-ok';
      statusEl.textContent = '';

      const msgEl = document.createElement('span');
      if (delivery === 'email_sent' || delivery === 'webhook_sent') {
        msgEl.textContent = `Inquiry delivered (${inquiryId}). Check your inbox for confirmation, or send a fast copy on WhatsApp below.`;
      } else {
        msgEl.textContent = `Inquiry received (${inquiryId}). For the fastest reply, tap below to send your prefilled brief on WhatsApp or email.`;
      }
      statusEl.append(msgEl, buildDirectLinks(payload, inquiryId));
      statusEl.hidden = false;
      form.reset();
      trackEvent('inquiry_submitted_contact', { service: payload.service, delivery });
    } catch {
      statusEl.className = 'form-status is-err';
      statusEl.textContent = '';
      const msgEl = document.createElement('span');
      msgEl.textContent = 'Network issue while sending. Send your prefilled brief directly on WhatsApp or email below.';
      statusEl.append(msgEl, buildDirectLinks(payload, 'direct'));
      statusEl.hidden = false;
      trackEvent('inquiry_error_network', {});
    } finally {
      submitBtn.disabled = false;
      if (submitLabel) submitLabel.textContent = 'Send inquiry';
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initHeroScene('hero-3d-canvas');
  initIstClock();
  initMonolithParallax();
  initMobileDrawer();
  initCapabilitiesIndex();
  initShowcaseExplorers();
  initReelsPlayer();
  initFloatingDock();
  initCtaTelemetry();
  initContactForm();
});
