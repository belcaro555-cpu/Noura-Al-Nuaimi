import { connectLambda, getStore } from '@netlify/blobs';

const STORE_NAME = 'site-content';
const MAX_BODY_BYTES = 512 * 1024;

const TYPE_TO_BLOB_KEY = {
  programs: 'programs.json',
  events: 'events.json',
  texts: 'texts.json',
  contact: 'contact.json',
};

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

const DEFAULT_DATA = {
  programs: [
    {
      id: 'crs_1',
      title: 'رحلة التوازن الأسري والحياتي',
      type: 'كورس',
      duration: 'برنامج تطبيقي · حضوري وأونلاين',
      description:
        'برنامج متكامل لإعادة ترتيب أولويات الحياة، تخفيف العبء الذهني، وبناء لغة تفاهم دافئة ومستقرة داخل الأسرة.',
      registrationUrl: '#booking',
    },
    {
      id: 'crs_2',
      title: 'هندسة العادات وبناء الانضباط الهادئ',
      type: 'ورشة',
      duration: 'ورشة تفاعلية مركّزة',
      description:
        'ورشة عملية لاكتشاف العادات المستنزفة واستبدالها بخطوات يومية بسيطة قابلة للاستمرار في إدارة الوقت والذات.',
      registrationUrl: '#booking',
    },
    {
      id: 'crs_3',
      title: 'الذكاء العاطفي وفن الحوار الواعي',
      type: 'كورس',
      duration: 'برنامج عملي · حضوري وأونلاين',
      description:
        'تدريب تفاعلي على قراءة المشاعر، وضع الحدود الصحية بلطف وحزم، وإدارة المواقف الصعبة بثبات ووعي.',
      registrationUrl: '#booking',
    },
    {
      id: 'crs_4',
      title: 'جلسة وضوح الرؤية واتخاذ القرار',
      type: 'جلسة',
      duration: 'جلسة كوتشينج فردية مخصّصة',
      description:
        'مساحة خاصة لتفكيك التشتت أمام قرار مصيري أو مرحلة انتقالية وصياغة خطة عمل واضحة بخطوات واثقة.',
      registrationUrl: '#booking',
    },
    {
      id: 'crs_5',
      title: 'صناعة التميز وتمكين الكفاءات',
      type: 'برنامج',
      duration: 'برنامج تطويري للمؤسسات والقيادات',
      description:
        'برنامج احترافي مُقدَّم للجهات والمؤسسات لصناعة ثقافة التميز، رفع جاهزية الكفاءات، وتحفيز الأداء المستدام.',
      registrationUrl: '#booking',
    },
    {
      id: 'crs_6',
      title: 'السعادة الوظيفية واستدامة الأعمال',
      type: 'ورشة',
      duration: 'ورشة مؤسسية · حضوري وعن بُعد',
      description:
        'ورشة ملهمة تربط بين الرفاه النفسي وجودة الحياة المهنية وبين استدامة العطاء والإنتاجية داخل بيئات العمل.',
      registrationUrl: '#booking',
    },
  ],
  events: [
    {
      id: 'evt_1',
      title: 'ورشة: استعادة السكينة وإدارة الأولويات',
      type: 'ورشة',
      date: '2026-11-30',
      time: '5:30 مساءً - 8:00 مساءً',
      mode: 'حضوري',
      notes: 'ورشة تفاعلية تتضمن تمارين كتابية لترتيب دائرة الحياة وصناعة خطة شهرية هادئة.',
      courseId: '',
    },
    {
      id: 'evt_2',
      title: 'كورس: لغة الحوار الأسري والذكاء العاطفي',
      type: 'كورس',
      date: '2026-12-05',
      time: '6:00 مساءً - 8:00 مساءً',
      mode: 'أونلاين',
      notes: 'اللقاء الافتتاحي للدفعة الجديدة عبر بث تفاعلي مباشر مع تطبيقات أسبوعية.',
      courseId: 'crs_3',
    },
    {
      id: 'evt_3',
      title: 'إيفنت: أمسية السكينة والوضوح الذاتي',
      type: 'إيفنت',
      date: '2026-12-12',
      time: '7:00 مساءً - 9:00 مساءً',
      mode: 'حضوري',
      notes: 'لقاء ملهم مفتوح للحوار حول تجاوز الضغوط اليومية وبناء السلام الداخلي.',
      courseId: '',
    },
    {
      id: 'evt_4',
      title: 'جلسة جماعية: تخطيط العام الجديد بوعي واتزان',
      type: 'جلسة جماعية',
      date: '2026-12-19',
      time: '11:00 صباحاً - 1:00 ظهراً',
      mode: 'أونلاين',
      notes: 'مراجعة هادئة لإنجازات العام وصياغة أهداف متوازنة للعام المقبل بعيداً عن المثالية المرهقة.',
      courseId: '',
    },
    {
      id: 'evt_5',
      title: 'ورشة: كسر العادات السلبية وبناء الروتين المرن',
      type: 'ورشة',
      date: '2026-12-26',
      time: '5:00 مساءً - 7:30 مساءً',
      mode: 'حضوري',
      notes: 'تطبيق عملي على تقنيات تغيير العادات وبناء الالتزام الذاتي.',
      courseId: 'crs_2',
    },
  ],
  texts: {
    profile: {
      name: 'د. نورة النعيمي',
      brandTitle: 'د. نورة النعيمي - لايف كوتش',
      tagline: 'لايف كوتش · مستشار أسري ومرشد مهارات حياتية · متحدثة تحفيزية',
      heroHeadline: 'مساحة آمنة للوضوح، استعادة السكينة الداخلية، وصناعة توازنٍ يليق بحياتك',
      heroSubheadline:
        'أرافقكِ وأرافقك عبر جلسات كوتشينج فردية وورش عمل تفاعلية لاكتشاف البوصلة الذاتية، ترسيخ الثقة بالنفس، وبناء علاقات أسرية وحياتية أكثر وعيًا وهدوءًا عبر جلسات حضورية وأونلاين.',
      bio: 'أؤمن بأن لكل إنسان طاقته الهادئة وقدرته الفطرية على إعادة ترتيب أولوياته حين يجد مساحة صادقة للإصغاء والتوجيه الواعي. أعمل كمدربة حياة ومستشارة أسرية ومرشدة مهارات حياتية لمساعدة الأفراد والأسر على تجاوز التشتت اليومي وبناء حياة تنسجم مع قيمهم الحقيقية.\n\nتجمع مسيرتي بين الاعتماد الأكاديمي والمهني الدولي في الإرشاد الأسري والصحة النفسية وتدريب المدربين، وبين الخبرة الميدانية في تقديم البرامج التطويرية للجهات والمؤسسات الحكومية؛ حيث حظيت بتكريمات وشهادات تقدير رسمية من جهات مرموقة مثل المكتب الخاص لسمو الشيخ عمر بن زايد آل نهيان، وحكومة الفجيرة (بلدية دبا)، والبورد الألماني للتدريب والاستشارات.',
    },
    skills: [
      'الاستماع العميق والحضور الإنساني',
      'الإرشاد الأسري والحياتي المتوازن',
      'الحوار البنّاء وتجاوز العادات السلبية',
      'التخطيط الشخصي وترتيب الأولويات',
      'تدريب وتطوير القدرات والكفاءات',
      'الإلقاء التحفيزي وإدارة ورش العمل التفاعلية',
    ],
    specializations: [
      {
        id: 'spec_1',
        title: 'التوازن الحياتي والأسري',
        description:
          'بناء انسجام عملي بين الأدوار الأسرية والمسؤوليات اليومية والعناية بالذات، مع تطوير لغة حوار هادئة وداعمة داخل الأسرة.',
        focus: 'العلاقات · الاستقرار الأسري · الوعي التربوي',
      },
      {
        id: 'spec_2',
        title: 'وضوح الرؤية واتخاذ القرار',
        description:
          'تجاوز الحيرة والتردد عبر جلسات استكشاف منهجية تساعدك على تحديد ما تريده بصدق وصياغة قراراتك بثقة واتزان.',
        focus: 'البوصلة الشخصية · الوضوح · الثقة بالقرار',
      },
      {
        id: 'spec_3',
        title: 'إدارة الذات وبناء العادات',
        description:
          'استبدال العادات المستنزفة للوقت والطاقة بروتين يومي مرن ومستدام يعزز الانضباط الهادئ والإنتاجية دون إرهاق.',
        focus: 'إدارة الوقت · العادات الواعية · المرونة النفسية',
      },
      {
        id: 'spec_4',
        title: 'الذكاء العاطفي والتواصل الفعال',
        description:
          'فهم المشاعر وإدارتها بوعي، ووضع حدود صحية محترمة، والتعبير عن الذات بوضوح وهدوء في مختلف المواقف الحياتية.',
        focus: 'الوعي العاطفي · الحدود الصحية · فن التواصل',
      },
    ],
    certificates: [
      {
        id: 'cert_1',
        title: 'الدبلومة المهنية: المستشار الأسري والتربوي',
        issuer: 'المعهد العربي للدراسات (اتحاد المعلمين العرب) & IADS',
        year: '2020',
        imageUrl: '',
        description:
          'تأهيل تخصصي متعمق في منهجيات الإرشاد الأسري والتربوي، تعزيز استقرار الأسرة، وإدارة الحوار الواعي بين أفرادها.',
      },
      {
        id: 'cert_2',
        title: 'الماجستير المصغّر في التدريب والتوجيه (Mini Master)',
        issuer: 'المعهد العربي للدراسات (اتحاد المعلمين العرب) & IADS',
        year: '2020',
        imageUrl: '',
        description:
          'اعتماد متقدم في قيادة رحلات التوجيه الشخصي (Mentoring)، وصياغة تجارب تدريبية ملهمة تصنع أثراً حقيقياً.',
      },
      {
        id: 'cert_3',
        title: 'دبلوم الصحة النفسية والتوازن الداخلي',
        issuer: 'الأكاديمية العالمية لعلوم التنمية (IADS) & اتحاد المعلمين العرب',
        year: '2020',
        imageUrl: '',
        description:
          'تأهيل تطبيقي في دعم السلامة النفسية، إدارة ضغوط الحياة بوعي، وتعزيز المرونة والصلابة النفسية للأفراد والأسر.',
      },
      {
        id: 'cert_4',
        title: 'مدرب دولي معتمد — البورد الألماني & Knowledge Hub',
        issuer: 'البورد الألماني للاستشارات والتدريب · معهد Knowledge Hub',
        year: '2025',
        imageUrl: '',
        description:
          'اعتماد وممثل دولي في تصميم الحقائب التدريبية وتيسير البرامج التطويرية والورش التفاعلية وفق معايير الجودة الدولية.',
      },
      {
        id: 'cert_5',
        title: 'إعداد وتأهيل المدرب الدولي المحترف',
        issuer: 'مؤسسة رواد الأعمال (ACTVET) & الأكاديمية العالمية لعلوم التنمية',
        year: '2020',
        imageUrl: '',
        description:
          'اعتماد مهني متكامل في فنون الإلقاء التحفيزي، قيادة المجموعات التفاعلية، وتصميم البرامج التدريبية عالية الأثر.',
      },
      {
        id: 'cert_6',
        title: 'التطوير المستمر في الذكاء العاطفي والدعم النفسي',
        issuer: 'أكاديمية 3MIA · مركز ذات الدولي · الفاروق الدولية',
        year: '2026',
        imageUrl: '',
        description:
          'مسار متجدد من المشاركات العلمية والتخصصية في الذكاء العاطفي، القيادة التربوية، الحوار الواعي، وبرامج التوعية النفسية.',
      },
    ],
  },
  contact: {
    whatsapp: '971501388878',
    phone: '971501388878',
    showPhonePublic: false,
    showWhatsappBtn: true,
    email: 'noura19999@gmail.com',
    showEmailPublic: true,
    socialLinks: [
      {
        id: 'soc_1',
        platform: 'instagram',
        label: '@noura_198024',
        url: 'https://www.instagram.com/noura_198024',
        visible: true,
      },
    ],
  },
};

function sanitizeText(value, maxLen = 600) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, (ch) => (ch === '\n' ? '\n' : ' '))
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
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

function normalizePhoneDigits(value) {
  if (typeof value !== 'string') return '';
  let digits = value.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length < 7 || digits.length > 18) return '';
  return digits;
}

function normalizeEmail(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().slice(0, 140);
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(trimmed) ? trimmed : '';
}

function makeId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function validateAndSanitize(type, rawPayload) {
  if (type === 'programs') {
    if (!Array.isArray(rawPayload)) {
      return { ok: false, error: 'يجب أن تكون بيانات الكورسات مصفوفة صالحة.' };
    }
    const cleaned = [];
    for (const item of rawPayload.slice(0, 100)) {
      if (!item || typeof item !== 'object') continue;
      const title = sanitizeText(item.title, 160);
      const description = sanitizeText(item.description, 600);
      if (!title || !description) {
        return { ok: false, error: 'كل برنامج أو كورس يجب أن يحتوي على عنوان ووصف.' };
      }
      cleaned.push({
        id: sanitizeText(item.id || makeId('crs'), 48) || makeId('crs'),
        title,
        type: sanitizeText(item.type || 'كورس', 40) || 'كورس',
        duration: sanitizeText(item.duration, 120),
        description,
        registrationUrl: sanitizeUrl(item.registrationUrl || '#booking') || '#booking',
      });
    }
    return { ok: true, data: cleaned };
  }

  if (type === 'events') {
    if (!Array.isArray(rawPayload)) {
      return { ok: false, error: 'يجب أن تكون بيانات المواعيد مصفوفة صالحة.' };
    }
    const cleaned = [];
    for (const item of rawPayload.slice(0, 250)) {
      if (!item || typeof item !== 'object') continue;
      const title = sanitizeText(item.title, 160);
      const date = typeof item.date === 'string' ? item.date.trim() : '';
      if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return { ok: false, error: 'كل موعد يجب أن يحتوي على عنوان وتاريخ صحيح بصيغة YYYY-MM-DD.' };
      }
      cleaned.push({
        id: sanitizeText(item.id || makeId('evt'), 48) || makeId('evt'),
        title,
        type: sanitizeText(item.type || 'ورشة', 40) || 'ورشة',
        date,
        time: sanitizeText(item.time, 80),
        mode: sanitizeText(item.mode || 'أونلاين', 60) || 'أونلاين',
        notes: sanitizeText(item.notes, 500),
        courseId: sanitizeText(item.courseId || '', 48),
      });
    }
    return { ok: true, data: cleaned };
  }

  if (type === 'texts') {
    if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
      return { ok: false, error: 'بيانات النصوص غير صالحة.' };
    }
    const p = rawPayload.profile && typeof rawPayload.profile === 'object' ? rawPayload.profile : {};
    const defP = DEFAULT_DATA.texts.profile;
    const profile = {
      name: sanitizeText(p.name, 100) || defP.name,
      brandTitle: sanitizeText(p.brandTitle, 120) || defP.brandTitle,
      tagline: sanitizeText(p.tagline, 220),
      heroHeadline: sanitizeText(p.heroHeadline, 280),
      heroSubheadline: sanitizeText(p.heroSubheadline, 600),
      bio: sanitizeText(p.bio, 3500),
    };

    const skills = Array.isArray(rawPayload.skills)
      ? rawPayload.skills
          .map((s) => sanitizeText(s, 140))
          .filter(Boolean)
          .slice(0, 40)
      : DEFAULT_DATA.texts.skills;

    const specializations = Array.isArray(rawPayload.specializations)
      ? rawPayload.specializations
          .slice(0, 30)
          .map((sp) => {
            if (!sp || typeof sp !== 'object') return null;
            const title = sanitizeText(sp.title, 120);
            const description = sanitizeText(sp.description, 500);
            if (!title || !description) return null;
            return {
              id: sanitizeText(sp.id || makeId('spec'), 48) || makeId('spec'),
              title,
              description,
              focus: sanitizeText(sp.focus, 160),
            };
          })
          .filter(Boolean)
      : DEFAULT_DATA.texts.specializations;

    const certificates = Array.isArray(rawPayload.certificates)
      ? rawPayload.certificates
          .slice(0, 50)
          .map((c) => {
            if (!c || typeof c !== 'object') return null;
            const title = sanitizeText(c.title, 180);
            const issuer = sanitizeText(c.issuer, 180);
            if (!title || !issuer) return null;
            return {
              id: sanitizeText(c.id || makeId('cert'), 48) || makeId('cert'),
              title,
              issuer,
              year: sanitizeText(c.year, 20) || String(new Date().getFullYear()),
              imageUrl: sanitizeUrl(c.imageUrl || ''),
              description: sanitizeText(c.description, 500),
            };
          })
          .filter(Boolean)
      : DEFAULT_DATA.texts.certificates;

    return {
      ok: true,
      data: {
        profile,
        skills,
        specializations,
        certificates,
      },
    };
  }

  if (type === 'contact') {
    if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
      return { ok: false, error: 'بيانات التواصل غير صالحة.' };
    }
    const whatsapp = typeof rawPayload.whatsapp === 'string' && !rawPayload.whatsapp.trim()
      ? ''
      : normalizePhoneDigits(String(rawPayload.whatsapp || ''));
    const phone = typeof rawPayload.phone === 'string' && !rawPayload.phone.trim()
      ? ''
      : normalizePhoneDigits(String(rawPayload.phone || ''));
    const email = typeof rawPayload.email === 'string' && !rawPayload.email.trim()
      ? ''
      : normalizeEmail(String(rawPayload.email || ''));

    if (typeof rawPayload.email === 'string' && rawPayload.email.trim() && !email) {
      return { ok: false, error: 'صيغة البريد الإلكتروني غير صحيحة.' };
    }

    const socialLinks = Array.isArray(rawPayload.socialLinks)
      ? rawPayload.socialLinks
          .slice(0, 20)
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const rawPlat = sanitizeText(item.platform || '', 30).toLowerCase();
            const platform = ALLOWED_PLATFORMS.has(rawPlat) ? rawPlat : 'website';
            const url = sanitizeUrl(item.url || '');
            if (!url) return null;
            return {
              id: sanitizeText(item.id || makeId('soc'), 48) || makeId('soc'),
              platform,
              label: sanitizeText(item.label || '', 80) || url,
              url,
              visible: typeof item.visible === 'boolean' ? item.visible : true,
            };
          })
          .filter(Boolean)
      : [];

    return {
      ok: true,
      data: {
        whatsapp,
        phone,
        showPhonePublic: Boolean(rawPayload.showPhonePublic),
        showWhatsappBtn: rawPayload.showWhatsappBtn !== false,
        email,
        showEmailPublic: rawPayload.showEmailPublic !== false,
        socialLinks,
      },
    };
  }

  return { ok: false, error: 'نوع البيانات غير مدعوم.' };
}

function getAllowedCorsOrigin(requestOrigin) {
  if (!requestOrigin || typeof requestOrigin !== 'string') return null;
  const candidates = [
    process.env.URL,
    process.env.DEPLOY_PRIME_URL,
    process.env.SITE_URL,
    'https://nouraalnuaimi.netlify.app',
  ].filter(Boolean);

  for (const raw of candidates) {
    try {
      const origin = new URL(raw).origin;
      if (origin === requestOrigin) return origin;
    } catch {
      // Ignore malformed env URL
    }
  }
  if (/^https?:\/\/localhost(:\d+)?$/i.test(requestOrigin) || /^https?:\/\/127\.0\.0\.1(:\d+)?$/i.test(requestOrigin)) {
    return requestOrigin;
  }
  return null;
}

function buildHeaders(event) {
  const reqOrigin = event.headers?.origin || event.headers?.Origin || '';
  const allowedOrigin = getAllowedCorsOrigin(reqOrigin);
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, max-age=0',
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Origin',
  };
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
    headers['Access-Control-Allow-Methods'] = 'GET, PUT, POST, OPTIONS';
  }
  return headers;
}

function jsonResponse(statusCode, payload, event) {
  return {
    statusCode,
    headers: buildHeaders(event),
    body: JSON.stringify(payload),
  };
}

function extractBearerToken(event) {
  const raw = event.headers?.authorization || event.headers?.Authorization || '';
  if (typeof raw !== 'string') return '';
  const match = raw.match(/^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/);
  return match ? match[1] : '';
}

function resolveTrustedIdentityOrigin() {
  const candidates = [process.env.URL, process.env.DEPLOY_PRIME_URL, process.env.SITE_URL].filter(Boolean);
  for (const raw of candidates) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // Ignore invalid env URL
    }
  }
  return '';
}

async function verifyIdentityJwt(event, context) {
  const token = extractBearerToken(event);
  if (!token) {
    return { ok: false, status: 401, error: 'مطلوب رمز مصادقة صالح (Bearer JWT) لتنفيذ عمليات التعديل.' };
  }

  // Primary: Netlify Functions gateway verifies the Identity JWT and populates clientContext.user
  const gatewayUser = context?.clientContext?.user;
  if (gatewayUser && (gatewayUser.sub || gatewayUser.email)) {
    if (typeof gatewayUser.exp === 'number' && Date.now() / 1000 > gatewayUser.exp) {
      return { ok: false, status: 401, error: 'انتهت صلاحية جلسة الدخول، يرجى إعادة تسجيل الدخول.' };
    }
    return enforceAllowedAdmin(gatewayUser);
  }

  // Fallback: verify token directly against site's trusted Netlify Identity GoTrue endpoint
  const identityOrigin = resolveTrustedIdentityOrigin();
  if (!identityOrigin) {
    return { ok: false, status: 401, error: 'تعذر التحقق من هوية المستخدم عبر Netlify Identity.' };
  }

  try {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 4000) : null;
    try {
      const verifyRes = await fetch(`${identityOrigin}/.netlify/identity/user`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        signal: controller ? controller.signal : undefined,
      });
      if (!verifyRes.ok) {
        return { ok: false, status: 401, error: 'رمز المصادقة غير صالح أو منتهي الصلاحية.' };
      }
      const userData = await verifyRes.json();
      if (!userData || (!userData.id && !userData.sub && !userData.email)) {
        return { ok: false, status: 401, error: 'بيانات المستخدم غير مكتملة.' };
      }
      return enforceAllowedAdmin(userData);
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  } catch {
    return { ok: false, status: 401, error: 'فشل التحقق من جلسة Netlify Identity.' };
  }
}

function enforceAllowedAdmin(user) {
  const rawAllowlist = process.env.ADMIN_ALLOWED_EMAILS || '';
  const allowlist = rawAllowlist
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (allowlist.length > 0) {
    const email = String(user?.email || '').trim().toLowerCase();
    if (!email || !allowlist.includes(email)) {
      return { ok: false, status: 403, error: 'هذا الحساب غير مخوّل لإدارة محتوى الموقع.' };
    }
  }
  return { ok: true, user };
}

function getBlobsStore(event) {
  if (event && event.blobs) {
    connectLambda(event);
  }
  return getStore(STORE_NAME);
}

export const handler = async (event, context) => {
  const method = String(event?.httpMethod || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: buildHeaders(event),
      body: '',
    };
  }

  const type = String(event?.queryStringParameters?.type || '').trim().toLowerCase();
  const blobKey = TYPE_TO_BLOB_KEY[type];
  if (!blobKey) {
    return jsonResponse(
      400,
      { ok: false, error: 'معامل type غير صالح. القيم المسموحة: programs, events, texts, contact.' },
      event
    );
  }

  if (method === 'GET') {
    try {
      const store = getBlobsStore(event);
      const stored = await store.get(blobKey, { type: 'json' });
      if (stored === null || stored === undefined) {
        return jsonResponse(
          200,
          {
            ok: true,
            type,
            key: blobKey,
            data: DEFAULT_DATA[type],
            isDefault: true,
          },
          event
        );
      }
      return jsonResponse(
        200,
        {
          ok: true,
          type,
          key: blobKey,
          data: stored,
          isDefault: false,
        },
        event
      );
    } catch {
      return jsonResponse(
        503,
        { ok: false, error: 'تعذر قراءة البيانات من Netlify Blobs حالياً.' },
        event
      );
    }
  }

  if (method === 'PUT' || method === 'POST') {
    const authResult = await verifyIdentityJwt(event, context);
    if (!authResult.ok) {
      return jsonResponse(authResult.status, { ok: false, error: authResult.error }, event);
    }

    const rawBody = event?.isBase64Encoded
      ? Buffer.from(event.body || '', 'base64').toString('utf8')
      : String(event?.body || '');

    if (!rawBody || Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
      return jsonResponse(400, { ok: false, error: 'حجم الطلب غير صالح أو يتجاوز الحد المسموح.' }, event);
    }

    let parsedBody;
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      return jsonResponse(400, { ok: false, error: 'صيغة JSON غير صالحة.' }, event);
    }

    const payloadData =
      parsedBody && typeof parsedBody === 'object' && Object.prototype.hasOwnProperty.call(parsedBody, 'data')
        ? parsedBody.data
        : parsedBody;

    const validation = validateAndSanitize(type, payloadData);
    if (!validation.ok) {
      return jsonResponse(422, { ok: false, error: validation.error }, event);
    }

    try {
      const store = getBlobsStore(event);
      await store.setJSON(blobKey, validation.data);
      return jsonResponse(
        200,
        {
          ok: true,
          type,
          key: blobKey,
          data: validation.data,
          updatedBy: authResult.user?.email || authResult.user?.sub || 'admin',
          updatedAt: new Date().toISOString(),
        },
        event
      );
    } catch {
      return jsonResponse(
        500,
        { ok: false, error: 'حدث خطأ أثناء حفظ البيانات في Netlify Blobs.' },
        event
      );
    }
  }

  return jsonResponse(405, { ok: false, error: 'طريقة الطلب غير مدعومة.' }, event);
};
