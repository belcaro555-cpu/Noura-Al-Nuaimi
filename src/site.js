(function () {
  'use strict';

  // ---------- Production Share URL (Single Source of Truth) ----------
  function resolveSiteUrl() {
    const envUrl =
      typeof import.meta !== 'undefined' &&
      import.meta.env &&
      typeof import.meta.env.VITE_SITE_URL === 'string'
        ? import.meta.env.VITE_SITE_URL.trim()
        : '';
    if (envUrl) {
      try {
        const parsed = new URL(envUrl);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          return parsed.origin;
        }
      } catch {
        // Ignore invalid URL and fall back below
      }
    }
    return 'https://nouraalnuaimi.netlify.app';
  }

  const SITE_URL = resolveSiteUrl();

  const COACH_DISPLAY_NAME = 'المدربة نورة النعيمي';
  const COACH_FULL_TITLE = 'المدربة نورة النعيمي - لايف كوتش ومستشارة أسرية - مدرب دولي معتمد';
  const COACH_WHATSAPP_NAME = 'المدربة نورة';

  // ---------- Input Sanitization & Safe Rendering Helpers ----------
  function sanitizeText(value, maxLen = 600) {
    if (typeof value !== 'string') return '';
    return value
      .replace(/[\u0000-\u001F\u007F]/g, (ch) => (ch === '\n' ? '\n' : ' '))
      .replace(/[<>]/g, '')
      .trim()
      .slice(0, maxLen);
  }

  function normalizeCoachTitleText(value, fallback, isBrandTitle = false) {
    const clean = sanitizeText(value, 220);
    if (!clean) return fallback;
    if (/د\.\s*نورة|الدكتورة\s+نورة/.test(clean)) {
      if (isBrandTitle || clean.includes('لايف كوتش')) {
        return COACH_FULL_TITLE;
      }
      return clean
        .replace(/الدكتورة\s+نورة\s+النعيمي/g, COACH_DISPLAY_NAME)
        .replace(/د\.\s*نورة\s+النعيمي/g, COACH_DISPLAY_NAME)
        .replace(/الدكتورة\s+نورة/g, COACH_WHATSAPP_NAME)
        .replace(/د\.\s*نورة/g, COACH_WHATSAPP_NAME);
    }
    return clean;
  }

  function sanitizeWhatsAppInput(value, maxLen = 400) {
    if (typeof value !== 'string') return '';
    return value
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/[<>]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen);
  }

  function todayIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function isValidIsoDate(dateStr) {
    if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
    const [y, m, d] = dateStr.split('-').map(Number);
    if (y < 2020 || y > 2040 || m < 1 || m > 12 || d < 1 || d > 31) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function normalizeArabicDigits(str) {
    return String(str || '')
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  }

  function normalizeBookingPhone(rawValue) {
    const ascii = normalizeArabicDigits(rawValue).trim();
    if (!ascii || !/^[+\d\s\-().]+$/.test(ascii)) return null;
    let digits = ascii.replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.length < 7 || digits.length > 15) return null;
    if (/^(\d)\1{6,}$/.test(digits)) return null;
    return {
      display: ascii.replace(/\s+/g, ' '),
      digits,
    };
  }

  function sanitizeUrl(value) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (!trimmed || /[\u0000-\u0020\u007F]/.test(trimmed)) return '';
    if (trimmed.startsWith('//') || trimmed.startsWith('\\\\')) return '';
    if (trimmed.startsWith('#')) {
      return /^#[A-Za-z0-9_-]{1,80}$/.test(trimmed) ? trimmed : '';
    }
    if ((trimmed.startsWith('./') || /^\/[^/\\]/.test(trimmed)) && !trimmed.includes('\\')) {
      return trimmed.slice(0, 500);
    }
    if (/^(https?:|mailto:|tel:)/i.test(trimmed)) {
      try {
        const parsed = new URL(trimmed);
        if (['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol)) {
          return trimmed.slice(0, 500);
        }
      } catch {
        return '';
      }
    }
    return '';
  }

  const ALLOWED_PLATFORMS = new Set([
    'instagram',
    'snapchat',
    'tiktok',
    'x',
    'youtube',
    'linkedin',
    'telegram',
    'threads',
    'facebook',
    'website',
  ]);

  const SOCIAL_PLATFORM_META = {
    instagram: {
      label: 'إنستغرام',
      colorClass: 'text-[#C13584]',
      svg: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="20" height="20" x="2" y="2" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/></svg>`,
    },
    snapchat: {
      label: 'سناب شات',
      colorClass: 'text-[#D4A017]',
      svg: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c-2.8 0-4.8 2-4.8 4.8 0 1.2.2 2.4.2 3-.6.3-1.5.2-1.9.7-.4.4 0 1.2.9 1.5.5.2.8.5.4 1.3-.7 1.3-2 2.3-3.5 2.8-.6.2-.5.9.1 1.1 1.2.4 2.1.6 2.7 1.2.5.6.6 1.3 1.4 1.4.9.1 1.7-.4 2.7-.4s1.8.4 2.8.4 1.8-.5 2.7-.4c1 .1 1.8.5 2.7.4.8-.1.9-.8 1.4-1.4.6-.6 1.5-.8 2.7-1.2.6-.2.7-.9.1-1.1-1.5-.5-2.8-1.5-3.5-2.8-.4-.8-.1-1.1.4-1.3.9-.3 1.3-1.1.9-1.5-.4-.5-1.3-.4-1.9-.7 0-.6.2-1.8.2-3C16.8 5 14.8 3 12 3Z"/></svg>`,
    },
    tiktok: {
      label: 'تيك توك',
      colorClass: 'text-charcoal',
      svg: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5"/></svg>`,
    },
    x: {
      label: 'منصة X',
      colorClass: 'text-charcoal',
      svg: `<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>`,
    },
    youtube: {
      label: 'يوتيوب',
      colorClass: 'text-[#CC181E]',
      svg: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17"/><path d="m10 15 5-3-5-3v6Z"/></svg>`,
    },
    linkedin: {
      label: 'لينكدإن',
      colorClass: 'text-[#0A66C2]',
      svg: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect width="4" height="12" x="2" y="9"/><circle cx="4" cy="4" r="2"/></svg>`,
    },
    telegram: {
      label: 'تيليجرام',
      colorClass: 'text-[#229ED9]',
      svg: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>`,
    },
    threads: {
      label: 'ثريدز',
      colorClass: 'text-charcoal',
      svg: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12a7 7 0 1 0-3.2 5.9"/><path d="M15.5 12a3.5 3.5 0 1 1-3.5-3.5c2 0 3.5 1.3 3.5 3.5v1.3a2.2 2.2 0 0 0 4.3.7c.2-.6.2-1.3.2-2"/></svg>`,
    },
    facebook: {
      label: 'فيسبوك',
      colorClass: 'text-[#1877F2]',
      svg: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>`,
    },
    website: {
      label: 'رابط إلكتروني',
      colorClass: 'text-botanical',
      svg: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>`,
    },
  };

  function normalizePhoneDigits(value, fallback = '') {
    if (typeof value !== 'string') return fallback;
    let digits = value.replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.length < 7 || digits.length > 18) return fallback;
    return digits;
  }

  function normalizeEmailValue(value, fallback = '') {
    if (typeof value !== 'string') return fallback;
    const trimmed = value.trim().slice(0, 140);
    return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(trimmed) ? trimmed : fallback;
  }

  function normalizeSocialUrl(platform, rawInput) {
    if (typeof rawInput !== 'string') return '';
    const trimmed = rawInput.trim();
    if (!trimmed || /[\u0000-\u0020\u007F]/.test(trimmed)) return '';
    if (/^(javascript:|data:|vbscript:)/i.test(trimmed)) return '';

    if (/^https?:\/\//i.test(trimmed)) {
      return sanitizeUrl(trimmed);
    }
    const looksLikeDomain = /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/:?#].*)?$/i.test(trimmed);
    if (looksLikeDomain) {
      return sanitizeUrl(`https://${trimmed}`);
    }

    const handle = trimmed.replace(/^@+/, '').replace(/^\/+/, '');
    if (!handle || /[<>\\]/.test(handle)) return '';
    const encoded = encodeURIComponent(handle);

    switch (platform) {
      case 'instagram':
        return sanitizeUrl(`https://www.instagram.com/${encoded}`);
      case 'snapchat':
        return sanitizeUrl(`https://www.snapchat.com/add/${encoded}`);
      case 'tiktok':
        return sanitizeUrl(`https://www.tiktok.com/@${encoded}`);
      case 'x':
        return sanitizeUrl(`https://x.com/${encoded}`);
      case 'youtube':
        return sanitizeUrl(`https://www.youtube.com/@${encoded}`);
      case 'linkedin':
        return sanitizeUrl(`https://www.linkedin.com/in/${encoded}`);
      case 'telegram':
        return sanitizeUrl(`https://t.me/${encoded}`);
      case 'threads':
        return sanitizeUrl(`https://www.threads.net/@${encoded}`);
      case 'facebook':
        return sanitizeUrl(`https://www.facebook.com/${encoded}`);
      default:
        return /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/:?#].*)?$/i.test(handle) ? sanitizeUrl(`https://${handle}`) : '';
    }
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function generateId(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function makeRefCode() {
    const buf = new Uint8Array(2);
    crypto.getRandomValues(buf);
    const n = 1000 + (((buf[0] << 8) | buf[1]) % 9000);
    return `NR-${n}`;
  }

  function updateBodyScrollLock() {
    const anyModalOpen = [
      'ios-pwa-guide-modal',
      'wa-confirm-modal',
      'privacy-policy-modal',
    ].some((id) => {
      const el = document.getElementById(id);
      return Boolean(el && !el.classList.contains('hidden'));
    });
    const mobileMenu = document.getElementById('mobile-menu');
    const menuOpen = Boolean(mobileMenu && !mobileMenu.classList.contains('hidden'));
    const shouldHideBottomOverlays = anyModalOpen || menuOpen;

    document.body.style.overflow = shouldHideBottomOverlays ? 'hidden' : '';

    const mobileThumbNav = document.getElementById('mobile-thumb-nav');
    const floatingActionDock = document.getElementById('floating-action-dock');
    if (mobileThumbNav) {
      mobileThumbNav.classList.toggle('hidden', shouldHideBottomOverlays);
    }
    if (floatingActionDock) {
      floatingActionDock.classList.toggle('hidden', shouldHideBottomOverlays);
    }
  }

  // ---------- Default Empty Structure (Populated from site-content.json) ----------
  function createDefaultState() {
    return {
      profile: {
        name: COACH_DISPLAY_NAME,
        brandTitle: COACH_FULL_TITLE,
        tagline: 'لايف كوتش · مستشارة أسرية ومرشدة مهارات حياتية · مدرب دولي معتمد',
        heroHeadline: 'مساحة آمنة للوضوح، استعادة السكينة الداخلية، وصناعة توازنٍ يليق بحياتك',
        heroSubheadline:
          'أرافقكِ وأرافقك عبر جلسات كوتشينج فردية وورش عمل تفاعلية لاكتشاف البوصلة الذاتية، ترسيخ الثقة بالنفس، وبناء علاقات أسرية وحياتية أكثر وعيًا وهدوءًا عبر جلسات حضورية وأونلاين.',
        bio: '',
      },
      contact: {
        whatsapp: '971501388878',
        phone: '971501388878',
        showPhonePublic: false,
        showWhatsappBtn: true,
        email: 'noura19999@gmail.com',
        showEmailPublic: true,
      },
      socialLinks: [],
      skills: [],
      specializations: [],
      certificates: [],
      courses: [],
      events: [],
    };
  }

  // ---------- Normalize & Sync State (site-content.json) ----------
  function normalizeClientState(parsed) {
    const fallback = createDefaultState();
    if (!parsed || typeof parsed !== 'object') return fallback;
    return {
      profile: {
        name: normalizeCoachTitleText(parsed?.profile?.name, fallback.profile.name, false),
        brandTitle: normalizeCoachTitleText(parsed?.profile?.brandTitle, fallback.profile.brandTitle, true),
        tagline: sanitizeText(parsed?.profile?.tagline || fallback.profile.tagline, 200) || fallback.profile.tagline,
        heroHeadline: sanitizeText(parsed?.profile?.heroHeadline || fallback.profile.heroHeadline, 250) || fallback.profile.heroHeadline,
        heroSubheadline: sanitizeText(parsed?.profile?.heroSubheadline || fallback.profile.heroSubheadline, 500) || fallback.profile.heroSubheadline,
        bio: sanitizeText(parsed?.profile?.bio || fallback.profile.bio, 2500) || fallback.profile.bio,
      },
      contact: {
        whatsapp:
          typeof parsed?.contact?.whatsapp === 'string' && !parsed.contact.whatsapp.trim()
            ? ''
            : normalizePhoneDigits(parsed?.contact?.whatsapp, fallback.contact.whatsapp),
        phone:
          typeof parsed?.contact?.phone === 'string' && !parsed.contact.phone.trim()
            ? ''
            : normalizePhoneDigits(parsed?.contact?.phone, fallback.contact.phone),
        showPhonePublic:
          typeof parsed?.contact?.showPhonePublic === 'boolean'
            ? parsed.contact.showPhonePublic
            : fallback.contact.showPhonePublic,
        showWhatsappBtn:
          typeof parsed?.contact?.showWhatsappBtn === 'boolean'
            ? parsed.contact.showWhatsappBtn
            : fallback.contact.showWhatsappBtn,
        email:
          typeof parsed?.contact?.email === 'string' && !parsed.contact.email.trim()
            ? ''
            : normalizeEmailValue(parsed?.contact?.email, fallback.contact.email),
        showEmailPublic:
          typeof parsed?.contact?.showEmailPublic === 'boolean'
            ? parsed.contact.showEmailPublic
            : fallback.contact.showEmailPublic,
      },
      socialLinks: Array.isArray(parsed?.socialLinks)
        ? (() => {
            const seen = new Set();
            return parsed.socialLinks
              .map((item) => {
                const rawPlatform = sanitizeText(item?.platform, 30).toLowerCase();
                const platform = ALLOWED_PLATFORMS.has(rawPlatform) ? rawPlatform : 'website';
                const url = normalizeSocialUrl(platform, item?.url);
                if (!url) return null;
                const dedupeKey = `${platform}:${url.replace(/\/+$/, '').toLowerCase()}`;
                if (seen.has(dedupeKey)) return null;
                seen.add(dedupeKey);
                return {
                  id: sanitizeText(item?.id || generateId('soc'), 40),
                  platform,
                  label: sanitizeText(item?.label, 80) || url,
                  url,
                  visible: typeof item?.visible === 'boolean' ? item.visible : true,
                };
              })
              .filter(Boolean);
          })()
        : fallback.socialLinks,
      skills: Array.isArray(parsed?.skills)
        ? parsed.skills.map((s) => sanitizeText(s, 140)).filter(Boolean)
        : fallback.skills,
      specializations: Array.isArray(parsed?.specializations)
        ? parsed.specializations
            .map((sp) => {
              const title = sanitizeText(sp?.title, 120);
              const description = sanitizeText(sp?.description, 450);
              if (!title || !description) return null;
              return {
                id: sanitizeText(sp?.id || generateId('spec'), 40),
                title,
                description,
                focus: sanitizeText(sp?.focus, 140),
              };
            })
            .filter(Boolean)
        : fallback.specializations,
      certificates: Array.isArray(parsed?.certificates)
        ? parsed.certificates
            .map((c) => {
              const title = sanitizeText(c?.title, 160);
              const issuer = sanitizeText(c?.issuer, 160);
              if (!title || !issuer) return null;
              return {
                id: sanitizeText(c?.id || generateId('cert'), 40),
                title,
                issuer,
                year: sanitizeText(c?.year, 20) || '2024',
                description: sanitizeText(c?.description, 450),
              };
            })
            .filter(Boolean)
        : fallback.certificates,
      courses: Array.isArray(parsed?.courses)
        ? parsed.courses
            .map((cr) => {
              const title = sanitizeText(cr?.title, 160);
              const description = sanitizeText(cr?.description, 450);
              if (!title || !description) return null;
              return {
                id: sanitizeText(cr?.id || generateId('crs'), 40),
                title,
                type: sanitizeText(cr?.type || 'كورس', 40) || 'كورس',
                duration: sanitizeText(cr?.duration, 100),
                description,
                registrationUrl: sanitizeUrl(cr?.registrationUrl || '#booking') || '#booking',
              };
            })
            .filter(Boolean)
        : fallback.courses,
      events: (() => {
        const courseIds = new Set(
          (Array.isArray(parsed?.courses) ? parsed.courses : fallback.courses)
            .map((cr) => {
              const title = sanitizeText(cr?.title, 160);
              const description = sanitizeText(cr?.description, 450);
              const id = sanitizeText(cr?.id, 40);
              return title && description && id ? id : '';
            })
            .filter(Boolean)
        );
        return Array.isArray(parsed?.events)
          ? parsed.events
              .map((ev) => {
                const title = sanitizeText(ev?.title, 160);
                if (!title) return null;
                const rawCourseId = sanitizeText(ev?.courseId, 40);
                return {
                  id: sanitizeText(ev?.id || generateId('evt'), 40),
                  title,
                  type: sanitizeText(ev?.type || 'ورشة', 40) || 'ورشة',
                  date: /^\d{4}-\d{2}-\d{2}$/.test(ev?.date || '') ? ev.date : todayIso(),
                  time: sanitizeText(ev?.time, 80),
                  mode: sanitizeText(ev?.mode || 'أونلاين', 80) || 'أونلاين',
                  notes: sanitizeText(ev?.notes, 450),
                  courseId: rawCourseId && courseIds.has(rawCourseId) ? rawCourseId : '',
                };
              })
              .filter(Boolean)
          : fallback.events;
      })(),
    };
  }

  let coachState = normalizeClientState(createDefaultState());
  let loadFailed = false;

  async function loadSiteContent() {
    loadFailed = false;
    try {
      const res = await fetch('./data/site-content.json', {
        headers: { Accept: 'application/json' },
        cache: 'no-cache',
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const jsonData = await res.json();
      coachState = normalizeClientState(jsonData);

      const upcomingEvents = getUpcomingEvents();
      if (upcomingEvents.length) {
        const target = upcomingEvents[0];
        uiState.selectedDate = target.date;
        uiState.selectedEventId = target.id;
        const [y, m] = target.date.split('-').map(Number);
        if (Number.isFinite(y) && Number.isFinite(m)) {
          uiState.calYear = y;
          uiState.calMonth = m - 1;
        }
      } else {
        uiState.selectedDate = todayIso();
        uiState.selectedEventId = null;
      }
    } catch {
      loadFailed = true;
    } finally {
      renderAllPublic();
      applyHashViewState(window.location.hash, false);
    }
  }

  // ---------- UI Ephemeral State ----------
  const nowInitial = new Date();
  const uiState = {
    calYear: nowInitial.getFullYear(),
    calMonth: nowInitial.getMonth(),
    calFilter: 'الكل',
    selectedDate: todayIso(),
    selectedEventId: null,
    bookingIntent: 'all',
    programsTab: 'courses',
    aboutTab: 'bio',
    aboutMobileOpen: false,
    programsExpanded: false,
    certsExpanded: false,
  };

  const ARABIC_MONTHS = [
    'يناير',
    'فبراير',
    'مارس',
    'أبريل',
    'مايو',
    'يونيو',
    'يوليو',
    'أغسطس',
    'سبتمبر',
    'أكتوبر',
    'نوفمبر',
    'ديسمبر',
  ];

  // ---------- Toast Feedback ----------
  let toastTimer = null;
  let toastHideTimer = null;
  function showToast(message) {
    const el = document.getElementById('toast-banner');
    const textEl = document.getElementById('toast-message');
    if (!el) return;
    if (textEl) {
      textEl.textContent = message;
    } else {
      el.textContent = message;
    }
    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);
    el.classList.remove('hidden');
    requestAnimationFrame(() => {
      el.classList.remove('translate-y-2', 'opacity-0');
      el.classList.add('translate-y-0', 'opacity-100');
    });
    toastTimer = setTimeout(() => {
      el.classList.add('translate-y-2', 'opacity-0');
      el.classList.remove('translate-y-0', 'opacity-100');
      toastHideTimer = setTimeout(() => {
        el.classList.add('hidden');
      }, 280);
    }, 2900);
  }

  // ---------- Helpers for Event Filter Mapping & Section Tabs ----------
  function getUpcomingEvents() {
    const today = todayIso();
    return (coachState.events || [])
      .filter((ev) => ev && ev.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  function setProgramsTab(tab) {
    const hasUpcoming = getUpcomingEvents().length > 0;
    const targetTab = tab === 'calendar' && hasUpcoming ? 'calendar' : 'courses';
    uiState.programsTab = targetTab;

    const programsPanel = document.getElementById('programs-tab-panel');
    const calendarPanel = document.getElementById('calendar');
    if (programsPanel) programsPanel.classList.toggle('hidden', targetTab !== 'courses');
    if (calendarPanel) calendarPanel.classList.toggle('hidden', targetTab !== 'calendar' || !hasUpcoming);

    document.querySelectorAll('.programs-tab-btn').forEach((btn) => {
      const btnTab = btn.getAttribute('data-programs-tab') || 'courses';
      const isActive = btnTab === targetTab;
      btn.setAttribute('aria-selected', String(isActive));
      const baseCls =
        'programs-tab-btn min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap inline-flex items-center gap-1.5';
      const stateCls = isActive ? 'bg-navy text-white' : 'text-charcoal/75 hover:text-charcoal';
      const hiddenCls = btn.id === 'tab-btn-calendar' && !hasUpcoming ? ' hidden' : '';
      btn.className = `${baseCls} ${stateCls}${hiddenCls}`;
    });
  }

  function revealAboutCertCards() {
    const certsPanel = document.getElementById('about-certs-panel');
    if (!certsPanel) return;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        checkVisibleCardsInViewport();
        certsPanel.querySelectorAll('.reveal-card:not(.is-visible)').forEach((card) => {
          const rect = card.getBoundingClientRect();
          if (rect.top <= window.innerHeight + 120) {
            revealSingleCard(card);
          }
        });
      });
    });
  }

  function setAboutTab(tab) {
    const targetTab = tab === 'certs' ? 'certs' : 'bio';
    uiState.aboutTab = targetTab;

    const bioPanel = document.getElementById('about-bio-panel');
    const certsPanel = document.getElementById('about-certs-panel');
    if (bioPanel) bioPanel.classList.toggle('hidden', targetTab !== 'bio');
    if (certsPanel) certsPanel.classList.toggle('hidden', targetTab !== 'certs');

    document.querySelectorAll('.about-tab-btn').forEach((btn) => {
      const btnTab = btn.getAttribute('data-about-tab') || 'bio';
      const isActive = btnTab === targetTab;
      btn.setAttribute('aria-selected', String(isActive));
      btn.className = isActive
        ? 'about-tab-btn min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap bg-navy text-white'
        : 'about-tab-btn min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap text-charcoal/75 hover:text-charcoal';
    });

    if (targetTab === 'certs') {
      revealAboutCertCards();
    }
  }

  function setAboutMobileOpen(open) {
    const isOpen = Boolean(open);
    uiState.aboutMobileOpen = isOpen;
    const detailsPanel = document.getElementById('about-details-panel');
    const toggleBtn = document.getElementById('about-details-toggle');
    const toggleLabel = document.getElementById('about-details-toggle-label');
    if (detailsPanel) {
      detailsPanel.setAttribute('data-mobile-open', isOpen ? 'true' : 'false');
    }
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-expanded', String(isOpen));
    }
    if (toggleLabel) {
      toggleLabel.textContent = isOpen
        ? 'إخفاء تفاصيل السيرة والشهادات'
        : 'عرض تفاصيل السيرة والمهارات والشهادات';
    }
    if (isOpen && uiState.aboutTab === 'certs') {
      revealAboutCertCards();
    }
  }

  function applyHashViewState(rawHash, shouldScroll = false) {
    const hash = String(rawHash || '').trim();
    if (hash === '#calendar') {
      if (getUpcomingEvents().length > 0) {
        setProgramsTab('calendar');
        if (shouldScroll) {
          document.getElementById('programs')?.scrollIntoView({ behavior: 'smooth' });
        }
      } else {
        setProgramsTab('courses');
        if (shouldScroll) {
          document.getElementById('programs')?.scrollIntoView({ behavior: 'smooth' });
        }
      }
    } else if (hash === '#certificates') {
      setAboutMobileOpen(true);
      setAboutTab('certs');
      if (shouldScroll) {
        document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }

  function matchesCalendarFilter(eventType, filter) {
    if (filter === 'الكل') return true;
    if (filter === 'كورسات') return eventType === 'كورس';
    if (filter === 'ورش عمل') return eventType === 'ورشة';
    if (filter === 'إيفنتات') return eventType === 'إيفنت' || eventType === 'جلسة جماعية';
    return true;
  }

  function formatArabicDate(dateStr) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
    const [y, m, d] = dateStr.split('-').map(Number);
    return `${d} ${ARABIC_MONTHS[m - 1]} ${y}`;
  }

  function getActiveWhatsappNumber() {
    const configured = coachState?.contact?.whatsapp;
    return typeof configured === 'string' ? configured.replace(/\D/g, '') : '';
  }

  function isWhatsappPublicEnabled() {
    return coachState?.contact?.showWhatsappBtn !== false && Boolean(getActiveWhatsappNumber());
  }

  function buildWhatsAppUrl(message) {
    const num = getActiveWhatsappNumber();
    const encoded = encodeURIComponent(message || '');
    return num
      ? `https://wa.me/${num}${encoded ? `?text=${encoded}` : ''}`
      : `https://wa.me/${encoded ? `?text=${encoded}` : ''}`;
  }

  async function copyTextWithFallback(text) {
    if (!text) return false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fallback to execCommand below
      }
    }
    try {
      const tmp = document.createElement('textarea');
      tmp.value = text;
      tmp.setAttribute('readonly', '');
      tmp.style.position = 'fixed';
      tmp.style.top = '-9999px';
      tmp.style.opacity = '0';
      document.body.appendChild(tmp);
      tmp.focus();
      tmp.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(tmp);
      return Boolean(ok);
    } catch {
      return false;
    }
  }

  function normalizeMatchTokens(str) {
    const stopWords = new Set(['في', 'من', 'إلى', 'على', 'عن', 'مع', 'و', 'أو', 'ورشة', 'كورس', 'جلسة', 'برنامج', 'إيفنت', 'جماعية']);
    return String(str || '')
      .replace(/[:؛،.!\-()]/g, ' ')
      .split(/\s+/)
      .map((w) => w.replace(/^ال/, '').trim())
      .filter((w) => w.length >= 3 && !stopWords.has(w));
  }

  function findEventForCourse(course) {
    if (!course) return null;
    const sorted = getUpcomingEvents();
    if (!sorted.length) return null;
    const direct = sorted.find((ev) => ev.courseId && ev.courseId === course.id);
    if (direct) return direct;

    const courseTokens = normalizeMatchTokens(course.title);
    if (!courseTokens.length) return null;
    let bestEvent = null;
    let bestScore = 0;
    for (const ev of sorted) {
      if (ev.courseId && ev.courseId !== course.id) continue;
      const evTokens = new Set(normalizeMatchTokens(ev.title));
      let score = 0;
      for (const tok of courseTokens) {
        if (evTokens.has(tok)) score += 1;
      }
      if (score >= 2 && score > bestScore) {
        bestScore = score;
        bestEvent = ev;
      }
    }
    return bestEvent;
  }

  function findCourseForEvent(ev) {
    if (!ev || !Array.isArray(coachState.courses)) return null;
    if (ev.courseId) {
      const direct = coachState.courses.find((c) => c.id === ev.courseId);
      if (direct) return direct;
    }
    const evTokens = normalizeMatchTokens(ev.title);
    if (!evTokens.length) return null;
    let bestCourse = null;
    let bestScore = 0;
    for (const c of coachState.courses) {
      const cTokens = new Set(normalizeMatchTokens(c.title));
      let score = 0;
      for (const tok of evTokens) {
        if (cTokens.has(tok)) score += 1;
      }
      if (score >= 2 && score > bestScore) {
        bestScore = score;
        bestCourse = c;
      }
    }
    return bestCourse;
  }

  function mapEventTimeToBookingSlot(timeStr) {
    const text = String(timeStr || '').trim();
    if (!text) return '';
    if (/صباح/.test(text) || (/(?<![\u0600-\u06FF])ص(?![\u0600-\u06FF])/.test(text) && !/مساء/.test(text))) {
      return 'الفترة الصباحية (10:00 ص - 1:00 م)';
    }
    if (/ظهيرة|عصر/.test(text) || /^[234][:.\s]/.test(text)) {
      return 'فترة الظهيرة (2:00 م - 4:30 م)';
    }
    if (/مساء/.test(text) || /(?<![\u0600-\u06FF])م(?![\u0600-\u06FF])/.test(text)) {
      return 'الفترة المسائية (5:00 م - 8:30 م)';
    }
    return '';
  }

  function getDefaultBookingDate() {
    const target = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const y = target.getFullYear();
    const m = String(target.getMonth() + 1).padStart(2, '0');
    const d = String(target.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getSharePageUrl(anchor) {
    const hash = anchor && /^#[A-Za-z0-9_-]{1,80}$/.test(anchor) ? anchor : '#programs';
    return `${SITE_URL}/${hash}`;
  }

  function buildCourseShareUrls(course) {
    const coachName = coachState.profile.name || COACH_DISPLAY_NAME;
    const shareTitle = `${course.type}: ${course.title}`;
    const shareMeta = course.duration ? ` (${course.duration})` : '';
    const shareText = `${shareTitle}${shareMeta} — مع ${coachName}`;
    const pageUrl = getSharePageUrl('#programs');
    const fullMessage = `${shareText}\n${pageUrl}`;

    return {
      whatsapp: `https://wa.me/?text=${encodeURIComponent(fullMessage)}`,
    };
  }

  function renderShareIconsHtml(course, compact) {
    const urls = buildCourseShareUrls(course);
    const btnClass = compact
      ? 'inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-xl border border-charcoal/10 bg-sand/70 text-charcoal/80 hover:border-bronze/50 hover:bg-cream transition-all duration-200 hover:-translate-y-0.5 shrink-0'
      : 'inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-charcoal/15 bg-white text-xs font-medium text-charcoal/85 hover:border-bronze hover:text-bronze transition-colors whitespace-nowrap shrink-0';

    return `
      <a
        href="${escapeHtml(urls.whatsapp)}"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="مشاركة ${escapeHtml(course.title)} عبر واتساب"
        title="مشاركة عبر واتساب"
        class="${btnClass}"
      >
        <svg class="w-4 h-4 text-botanical shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
          <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
        </svg>
        ${compact ? '' : '<span>واتساب</span>'}
      </a>
    `;
  }

  function updateSiteShareLinks() {
    const coachName = coachState.profile.name || COACH_DISPLAY_NAME;
    const tagline = coachState.profile.tagline || 'لايف كوتش ومستشارة أسرية - مدرب دولي معتمد';
    const siteText = `الموقع الرسمي لـ ${coachName} — ${tagline}`;
    const siteUrl = getSharePageUrl('#top');
    const fullMsg = `${siteText}\n${siteUrl}`;

    const waEl = document.getElementById('site-share-wa');
    if (waEl) waEl.setAttribute('href', `https://wa.me/?text=${encodeURIComponent(fullMsg)}`);
  }

  function renderLoadErrorMessageHtml(colSpanClass) {
    return `<p class="text-sm text-charcoal/75 ${colSpanClass}">تعذّر تحميل المحتوى. تحقق من الاتصال ثم <button type="button" id="reload-content-btn" class="text-bronze font-semibold hover:underline">أعد المحاولة</button>.</p>`;
  }

  // ---------- Render Public Page Sections ----------
  function renderProfileAndHero() {
    const p = coachState.profile;
    const headerBrand = document.getElementById('header-brand-text');
    const headerBrandMobile = document.getElementById('header-brand-mobile');
    const heroTagline = document.getElementById('hero-tagline');
    const heroHeadline = document.getElementById('hero-headline');
    const heroSub = document.getElementById('hero-subheadline');
    const heroPortraitName = document.getElementById('hero-portrait-name');
    const footerBrand = document.getElementById('footer-brand-name');
    const bioContainer = document.getElementById('coach-bio-container');
    const skillsList = document.getElementById('skills-list');

    if (headerBrand && p.brandTitle) headerBrand.textContent = p.brandTitle;
    if (headerBrandMobile && p.name) headerBrandMobile.textContent = p.name;
    if (heroTagline && p.tagline) heroTagline.textContent = p.tagline;
    if (heroHeadline && p.heroHeadline) heroHeadline.textContent = p.heroHeadline;
    if (heroSub && p.heroSubheadline) heroSub.textContent = p.heroSubheadline;
    if (heroPortraitName && p.name) heroPortraitName.textContent = p.name;
    if (footerBrand && p.name) footerBrand.textContent = p.name;

    const heroPortraitImg = document.getElementById('hero-profile-img');
    if (heroPortraitImg && p.name) {
      heroPortraitImg.setAttribute(
        'alt',
        `صورة شخصية رسمية لـ ${p.name} — ${p.tagline || 'لايف كوتش ومستشارة أسرية - مدرب دولي معتمد'}`
      );
    }

    try {
      const canonicalUrl = `${SITE_URL}/`;
      const ogImageUrl = `${SITE_URL}/assets/aistudio/logo_7527b24b.jpeg`;
      document.getElementById('canonical-link')?.setAttribute('href', canonicalUrl);
      document.getElementById('og-url-meta')?.setAttribute('content', canonicalUrl);
      document.querySelector('meta[property="og:image"]')?.setAttribute('content', ogImageUrl);
      document.querySelector('meta[name="twitter:image"]')?.setAttribute('content', ogImageUrl);
    } catch {
      // Ignore canonical / meta update errors
    }

    if (bioContainer && p.bio) {
      const paragraphs = p.bio.split(/\n+/).filter((line) => line.trim());
      bioContainer.innerHTML = paragraphs
        .map((para) => `<p>${escapeHtml(para)}</p>`)
        .join('');
    }

    if (skillsList) {
      skillsList.innerHTML = coachState.skills
        .map(
          (skill, idx) => `
            <li class="flex items-start gap-3 bg-white rounded-xl p-3.5 border border-charcoal/10">
              <span class="text-xs font-bold text-bronze tabular-nums mt-0.5">${String(idx + 1).padStart(2, '0')}</span>
              <span class="text-sm font-medium text-charcoal leading-snug">${escapeHtml(skill)}</span>
            </li>
          `
        )
        .join('');
    }

    const bioTabBtn = document.getElementById('tab-btn-bio');
    if (bioTabBtn) {
      bioTabBtn.textContent = `السيرة والمهارات (${coachState.skills.length})`;
    }

    updateSiteShareLinks();
  }

  function getSpecializationLucideIcon(spec, idx) {
    const text = `${spec?.title || ''} ${spec?.focus || ''}`;
    const icons = {
      heartHandshake: `
        <svg class="w-6 h-6 spec-icon-svg spec-anim-tilt" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
          <path d="M12 5 9.04 7.96a2.17 2.17 0 0 0 0 3.08c.82.82 2.13.85 3 .07l2.07-1.9a2.82 2.82 0 0 1 3.79 0l2.96 2.66" />
          <path d="m18 15-2-2" />
          <path d="m15 18-2-2" />
        </svg>`,
      compass: `
        <svg class="w-6 h-6 spec-icon-svg spec-anim-compass" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <polygon class="spec-needle" points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
        </svg>`,
      sparkles: `
        <svg class="w-6 h-6 spec-icon-svg spec-anim-sparkle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path class="spec-star-main" d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
          <path class="spec-star-sub" d="M5 3v4" />
          <path class="spec-star-sub" d="M19 17v4" />
          <path class="spec-star-sub" d="M3 5h4" />
          <path class="spec-star-sub" d="M17 19h4" />
        </svg>`,
      messageHeart: `
        <svg class="w-6 h-6 spec-icon-svg spec-anim-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
          <path class="spec-heart" d="M15.8 9.2a2.5 2.5 0 0 0-3.5 0l-.3.4-.35-.3a2.42 2.42 0 1 0-3.2 3.6l3.6 3.5 3.6-3.5c1.2-1.2 1.1-2.7.2-3.7" />
        </svg>`,
      sun: `
        <svg class="w-6 h-6 spec-icon-svg spec-anim-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2" />
          <path d="M12 20v2" />
          <path d="m4.93 4.93 1.41 1.41" />
          <path d="m17.66 17.66 1.41 1.41" />
          <path d="M2 12h2" />
          <path d="M20 12h2" />
          <path d="m6.34 17.66-1.41 1.41" />
          <path d="m19.07 4.93-1.41 1.41" />
        </svg>`,
      target: `
        <svg class="w-6 h-6 spec-icon-svg spec-anim-target" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <circle cx="12" cy="12" r="6" />
          <circle cx="12" cy="12" r="2" />
        </svg>`,
    };

    if (/أسر|توازن|ترب|علاق/.test(text)) return icons.heartHandshake;
    if (/رؤي|قرار|بوصل|هدف/.test(text)) return icons.compass;
    if (/عاد|ذات|وقت|انضباط|مرون/.test(text)) return icons.sparkles;
    if (/عاطف|تواصل|مشاعر|حوار|حدود/.test(text)) return icons.messageHeart;

    const order = [icons.heartHandshake, icons.compass, icons.sparkles, icons.messageHeart, icons.sun, icons.target];
    return order[idx % order.length];
  }

  function renderSpecializations() {
    const grid = document.getElementById('specializations-grid');
    if (!grid) return;

    if (!coachState.specializations.length) {
      grid.innerHTML = loadFailed
        ? renderLoadErrorMessageHtml('col-span-2')
        : `<p class="text-sm text-charcoal/70 col-span-2">لا توجد تخصصات مضافة حالياً.</p>`;
      return;
    }

    grid.innerHTML = coachState.specializations
      .map((spec, idx) => {
        const num = String(idx + 1).padStart(2, '0');
        const iconSvg = getSpecializationLucideIcon(spec, idx);
        const delayMs = (idx % 2) * 110;
        return `
          <article class="reveal-card is-entering group bg-white rounded-2xl p-6 sm:p-7 border border-charcoal/10 flex flex-col justify-between transition-all duration-300 hover:border-bronze/55 hover:-translate-y-1 hover:shadow-md" style="--card-delay: ${delayMs}ms;">
            <div>
              <div class="flex items-start justify-between gap-4 mb-4">
                <div class="flex items-center gap-3.5 min-w-0">
                  <span class="w-12 h-12 rounded-xl bg-cream/90 border border-bronze/25 text-bronze flex items-center justify-center shrink-0 transition-all duration-300 group-hover:bg-bronze group-hover:text-white group-hover:border-bronze group-hover:scale-105 group-hover:shadow-sm">
                    ${iconSvg}
                  </span>
                  <div class="min-w-0">
                    <span class="block text-xs font-bold text-bronze tabular-nums">${num}. محور كوتشينج</span>
                    <span class="block text-xs text-botanical font-medium mt-0.5 leading-snug">${escapeHtml(spec.focus)}</span>
                  </div>
                </div>
              </div>
              <h3 class="font-display font-bold text-xl text-charcoal mb-2.5 group-hover:text-navy transition-colors">${escapeHtml(spec.title)}</h3>
              <p class="text-sm sm:text-base text-charcoal/75 leading-relaxed">${escapeHtml(spec.description)}</p>
            </div>
            <div class="mt-6 pt-4 border-t border-charcoal/10 flex items-center justify-between">
              <button
                type="button"
                data-book-subject="${escapeHtml(spec.title)}"
                class="prefill-booking-btn inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-bronze hover:text-bronze-hover transition-colors whitespace-nowrap"
              >
                <span>احجز جلسة في هذا المحور</span>
                <span aria-hidden="true" class="inline-block transition-transform duration-300 group-hover:-translate-x-1">←</span>
              </button>
            </div>
          </article>
        `;
      })
      .join('');

    observeRevealCards(grid);
  }

  function renderPrograms() {
    const grid = document.getElementById('programs-grid');
    if (!grid) return;

    if (!coachState.courses.length) {
      grid.innerHTML = loadFailed
        ? renderLoadErrorMessageHtml('col-span-3')
        : `<p class="text-sm text-charcoal/70 col-span-3">لا توجد كورسات أو ورش مضافة حالياً.</p>`;
      return;
    }

    const showWa = isWhatsappPublicEnabled();
    const cardWidthCls = uiState.programsExpanded
      ? 'w-full'
      : 'shrink-0 w-[85vw] max-w-[330px] snap-center md:w-auto md:max-w-none';

    grid.innerHTML = coachState.courses
      .map((course) => {
        const linkedEvent = findEventForCourse(course);
        const bookingSubject = `تسجيل ${course.type}: ${course.title}`;
        const waMsg = linkedEvent
          ? `مرحباً ${COACH_WHATSAPP_NAME}، أرغب بالاستفسار والتسجيل في (${course.title}) لموعد ${formatArabicDate(linkedEvent.date)}.`
          : `مرحباً ${COACH_WHATSAPP_NAME}، أرغب بالاستفسار والتسجيل في: ${course.title}`;
        const waHref = buildWhatsAppUrl(waMsg);
        const isExternal = course.registrationUrl && course.registrationUrl !== '#booking';
        return `
          <article class="${cardWidthCls} bg-white rounded-2xl p-6 border border-charcoal/10 flex flex-col transition-colors hover:border-bronze/50">
            <div class="flex-1 flex flex-col">
              <div class="flex items-center gap-2 text-xs text-botanical font-medium mb-3">
                <span>${escapeHtml(course.type)}</span>
                <span aria-hidden="true">·</span>
                <span class="text-charcoal/65 tabular-nums">${escapeHtml(course.duration)}</span>
              </div>
              <h3 class="font-display font-bold text-lg sm:text-xl text-charcoal mb-2.5 text-balance">
                ${escapeHtml(course.title)}
              </h3>
              <p class="text-sm text-charcoal/75 leading-relaxed mb-4">
                ${escapeHtml(course.description)}
              </p>
              <div class="mt-auto pt-1">
                ${
                  linkedEvent
                    ? `
                  <div class="p-3 rounded-xl bg-cream/85 border border-bronze/25 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                      <span class="block text-[11px] font-semibold text-botanical">موعد قادم في التقويم</span>
                      <span class="block text-xs font-bold text-charcoal tabular-nums truncate">${escapeHtml(formatArabicDate(linkedEvent.date))} · ${escapeHtml(linkedEvent.mode)}</span>
                    </div>
                    <button
                      type="button"
                      data-jump-event="${escapeHtml(linkedEvent.id)}"
                      class="jump-to-calendar-btn min-h-[40px] px-3 py-1.5 rounded-lg bg-white border border-charcoal/15 text-[11px] font-semibold text-navy hover:border-bronze hover:text-bronze transition-colors whitespace-nowrap shrink-0"
                    >
                      عرض في التقويم
                    </button>
                  </div>
                `
                    : `
                  <div class="p-3 rounded-xl bg-sand/80 border border-charcoal/10 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                      <span class="block text-[11px] font-semibold text-botanical">حالة التسجيل</span>
                      <span class="block text-xs font-bold text-charcoal">التسجيل مفتوح · يُحدّد الموعد بالتنسيق</span>
                    </div>
                    <span class="inline-flex items-center px-2.5 py-1 rounded-lg bg-white border border-charcoal/10 text-[11px] font-semibold text-botanical whitespace-nowrap shrink-0">
                      مرن
                    </span>
                  </div>
                `
                }
              </div>
            </div>

            <div class="mt-5 pt-4 border-t border-charcoal/10">
              <div class="flex flex-wrap items-center justify-between gap-2.5">
                ${
                  isExternal
                    ? `<a href="${escapeHtml(course.registrationUrl)}" target="_blank" rel="noopener noreferrer" class="flex-1 sm:flex-initial inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg bg-bronze hover:bg-bronze-hover text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap">سجل الآن</a>`
                    : `<button type="button" data-book-subject="${escapeHtml(bookingSubject)}" ${linkedEvent ? `data-book-date="${escapeHtml(linkedEvent.date)}" data-book-time="${escapeHtml(linkedEvent.time)}"` : ''} class="prefill-booking-btn flex-1 sm:flex-initial inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg bg-bronze hover:bg-bronze-hover text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap">طلب تسجيل</button>`
                }
                ${
                  showWa
                    ? `<a
                        href="${escapeHtml(waHref)}"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="flex-1 sm:flex-initial inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 rounded-lg border border-charcoal/15 text-xs sm:text-sm font-semibold text-charcoal hover:border-botanical hover:text-botanical transition-colors whitespace-nowrap"
                      >
                        استفسار واتساب
                      </a>`
                    : ''
                }
              </div>

              <div class="mt-4 pt-3 border-t border-charcoal/10 flex items-center justify-between gap-2">
                <span class="text-xs text-charcoal/60">مشاركة:</span>
                <div class="flex items-center gap-2">
                  ${renderShareIconsHtml(course, true)}
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderCalendar() {
    const monthLabel = document.getElementById('cal-month-label');
    const daysGrid = document.getElementById('calendar-days-grid');
    const eventsList = document.getElementById('calendar-events-list');
    const eventsCount = document.getElementById('calendar-events-count');
    const detailPanel = document.getElementById('calendar-detail-panel');
    const calendarTabBtn = document.getElementById('tab-btn-calendar');
    const upcomingBadge = document.getElementById('upcoming-events-badge');

    const upcomingAll = getUpcomingEvents();
    const hasUpcoming = upcomingAll.length > 0;

    if (upcomingBadge) {
      upcomingBadge.textContent = hasUpcoming ? `(${upcomingAll.length})` : '';
    }
    if (calendarTabBtn) {
      calendarTabBtn.classList.toggle('hidden', !hasUpcoming);
    }

    if (!hasUpcoming) {
      setProgramsTab('courses');
      if (eventsCount) eventsCount.textContent = '';
      if (eventsList) eventsList.innerHTML = '';
      if (detailPanel) detailPanel.innerHTML = '';
      return;
    }

    setProgramsTab(uiState.programsTab);

    if (!monthLabel || !daysGrid || !eventsList || !detailPanel) return;

    const year = uiState.calYear;
    const month = uiState.calMonth;
    monthLabel.textContent = `${ARABIC_MONTHS[month]} ${year}`;

    // Update filter button active visual states
    document.querySelectorAll('.calendar-filter-btn').forEach((btn) => {
      const active = btn.getAttribute('data-filter') === uiState.calFilter;
      btn.className = active
        ? 'calendar-filter-btn min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 bg-navy text-white'
        : 'calendar-filter-btn min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 text-charcoal/75 hover:text-charcoal';
    });

    const filteredEvents = upcomingAll.filter((ev) => matchesCalendarFilter(ev.type, uiState.calFilter));

    const firstDayOfMonth = new Date(year, month, 1).getDay(); // 0 = Sunday
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    let cellsHtml = '';
    for (let i = 0; i < firstDayOfMonth; i++) {
      cellsHtml += `<div class="h-12 sm:h-14 rounded-xl bg-sand/40"></div>`;
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayEvents = filteredEvents.filter((ev) => ev.date === dateStr);
      const isSelected = uiState.selectedDate === dateStr;
      const hasCourseOrWorkshop = dayEvents.some((ev) => ev.type === 'كورس' || ev.type === 'ورشة');
      const hasEventOrGroup = dayEvents.some((ev) => ev.type === 'إيفنت' || ev.type === 'جلسة جماعية');

      cellsHtml += `
        <button
          type="button"
          data-cal-date="${dateStr}"
          class="cal-day-btn relative h-12 sm:h-14 rounded-xl border text-sm font-semibold tabular-nums flex flex-col items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bronze ${
            isSelected
              ? 'bg-navy text-white border-navy'
              : dayEvents.length
              ? 'bg-cream/80 text-charcoal border-bronze/40 hover:border-bronze'
              : 'bg-white text-charcoal/85 border-charcoal/10 hover:border-charcoal/30'
          }"
        >
          <span>${day}</span>
          ${
            dayEvents.length
              ? `<span class="flex items-center gap-1 mt-1">
                  ${hasCourseOrWorkshop ? `<span class="w-1.5 h-1.5 rounded-full bg-bronze"></span>` : ''}
                  ${hasEventOrGroup ? `<span class="w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-sand' : 'bg-botanical'}"></span>` : ''}
                 </span>`
              : ''
          }
        </button>
      `;
    }
    daysGrid.innerHTML = cellsHtml;

    // Upcoming / Filtered Events List (Never show "0 فعاليات")
    if (eventsCount) {
      eventsCount.textContent = filteredEvents.length ? `${filteredEvents.length} فعاليات` : '';
    }

    if (!filteredEvents.length) {
      eventsList.innerHTML = `
        <div class="text-sm text-charcoal/65 py-6 text-center">
          لا توجد فعاليات مطابقة لهذا التصنيف حالياً.
        </div>
      `;
    } else {
      eventsList.innerHTML = filteredEvents
        .map((ev) => {
          const isSelectedEv = ev.id === uiState.selectedEventId;
          return `
            <button
              type="button"
              data-select-event="${escapeHtml(ev.id)}"
              class="cal-event-item w-full text-right p-3.5 rounded-xl border transition-colors ${
                isSelectedEv
                  ? 'bg-cream border-bronze'
                  : 'bg-sand/50 border-charcoal/10 hover:border-bronze/50'
              }"
            >
              <div class="flex items-center justify-between gap-2 text-xs text-botanical font-medium mb-1">
                <span>${escapeHtml(ev.type)} · ${escapeHtml(ev.mode)}</span>
                <span class="tabular-nums text-charcoal/65">${escapeHtml(formatArabicDate(ev.date))}</span>
              </div>
              <p class="font-display font-bold text-sm text-charcoal">${escapeHtml(ev.title)}</p>
            </button>
          `;
        })
        .join('');
    }

    // Active Detail Panel
    const activeEvent =
      filteredEvents.find((ev) => ev.id === uiState.selectedEventId) ||
      filteredEvents.find((ev) => ev.date === uiState.selectedDate) ||
      null;

    if (activeEvent) {
      const showWa = isWhatsappPublicEnabled();
      const linkedCourse = findCourseForEvent(activeEvent);
      const waText = `مرحباً ${COACH_WHATSAPP_NAME}، أرغب بالاستفسار والحجز في (${activeEvent.title}) بتاريخ ${formatArabicDate(activeEvent.date)}.`;
      detailPanel.innerHTML = `
        <div class="space-y-4">
          <div class="flex flex-wrap items-center gap-2 text-xs font-medium text-botanical">
            <span>${escapeHtml(activeEvent.type)}</span>
            <span aria-hidden="true">·</span>
            <span>${escapeHtml(activeEvent.mode)}</span>
            <span aria-hidden="true">·</span>
            <span class="tabular-nums text-charcoal/70">${escapeHtml(formatArabicDate(activeEvent.date))}</span>
          </div>
          <h3 class="font-display font-bold text-xl text-charcoal leading-snug">
            ${escapeHtml(activeEvent.title)}
          </h3>
          ${
            linkedCourse
              ? `<div class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-cream/85 border border-bronze/25 px-3.5 py-2.5 text-xs">
                  <span class="text-charcoal/80">مرتبط بالبرنامج: <strong class="text-charcoal">${escapeHtml(linkedCourse.title)}</strong></span>
                  <a href="#programs" class="jump-to-courses-btn font-semibold text-bronze hover:underline whitespace-nowrap">عرض في الكورسات</a>
                </div>`
              : ''
          }
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm bg-sand rounded-xl p-3.5 border border-charcoal/10">
            <div>
              <span class="text-charcoal/60 block">التاريخ والوقت</span>
              <span class="font-semibold text-charcoal tabular-nums">${escapeHtml(formatArabicDate(activeEvent.date))} · ${escapeHtml(activeEvent.time)}</span>
            </div>
            <div>
              <span class="text-charcoal/60 block">آلية الحضور</span>
              <span class="font-semibold text-charcoal">${escapeHtml(activeEvent.mode)}</span>
            </div>
          </div>
          <p class="text-sm text-charcoal/80 leading-relaxed">
            ${escapeHtml(activeEvent.notes || 'لقاء تفاعلي مخصص لبناء الوعي وتطوير المهارات الحياتية.')}
          </p>
          <div class="pt-2 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              data-book-subject="${escapeHtml(activeEvent.title)}"
              data-book-date="${escapeHtml(activeEvent.date)}"
              data-book-time="${escapeHtml(activeEvent.time)}"
              class="prefill-booking-btn min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-bronze hover:bg-bronze-hover text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
            >
              احجز عبر النموذج
            </button>
            ${
              showWa
                ? `<a
                    href="${escapeHtml(buildWhatsAppUrl(waText))}"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-botanical hover:bg-sage text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    استفسار وحجز واتساب
                  </a>`
                : ''
            }
          </div>
        </div>
      `;
    } else {
      detailPanel.innerHTML = `
        <div class="space-y-3">
          <p class="text-xs font-medium text-charcoal/60 tabular-nums">${escapeHtml(formatArabicDate(uiState.selectedDate))}</p>
          <h3 class="font-display font-bold text-lg text-charcoal">لا توجد فعالية مجدولة في هذا اليوم</h3>
          <p class="text-sm text-charcoal/75 leading-relaxed">
            يمكنك اختيار تاريخ مميز بالعلامة البرونزية أو الخضراء، أو حجز جلسة كوتشينج فردية في هذا التاريخ.
          </p>
          <button
            type="button"
            data-book-subject="جلسة كوتشينج فردية"
            data-book-date="${escapeHtml(uiState.selectedDate)}"
            class="prefill-booking-btn w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-navy hover:bg-navy/90 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
          >
            اطلب جلسة خاصة في هذا التاريخ
          </button>
        </div>
      `;
    }
  }

  function renderCertificates() {
    const grid = document.getElementById('certificates-grid');
    const certsTabBtn = document.getElementById('tab-btn-certs');
    if (certsTabBtn) {
      certsTabBtn.textContent = `الشهادات والاعتمادات (${coachState.certificates.length})`;
    }
    if (!grid) return;

    if (!coachState.certificates.length) {
      grid.innerHTML = loadFailed
        ? renderLoadErrorMessageHtml('col-span-3')
        : `<p class="text-sm text-charcoal/70 col-span-3">لا توجد شهادات مضافة حالياً.</p>`;
      return;
    }

    const cardWidthCls = uiState.certsExpanded
      ? 'w-full'
      : 'shrink-0 w-[85vw] max-w-[330px] snap-center md:w-auto md:max-w-none';

    grid.innerHTML = coachState.certificates
      .map((cert, idx) => {
        const delayMs = (idx % 3) * 95;
        return `
          <article class="reveal-card is-entering ${cardWidthCls} bg-white rounded-2xl p-6 border border-charcoal/10 flex flex-col justify-between transition-all duration-300 hover:border-bronze/55 hover:-translate-y-1 hover:shadow-md" style="--card-delay: ${delayMs}ms;">
            <div>
              <div class="flex items-start justify-between gap-2.5 text-[11px] sm:text-xs text-botanical font-medium mb-3">
                <span class="inline-flex items-start gap-1.5 min-w-0 leading-relaxed">
                  <svg class="w-3.5 h-3.5 text-bronze shrink-0 mt-0.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
                  </svg>
                  <span class="break-words">${escapeHtml(cert.issuer)}</span>
                </span>
                <span class="tabular-nums text-[11px] text-charcoal/70 bg-sand px-2 py-0.5 rounded-md border border-charcoal/10 shrink-0">${escapeHtml(cert.year)}</span>
              </div>
              <h3 class="font-display font-bold text-lg text-charcoal mb-2 leading-snug">
                ${escapeHtml(cert.title)}
              </h3>
              <p class="text-sm text-charcoal/75 leading-relaxed">
                ${escapeHtml(cert.description)}
              </p>
            </div>
          </article>
        `;
      })
      .join('');

    observeRevealCards(grid);
  }

  function syncBookingIntentTabsUI() {
    const hasUpcoming = getUpcomingEvents().length > 0;
    if (!hasUpcoming && uiState.bookingIntent === 'events') {
      uiState.bookingIntent = 'all';
    }
    document.querySelectorAll('.booking-intent-btn').forEach((btn) => {
      const intentKey = btn.getAttribute('data-booking-intent') || 'all';
      if (intentKey === 'events') {
        btn.classList.toggle('hidden', !hasUpcoming);
        if (!hasUpcoming) return;
      }
      const active = intentKey === uiState.bookingIntent;
      btn.className = active
        ? 'booking-intent-btn min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-navy text-white whitespace-nowrap shrink-0 transition-colors'
        : 'booking-intent-btn min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-sand text-charcoal/80 border border-charcoal/10 hover:border-bronze/50 whitespace-nowrap shrink-0 transition-colors';
    });
  }

  function renderBookingSelectOptions() {
    const select = document.getElementById('booking-type');
    if (!select) return;
    const prevVal = select.value;
    syncBookingIntentTabsUI();
    const intent = uiState.bookingIntent || 'all';

    const individualOptions = [
      'جلسة كوتشينج فردية (توازن ووضوح)',
      ...coachState.specializations.map((s) => `استشارة: ${s.title}`),
      'تنسيق ورشة عمل أو محاضرة تحفيزية',
    ];

    const sortedEvents = getUpcomingEvents();
    const htmlParts = [];

    if (intent === 'all' || intent === 'individual') {
      htmlParts.push(`<optgroup label="الجلسات الفردية والمحاور التخصصية">
        ${individualOptions
          .map((opt) => `<option value="${escapeHtml(opt)}">${escapeHtml(opt)}</option>`)
          .join('')}
      </optgroup>`);
    }

    if ((intent === 'all' || intent === 'courses') && coachState.courses.length) {
      htmlParts.push(`
        <optgroup label="الكورسات وورش العمل والبرامج">
          ${coachState.courses
            .map((c) => {
              const val = `تسجيل ${c.type}: ${c.title}`;
              const linkedEv = findEventForCourse(c);
              const dateAttr = linkedEv ? ` data-event-date="${escapeHtml(linkedEv.date)}" data-event-time="${escapeHtml(linkedEv.time)}" data-event-mode="${escapeHtml(linkedEv.mode)}"` : '';
              const labelSuffix = linkedEv ? ` (${formatArabicDate(linkedEv.date)})` : '';
              return `<option value="${escapeHtml(val)}" data-course-id="${escapeHtml(c.id)}"${dateAttr}>${escapeHtml(val + labelSuffix)}</option>`;
            })
            .join('')}
        </optgroup>
      `);
    }

    if ((intent === 'all' || intent === 'events') && sortedEvents.length) {
      htmlParts.push(`
        <optgroup label="المواعيد والفعاليات المجدولة في التقويم">
          ${sortedEvents
            .map((ev) => {
              const label = `${ev.title} (${formatArabicDate(ev.date)})`;
              return `<option value="${escapeHtml(ev.title)}" data-event-id="${escapeHtml(ev.id)}" data-event-date="${escapeHtml(ev.date)}" data-event-time="${escapeHtml(ev.time)}" data-event-mode="${escapeHtml(ev.mode)}">${escapeHtml(label)}</option>`;
            })
            .join('')}
        </optgroup>
      `);
    }

    if (!htmlParts.length) {
      htmlParts.push(
        `<optgroup label="الجلسات الفردية">${individualOptions
          .map((opt) => `<option value="${escapeHtml(opt)}">${escapeHtml(opt)}</option>`)
          .join('')}</optgroup>`
      );
    }

    select.innerHTML = htmlParts.join('');

    const allValues = Array.from(select.options).map((o) => o.value);
    if (prevVal && allValues.includes(prevVal)) {
      select.value = prevVal;
    }
  }

  function renderContactAndSocial() {
    const contact = coachState.contact || {};
    const waNum = getActiveWhatsappNumber();
    const waDirectHref = waNum ? `https://wa.me/${waNum}` : 'https://wa.me/';
    const showWa = contact.showWhatsappBtn !== false && Boolean(waNum);

    document.querySelectorAll('a[data-wa-direct="true"]').forEach((anchor) => {
      anchor.setAttribute('href', waDirectHref);
    });

    const bookingWa = document.getElementById('booking-whatsapp-cta');
    if (bookingWa) bookingWa.classList.toggle('hidden', !showWa);

    const footerWaWrap = document.getElementById('footer-whatsapp-wrap');
    if (footerWaWrap) footerWaWrap.classList.toggle('hidden', !showWa);

    const emailWrap = document.getElementById('footer-email-wrap');
    const emailLink = document.getElementById('footer-email-link');
    const showEmail = contact.showEmailPublic !== false && Boolean(contact.email);
    if (emailWrap) emailWrap.classList.toggle('hidden', !showEmail);
    if (emailLink && showEmail) {
      emailLink.setAttribute('href', `mailto:${contact.email}`);
      emailLink.textContent = contact.email;
    }

    const phoneWrap = document.getElementById('footer-phone-wrap');
    const phoneLink = document.getElementById('footer-phone-link');
    const phoneDigits = typeof contact.phone === 'string' ? contact.phone.replace(/\D/g, '') : '';
    const showPhone = Boolean(contact.showPhonePublic && phoneDigits);
    if (phoneWrap) phoneWrap.classList.toggle('hidden', !showPhone);
    if (phoneLink && showPhone) {
      phoneLink.setAttribute('href', `tel:+${phoneDigits}`);
      phoneLink.textContent = `+${phoneDigits}`;
    }

    const visibleSocials = (coachState.socialLinks || []).filter((item) => item && item.visible !== false && item.url);

    const renderIcons = (darkSurface) =>
      visibleSocials
        .map((soc) => {
          const meta = SOCIAL_PLATFORM_META[soc.platform] || SOCIAL_PLATFORM_META.website;
          const displayTitle = soc.label && soc.label !== meta.label ? `${meta.label}: ${soc.label}` : meta.label;
          const btnClasses = darkSurface
            ? 'w-11 h-11 rounded-xl border border-white/15 bg-white/10 text-white hover:bg-white hover:text-charcoal hover:border-white transition-all duration-200 hover:-translate-y-0.5 flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bronze'
            : `w-11 h-11 rounded-xl border border-charcoal/15 bg-white ${meta.colorClass} hover:border-bronze hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bronze`;
          return `
            <a
              href="${escapeHtml(soc.url)}"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="${escapeHtml(displayTitle)}"
              title="${escapeHtml(displayTitle)}"
              class="${btnClasses}"
            >
              ${meta.svg}
            </a>
          `;
        })
        .join('');

    const footerSocialCol = document.getElementById('footer-social-column');
    const footerSocialIcons = document.getElementById('footer-social-icons');
    if (footerSocialCol && footerSocialIcons) {
      footerSocialCol.classList.toggle('hidden', visibleSocials.length === 0);
      footerSocialIcons.innerHTML = renderIcons(false);
    }

    const bookingSocialWrap = document.getElementById('booking-social-wrap');
    const bookingSocialIcons = document.getElementById('booking-social-icons');
    if (bookingSocialWrap && bookingSocialIcons) {
      bookingSocialWrap.classList.toggle('hidden', visibleSocials.length === 0);
      bookingSocialIcons.innerHTML = renderIcons(true);
    }
  }

  function renderAllPublic() {
    renderProfileAndHero();
    renderSpecializations();
    renderPrograms();
    renderCalendar();
    renderCertificates();
    renderBookingSelectOptions();
    renderContactAndSocial();
  }

  // ---------- Booking Helper ----------
  function updateBookingPrefillHint(dateStr, timeStr) {
    const hintEl = document.getElementById('booking-prefill-hint');
    if (!hintEl) return;
    if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      const parts = [`تم ضبط التاريخ المقترح (${formatArabicDate(dateStr)})`];
      if (timeStr) parts.push(`الوقت المجدول: ${timeStr}`);
      hintEl.textContent = parts.join(' · ');
      hintEl.classList.remove('hidden');
    } else {
      hintEl.textContent = '';
      hintEl.classList.add('hidden');
    }
  }

  function prefillBooking(subject, preferredDate, preferredTime) {
    const typeSelect = document.getElementById('booking-type');
    const dateInput = document.getElementById('booking-date');
    const timeSelect = document.getElementById('booking-time');
    const bookingSection = document.getElementById('booking');
    const bookingConfirm = document.getElementById('booking-confirmation');
    const bookingErr = document.getElementById('booking-error');
    const nameInput = document.getElementById('booking-name');

    if (bookingConfirm) bookingConfirm.classList.add('hidden');
    if (bookingErr) bookingErr.classList.add('hidden');

    if (uiState.bookingIntent !== 'all') {
      uiState.bookingIntent = 'all';
      renderBookingSelectOptions();
    }

    let resolvedDate = preferredDate && /^\d{4}-\d{2}-\d{2}$/.test(preferredDate) ? preferredDate : '';
    let resolvedTime = preferredTime || '';

    if (typeSelect && subject) {
      const opts = Array.from(typeSelect.options);
      const matchedOpt =
        opts.find((o) => o.value === subject) ||
        opts.find((o) => o.value.includes(subject)) ||
        opts.find((o) => subject.includes(o.value));

      if (matchedOpt) {
        typeSelect.value = matchedOpt.value;
        if (!resolvedDate && matchedOpt.dataset.eventDate) {
          resolvedDate = matchedOpt.dataset.eventDate;
        }
        if (!resolvedTime && matchedOpt.dataset.eventTime) {
          resolvedTime = matchedOpt.dataset.eventTime;
        }
      } else {
        typeSelect.querySelectorAll('option[data-dynamic-subject="true"]').forEach((o) => o.remove());
        const newOpt = document.createElement('option');
        newOpt.value = subject;
        newOpt.textContent = subject;
        newOpt.setAttribute('data-dynamic-subject', 'true');
        typeSelect.prepend(newOpt);
        typeSelect.value = subject;
      }
    }

    if (dateInput && resolvedDate && /^\d{4}-\d{2}-\d{2}$/.test(resolvedDate)) {
      dateInput.value = resolvedDate >= todayIso() ? resolvedDate : todayIso();
    }

    if (timeSelect && resolvedTime) {
      const mappedSlot = mapEventTimeToBookingSlot(resolvedTime);
      if (mappedSlot && Array.from(timeSelect.options).some((o) => o.value === mappedSlot)) {
        timeSelect.value = mappedSlot;
      }
    }

    updateBookingPrefillHint(resolvedDate, resolvedTime);

    if (bookingSection) {
      bookingSection.scrollIntoView({ behavior: 'smooth' });
    }
    if (nameInput && !nameInput.value.trim()) {
      setTimeout(() => {
        try {
          nameInput.focus({ preventScroll: true });
        } catch {
          // Ignore focus restriction
        }
      }, 350);
    }
    showToast('تم تجهيز خيار الحجز في النموذج بالأسفل');
  }

  // ---------- Global Event Delegation & Bindings ----------
  function bindEvents() {
    // Mobile Menu Drawer + Backdrop + Floating Overlay Coordination
    const mobileToggle = document.getElementById('mobile-menu-toggle');
    const mobileMenu = document.getElementById('mobile-menu');
    const mobileMenuBackdrop = document.getElementById('mobile-menu-backdrop');

    // Global capture-phase image error fallback (CSP-safe, no inline onerror)
    function applyImgFallback(img) {
      const mode = img.getAttribute('data-img-fallback');
      if (!mode) return;
      img.style.display = 'none';
      const parentPic = img.parentElement && img.parentElement.tagName === 'PICTURE' ? img.parentElement : null;
      if (parentPic) parentPic.style.display = 'none';
      const nextSibling = parentPic ? parentPic.nextElementSibling : img.nextElementSibling;
      if (mode === 'next' && nextSibling) {
        nextSibling.classList.remove('hidden');
      }
    }
    document.addEventListener(
      'error',
      (e) => {
        const img = e.target;
        if (img && img.tagName === 'IMG') applyImgFallback(img);
      },
      true
    );
    document.querySelectorAll('img[data-img-fallback]').forEach((img) => {
      if (img.complete && img.naturalWidth === 0) applyImgFallback(img);
    });

    // Floating Site Share Menu Toggle & Copy Link
    const shareDock = document.getElementById('floating-action-dock');
    const shareBtn = document.getElementById('floating-share-btn');
    const shareMenu = document.getElementById('floating-share-menu');
    function setFloatingShareMenuOpen(isOpen) {
      if (!shareMenu || !shareBtn) return;
      shareMenu.classList.toggle('hidden', !isOpen);
      shareBtn.setAttribute('aria-expanded', String(isOpen));
      const label = isOpen ? 'إغلاق قائمة المشاركة' : 'مشاركة الموقع';
      shareBtn.setAttribute('aria-label', label);
      shareBtn.setAttribute('title', label);
    }
    function closeFloatingShareMenu() {
      if (shareMenu && !shareMenu.classList.contains('hidden')) {
        setFloatingShareMenuOpen(false);
      }
    }
    function setMobileMenuOpen(isMenuOpen) {
      if (!mobileMenu || !mobileToggle) return;
      mobileMenu.classList.toggle('hidden', !isMenuOpen);
      if (mobileMenuBackdrop) {
        mobileMenuBackdrop.classList.toggle('hidden', !isMenuOpen);
      }
      mobileToggle.setAttribute('aria-expanded', String(isMenuOpen));
      mobileToggle.setAttribute('aria-label', isMenuOpen ? 'إغلاق القائمة' : 'فتح القائمة');
      if (isMenuOpen) {
        closeFloatingShareMenu();
        mobileMenu.scrollTop = 0;
      }
      updateBodyScrollLock();
    }
    if (mobileToggle && mobileMenu) {
      mobileToggle.addEventListener('click', () => {
        const willOpen = mobileMenu.classList.contains('hidden');
        setMobileMenuOpen(willOpen);
      });
      mobileMenuBackdrop?.addEventListener('click', () => {
        setMobileMenuOpen(false);
      });
      mobileMenu.querySelectorAll('a').forEach((item) => {
        item.addEventListener('click', () => {
          setMobileMenuOpen(false);
        });
      });
      window.addEventListener('resize', () => {
        if (window.innerWidth >= 1024 && !mobileMenu.classList.contains('hidden')) {
          setMobileMenuOpen(false);
        }
      });
    }
    shareBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      updateSiteShareLinks();
      const willOpen = shareMenu ? shareMenu.classList.contains('hidden') : false;
      setFloatingShareMenuOpen(willOpen);
    });
    document.getElementById('site-share-copy')?.addEventListener('click', async () => {
      const urlToCopy = getSharePageUrl('#top');
      const copied = await copyTextWithFallback(urlToCopy);
      if (copied) {
        showToast('تم نسخ رابط الموقع بنجاح — جاهز للمشاركة');
      } else {
        showToast('تعذر نسخ الرابط تلقائياً، يمكنك نسخه من شريط المتصفح');
      }
      closeFloatingShareMenu();
    });
    document.addEventListener('click', (e) => {
      if (shareDock && !shareDock.contains(e.target)) {
        closeFloatingShareMenu();
      }
    });

    // ESC key closes share menu and mobile drawer
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeFloatingShareMenu();
        if (mobileMenu && !mobileMenu.classList.contains('hidden')) {
          setMobileMenuOpen(false);
        }
      }
    });

    // Unified Programs & About Tabs + Mobile About Accordion
    document.getElementById('programs-section-tabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.programs-tab-btn');
      if (!btn) return;
      const tab = btn.getAttribute('data-programs-tab') || 'courses';
      setProgramsTab(tab);
    });

    document.getElementById('about-section-tabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.about-tab-btn');
      if (!btn) return;
      const tab = btn.getAttribute('data-about-tab') || 'bio';
      setAboutTab(tab);
    });

    document.getElementById('about-details-toggle')?.addEventListener('click', () => {
      setAboutMobileOpen(!uiState.aboutMobileOpen);
    });

    window.addEventListener('hashchange', () => {
      applyHashViewState(window.location.hash, false);
    });

    // Calendar Navigation
    document.getElementById('cal-prev-month')?.addEventListener('click', () => {
      uiState.calMonth -= 1;
      if (uiState.calMonth < 0) {
        uiState.calMonth = 11;
        uiState.calYear -= 1;
      }
      renderCalendar();
    });

    document.getElementById('cal-next-month')?.addEventListener('click', () => {
      uiState.calMonth += 1;
      if (uiState.calMonth > 11) {
        uiState.calMonth = 0;
        uiState.calYear += 1;
      }
      renderCalendar();
    });

    document.getElementById('cal-today-btn')?.addEventListener('click', () => {
      const now = new Date();
      const y = now.getFullYear();
      const m = now.getMonth();
      const todayStr = todayIso();
      uiState.calYear = y;
      uiState.calMonth = m;
      uiState.selectedDate = todayStr;
      const todayEvent = getUpcomingEvents().find(
        (ev) => ev.date === todayStr && matchesCalendarFilter(ev.type, uiState.calFilter)
      );
      uiState.selectedEventId = todayEvent ? todayEvent.id : null;
      renderCalendar();
    });

    // Calendar Filter Bar
    document.getElementById('calendar-filter-bar')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.calendar-filter-btn');
      if (!btn) return;
      uiState.calFilter = btn.getAttribute('data-filter') || 'الكل';
      renderCalendar();
    });

    // Public Delegated Clicks (Reload, Calendar Days, Events, Prefill Booking)
    const scrollMobileToCalendarDetail = () => {
      if (window.innerWidth >= 1024) return;
      const detailEl = document.getElementById('calendar-detail-panel');
      if (!detailEl) return;
      const rect = detailEl.getBoundingClientRect();
      if (rect.top > window.innerHeight - 130 || rect.top < 56) {
        detailEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    };

    document.addEventListener('click', (e) => {
      const reloadBtn = e.target.closest('#reload-content-btn');
      if (reloadBtn) {
        window.location.reload();
        return;
      }

      const dayBtn = e.target.closest('.cal-day-btn');
      if (dayBtn) {
        const dateStr = dayBtn.getAttribute('data-cal-date');
        uiState.selectedDate = dateStr;
        const match = getUpcomingEvents().find(
          (ev) => ev.date === dateStr && matchesCalendarFilter(ev.type, uiState.calFilter)
        );
        uiState.selectedEventId = match ? match.id : null;
        renderCalendar();
        scrollMobileToCalendarDetail();
        return;
      }

      const eventItem = e.target.closest('.cal-event-item');
      if (eventItem) {
        const evtId = eventItem.getAttribute('data-select-event');
        const ev = getUpcomingEvents().find((item) => item.id === evtId);
        if (ev) {
          uiState.selectedEventId = ev.id;
          uiState.selectedDate = ev.date;
          const [y, m] = ev.date.split('-').map(Number);
          uiState.calYear = y;
          uiState.calMonth = m - 1;
          renderCalendar();
          scrollMobileToCalendarDetail();
        }
        return;
      }

      const jumpBtn = e.target.closest('.jump-to-calendar-btn');
      if (jumpBtn) {
        const evtId = jumpBtn.getAttribute('data-jump-event');
        const ev = getUpcomingEvents().find((item) => item.id === evtId);
        if (ev) {
          if (uiState.calFilter !== 'الكل' && !matchesCalendarFilter(ev.type, uiState.calFilter)) {
            uiState.calFilter = 'الكل';
          }
          uiState.selectedEventId = ev.id;
          uiState.selectedDate = ev.date;
          const [y, m] = ev.date.split('-').map(Number);
          uiState.calYear = y;
          uiState.calMonth = m - 1;
          setProgramsTab('calendar');
          renderCalendar();
          document.getElementById('calendar')?.scrollIntoView({ behavior: 'smooth' });
          showToast('تم تحديد موعد البرنامج في التقويم التفاعلي');
        }
        return;
      }

      const jumpCoursesBtn = e.target.closest('.jump-to-courses-btn');
      if (jumpCoursesBtn) {
        setProgramsTab('courses');
        return;
      }

      const hashAnchor = e.target.closest('a[href="#calendar"], a[href="#certificates"]');
      if (hashAnchor) {
        const href = hashAnchor.getAttribute('href') || '';
        applyHashViewState(href, true);
        return;
      }

      const bookBtn = e.target.closest('.prefill-booking-btn');
      if (bookBtn) {
        const subject = bookBtn.getAttribute('data-book-subject') || '';
        const date = bookBtn.getAttribute('data-book-date') || '';
        const time = bookBtn.getAttribute('data-book-time') || '';
        prefillBooking(subject, date, time);
      }
    });

    // Booking Intent Filter Tabs & Bi-directional Schedule Sync
    const bookingIntentTabs = document.getElementById('booking-intent-tabs');
    const bookingTypeSelect = document.getElementById('booking-type');
    bookingIntentTabs?.addEventListener('click', (e) => {
      const btn = e.target.closest('.booking-intent-btn');
      if (!btn) return;
      uiState.bookingIntent = btn.getAttribute('data-booking-intent') || 'all';
      renderBookingSelectOptions();
      bookingTypeSelect?.dispatchEvent(new Event('change'));
    });

    // Mobile Horizontal Snap vs Vertical List View Toggles (Programs & Certificates)
    const programsLayoutToggle = document.getElementById('programs-layout-toggle');
    const programsGridEl = document.getElementById('programs-grid');
    const programsHintEl = document.getElementById('programs-swipe-hint');
    programsLayoutToggle?.addEventListener('click', () => {
      uiState.programsExpanded = !uiState.programsExpanded;
      if (programsGridEl) {
        programsGridEl.className = uiState.programsExpanded
          ? 'grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 md:gap-6'
          : 'flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 -mx-4 px-4 no-scrollbar md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-6 md:overflow-visible md:snap-none md:pb-0 md:mx-0 md:px-0';
      }
      programsLayoutToggle.textContent = uiState.programsExpanded ? 'عرض بسحب أفقي' : 'عرض الكل كقائمة';
      if (programsHintEl) programsHintEl.classList.toggle('hidden', uiState.programsExpanded);
      renderPrograms();
    });

    const certsLayoutToggle = document.getElementById('certificates-layout-toggle');
    const certsGridEl = document.getElementById('certificates-grid');
    const certsHintEl = document.getElementById('certificates-swipe-hint');
    certsLayoutToggle?.addEventListener('click', () => {
      uiState.certsExpanded = !uiState.certsExpanded;
      if (certsGridEl) {
        certsGridEl.className = uiState.certsExpanded
          ? 'grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 md:gap-6'
          : 'flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 -mx-4 px-4 no-scrollbar md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-6 md:overflow-visible md:snap-none md:pb-0 md:mx-0 md:px-0';
      }
      certsLayoutToggle.textContent = uiState.certsExpanded ? 'عرض بسحب أفقي' : 'عرض الكل كقائمة';
      if (certsHintEl) certsHintEl.classList.toggle('hidden', uiState.certsExpanded);
      renderCertificates();
    });

    // Booking Form, WhatsApp Confirmation Modal & Privacy Modal
    const bookingForm = document.getElementById('booking-form');
    const bookingErr = document.getElementById('booking-error');
    const bookingConfirm = document.getElementById('booking-confirmation');
    const bookingDateEl = document.getElementById('booking-date');
    const bookingTimeEl = document.getElementById('booking-time');
    const bookingConsentEl = document.getElementById('booking-consent');
    const bookingSubmitBtn = document.getElementById('booking-submit-btn');
    const bookingSubmitLabel = document.getElementById('booking-submit-label');
    const bookingSubmitIcon = document.getElementById('booking-submit-icon');
    const bookingSubmitSpinner = document.getElementById('booking-submit-spinner');
    const waConfirmModal = document.getElementById('wa-confirm-modal');
    const waConfirmPreview = document.getElementById('wa-confirm-preview');
    const waConfirmRefBadge = document.getElementById('wa-confirm-ref-badge');
    const waConfirmSendLink = document.getElementById('wa-confirm-send-link');
    const waConfirmDisabledNote = document.getElementById('wa-confirm-disabled-note');
    const privacyModal = document.getElementById('privacy-policy-modal');

    const DEFAULT_BOOKING_SUBMIT_LABEL = 'إرسال بيانات الحجز عبر واتساب';
    let isBookingSubmitting = false;
    let lastBookingSummaryText = '';
    let lastBookingRefCode = '';
    let lastSavedKey = '';

    function setBookingSubmitting(loading) {
      isBookingSubmitting = Boolean(loading);
      if (bookingSubmitBtn) {
        bookingSubmitBtn.disabled = isBookingSubmitting;
        if (isBookingSubmitting) {
          bookingSubmitBtn.setAttribute('aria-busy', 'true');
        } else {
          bookingSubmitBtn.removeAttribute('aria-busy');
        }
      }
      if (bookingSubmitLabel) {
        bookingSubmitLabel.textContent = isBookingSubmitting ? 'جاري المعالجة...' : DEFAULT_BOOKING_SUBMIT_LABEL;
      }
      bookingSubmitIcon?.classList.toggle('hidden', isBookingSubmitting);
      bookingSubmitSpinner?.classList.toggle('hidden', !isBookingSubmitting);
    }

    async function postBooking(payload) {
      const dedupeKey = JSON.stringify({
        name: payload.name,
        phone: payload.phone,
        sessionType: payload.sessionType,
        date: payload.date,
        time: payload.time,
        notes: payload.notes,
      });
      if (dedupeKey === lastSavedKey) {
        return true;
      }

      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timeoutId = controller ? window.setTimeout(() => controller.abort(), 8000) : null;
      try {
        const res = await fetch('/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams(payload).toString(),
          signal: controller ? controller.signal : undefined,
        });
        if (res.ok) {
          lastSavedKey = dedupeKey;
          return true;
        }
        return false;
      } catch {
        return false;
      } finally {
        if (timeoutId !== null) window.clearTimeout(timeoutId);
      }
    }

    function buildBookingWhatsAppMessage({ refCode, name, phoneDisplay, sessionType, eventMode, date, timeLabel, notes }) {
      const lines = [
        `السلام عليكم ${COACH_WHATSAPP_NAME}،`,
        `أرغب بتأكيد طلب حجز موعد عبر الموقع الرسمي:`,
        '',
        `• رقم الطلب: ${refCode}`,
        `• الاسم الكامل: ${name}`,
        `• رقم التواصل: ${phoneDisplay}`,
        `• البرنامج / الجلسة: ${sessionType}`,
      ];
      if (eventMode) {
        lines.push(`• آلية الحضور: ${eventMode}`);
      }
      lines.push(`• التاريخ المفضل: ${formatArabicDate(date)}`);
      lines.push(`• الفترة / الوقت المفضل: ${timeLabel}`);
      if (notes) {
        lines.push(`• الهدف والملاحظات: ${notes}`);
      }
      lines.push('', 'آمل التكرم بتأكيد الموعد المناسب، ولكم جزيل الشكر والتقدير.');
      return lines.join('\n');
    }

    function openWaConfirmModal() {
      if (!waConfirmModal || !lastBookingSummaryText) return;
      if (waConfirmPreview) waConfirmPreview.textContent = lastBookingSummaryText;
      if (waConfirmRefBadge) waConfirmRefBadge.textContent = lastBookingRefCode ? `طلب ${lastBookingRefCode}` : '';
      const showWa = isWhatsappPublicEnabled();
      if (waConfirmSendLink) {
        waConfirmSendLink.classList.toggle('hidden', !showWa);
        if (showWa) {
          waConfirmSendLink.setAttribute('href', buildWhatsAppUrl(lastBookingSummaryText));
        }
      }
      if (waConfirmDisabledNote) {
        waConfirmDisabledNote.classList.toggle('hidden', showWa);
      }
      waConfirmModal.classList.remove('hidden');
      updateBodyScrollLock();
    }

    function closeWaConfirmModal() {
      if (!waConfirmModal) return;
      waConfirmModal.classList.add('hidden');
      updateBodyScrollLock();
    }

    function openPrivacyModal() {
      if (!privacyModal) return;
      privacyModal.classList.remove('hidden');
      updateBodyScrollLock();
    }

    function closePrivacyModal() {
      if (!privacyModal) return;
      privacyModal.classList.add('hidden');
      updateBodyScrollLock();
    }

    document.getElementById('wa-confirm-close-btn')?.addEventListener('click', closeWaConfirmModal);
    document.getElementById('wa-confirm-cancel-btn')?.addEventListener('click', closeWaConfirmModal);
    waConfirmModal?.addEventListener('click', (e) => {
      if (e.target === waConfirmModal) closeWaConfirmModal();
    });
    document.getElementById('wa-confirm-copy-btn')?.addEventListener('click', async () => {
      if (!lastBookingSummaryText) return;
      const copied = await copyTextWithFallback(lastBookingSummaryText);
      showToast(copied ? 'تم نسخ نص رسالة الحجز بنجاح' : 'تعذر النسخ التلقائي من المتصفح');
    });
    waConfirmSendLink?.addEventListener('click', () => {
      window.setTimeout(closeWaConfirmModal, 250);
    });

    document.querySelectorAll('[data-open-privacy="true"]').forEach((btn) => {
      btn.addEventListener('click', openPrivacyModal);
    });
    document.getElementById('privacy-policy-close-btn')?.addEventListener('click', closePrivacyModal);
    document.getElementById('privacy-policy-done-btn')?.addEventListener('click', closePrivacyModal);
    privacyModal?.addEventListener('click', (e) => {
      if (e.target === privacyModal) closePrivacyModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (waConfirmModal && !waConfirmModal.classList.contains('hidden')) {
        closeWaConfirmModal();
      } else if (privacyModal && !privacyModal.classList.contains('hidden')) {
        closePrivacyModal();
      }
    });

    bookingTypeSelect?.addEventListener('change', () => {
      const opt = bookingTypeSelect.selectedOptions?.[0];
      if (!opt) return;
      const evDate = opt.dataset.eventDate || '';
      const evTime = opt.dataset.eventTime || '';
      if (evDate && /^\d{4}-\d{2}-\d{2}$/.test(evDate) && bookingDateEl) {
        bookingDateEl.value = evDate >= todayIso() ? evDate : todayIso();
      }
      if (evTime && bookingTimeEl) {
        const slot = mapEventTimeToBookingSlot(evTime);
        if (slot && Array.from(bookingTimeEl.options).some((o) => o.value === slot)) {
          bookingTimeEl.value = slot;
        }
      }
      updateBookingPrefillHint(evDate, evTime);
    });

    bookingForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (isBookingSubmitting) return;

      const honeypotVal = document.getElementById('booking-bot-field')?.value || '';
      if (honeypotVal.trim()) {
        return;
      }

      const nameInput = document.getElementById('booking-name');
      const phoneInput = document.getElementById('booking-phone');
      const refInput = document.getElementById('booking-ref-code');

      [nameInput, phoneInput, bookingTypeSelect, bookingDateEl, bookingTimeEl, bookingConsentEl].forEach((field) => {
        field?.removeAttribute('aria-invalid');
      });

      const name = sanitizeWhatsAppInput(nameInput?.value || '', 100);
      const rawPhone = sanitizeText(phoneInput?.value || '', 40);
      const parsedPhone = normalizeBookingPhone(rawPhone);
      const sessionType = sanitizeWhatsAppInput(bookingTypeSelect?.value || '', 160);
      const date = bookingDateEl?.value || '';
      const time = sanitizeWhatsAppInput(bookingTimeEl?.value || '', 100);
      const notes = sanitizeWhatsAppInput(document.getElementById('booking-notes')?.value || '', 400);

      if (!name || name.length < 2) {
        bookingErr.textContent = 'يرجى كتابة الاسم الكامل بشكل صحيح (حرفان على الأقل).';
        bookingErr.classList.remove('hidden');
        nameInput?.setAttribute('aria-invalid', 'true');
        nameInput?.focus();
        return;
      }

      if (!parsedPhone) {
        bookingErr.textContent = 'يرجى إدخال رقم جوال أو واتساب صحيح (أرقام فقط من 7 إلى 15 رقماً، مثال: 971501234567+).';
        bookingErr.classList.remove('hidden');
        phoneInput?.setAttribute('aria-invalid', 'true');
        phoneInput?.focus();
        return;
      }

      if (!sessionType) {
        bookingErr.textContent = 'يرجى اختيار نوع الجلسة أو البرنامج المطلوب.';
        bookingErr.classList.remove('hidden');
        bookingTypeSelect?.setAttribute('aria-invalid', 'true');
        bookingTypeSelect?.focus();
        return;
      }

      if (!isValidIsoDate(date) || date < todayIso()) {
        bookingErr.textContent = 'يرجى اختيار تاريخ من اليوم فصاعداً.';
        bookingErr.classList.remove('hidden');
        bookingDateEl?.setAttribute('aria-invalid', 'true');
        bookingDateEl?.focus();
        return;
      }

      if (!bookingConsentEl?.checked) {
        bookingErr.textContent = 'يرجى الموافقة على سياسة الخصوصية للمتابعة.';
        bookingErr.classList.remove('hidden');
        bookingConsentEl?.setAttribute('aria-invalid', 'true');
        bookingConsentEl?.focus();
        return;
      }

      bookingErr.classList.add('hidden');
      setBookingSubmitting(true);

      try {
        const refCode = makeRefCode();
        if (refInput) refInput.value = refCode;

        const selectedOpt = bookingTypeSelect?.selectedOptions?.[0];
        const eventMode = sanitizeWhatsAppInput(selectedOpt?.dataset?.eventMode || '', 40);
        const eventScheduledTime = sanitizeWhatsAppInput(selectedOpt?.dataset?.eventTime || '', 80);
        const timeLabel = eventScheduledTime || time;

        const saved = await postBooking({
          'form-name': 'booking-form',
          'bot-field': '',
          refCode,
          name,
          phone: parsedPhone.display,
          sessionType,
          date,
          time: timeLabel,
          notes,
          consent: 'yes',
        });

        const confirmRefEl = document.getElementById('confirm-ref');
        if (confirmRefEl) {
          confirmRefEl.textContent = saved
            ? `رقم الطلب: ${refCode} · تم حفظ الطلب`
            : `رقم الطلب: ${refCode} · جاهز للإرسال عبر واتساب`;
        }

        document.getElementById('confirm-details').innerHTML = `
          <p><strong>الاسم:</strong> ${escapeHtml(name)}</p>
          <p><strong>رقم التواصل:</strong> <span dir="ltr" class="inline-block tabular-nums">${escapeHtml(parsedPhone.display)}</span></p>
          <p><strong>البرنامج / الجلسة:</strong> ${escapeHtml(sessionType)}</p>
          ${eventMode ? `<p><strong>آلية الحضور:</strong> ${escapeHtml(eventMode)}</p>` : ''}
          <p><strong>الموعد المقترح:</strong> <span class="tabular-nums">${escapeHtml(formatArabicDate(date))}</span> — ${escapeHtml(timeLabel)}</p>
          ${notes ? `<p><strong>ملاحظات:</strong> ${escapeHtml(notes)}</p>` : ''}
        `;

        lastBookingRefCode = refCode;
        lastBookingSummaryText = buildBookingWhatsAppMessage({
          refCode,
          name,
          phoneDisplay: parsedPhone.display,
          sessionType,
          eventMode,
          date,
          timeLabel,
          notes,
        });

        bookingConfirm.classList.remove('hidden');
        openWaConfirmModal();
      } finally {
        setBookingSubmitting(false);
      }
    });

    document.getElementById('confirm-whatsapp-btn')?.addEventListener('click', () => {
      openWaConfirmModal();
    });

    document.getElementById('confirm-copy-btn')?.addEventListener('click', async () => {
      if (!lastBookingSummaryText) return;
      const copied = await copyTextWithFallback(lastBookingSummaryText);
      showToast(copied ? 'تم نسخ ملخص الحجز بنجاح' : 'تعذر النسخ التلقائي من المتصفح');
    });

    document.getElementById('booking-reset-btn')?.addEventListener('click', () => {
      bookingTypeSelect?.querySelectorAll('option[data-dynamic-subject="true"]').forEach((o) => o.remove());
      bookingForm.reset();
      if (bookingDateEl) {
        bookingDateEl.min = todayIso();
        bookingDateEl.value = getDefaultBookingDate();
      }
      lastBookingSummaryText = '';
      lastBookingRefCode = '';
      lastSavedKey = '';
      bookingConfirm.classList.add('hidden');
      bookingErr.classList.add('hidden');
      updateBookingPrefillHint('', '');
      document.getElementById('booking-name')?.focus();
    });
  }

  // ---------- Scroll Fade-In Reveal (Sections & Cards) ----------
  let cardRevealObserver = null;
  let cardScrollCheckBound = false;

  function revealSingleCard(card) {
    if (!card || card.classList.contains('is-visible')) return;
    card.classList.add('is-visible');
    if (cardRevealObserver) cardRevealObserver.unobserve(card);

    const delayRaw = parseInt(card.style.getPropertyValue('--card-delay') || '0', 10);
    const delayMs = Number.isFinite(delayRaw) ? delayRaw : 0;
    window.setTimeout(() => {
      card.classList.remove('is-entering');
      card.style.removeProperty('--card-delay');
    }, 720 + delayMs);
  }

  function checkVisibleCardsInViewport() {
    const triggerBottom = window.innerHeight - 16;
    document.querySelectorAll('.reveal-card:not(.is-visible)').forEach((card) => {
      const rect = card.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;
      if (rect.top <= triggerBottom) {
        revealSingleCard(card);
      }
    });
  }

  function observeRevealCards(container) {
    if (!container) return;
    const cards = Array.from(container.querySelectorAll('.reveal-card'));
    if (!cards.length) return;

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || !('IntersectionObserver' in window)) {
      cards.forEach((card) => {
        card.classList.add('is-visible');
        card.classList.remove('is-entering');
      });
      return;
    }

    document.documentElement.classList.add('reveal-ready');

    if (!cardRevealObserver) {
      cardRevealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (
              entry.isIntersecting ||
              (entry.boundingClientRect.height > 0 && entry.boundingClientRect.top < window.innerHeight)
            ) {
              revealSingleCard(entry.target);
            }
          });
        },
        {
          threshold: 0.08,
          rootMargin: '0px 0px -24px 0px',
        }
      );
    }

    if (!cardScrollCheckBound) {
      cardScrollCheckBound = true;
      let cardTicking = false;
      const onCardScroll = () => {
        if (cardTicking) return;
        cardTicking = true;
        requestAnimationFrame(() => {
          cardTicking = false;
          checkVisibleCardsInViewport();
        });
      };
      window.addEventListener('scroll', onCardScroll, { passive: true });
      window.addEventListener('resize', onCardScroll, { passive: true });
    }

    cards.forEach((card) => cardRevealObserver.observe(card));
    requestAnimationFrame(() => {
      requestAnimationFrame(checkVisibleCardsInViewport);
    });
  }

  function initScrollReveal() {
    const sections = Array.from(document.querySelectorAll('main > section, body > footer'));
    if (!sections.length) return;

    sections.forEach((sec) => {
      sec.classList.add('reveal-section');
      const container = sec.firstElementChild;
      if (!container) return;

      const directBlocks =
        container.children.length === 1 && container.firstElementChild?.classList.contains('grid')
          ? Array.from(container.firstElementChild.children)
          : Array.from(container.children);

      directBlocks.forEach((block, idx) => {
        if (block.id === 'specializations-grid' || block.id === 'certificates-grid') return;
        block.classList.add('reveal-item');
        block.style.setProperty('--reveal-delay', `${Math.min(idx, 4) * 95}ms`);
      });
    });

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || !('IntersectionObserver' in window)) {
      sections.forEach((sec) => sec.classList.add('is-visible'));
      return;
    }

    document.documentElement.classList.add('reveal-ready');

    const revealSection = (sec, observer) => {
      if (!sec || sec.classList.contains('is-visible')) return;
      sec.classList.add('is-visible');
      if (observer) observer.unobserve(sec);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
            revealSection(entry.target, observer);
          }
        });
      },
      {
        threshold: 0.04,
        rootMargin: '0px 0px -36px 0px',
      }
    );

    const revealInViewport = () => {
      const triggerBottom = window.innerHeight - 20;
      let remaining = 0;
      sections.forEach((sec) => {
        if (sec.classList.contains('is-visible')) return;
        const rect = sec.getBoundingClientRect();
        if (rect.top <= triggerBottom) {
          revealSection(sec, observer);
        } else {
          remaining += 1;
        }
      });
      return remaining;
    };

    sections.forEach((sec) => observer.observe(sec));

    requestAnimationFrame(() => {
      revealInViewport();
    });

    let scrollTicking = false;
    const onScrollFallback = () => {
      if (scrollTicking) return;
      scrollTicking = true;
      requestAnimationFrame(() => {
        scrollTicking = false;
        const remaining = revealInViewport();
        if (remaining === 0) {
          window.removeEventListener('scroll', onScrollFallback);
          window.removeEventListener('resize', onScrollFallback);
        }
      });
    };

    window.addEventListener('scroll', onScrollFallback, { passive: true });
    window.addEventListener('resize', onScrollFallback, { passive: true });
    window.addEventListener('hashchange', () => {
      requestAnimationFrame(() => {
        revealInViewport();
        checkVisibleCardsInViewport();
      });
    });
  }

  // ---------- Top Scroll Progress Bar (Layout-Read Optimized) ----------
  function initScrollProgress() {
    const track = document.getElementById('scroll-progress-track');
    const bar = document.getElementById('scroll-progress-bar');
    const badge = document.getElementById('scroll-progress-badge');
    const pctEl = document.getElementById('scroll-progress-pct');
    if (!bar || !track) return;

    const sectionTargets = [
      { id: 'faq', label: 'الأسئلة الشائعة', el: document.getElementById('faq') },
      { id: 'about', label: 'النبذة والاعتمادات', el: document.getElementById('about') },
      { id: 'programs', label: 'البرامج والمواعيد', el: document.getElementById('programs') },
      { id: 'booking', label: 'احجز جلسة', el: document.getElementById('booking') },
      { id: 'specializations', label: 'المحاور الأساسية', el: document.getElementById('specializations') },
    ].filter((item) => item.el);

    const thumbLinks = Array.from(document.querySelectorAll('#mobile-thumb-nav .thumb-nav-link')).map((link) => ({
      link,
      target: link.getAttribute('data-thumb-target') || '',
    }));

    let rafId = null;
    let hideTimer = null;
    let isHovering = false;
    let cachedMaxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    let cachedViewportThreshold = window.innerHeight * 0.35;
    let lastPct = -1;
    let lastLabelText = '';
    let lastActiveThumbKey = '';

    const refreshMetrics = () => {
      cachedMaxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      cachedViewportThreshold = window.innerHeight * 0.35;
    };

    const showBadgeTemporarily = (pct) => {
      if (!badge) return;
      if (pct <= 1 && !isHovering) {
        badge.classList.add('opacity-0');
        badge.classList.remove('opacity-100');
        return;
      }
      badge.classList.remove('opacity-0');
      badge.classList.add('opacity-100');
      if (hideTimer) window.clearTimeout(hideTimer);
      if (!isHovering) {
        hideTimer = window.setTimeout(() => {
          if (!isHovering) {
            badge.classList.add('opacity-0');
            badge.classList.remove('opacity-100');
          }
        }, 1400);
      }
    };

    const update = (fromScroll = false) => {
      rafId = null;
      if (!cachedMaxScroll) refreshMetrics();
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const progress = cachedMaxScroll > 0 ? Math.min(1, Math.max(0, scrollTop / cachedMaxScroll)) : 0;
      const pct = Math.round(progress * 100);

      bar.style.transform = `scaleX(${progress.toFixed(4)})`;
      if (pct !== lastPct) {
        lastPct = pct;
        track.setAttribute('aria-valuenow', String(pct));
      }

      let activeItem = null;
      for (let i = 0; i < sectionTargets.length; i += 1) {
        const item = sectionTargets[i];
        if (item.el.getBoundingClientRect().top <= cachedViewportThreshold) {
          activeItem = item;
          break;
        }
      }

      const activeSectionId = activeItem ? activeItem.id : '';
      const nextLabelText = pct >= 98 ? 'نهاية الصفحة' : activeItem ? activeItem.label : 'البداية';
      if (pctEl && nextLabelText !== lastLabelText) {
        lastLabelText = nextLabelText;
        pctEl.textContent = nextLabelText;
      }

      let nextThumbKey = 'top';
      if (activeSectionId === 'booking') {
        nextThumbKey = 'booking';
      } else if (activeSectionId === 'programs') {
        nextThumbKey = 'programs';
      } else if (activeSectionId === 'about' || activeSectionId === 'faq') {
        nextThumbKey = '';
      }

      if (nextThumbKey !== lastActiveThumbKey) {
        lastActiveThumbKey = nextThumbKey;
        thumbLinks.forEach(({ link, target }) => {
          const isActive = target === nextThumbKey;
          if (target === 'booking') {
            link.classList.toggle('bg-bronze/10', isActive);
          } else {
            link.classList.toggle('text-navy', isActive);
            link.classList.toggle('text-charcoal/75', !isActive);
          }
        });
      }

      if (fromScroll) {
        showBadgeTemporarily(pct);
      }
    };

    const requestUpdate = (fromScroll = false) => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => update(fromScroll));
    };

    // Interactive RTL click-to-scroll along the progress track
    track.addEventListener('click', (e) => {
      const rect = track.getBoundingClientRect();
      if (!rect.width) return;
      const ratio = Math.min(1, Math.max(0, (rect.right - e.clientX) / rect.width));
      refreshMetrics();
      window.scrollTo({
        top: Math.round(ratio * cachedMaxScroll),
        behavior: 'smooth',
      });
    });

    track.addEventListener('mouseenter', () => {
      isHovering = true;
      if (badge) {
        badge.classList.remove('opacity-0');
        badge.classList.add('opacity-100');
      }
    });

    track.addEventListener('mouseleave', () => {
      isHovering = false;
      if (badge) {
        badge.classList.add('opacity-0');
        badge.classList.remove('opacity-100');
      }
    });

    update(false);
    window.addEventListener('scroll', () => requestUpdate(true), { passive: true });
    window.addEventListener(
      'resize',
      () => {
        refreshMetrics();
        requestUpdate(false);
      },
      { passive: true }
    );
    if ('ResizeObserver' in window) {
      new ResizeObserver(() => {
        refreshMetrics();
        requestUpdate(false);
      }).observe(document.documentElement);
    }
  }

  // ---------- Interactive FAQ Accordion & Filter ----------
  function initFaqAccordion() {
    const faqList = document.getElementById('faq-list');
    const filterBar = document.getElementById('faq-filter-bar');
    if (!faqList) return;

    const items = Array.from(faqList.querySelectorAll('.faq-item'));

    const setItemOpen = (item, open) => {
      item.setAttribute('data-open', open ? 'true' : 'false');
      const trigger = item.querySelector('.faq-trigger');
      if (trigger) trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    };

    faqList.addEventListener('click', (e) => {
      const trigger = e.target.closest('.faq-trigger');
      if (!trigger) return;
      const currentItem = trigger.closest('.faq-item');
      if (!currentItem) return;

      const isCurrentlyOpen = currentItem.getAttribute('data-open') === 'true';
      items.forEach((item) => {
        if (item === currentItem) {
          setItemOpen(item, !isCurrentlyOpen);
        } else {
          setItemOpen(item, false);
        }
      });
    });

    if (filterBar) {
      const filterBtns = Array.from(filterBar.querySelectorAll('.faq-filter-btn'));
      filterBar.addEventListener('click', (e) => {
        const btn = e.target.closest('.faq-filter-btn');
        if (!btn) return;
        const selected = btn.getAttribute('data-faq-filter') || 'الكل';

        filterBtns.forEach((b) => {
          const active = b === btn;
          b.className = active
            ? 'faq-filter-btn min-h-[42px] px-3 py-2 rounded-lg text-xs font-semibold bg-navy text-white transition-colors whitespace-nowrap shrink-0'
            : 'faq-filter-btn min-h-[42px] px-3 py-2 rounded-lg text-xs font-semibold bg-sand text-charcoal/80 border border-charcoal/10 hover:border-bronze/50 transition-colors whitespace-nowrap shrink-0';
        });

        items.forEach((item) => {
          const cat = item.getAttribute('data-faq-category');
          const matches = selected === 'الكل' || cat === selected;
          item.classList.toggle('hidden', !matches);
          setItemOpen(item, false);
        });
      });
    }
  }

  // ---------- Reading Comfort Mode Toggle (نمط القراءة المريح) ----------
  function initReadingComfortToggle() {
    const STORAGE_KEY_COMFORT = 'noura_reading_comfort_v1';
    const toggles = Array.from(document.querySelectorAll('[data-reading-toggle="true"]'));
    if (!toggles.length) return;

    const applyState = (enabled, announce) => {
      document.documentElement.classList.toggle('reading-comfort', enabled);
      toggles.forEach((btn) => {
        btn.setAttribute('aria-checked', String(enabled));
        const label = enabled ? 'إيقاف نمط القراءة المريح' : 'تفعيل نمط القراءة المريح';
        btn.setAttribute('aria-label', label);
        btn.setAttribute('title', label);
      });
      try {
        localStorage.setItem(STORAGE_KEY_COMFORT, enabled ? '1' : '0');
      } catch {
        // Ignore storage quota or private-mode restriction
      }
      if (announce) {
        showToast(
          enabled
            ? 'تم تفعيل نمط القراءة المريح — خط أوضح وتباعد مريح للعين'
            : 'تم العودة إلى نمط القراءة الافتراضي'
        );
      }
    };

    let savedEnabled = false;
    try {
      savedEnabled = localStorage.getItem(STORAGE_KEY_COMFORT) === '1';
    } catch {
      savedEnabled = false;
    }
    applyState(savedEnabled, false);

    toggles.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextState = !document.documentElement.classList.contains('reading-comfort');
        applyState(nextState, true);
      });
    });
  }

  // ---------- PWA Install Prompt & Offline Connectivity Indicator ----------
  function initPWAInstallAndOffline() {
    const installButtons = Array.from(document.querySelectorAll('[data-pwa-install="true"]'));
    const iosGuideModal = document.getElementById('ios-pwa-guide-modal');
    const iosGuideClose = document.getElementById('ios-pwa-guide-close');
    const offlineBanner = document.getElementById('offline-indicator');

    const isStandalone =
      (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true;
    const ua = (window.navigator.userAgent || '').toLowerCase();
    const isIOS = /iphone|ipad|ipod/.test(ua) && !window.MSStream;
    let deferredPrompt = null;

    const syncInstallUI = () => {
      const shouldShow = !isStandalone && (Boolean(deferredPrompt) || isIOS);
      installButtons.forEach((btn) => {
        btn.classList.toggle('hidden', !shouldShow);
      });
    };

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      syncInstallUI();
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      installButtons.forEach((btn) => btn.classList.add('hidden'));
      iosGuideModal?.classList.add('hidden');
      showToast('تم تثبيت التطبيق على جهازك بنجاح');
    });

    installButtons.forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (deferredPrompt) {
          deferredPrompt.prompt();
          try {
            const choice = await deferredPrompt.userChoice;
            if (choice && choice.outcome === 'accepted') {
              deferredPrompt = null;
              syncInstallUI();
            }
          } catch {
            // Ignore prompt cancellation
          }
          return;
        }
        if (isIOS && iosGuideModal) {
          iosGuideModal.classList.remove('hidden');
          updateBodyScrollLock();
        }
      });
    });

    const closeIosGuide = () => {
      iosGuideModal?.classList.add('hidden');
      updateBodyScrollLock();
    };
    iosGuideClose?.addEventListener('click', closeIosGuide);
    iosGuideModal?.addEventListener('click', (e) => {
      if (e.target === iosGuideModal) closeIosGuide();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && iosGuideModal && !iosGuideModal.classList.contains('hidden')) {
        closeIosGuide();
      }
    });

    syncInstallUI();

    const syncOfflineStatus = (announceOnline = false) => {
      const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      if (offlineBanner) {
        offlineBanner.classList.toggle('hidden', isOnline);
      }
      if (isOnline && announceOnline) {
        showToast('تمت استعادة الاتصال بالإنترنت');
      }
    };

    window.addEventListener('online', () => syncOfflineStatus(true));
    window.addEventListener('offline', () => syncOfflineStatus(false));
    syncOfflineStatus(false);
  }

  // ---------- Warm Evening Mode Toggle (الوضع المسائي الهادئ) ----------
  function initEveningModeToggle() {
    const STORAGE_KEY_EVENING = 'noura_evening_mode_v1';
    const toggles = Array.from(document.querySelectorAll('[data-evening-toggle="true"]'));
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (!toggles.length) return;

    const applyState = (enabled, announce) => {
      document.documentElement.classList.toggle('evening-mode', enabled);
      if (themeMeta) {
        themeMeta.setAttribute('content', enabled ? '#0F1722' : '#FAF7F2');
      }
      toggles.forEach((btn) => {
        btn.setAttribute('aria-pressed', String(enabled));
        const label = enabled ? 'العودة إلى الإضاءة النهارية الدافئة' : 'تفعيل الوضع المسائي الهادئ';
        btn.setAttribute('aria-label', label);
        btn.setAttribute('title', label);
        btn.querySelectorAll('.evening-icon-moon').forEach((el) => el.classList.toggle('hidden', enabled));
        btn.querySelectorAll('.evening-icon-sun').forEach((el) => el.classList.toggle('hidden', !enabled));
        const statusEl = btn.querySelector('.evening-status-label');
        if (statusEl) statusEl.textContent = enabled ? 'مفعّل' : 'إيقاف';
      });
      try {
        localStorage.setItem(STORAGE_KEY_EVENING, enabled ? '1' : '0');
      } catch {
        // Ignore storage quota or private-mode restriction
      }
      if (announce) {
        showToast(enabled ? 'تم تفعيل الوضع المسائي الهادئ لراحة العين' : 'تمت استعادة الإضاءة النهارية الدافئة');
      }
    };

    let savedEnabled = false;
    try {
      savedEnabled = localStorage.getItem(STORAGE_KEY_EVENING) === '1';
    } catch {
      savedEnabled = false;
    }
    applyState(savedEnabled, false);

    toggles.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextState = !document.documentElement.classList.contains('evening-mode');
        applyState(nextState, true);
      });
    });
  }

  // ---------- Initialize Application ----------
  function bootstrapApp() {
    const bookingDateInput = document.getElementById('booking-date');
    if (bookingDateInput) {
      bookingDateInput.min = todayIso();
      bookingDateInput.value = getDefaultBookingDate();
    }

    bindEvents();
    initFaqAccordion();
    initReadingComfortToggle();
    initEveningModeToggle();
    initScrollReveal();
    initScrollProgress();
    initPWAInstallAndOffline();
    loadSiteContent();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrapApp);
  } else {
    bootstrapApp();
  }
})();
