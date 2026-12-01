(function () {
  'use strict';

  const API_ENDPOINT = '/.netlify/functions/admin-api';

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

  const PLATFORM_LABELS = {
    instagram: 'إنستغرام',
    snapchat: 'سناب شات',
    tiktok: 'تيك توك',
    x: 'منصة X',
    youtube: 'يوتيوب',
    linkedin: 'لينكدإن',
    telegram: 'تيليجرام',
    threads: 'ثريدز',
    facebook: 'فيسبوك',
    website: 'رابط إلكتروني',
  };

  const TEXT_PROFILE_LABELS = [
    { key: 'name', label: 'الاسم الرسمي للمدربة', multiline: false },
    { key: 'brandTitle', label: 'عنوان الشريط العلوي (الهيدر)', multiline: false },
    { key: 'tagline', label: 'الوصف المختصر أعلى الواجهة', multiline: false },
    { key: 'heroHeadline', label: 'العنوان الرئيسي (Hero)', multiline: true },
    { key: 'heroSubheadline', label: 'النص التعريفي الفرعي (Hero)', multiline: true },
    { key: 'bio', label: 'السيرة والرسالة التدريبية (نبذة)', multiline: true },
  ];

  const state = {
    user: null,
    activeTab: 'events', // events | programs | texts | contact
    textsSubTab: 'profile', // profile | specializations | skills | certificates
    searchQuery: '',
    loading: false,
    saving: false,
    data: {
      events: [],
      programs: [],
      texts: {
        profile: {},
        skills: [],
        specializations: [],
        certificates: [],
      },
      contact: {
        whatsapp: '',
        phone: '',
        showPhonePublic: false,
        showWhatsappBtn: true,
        email: '',
        showEmailPublic: true,
        socialLinks: [],
      },
    },
    modalContext: null,
    deleteContext: null,
  };

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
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

  function formatArabicDate(dateStr) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) return dateStr || '—';
    const [y, m, d] = dateStr.split('-').map(Number);
    return `${d} ${ARABIC_MONTHS[m - 1] || m} ${y}`;
  }

  function generateId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  // ---------- Toast Feedback ----------
  let toastTimer = null;
  let toastHideTimer = null;
  function showToast(message) {
    const el = document.getElementById('toast-banner');
    const textEl = document.getElementById('toast-message');
    if (!el || !textEl) return;
    textEl.textContent = message;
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
      toastHideTimer = setTimeout(() => el.classList.add('hidden'), 280);
    }, 3000);
  }

  // ---------- Evening Mode Toggle (Synced with index.html) ----------
  function initEveningModeToggle() {
    const STORAGE_KEY_EVENING = 'noura_evening_mode_v1';
    const btn = document.getElementById('admin-evening-toggle');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (!btn) return;

    const apply = (enabled) => {
      document.documentElement.classList.toggle('evening-mode', enabled);
      if (themeMeta) themeMeta.setAttribute('content', enabled ? '#0F1722' : '#FAF7F2');
      btn.setAttribute('aria-pressed', String(enabled));
      btn.querySelectorAll('.evening-icon-moon').forEach((el) => el.classList.toggle('hidden', enabled));
      btn.querySelectorAll('.evening-icon-sun').forEach((el) => el.classList.toggle('hidden', !enabled));
      try {
        localStorage.setItem(STORAGE_KEY_EVENING, enabled ? '1' : '0');
      } catch {
        // Ignore restricted storage
      }
    };

    let saved = false;
    try {
      saved = localStorage.getItem(STORAGE_KEY_EVENING) === '1';
    } catch {
      saved = false;
    }
    apply(saved);

    btn.addEventListener('click', () => {
      apply(!document.documentElement.classList.contains('evening-mode'));
    });
  }

  // ---------- API Helpers (Read Open, Write Protected via Netlify Identity JWT) ----------
  async function getFreshJwt() {
    const currentUser = window.netlifyIdentity?.currentUser?.() || state.user;
    if (!currentUser) {
      throw new Error('انتهت جلسة تسجيل الدخول. يرجى تسجيل الدخول مجدداً.');
    }
    if (typeof currentUser.jwt === 'function') {
      const jwtToken = await currentUser.jwt();
      if (jwtToken) return jwtToken;
    }
    if (currentUser.token?.access_token) {
      return currentUser.token.access_token;
    }
    throw new Error('تعذر الحصول على رمز المصادقة من Netlify Identity.');
  }

  async function fetchType(type) {
    const res = await fetch(`${API_ENDPOINT}?type=${encodeURIComponent(type)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body || !body.ok) {
      throw new Error(body?.error || `تعذر قراءة ${type} (HTTP ${res.status})`);
    }
    return body.data;
  }

  async function saveType(type, payloadData) {
    const token = await getFreshJwt();
    const res = await fetch(`${API_ENDPOINT}?type=${encodeURIComponent(type)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ data: payloadData }),
    });
    const body = await res.json().catch(() => null);
    if (res.status === 401 || res.status === 403) {
      throw new Error(body?.error || 'انتهت صلاحية جلسة المصادقة. يرجى إعادة تسجيل الدخول.');
    }
    if (!res.ok || !body || !body.ok) {
      throw new Error(body?.error || `تعذر حفظ التغييرات (HTTP ${res.status})`);
    }
    return body.data;
  }

  async function loadAllAdminData() {
    const errBanner = document.getElementById('admin-api-error');
    const errText = document.getElementById('admin-api-error-text');
    state.loading = true;
    renderWorkspace();

    try {
      const [events, programs, texts, contact] = await Promise.all([
        fetchType('events'),
        fetchType('programs'),
        fetchType('texts'),
        fetchType('contact'),
      ]);
      state.data.events = Array.isArray(events) ? events : [];
      state.data.programs = Array.isArray(programs) ? programs : [];
      state.data.texts = texts && typeof texts === 'object' ? texts : state.data.texts;
      state.data.contact = contact && typeof contact === 'object' ? contact : state.data.contact;
      errBanner?.classList.add('hidden');
    } catch (err) {
      if (errText) {
        errText.textContent = err?.message || 'تعذر الاتصال بخدمة /.netlify/functions/admin-api. تأكدي من النشر على Netlify وتفعيل Netlify Blobs.';
      }
      errBanner?.classList.remove('hidden');
    } finally {
      state.loading = false;
      renderWorkspace();
    }
  }

  // ---------- UI Helpers ----------
  function syncAuthView() {
    const gate = document.getElementById('admin-auth-gate');
    const workspace = document.getElementById('admin-workspace');
    const loginHeaderBtn = document.getElementById('header-login-btn');
    const logoutHeaderBtn = document.getElementById('header-logout-btn');
    const emailEl = document.getElementById('admin-user-email');

    const isSignedIn = Boolean(state.user);
    gate?.classList.toggle('hidden', isSignedIn);
    workspace?.classList.toggle('hidden', !isSignedIn);
    loginHeaderBtn?.classList.toggle('hidden', isSignedIn);
    logoutHeaderBtn?.classList.toggle('hidden', !isSignedIn);

    if (emailEl && state.user) {
      emailEl.textContent = state.user.email || state.user.user_metadata?.full_name || 'مسؤول معتمد';
    }
  }

  function syncTabsAndToolbar() {
    document.querySelectorAll('.admin-tab-btn').forEach((btn) => {
      const active = btn.getAttribute('data-admin-tab') === state.activeTab;
      btn.setAttribute('aria-selected', String(active));
      btn.className = active
        ? 'admin-tab-btn min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-navy text-white transition-colors whitespace-nowrap shrink-0'
        : 'admin-tab-btn min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold text-charcoal/75 hover:text-charcoal transition-colors whitespace-nowrap shrink-0';
    });

    const addBtn = document.getElementById('admin-primary-add-btn');
    const addLabel = document.getElementById('admin-primary-add-label');
    const searchWrap = document.getElementById('admin-search-wrap');

    if (searchWrap) {
      const showSearch = state.activeTab === 'events' || state.activeTab === 'programs';
      searchWrap.classList.toggle('hidden', !showSearch);
    }

    if (addBtn && addLabel) {
      if (state.activeTab === 'events') {
        addBtn.classList.remove('hidden');
        addLabel.textContent = 'إضافة موعد';
      } else if (state.activeTab === 'programs') {
        addBtn.classList.remove('hidden');
        addLabel.textContent = 'إضافة كورس';
      } else if (state.activeTab === 'texts') {
        if (state.textsSubTab === 'profile') {
          addBtn.classList.add('hidden');
        } else {
          addBtn.classList.remove('hidden');
          addLabel.textContent =
            state.textsSubTab === 'specializations'
              ? 'إضافة تخصص'
              : state.textsSubTab === 'skills'
              ? 'إضافة مهارة'
              : 'إضافة شهادة';
        }
      } else if (state.activeTab === 'contact') {
        addBtn.classList.remove('hidden');
        addLabel.textContent = 'إضافة حساب تواصل';
      }
    }
  }

  function renderSkeletonCard() {
    return `
      <div class="bg-white rounded-2xl border border-charcoal/10 overflow-hidden p-6 space-y-4">
        <div class="h-5 w-48 rounded bg-cream animate-pulse"></div>
        <div class="space-y-3">
          <div class="h-12 w-full rounded-xl bg-sand animate-pulse"></div>
          <div class="h-12 w-full rounded-xl bg-sand animate-pulse"></div>
          <div class="h-12 w-full rounded-xl bg-sand animate-pulse"></div>
        </div>
      </div>
    `;
  }

  function renderEmptyRow(colspan, text, actionType, actionLabel) {
    return `
      <tr>
        <td colspan="${colspan}" class="px-5 py-10 text-center space-y-3">
          <p class="text-sm text-charcoal/70">${escapeHtml(text)}</p>
          ${
            actionType
              ? `<button type="button" data-admin-add="${escapeHtml(actionType)}" class="inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-lg bg-bronze hover:bg-bronze-hover text-white text-xs font-semibold transition-colors">${escapeHtml(actionLabel)}</button>`
              : ''
          }
        </td>
      </tr>
    `;
  }

  function renderEventsTable() {
    const q = state.searchQuery.trim().toLowerCase();
    const courseMap = new Map((state.data.programs || []).map((p) => [p.id, p.title]));
    const rows = [...(state.data.events || [])]
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
      .filter((ev) => !q || `${ev.title} ${ev.type} ${ev.mode} ${ev.date}`.toLowerCase().includes(q));

    return `
      <article class="bg-white rounded-2xl border border-charcoal/10 overflow-hidden transition-colors hover:border-bronze/50">
        <div class="p-5 sm:p-6 border-b border-charcoal/10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2 text-xs text-botanical font-medium mb-1">
              <span>التقويم والفعاليات</span>
              <span aria-hidden="true">·</span>
              <span class="tabular-nums text-charcoal/65">${rows.length} موعد</span>
            </div>
            <h2 class="font-display font-bold text-lg sm:text-xl text-charcoal">جدول المواعيد والفعاليات</h2>
          </div>
          <button
            type="button"
            data-admin-add="event"
            class="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-bronze hover:bg-bronze-hover text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <span>+ إضافة موعد</span>
          </button>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full min-w-[720px] text-right border-collapse">
            <thead>
              <tr class="bg-cream/65 border-b border-charcoal/10 text-xs font-semibold text-botanical">
                <th class="py-3.5 px-5">العنوان والتصنيف</th>
                <th class="py-3.5 px-4">التاريخ والوقت</th>
                <th class="py-3.5 px-4">آلية الحضور</th>
                <th class="py-3.5 px-4">البرنامج المرتبط</th>
                <th class="py-3.5 px-5 text-left">الإجراءات</th>
              </tr>
            </thead>
            <tbody class="text-sm">
              ${
                rows.length
                  ? rows
                      .map((ev) => {
                        const linkedTitle = ev.courseId ? courseMap.get(ev.courseId) || ev.courseId : 'غير مرتبط';
                        return `
                          <tr class="border-b border-charcoal/10 last:border-b-0 hover:bg-sand/60 transition-colors">
                            <td class="py-4 px-5 align-top">
                              <p class="font-display font-bold text-charcoal">${escapeHtml(ev.title)}</p>
                              <p class="text-xs text-botanical mt-1">${escapeHtml(ev.type || 'ورشة')}${ev.notes ? ` · <span class="text-charcoal/65">${escapeHtml(ev.notes.slice(0, 75))}${ev.notes.length > 75 ? '...' : ''}</span>` : ''}</p>
                            </td>
                            <td class="py-4 px-4 align-top whitespace-nowrap">
                              <span class="block font-semibold text-charcoal tabular-nums">${escapeHtml(formatArabicDate(ev.date))}</span>
                              <span class="block text-xs text-charcoal/65 mt-0.5 tabular-nums">${escapeHtml(ev.time || '—')}</span>
                            </td>
                            <td class="py-4 px-4 align-top whitespace-nowrap text-charcoal/85">
                              ${escapeHtml(ev.mode || 'أونلاين')}
                            </td>
                            <td class="py-4 px-4 align-top text-xs text-charcoal/75">
                              ${escapeHtml(linkedTitle)}
                            </td>
                            <td class="py-4 px-5 align-top whitespace-nowrap text-left">
                              <div class="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  data-admin-edit="event"
                                  data-id="${escapeHtml(ev.id)}"
                                  class="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-charcoal/15 bg-white hover:border-bronze hover:text-bronze text-xs font-semibold text-charcoal transition-colors"
                                >
                                  تعديل
                                </button>
                                <button
                                  type="button"
                                  data-admin-delete="event"
                                  data-id="${escapeHtml(ev.id)}"
                                  class="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-red-200 bg-red-50/70 hover:bg-red-100 text-xs font-semibold text-red-700 transition-colors"
                                >
                                  حذف
                                </button>
                              </div>
                            </td>
                          </tr>
                        `;
                      })
                      .join('')
                  : renderEmptyRow(5, 'لا توجد مواعيد مطابقة حالياً.', 'event', 'إضافة أول موعد')
              }
            </tbody>
          </table>
        </div>
      </article>
    `;
  }

  function renderProgramsTable() {
    const q = state.searchQuery.trim().toLowerCase();
    const rows = (state.data.programs || []).filter(
      (c) => !q || `${c.title} ${c.type} ${c.duration} ${c.description}`.toLowerCase().includes(q)
    );

    return `
      <article class="bg-white rounded-2xl border border-charcoal/10 overflow-hidden transition-colors hover:border-bronze/50">
        <div class="p-5 sm:p-6 border-b border-charcoal/10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2 text-xs text-botanical font-medium mb-1">
              <span>التدريب والتطوير الشخصي</span>
              <span aria-hidden="true">·</span>
              <span class="tabular-nums text-charcoal/65">${rows.length} برنامج</span>
            </div>
            <h2 class="font-display font-bold text-lg sm:text-xl text-charcoal">جدول الكورسات وورش العمل</h2>
          </div>
          <button
            type="button"
            data-admin-add="program"
            class="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-bronze hover:bg-bronze-hover text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <span>+ إضافة كورس</span>
          </button>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full min-w-[760px] text-right border-collapse">
            <thead>
              <tr class="bg-cream/65 border-b border-charcoal/10 text-xs font-semibold text-botanical">
                <th class="py-3.5 px-5">البرنامج التدريبي</th>
                <th class="py-3.5 px-4">التصنيف والمدة</th>
                <th class="py-3.5 px-4">الوصف</th>
                <th class="py-3.5 px-4">رابط التسجيل</th>
                <th class="py-3.5 px-5 text-left">الإجراءات</th>
              </tr>
            </thead>
            <tbody class="text-sm">
              ${
                rows.length
                  ? rows
                      .map((course) => {
                        const urlText = course.registrationUrl === '#booking' ? 'نموذج الحجز الداخلي' : course.registrationUrl || '#booking';
                        return `
                          <tr class="border-b border-charcoal/10 last:border-b-0 hover:bg-sand/60 transition-colors">
                            <td class="py-4 px-5 align-top">
                              <p class="font-display font-bold text-charcoal">${escapeHtml(course.title)}</p>
                            </td>
                            <td class="py-4 px-4 align-top whitespace-nowrap">
                              <span class="block text-xs font-semibold text-botanical">${escapeHtml(course.type || 'كورس')}</span>
                              <span class="block text-xs text-charcoal/65 mt-0.5">${escapeHtml(course.duration || '—')}</span>
                            </td>
                            <td class="py-4 px-4 align-top max-w-md text-xs sm:text-sm text-charcoal/80 leading-relaxed">
                              ${escapeHtml(course.description)}
                            </td>
                            <td class="py-4 px-4 align-top text-xs text-charcoal/70 whitespace-nowrap" dir="ltr">
                              ${escapeHtml(urlText)}
                            </td>
                            <td class="py-4 px-5 align-top whitespace-nowrap text-left">
                              <div class="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  data-admin-edit="program"
                                  data-id="${escapeHtml(course.id)}"
                                  class="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-charcoal/15 bg-white hover:border-bronze hover:text-bronze text-xs font-semibold text-charcoal transition-colors"
                                >
                                  تعديل
                                </button>
                                <button
                                  type="button"
                                  data-admin-delete="program"
                                  data-id="${escapeHtml(course.id)}"
                                  class="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-red-200 bg-red-50/70 hover:bg-red-100 text-xs font-semibold text-red-700 transition-colors"
                                >
                                  حذف
                                </button>
                              </div>
                            </td>
                          </tr>
                        `;
                      })
                      .join('')
                  : renderEmptyRow(5, 'لا توجد كورسات أو برامج مطابقة حالياً.', 'program', 'إضافة أول كورس')
              }
            </tbody>
          </table>
        </div>
      </article>
    `;
  }

  function renderTextsSection() {
    const texts = state.data.texts || {};
    const sub = state.textsSubTab || 'profile';

    const subTabsBar = `
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" data-texts-sub="profile" class="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${sub === 'profile' ? 'bg-navy text-white' : 'bg-sand text-charcoal/80 border border-charcoal/10 hover:border-bronze/50'}">
          النصوص الرئيسية
        </button>
        <button type="button" data-texts-sub="specializations" class="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${sub === 'specializations' ? 'bg-navy text-white' : 'bg-sand text-charcoal/80 border border-charcoal/10 hover:border-bronze/50'}">
          التخصصات
        </button>
        <button type="button" data-texts-sub="skills" class="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${sub === 'skills' ? 'bg-navy text-white' : 'bg-sand text-charcoal/80 border border-charcoal/10 hover:border-bronze/50'}">
          المهارات
        </button>
        <button type="button" data-texts-sub="certificates" class="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${sub === 'certificates' ? 'bg-navy text-white' : 'bg-sand text-charcoal/80 border border-charcoal/10 hover:border-bronze/50'}">
          الشهادات
        </button>
      </div>
    `;

    if (sub === 'profile') {
      const profile = texts.profile || {};
      return `
        <article class="bg-white rounded-2xl border border-charcoal/10 overflow-hidden transition-colors hover:border-bronze/50">
          <div class="p-5 sm:p-6 border-b border-charcoal/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div class="text-xs text-botanical font-medium mb-1">الواجهة الرئيسية والنبذة</div>
              <h2 class="font-display font-bold text-lg sm:text-xl text-charcoal">إدارة النصوص التعريفية</h2>
            </div>
            ${subTabsBar}
          </div>

          <div class="overflow-x-auto">
            <table class="w-full min-w-[680px] text-right border-collapse">
              <thead>
                <tr class="bg-cream/65 border-b border-charcoal/10 text-xs font-semibold text-botanical">
                  <th class="py-3.5 px-5 w-56">موضع النص</th>
                  <th class="py-3.5 px-4">المحتوى الحالي</th>
                  <th class="py-3.5 px-5 text-left w-36">الإجراء</th>
                </tr>
              </thead>
              <tbody class="text-sm">
                ${TEXT_PROFILE_LABELS.map((item) => {
                  const val = profile[item.key] || '';
                  return `
                    <tr class="border-b border-charcoal/10 last:border-b-0 hover:bg-sand/60 transition-colors">
                      <td class="py-4 px-5 align-top font-display font-bold text-charcoal">
                        ${escapeHtml(item.label)}
                      </td>
                      <td class="py-4 px-4 align-top text-charcoal/80 leading-relaxed whitespace-pre-line">
                        ${escapeHtml(val || '—')}
                      </td>
                      <td class="py-4 px-5 align-top text-left whitespace-nowrap">
                        <button
                          type="button"
                          data-admin-edit="profile-field"
                          data-id="${escapeHtml(item.key)}"
                          class="min-h-[38px] px-4 py-1.5 rounded-lg border border-charcoal/15 bg-white hover:border-bronze hover:text-bronze text-xs font-semibold text-charcoal transition-colors"
                        >
                          تعديل
                        </button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </article>
      `;
    }

    if (sub === 'specializations') {
      const specs = Array.isArray(texts.specializations) ? texts.specializations : [];
      return `
        <article class="bg-white rounded-2xl border border-charcoal/10 overflow-hidden transition-colors hover:border-bronze/50">
          <div class="p-5 sm:p-6 border-b border-charcoal/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div class="text-xs text-botanical font-medium mb-1">محاور الكوتشينج · <span class="tabular-nums">${specs.length} تخصص</span></div>
              <h2 class="font-display font-bold text-lg sm:text-xl text-charcoal">جدول التخصصات</h2>
            </div>
            <div class="flex flex-wrap items-center gap-3">
              ${subTabsBar}
              <button type="button" data-admin-add="specialization" class="min-h-[38px] px-4 py-1.5 rounded-lg bg-bronze hover:bg-bronze-hover text-white text-xs font-semibold transition-colors whitespace-nowrap">
                + إضافة تخصص
              </button>
            </div>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full min-w-[680px] text-right border-collapse">
              <thead>
                <tr class="bg-cream/65 border-b border-charcoal/10 text-xs font-semibold text-botanical">
                  <th class="py-3.5 px-5">العنوان والمحاور</th>
                  <th class="py-3.5 px-4">الوصف</th>
                  <th class="py-3.5 px-5 text-left">الإجراءات</th>
                </tr>
              </thead>
              <tbody class="text-sm">
                ${
                  specs.length
                    ? specs
                        .map(
                          (sp) => `
                          <tr class="border-b border-charcoal/10 last:border-b-0 hover:bg-sand/60 transition-colors">
                            <td class="py-4 px-5 align-top">
                              <p class="font-display font-bold text-charcoal">${escapeHtml(sp.title)}</p>
                              <p class="text-xs text-botanical mt-1">${escapeHtml(sp.focus || '')}</p>
                            </td>
                            <td class="py-4 px-4 align-top text-xs sm:text-sm text-charcoal/80 leading-relaxed max-w-lg">
                              ${escapeHtml(sp.description)}
                            </td>
                            <td class="py-4 px-5 align-top text-left whitespace-nowrap">
                              <div class="inline-flex items-center gap-2">
                                <button type="button" data-admin-edit="specialization" data-id="${escapeHtml(sp.id)}" class="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-charcoal/15 bg-white hover:border-bronze hover:text-bronze text-xs font-semibold text-charcoal transition-colors">تعديل</button>
                                <button type="button" data-admin-delete="specialization" data-id="${escapeHtml(sp.id)}" class="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-red-200 bg-red-50/70 hover:bg-red-100 text-xs font-semibold text-red-700 transition-colors">حذف</button>
                              </div>
                            </td>
                          </tr>
                        `
                        )
                        .join('')
                    : renderEmptyRow(3, 'لا توجد تخصصات مضافة حالياً.', 'specialization', 'إضافة تخصص')
                }
              </tbody>
            </table>
          </div>
        </article>
      `;
    }

    if (sub === 'skills') {
      const skills = Array.isArray(texts.skills) ? texts.skills : [];
      return `
        <article class="bg-white rounded-2xl border border-charcoal/10 overflow-hidden transition-colors hover:border-bronze/50">
          <div class="p-5 sm:p-6 border-b border-charcoal/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div class="text-xs text-botanical font-medium mb-1">الكفاءات الإرشادية · <span class="tabular-nums">${skills.length} مهارة</span></div>
              <h2 class="font-display font-bold text-lg sm:text-xl text-charcoal">جدول المهارات</h2>
            </div>
            <div class="flex flex-wrap items-center gap-3">
              ${subTabsBar}
              <button type="button" data-admin-add="skill" class="min-h-[38px] px-4 py-1.5 rounded-lg bg-bronze hover:bg-bronze-hover text-white text-xs font-semibold transition-colors whitespace-nowrap">
                + إضافة مهارة
              </button>
            </div>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full min-w-[540px] text-right border-collapse">
              <thead>
                <tr class="bg-cream/65 border-b border-charcoal/10 text-xs font-semibold text-botanical">
                  <th class="py-3.5 px-5 w-20">#</th>
                  <th class="py-3.5 px-4">المهارة / الكفاءة</th>
                  <th class="py-3.5 px-5 text-left">الإجراءات</th>
                </tr>
              </thead>
              <tbody class="text-sm">
                ${
                  skills.length
                    ? skills
                        .map(
                          (sk, idx) => `
                          <tr class="border-b border-charcoal/10 last:border-b-0 hover:bg-sand/60 transition-colors">
                            <td class="py-3.5 px-5 font-bold text-bronze tabular-nums">${String(idx + 1).padStart(2, '0')}</td>
                            <td class="py-3.5 px-4 font-medium text-charcoal">${escapeHtml(sk)}</td>
                            <td class="py-3.5 px-5 text-left whitespace-nowrap">
                              <div class="inline-flex items-center gap-2">
                                <button type="button" data-admin-edit="skill" data-id="${idx}" class="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-charcoal/15 bg-white hover:border-bronze hover:text-bronze text-xs font-semibold text-charcoal transition-colors">تعديل</button>
                                <button type="button" data-admin-delete="skill" data-id="${idx}" class="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-red-200 bg-red-50/70 hover:bg-red-100 text-xs font-semibold text-red-700 transition-colors">حذف</button>
                              </div>
                            </td>
                          </tr>
                        `
                        )
                        .join('')
                    : renderEmptyRow(3, 'لا توجد مهارات مضافة حالياً.', 'skill', 'إضافة مهارة')
                }
              </tbody>
            </table>
          </div>
        </article>
      `;
    }

    // certificates
    const certs = Array.isArray(texts.certificates) ? texts.certificates : [];
    return `
      <article class="bg-white rounded-2xl border border-charcoal/10 overflow-hidden transition-colors hover:border-bronze/50">
        <div class="p-5 sm:p-6 border-b border-charcoal/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div class="text-xs text-botanical font-medium mb-1">الشهادات والاعتمادات · <span class="tabular-nums">${certs.length} شهادة</span></div>
            <h2 class="font-display font-bold text-lg sm:text-xl text-charcoal">جدول الشهادات والاعتمادات</h2>
          </div>
          <div class="flex flex-wrap items-center gap-3">
            ${subTabsBar}
            <button type="button" data-admin-add="certificate" class="min-h-[38px] px-4 py-1.5 rounded-lg bg-bronze hover:bg-bronze-hover text-white text-xs font-semibold transition-colors whitespace-nowrap">
              + إضافة شهادة
            </button>
          </div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[700px] text-right border-collapse">
            <thead>
              <tr class="bg-cream/65 border-b border-charcoal/10 text-xs font-semibold text-botanical">
                <th class="py-3.5 px-5">الشهادة والجهة المانحة</th>
                <th class="py-3.5 px-4">السنة</th>
                <th class="py-3.5 px-4">الوصف</th>
                <th class="py-3.5 px-5 text-left">الإجراءات</th>
              </tr>
            </thead>
            <tbody class="text-sm">
              ${
                certs.length
                  ? certs
                      .map(
                        (c) => `
                        <tr class="border-b border-charcoal/10 last:border-b-0 hover:bg-sand/60 transition-colors">
                          <td class="py-4 px-5 align-top">
                            <p class="font-display font-bold text-charcoal">${escapeHtml(c.title)}</p>
                            <p class="text-xs text-botanical mt-1">${escapeHtml(c.issuer)}</p>
                          </td>
                          <td class="py-4 px-4 align-top tabular-nums text-charcoal/85 whitespace-nowrap">${escapeHtml(c.year || '—')}</td>
                          <td class="py-4 px-4 align-top text-xs sm:text-sm text-charcoal/75 max-w-md">${escapeHtml(c.description || '')}</td>
                          <td class="py-4 px-5 align-top text-left whitespace-nowrap">
                            <div class="inline-flex items-center gap-2">
                              <button type="button" data-admin-edit="certificate" data-id="${escapeHtml(c.id)}" class="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-charcoal/15 bg-white hover:border-bronze hover:text-bronze text-xs font-semibold text-charcoal transition-colors">تعديل</button>
                              <button type="button" data-admin-delete="certificate" data-id="${escapeHtml(c.id)}" class="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-red-200 bg-red-50/70 hover:bg-red-100 text-xs font-semibold text-red-700 transition-colors">حذف</button>
                            </div>
                          </td>
                        </tr>
                      `
                      )
                      .join('')
                  : renderEmptyRow(4, 'لا توجد شهادات مضافة حالياً.', 'certificate', 'إضافة شهادة')
              }
            </tbody>
          </table>
        </div>
      </article>
    `;
  }

  function renderContactSection() {
    const contact = state.data.contact || {};
    const socials = Array.isArray(contact.socialLinks) ? contact.socialLinks : [];

    const contactRows = [
      {
        key: 'whatsapp',
        label: 'رقم الواتساب الرسمي',
        value: contact.whatsapp ? `+${contact.whatsapp}` : 'غير محدد',
        status: contact.showWhatsappBtn !== false ? 'ظاهر في الأزرار' : 'مخفي',
        ltr: true,
      },
      {
        key: 'phone',
        label: 'رقم الهاتف المباشر',
        value: contact.phone ? `+${contact.phone}` : 'غير محدد',
        status: contact.showPhonePublic ? 'ظاهر في التذييل' : 'مخفي في التذييل',
        ltr: true,
      },
      {
        key: 'email',
        label: 'البريد الإلكتروني الرسمي',
        value: contact.email || 'غير محدد',
        status: contact.showEmailPublic !== false ? 'ظاهر في التذييل' : 'مخفي في التذييل',
        ltr: true,
      },
    ];

    return `
      <article class="bg-white rounded-2xl border border-charcoal/10 overflow-hidden transition-colors hover:border-bronze/50">
        <div class="p-5 sm:p-6 border-b border-charcoal/10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="text-xs text-botanical font-medium mb-1">قنوات الاستشارة والحجز</div>
            <h2 class="font-display font-bold text-lg sm:text-xl text-charcoal">إعدادات التواصل المباشر</h2>
          </div>
          <button
            type="button"
            data-admin-edit="contact-settings"
            data-id="main"
            class="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-bronze hover:bg-bronze-hover text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
          >
            تعديل بيانات التواصل
          </button>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full min-w-[600px] text-right border-collapse">
            <thead>
              <tr class="bg-cream/65 border-b border-charcoal/10 text-xs font-semibold text-botanical">
                <th class="py-3.5 px-5">القناة</th>
                <th class="py-3.5 px-4">القيمة المعتمدة</th>
                <th class="py-3.5 px-4">حالة الظهور</th>
                <th class="py-3.5 px-5 text-left">الإجراء</th>
              </tr>
            </thead>
            <tbody class="text-sm">
              ${contactRows
                .map(
                  (r) => `
                  <tr class="border-b border-charcoal/10 last:border-b-0 hover:bg-sand/60 transition-colors">
                    <td class="py-4 px-5 font-display font-bold text-charcoal">${escapeHtml(r.label)}</td>
                    <td class="py-4 px-4 tabular-nums text-charcoal/85" ${r.ltr ? 'dir="ltr"' : ''}>${escapeHtml(r.value)}</td>
                    <td class="py-4 px-4 text-xs font-medium text-botanical">${escapeHtml(r.status)}</td>
                    <td class="py-4 px-5 text-left whitespace-nowrap">
                      <button
                        type="button"
                        data-admin-edit="contact-settings"
                        data-id="${escapeHtml(r.key)}"
                        class="min-h-[38px] px-4 py-1.5 rounded-lg border border-charcoal/15 bg-white hover:border-bronze hover:text-bronze text-xs font-semibold text-charcoal transition-colors"
                      >
                        تعديل
                      </button>
                    </td>
                  </tr>
                `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </article>

      <article class="bg-white rounded-2xl border border-charcoal/10 overflow-hidden transition-colors hover:border-bronze/50">
        <div class="p-5 sm:p-6 border-b border-charcoal/10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="text-xs text-botanical font-medium mb-1">روابط المنصات · <span class="tabular-nums">${socials.length} حساب</span></div>
            <h2 class="font-display font-bold text-lg sm:text-xl text-charcoal">حسابات التواصل الاجتماعي</h2>
          </div>
          <button
            type="button"
            data-admin-add="social"
            class="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-bronze hover:bg-bronze-hover text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <span>+ إضافة حساب تواصل</span>
          </button>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full min-w-[660px] text-right border-collapse">
            <thead>
              <tr class="bg-cream/65 border-b border-charcoal/10 text-xs font-semibold text-botanical">
                <th class="py-3.5 px-5">المنصة</th>
                <th class="py-3.5 px-4">الاسم / المعرّف</th>
                <th class="py-3.5 px-4">الرابط</th>
                <th class="py-3.5 px-4">الظهور</th>
                <th class="py-3.5 px-5 text-left">الإجراءات</th>
              </tr>
            </thead>
            <tbody class="text-sm">
              ${
                socials.length
                  ? socials
                      .map((soc) => {
                        const platLabel = PLATFORM_LABELS[soc.platform] || soc.platform;
                        const safeHref = sanitizeUrl(soc.url);
                        return `
                          <tr class="border-b border-charcoal/10 last:border-b-0 hover:bg-sand/60 transition-colors">
                            <td class="py-4 px-5 font-display font-bold text-charcoal">${escapeHtml(platLabel)}</td>
                            <td class="py-4 px-4 text-charcoal/85" dir="ltr">${escapeHtml(soc.label || '—')}</td>
                            <td class="py-4 px-4 text-xs text-bronze max-w-xs truncate" dir="ltr">
                              ${
                                safeHref
                                  ? `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer" class="hover:underline">${escapeHtml(safeHref)}</a>`
                                  : '—'
                              }
                            </td>
                            <td class="py-4 px-4 text-xs font-medium ${soc.visible !== false ? 'text-botanical' : 'text-charcoal/55'}">
                              ${soc.visible !== false ? 'ظاهر' : 'مخفي'}
                            </td>
                            <td class="py-4 px-5 text-left whitespace-nowrap">
                              <div class="inline-flex items-center gap-2">
                                <button type="button" data-admin-edit="social" data-id="${escapeHtml(soc.id)}" class="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-charcoal/15 bg-white hover:border-bronze hover:text-bronze text-xs font-semibold text-charcoal transition-colors">تعديل</button>
                                <button type="button" data-admin-delete="social" data-id="${escapeHtml(soc.id)}" class="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-red-200 bg-red-50/70 hover:bg-red-100 text-xs font-semibold text-red-700 transition-colors">حذف</button>
                              </div>
                            </td>
                          </tr>
                        `;
                      })
                      .join('')
                  : renderEmptyRow(5, 'لا توجد حسابات تواصل مضافة حالياً.', 'social', 'إضافة حساب تواصل')
              }
            </tbody>
          </table>
        </div>
      </article>
    `;
  }

  function renderWorkspace() {
    syncTabsAndToolbar();
    const container = document.getElementById('admin-tab-content');
    if (!container) return;
    if (state.loading) {
      container.innerHTML = renderSkeletonCard();
      return;
    }
    if (state.activeTab === 'events') {
      container.innerHTML = renderEventsTable();
    } else if (state.activeTab === 'programs') {
      container.innerHTML = renderProgramsTable();
    } else if (state.activeTab === 'texts') {
      container.innerHTML = renderTextsSection();
    } else if (state.activeTab === 'contact') {
      container.innerHTML = renderContactSection();
    }
  }

  // ---------- Modals (Same Editorial Form Style as index.html) ----------
  const INPUT_CLS =
    'w-full min-h-[46px] px-3.5 py-2.5 rounded-lg border border-charcoal/20 bg-sand/50 text-charcoal text-base sm:text-sm focus:outline-none focus:border-bronze focus:bg-white transition-colors';
  const LABEL_CLS = 'block text-xs font-semibold text-charcoal mb-1.5';

  function fieldHtml(name, label, value, opts = {}) {
    const id = `modal-field-${name}`;
    const requiredStar = opts.required ? ' <span class="text-bronze">*</span>' : '';
    const dirAttr = opts.ltr ? ' dir="ltr"' : '';
    const alignCls = opts.ltr ? ' text-left tabular-nums' : '';

    if (opts.type === 'textarea') {
      return `
        <div>
          <label for="${id}" class="${LABEL_CLS}">${escapeHtml(label)}${requiredStar}</label>
          <textarea id="${id}" name="${escapeHtml(name)}" rows="${opts.rows || 4}" ${opts.required ? 'required' : ''} class="${INPUT_CLS} min-h-[100px] resize-y" placeholder="${escapeHtml(opts.placeholder || '')}">${escapeHtml(value || '')}</textarea>
        </div>
      `;
    }
    if (opts.type === 'select') {
      return `
        <div>
          <label for="${id}" class="${LABEL_CLS}">${escapeHtml(label)}${requiredStar}</label>
          <select id="${id}" name="${escapeHtml(name)}" class="${INPUT_CLS}">
            ${(opts.options || [])
              .map((o) => {
                const optVal = typeof o === 'string' ? o : o.value;
                const optLbl = typeof o === 'string' ? o : o.label;
                const selected = String(optVal) === String(value ?? '') ? ' selected' : '';
                return `<option value="${escapeHtml(optVal)}"${selected}>${escapeHtml(optLbl)}</option>`;
              })
              .join('')}
          </select>
        </div>
      `;
    }
    if (opts.type === 'checkbox') {
      return `
        <label for="${id}" class="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-sand/70 border border-charcoal/10 cursor-pointer">
          <span class="text-xs sm:text-sm font-medium text-charcoal">${escapeHtml(label)}</span>
          <input id="${id}" name="${escapeHtml(name)}" type="checkbox" ${value ? 'checked' : ''} class="w-4 h-4 accent-bronze rounded shrink-0" />
        </label>
      `;
    }
    return `
      <div>
        <label for="${id}" class="${LABEL_CLS}">${escapeHtml(label)}${requiredStar}</label>
        <input id="${id}" name="${escapeHtml(name)}" type="${escapeHtml(opts.type || 'text')}" value="${escapeHtml(value || '')}" ${opts.required ? 'required' : ''}${dirAttr} placeholder="${escapeHtml(opts.placeholder || '')}" class="${INPUT_CLS}${alignCls}" />
      </div>
    `;
  }

  function setModalSaving(isSaving) {
    state.saving = Boolean(isSaving);
    const btn = document.getElementById('admin-modal-save-btn');
    const lbl = document.getElementById('admin-modal-save-label');
    const spinner = document.getElementById('admin-modal-spinner');
    if (btn) btn.disabled = state.saving;
    if (lbl) lbl.textContent = state.saving ? 'جاري الحفظ...' : 'حفظ التغييرات';
    spinner?.classList.toggle('hidden', !state.saving);
  }

  function openEditModal(kind, mode, id) {
    const modal = document.getElementById('admin-edit-modal');
    const titleEl = document.getElementById('admin-modal-title');
    const subEl = document.getElementById('admin-modal-subtitle');
    const fieldsEl = document.getElementById('admin-modal-fields');
    const errEl = document.getElementById('admin-modal-error');
    if (!modal || !fieldsEl) return;

    errEl?.classList.add('hidden');
    setModalSaving(false);
    state.modalContext = { kind, mode, id };

    let html = '';
    if (kind === 'event') {
      const ev = mode === 'edit' ? state.data.events.find((x) => x.id === id) || {} : {};
      titleEl.textContent = mode === 'edit' ? 'تعديل الموعد' : 'إضافة موعد جديد';
      subEl.textContent = 'يتم مزامنة المواعيد تلقائياً مع التقويم التفاعلي في الموقع';
      const courseOpts = [
        { value: '', label: 'بدون ربط بكورس محدد' },
        ...(state.data.programs || []).map((c) => ({ value: c.id, label: c.title })),
      ];
      html = `
        ${fieldHtml('title', 'عنوان الفعالية / الموعد', ev.title || '', { required: true, placeholder: 'مثال: ورشة استعادة السكينة' })}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          ${fieldHtml('type', 'النوع', ev.type || 'ورشة', { type: 'select', options: ['ورشة', 'كورس', 'إيفنت', 'جلسة جماعية'] })}
          ${fieldHtml('mode', 'آلية الحضور', ev.mode || 'أونلاين', { type: 'select', options: ['حضوري', 'أونلاين', 'حضوري وأونلاين'] })}
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          ${fieldHtml('date', 'التاريخ', ev.date || new Date().toISOString().slice(0, 10), { type: 'date', required: true, ltr: true })}
          ${fieldHtml('time', 'الوقت', ev.time || '6:00 مساءً - 8:00 مساءً', { placeholder: '5:30 مساءً - 8:00 مساءً' })}
        </div>
        ${fieldHtml('courseId', 'ربط بكورس أو برنامج', ev.courseId || '', { type: 'select', options: courseOpts })}
        ${fieldHtml('notes', 'تفاصيل وملاحظات', ev.notes || '', { type: 'textarea', rows: 3 })}
      `;
    } else if (kind === 'program') {
      const cr = mode === 'edit' ? state.data.programs.find((x) => x.id === id) || {} : {};
      titleEl.textContent = mode === 'edit' ? 'تعديل الكورس أو البرنامج' : 'إضافة كورس أو برنامج جديد';
      subEl.textContent = 'تظهر البيانات في قسم الكورسات وورش العمل النشطة';
      html = `
        ${fieldHtml('title', 'عنوان الكورس / الورشة', cr.title || '', { required: true })}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          ${fieldHtml('type', 'التصنيف', cr.type || 'كورس', { type: 'select', options: ['كورس', 'ورشة', 'جلسة', 'برنامج'] })}
          ${fieldHtml('duration', 'المدة / الصيغة', cr.duration || 'برنامج عملي · حضوري وأونلاين')}
        </div>
        ${fieldHtml('description', 'الوصف التفصيلي', cr.description || '', { type: 'textarea', rows: 4, required: true })}
        ${fieldHtml('registrationUrl', 'رابط التسجيل (اتركه #booking للحجز عبر الموقع)', cr.registrationUrl || '#booking', { ltr: true })}
      `;
    } else if (kind === 'profile-field') {
      const meta = TEXT_PROFILE_LABELS.find((x) => x.key === id) || TEXT_PROFILE_LABELS[0];
      const currentVal = state.data.texts?.profile?.[meta.key] || '';
      titleEl.textContent = `تعديل: ${meta.label}`;
      subEl.textContent = 'يُحدّث النص فوراً في الواجهة الرئيسية للموقع';
      html = fieldHtml('value', meta.label, currentVal, {
        type: meta.multiline ? 'textarea' : 'text',
        rows: meta.key === 'bio' ? 7 : 3,
        required: meta.key === 'name' || meta.key === 'brandTitle',
      });
    } else if (kind === 'specialization') {
      const sp = mode === 'edit' ? (state.data.texts?.specializations || []).find((x) => x.id === id) || {} : {};
      titleEl.textContent = mode === 'edit' ? 'تعديل التخصص' : 'إضافة تخصص جديد';
      subEl.textContent = 'محاور الكوتشينج والتوجيه الحياتي';
      html = `
        ${fieldHtml('title', 'عنوان التخصص', sp.title || '', { required: true })}
        ${fieldHtml('focus', 'الكلمات المفتاحية للمحور', sp.focus || '', { placeholder: 'مثال: الوعي العاطفي · الحدود الصحية' })}
        ${fieldHtml('description', 'وصف التخصص', sp.description || '', { type: 'textarea', rows: 4, required: true })}
      `;
    } else if (kind === 'skill') {
      const idx = mode === 'edit' ? Number(id) : -1;
      const currentSkill = idx >= 0 ? (state.data.texts?.skills || [])[idx] || '' : '';
      titleEl.textContent = mode === 'edit' ? 'تعديل المهارة' : 'إضافة مهارة جديدة';
      subEl.textContent = 'المهارات والكفاءات الإرشادية والتدريبية';
      html = fieldHtml('value', 'نص المهارة أو الكفاءة', currentSkill, { required: true });
    } else if (kind === 'certificate') {
      const cert = mode === 'edit' ? (state.data.texts?.certificates || []).find((x) => x.id === id) || {} : {};
      titleEl.textContent = mode === 'edit' ? 'تعديل الشهادة' : 'إضافة شهادة جديدة';
      subEl.textContent = 'قسم الشهادات والاعتمادات التدريبية';
      html = `
        ${fieldHtml('title', 'عنوان الشهادة أو الاعتماد', cert.title || '', { required: true })}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          ${fieldHtml('issuer', 'الجهة المانحة', cert.issuer || '', { required: true })}
          ${fieldHtml('year', 'سنة الاعتماد', cert.year || String(new Date().getFullYear()), { ltr: true })}
        </div>
        ${fieldHtml('description', 'نبذة عن الشهادة', cert.description || '', { type: 'textarea', rows: 3 })}
      `;
    } else if (kind === 'contact-settings') {
      const c = state.data.contact || {};
      titleEl.textContent = 'تعديل بيانات التواصل المباشر';
      subEl.textContent = 'رقم الواتساب، الهاتف، البريد الإلكتروني، وخيارات الظهور في الموقع';
      html = `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          ${fieldHtml('whatsapp', 'رقم الواتساب (صيغة دولية بدون +)', c.whatsapp || '', { ltr: true, placeholder: '971501388878' })}
          ${fieldHtml('phone', 'رقم الهاتف (صيغة دولية بدون +)', c.phone || '', { ltr: true, placeholder: '971501388878' })}
        </div>
        ${fieldHtml('email', 'البريد الإلكتروني الرسمي', c.email || '', { type: 'email', ltr: true })}
        <div class="space-y-2.5 pt-1">
          ${fieldHtml('showWhatsappBtn', 'إظهار أزرار التواصل عبر واتساب في الموقع', c.showWhatsappBtn !== false, { type: 'checkbox' })}
          ${fieldHtml('showPhonePublic', 'إظهار رقم الهاتف نصياً في التذييل', Boolean(c.showPhonePublic), { type: 'checkbox' })}
          ${fieldHtml('showEmailPublic', 'إظهار البريد الإلكتروني في التذييل', c.showEmailPublic !== false, { type: 'checkbox' })}
        </div>
      `;
    } else if (kind === 'social') {
      const soc = mode === 'edit' ? (state.data.contact?.socialLinks || []).find((x) => x.id === id) || {} : {};
      titleEl.textContent = mode === 'edit' ? 'تعديل حساب تواصل اجتماعي' : 'إضافة حساب تواصل اجتماعي';
      subEl.textContent = 'تظهر الأيقونات في قسم الحجز والتذييل';
      html = `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          ${fieldHtml('platform', 'المنصة', soc.platform || 'instagram', {
            type: 'select',
            options: Object.entries(PLATFORM_LABELS).map(([value, label]) => ({ value, label })),
          })}
          ${fieldHtml('label', 'الاسم / المعرّف الظاهر', soc.label || '', { ltr: true, placeholder: '@noura_198024' })}
        </div>
        ${fieldHtml('url', 'الرابط الكامل (https://...)', soc.url || '', { type: 'url', required: true, ltr: true, placeholder: 'https://www.instagram.com/...' })}
        ${fieldHtml('visible', 'إظهار الأيقونة في الموقع', soc.visible !== false, { type: 'checkbox' })}
      `;
    }

    fieldsEl.innerHTML = html;
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    fieldsEl.querySelector('input, textarea, select')?.focus();
  }

  function closeEditModal() {
    document.getElementById('admin-edit-modal')?.classList.add('hidden');
    state.modalContext = null;
    document.body.style.overflow = '';
  }

  function openDeleteModal(kind, id) {
    const modal = document.getElementById('admin-delete-modal');
    const msgEl = document.getElementById('admin-delete-message');
    if (!modal || !msgEl) return;
    state.deleteContext = { kind, id };
    msgEl.textContent = 'هل أنتِ متأكدة من حذف هذا السجل نهائياً من الموقع وقاعدة Netlify Blobs؟';
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeDeleteModal() {
    document.getElementById('admin-delete-modal')?.classList.add('hidden');
    state.deleteContext = null;
    document.body.style.overflow = '';
  }

  async function handleModalSubmit(e) {
    e.preventDefault();
    if (state.saving || !state.modalContext) return;
    const form = e.target;
    const errEl = document.getElementById('admin-modal-error');
    errEl?.classList.add('hidden');

    const fd = new FormData(form);
    const { kind, mode, id } = state.modalContext;

    try {
      setModalSaving(true);
      if (kind === 'event') {
        const title = String(fd.get('title') || '').trim();
        const date = String(fd.get('date') || '').trim();
        if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          throw new Error('يرجى إدخال عنوان الموعد وتاريخ صحيح.');
        }
        const entry = {
          id: mode === 'edit' ? id : generateId('evt'),
          title,
          type: String(fd.get('type') || 'ورشة').trim(),
          date,
          time: String(fd.get('time') || '').trim(),
          mode: String(fd.get('mode') || 'أونلاين').trim(),
          courseId: String(fd.get('courseId') || '').trim(),
          notes: String(fd.get('notes') || '').trim(),
        };
        const list = [...state.data.events];
        if (mode === 'edit') {
          const idx = list.findIndex((x) => x.id === id);
          if (idx >= 0) list[idx] = entry;
          else list.push(entry);
        } else {
          list.push(entry);
        }
        state.data.events = await saveType('events', list);
      } else if (kind === 'program') {
        const title = String(fd.get('title') || '').trim();
        const description = String(fd.get('description') || '').trim();
        if (!title || !description) {
          throw new Error('يرجى إدخال عنوان الكورس ووصفه.');
        }
        const rawUrl = String(fd.get('registrationUrl') || '#booking').trim() || '#booking';
        const safeRegUrl = sanitizeUrl(rawUrl);
        if (!safeRegUrl) {
          throw new Error('صيغة رابط التسجيل غير صالحة.');
        }
        const entry = {
          id: mode === 'edit' ? id : generateId('crs'),
          title,
          type: String(fd.get('type') || 'كورس').trim(),
          duration: String(fd.get('duration') || '').trim(),
          description,
          registrationUrl: safeRegUrl,
        };
        const list = [...state.data.programs];
        if (mode === 'edit') {
          const idx = list.findIndex((x) => x.id === id);
          if (idx >= 0) list[idx] = entry;
          else list.push(entry);
        } else {
          list.push(entry);
        }
        state.data.programs = await saveType('programs', list);
      } else if (kind === 'profile-field') {
        const value = String(fd.get('value') || '').trim();
        if ((id === 'name' || id === 'brandTitle') && !value) {
          throw new Error('هذا الحقل مطلوب ولا يمكن تركه فارغاً.');
        }
        const nextTexts = {
          ...state.data.texts,
          profile: {
            ...(state.data.texts.profile || {}),
            [id]: value,
          },
        };
        state.data.texts = await saveType('texts', nextTexts);
      } else if (kind === 'specialization') {
        const title = String(fd.get('title') || '').trim();
        const description = String(fd.get('description') || '').trim();
        if (!title || !description) {
          throw new Error('يرجى إدخال عنوان التخصص ووصفه.');
        }
        const list = [...(state.data.texts.specializations || [])];
        const entry = {
          id: mode === 'edit' ? id : generateId('spec'),
          title,
          focus: String(fd.get('focus') || '').trim(),
          description,
        };
        if (mode === 'edit') {
          const idx = list.findIndex((x) => x.id === id);
          if (idx >= 0) list[idx] = entry;
          else list.push(entry);
        } else {
          list.push(entry);
        }
        state.data.texts = await saveType('texts', { ...state.data.texts, specializations: list });
      } else if (kind === 'skill') {
        const value = String(fd.get('value') || '').trim();
        if (!value) {
          throw new Error('يرجى إدخال نص المهارة.');
        }
        const list = [...(state.data.texts.skills || [])];
        const idx = Number(id);
        if (mode === 'edit' && idx >= 0 && idx < list.length) {
          list[idx] = value;
        } else {
          list.push(value);
        }
        state.data.texts = await saveType('texts', { ...state.data.texts, skills: list });
      } else if (kind === 'certificate') {
        const title = String(fd.get('title') || '').trim();
        const issuer = String(fd.get('issuer') || '').trim();
        if (!title || !issuer) {
          throw new Error('يرجى إدخال عنوان الشهادة والجهة المانحة.');
        }
        const list = [...(state.data.texts.certificates || [])];
        const entry = {
          id: mode === 'edit' ? id : generateId('cert'),
          title,
          issuer,
          year: String(fd.get('year') || '').trim() || String(new Date().getFullYear()),
          description: String(fd.get('description') || '').trim(),
        };
        if (mode === 'edit') {
          const idx = list.findIndex((x) => x.id === id);
          if (idx >= 0) list[idx] = entry;
          else list.push(entry);
        } else {
          list.push(entry);
        }
        state.data.texts = await saveType('texts', { ...state.data.texts, certificates: list });
      } else if (kind === 'contact-settings') {
        const nextContact = {
          ...state.data.contact,
          whatsapp: String(fd.get('whatsapp') || '').replace(/\D/g, ''),
          phone: String(fd.get('phone') || '').replace(/\D/g, ''),
          email: String(fd.get('email') || '').trim(),
          showWhatsappBtn: form.querySelector('[name="showWhatsappBtn"]')?.checked !== false,
          showPhonePublic: Boolean(form.querySelector('[name="showPhonePublic"]')?.checked),
          showEmailPublic: form.querySelector('[name="showEmailPublic"]')?.checked !== false,
        };
        state.data.contact = await saveType('contact', nextContact);
      } else if (kind === 'social') {
        const url = sanitizeUrl(String(fd.get('url') || '').trim());
        if (!url) {
          throw new Error('يرجى إدخال رابط صحيح يبدأ بـ https://');
        }
        const list = [...(state.data.contact.socialLinks || [])];
        const entry = {
          id: mode === 'edit' ? id : generateId('soc'),
          platform: String(fd.get('platform') || 'instagram').trim(),
          label: String(fd.get('label') || '').trim() || url,
          url,
          visible: Boolean(form.querySelector('[name="visible"]')?.checked),
        };
        if (mode === 'edit') {
          const idx = list.findIndex((x) => x.id === id);
          if (idx >= 0) list[idx] = entry;
          else list.push(entry);
        } else {
          list.push(entry);
        }
        state.data.contact = await saveType('contact', { ...state.data.contact, socialLinks: list });
      }

      closeEditModal();
      renderWorkspace();
      showToast('تم حفظ التغييرات بنجاح');
    } catch (err) {
      if (errEl) {
        errEl.textContent = err?.message || 'تعذر حفظ التغييرات.';
        errEl.classList.remove('hidden');
      }
    } finally {
      setModalSaving(false);
    }
  }

  async function confirmDelete() {
    if (!state.deleteContext) return;
    const btn = document.getElementById('admin-delete-confirm-btn');
    const { kind, id } = state.deleteContext;
    if (btn) btn.disabled = true;

    try {
      if (kind === 'event') {
        const nextList = state.data.events.filter((x) => x.id !== id);
        state.data.events = await saveType('events', nextList);
      } else if (kind === 'program') {
        const nextList = state.data.programs.filter((x) => x.id !== id);
        state.data.programs = await saveType('programs', nextList);
      } else if (kind === 'specialization') {
        const nextList = (state.data.texts.specializations || []).filter((x) => x.id !== id);
        state.data.texts = await saveType('texts', { ...state.data.texts, specializations: nextList });
      } else if (kind === 'skill') {
        const idx = Number(id);
        const nextList = (state.data.texts.skills || []).filter((_, i) => i !== idx);
        state.data.texts = await saveType('texts', { ...state.data.texts, skills: nextList });
      } else if (kind === 'certificate') {
        const nextList = (state.data.texts.certificates || []).filter((x) => x.id !== id);
        state.data.texts = await saveType('texts', { ...state.data.texts, certificates: nextList });
      } else if (kind === 'social') {
        const nextList = (state.data.contact.socialLinks || []).filter((x) => x.id !== id);
        state.data.contact = await saveType('contact', { ...state.data.contact, socialLinks: nextList });
      }

      closeDeleteModal();
      renderWorkspace();
      showToast('تم حذف العنصر وحفظ التحديث');
    } catch (err) {
      closeDeleteModal();
      showToast(err?.message || 'تعذر حذف العنصر');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  // ---------- Bind Events & Netlify Identity ----------
  function bindAdminEvents() {
    const openLogin = () => {
      if (window.netlifyIdentity) {
        window.netlifyIdentity.open('login');
      } else {
        document.getElementById('auth-env-notice')?.classList.remove('hidden');
        showToast('خدمة Netlify Identity غير متاحة في بيئة المعاينة المحلية');
      }
    };

    document.getElementById('gate-login-btn')?.addEventListener('click', openLogin);
    document.getElementById('header-login-btn')?.addEventListener('click', openLogin);
    document.getElementById('header-logout-btn')?.addEventListener('click', () => {
      window.netlifyIdentity?.logout?.();
    });

    document.getElementById('admin-refresh-btn')?.addEventListener('click', loadAllAdminData);
    document.getElementById('admin-retry-btn')?.addEventListener('click', loadAllAdminData);

    document.getElementById('admin-tabs-bar')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.admin-tab-btn');
      if (!btn) return;
      state.activeTab = btn.getAttribute('data-admin-tab') || 'events';
      state.searchQuery = '';
      const searchInput = document.getElementById('admin-search-input');
      if (searchInput) searchInput.value = '';
      renderWorkspace();
    });

    document.getElementById('admin-search-input')?.addEventListener('input', (e) => {
      state.searchQuery = e.target.value || '';
      renderWorkspace();
    });

    document.getElementById('admin-primary-add-btn')?.addEventListener('click', () => {
      if (state.activeTab === 'events') openEditModal('event', 'add', '');
      else if (state.activeTab === 'programs') openEditModal('program', 'add', '');
      else if (state.activeTab === 'contact') openEditModal('social', 'add', '');
      else if (state.activeTab === 'texts') {
        if (state.textsSubTab === 'specializations') openEditModal('specialization', 'add', '');
        else if (state.textsSubTab === 'skills') openEditModal('skill', 'add', '');
        else if (state.textsSubTab === 'certificates') openEditModal('certificate', 'add', '');
      }
    });

    document.getElementById('admin-tab-content')?.addEventListener('click', (e) => {
      const subBtn = e.target.closest('[data-texts-sub]');
      if (subBtn) {
        state.textsSubTab = subBtn.getAttribute('data-texts-sub') || 'profile';
        renderWorkspace();
        return;
      }
      const addBtn = e.target.closest('[data-admin-add]');
      if (addBtn) {
        openEditModal(addBtn.getAttribute('data-admin-add'), 'add', '');
        return;
      }
      const editBtn = e.target.closest('[data-admin-edit]');
      if (editBtn) {
        openEditModal(editBtn.getAttribute('data-admin-edit'), 'edit', editBtn.getAttribute('data-id') || '');
        return;
      }
      const delBtn = e.target.closest('[data-admin-delete]');
      if (delBtn) {
        openDeleteModal(delBtn.getAttribute('data-admin-delete'), delBtn.getAttribute('data-id') || '');
      }
    });

    document.getElementById('admin-modal-form')?.addEventListener('submit', handleModalSubmit);
    document.getElementById('admin-modal-close-btn')?.addEventListener('click', closeEditModal);
    document.getElementById('admin-modal-cancel-btn')?.addEventListener('click', closeEditModal);
    document.getElementById('admin-edit-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'admin-edit-modal') closeEditModal();
    });

    document.getElementById('admin-delete-confirm-btn')?.addEventListener('click', confirmDelete);
    document.getElementById('admin-delete-cancel-btn')?.addEventListener('click', closeDeleteModal);
    document.getElementById('admin-delete-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'admin-delete-modal') closeDeleteModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!document.getElementById('admin-delete-modal')?.classList.contains('hidden')) {
        closeDeleteModal();
      } else if (!document.getElementById('admin-edit-modal')?.classList.contains('hidden')) {
        closeEditModal();
      }
    });
  }

  function initIdentity() {
    const identity = window.netlifyIdentity;
    if (!identity) {
      document.getElementById('auth-env-notice')?.classList.remove('hidden');
      syncAuthView();
      return;
    }

    identity.on('init', (user) => {
      state.user = user || null;
      syncAuthView();
      if (state.user) {
        loadAllAdminData();
      }
    });

    identity.on('login', (user) => {
      state.user = user || null;
      identity.close();
      syncAuthView();
      showToast('تم تسجيل الدخول بنجاح');
      loadAllAdminData();
    });

    identity.on('logout', () => {
      state.user = null;
      syncAuthView();
      showToast('تم تسجيل الخروج');
    });

    identity.on('error', () => {
      document.getElementById('auth-env-notice')?.classList.remove('hidden');
    });

    try {
      identity.init();
    } catch {
      document.getElementById('auth-env-notice')?.classList.remove('hidden');
    }
  }

  function bootstrapAdmin() {
    initEveningModeToggle();
    bindAdminEvents();
    initIdentity();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrapAdmin);
  } else {
    bootstrapAdmin();
  }
})();
