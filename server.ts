import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const CONTENT_FILE = path.join(DATA_DIR, 'coach-content.json');
const AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');

// Ephemeral fallback signing key when SESSION_SECRET is not provided in env
const SIGNING_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const revokedTokenIds = new Map<string, number>();

// In-memory brute-force rate limiter for login attempts
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
const MAX_TRACKED_IPS = 2000;
const loginFailures = new Map<string, { count: number; lockedUntil: number; updatedAt: number }>();

interface Specialization {
  id: string;
  title: string;
  description: string;
  focus: string;
}

interface Certificate {
  id: string;
  title: string;
  issuer: string;
  year: string;
  imageUrl: string;
  description: string;
}

interface Course {
  id: string;
  title: string;
  type: string;
  duration: string;
  description: string;
  registrationUrl: string;
}

interface CalendarEvent {
  id: string;
  title: string;
  type: string;
  date: string;
  time: string;
  mode: string;
  notes: string;
  courseId: string;
}

interface SocialLink {
  id: string;
  platform: string;
  label: string;
  url: string;
  visible: boolean;
}

interface ContactSettings {
  whatsapp: string;
  phone: string;
  showPhonePublic: boolean;
  showWhatsappBtn: boolean;
  email: string;
  showEmailPublic: boolean;
}

interface CoachState {
  profile: {
    name: string;
    brandTitle: string;
    tagline: string;
    heroHeadline: string;
    heroSubheadline: string;
    bio: string;
  };
  contact: ContactSettings;
  socialLinks: SocialLink[];
  skills: string[];
  specializations: Specialization[];
  certificates: Certificate[];
  courses: Course[];
  events: CalendarEvent[];
}

interface StoredAuthRecord {
  salt: string;
  hash: string;
  createdAt: string;
}

function sanitizeText(value: unknown, maxLen = 600): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, (ch) => (ch === '\n' ? '\n' : ' '))
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizeUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || /[\u0000-\u0020\u007F]/.test(trimmed)) return '';
  if (trimmed.startsWith('//') || trimmed.startsWith('\\\\')) return '';
  if (trimmed.startsWith('#')) {
    return /^#[A-Za-z0-9_-]{1,80}$/.test(trimmed) ? trimmed : '';
  }
  if ((trimmed.startsWith('./') || /^\/[^\/\\]/.test(trimmed)) && !trimmed.includes('\\')) {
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

function normalizePhoneDigits(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  let digits = value.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length < 7 || digits.length > 18) return fallback;
  return digits;
}

function normalizeEmailValue(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().slice(0, 140);
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(trimmed) ? trimmed : fallback;
}

function normalizeSocialUrl(platform: string, rawInput: unknown): string {
  if (typeof rawInput !== 'string') return '';
  const trimmed = rawInput.trim();
  if (!trimmed || /[\u0000-\u0020\u007F]/.test(trimmed)) return '';
  if (/^(javascript:|data:|vbscript:)/i.test(trimmed)) return '';

  if (/^https?:\/\//i.test(trimmed)) {
    return sanitizeUrl(trimmed);
  }
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) {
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
      return sanitizeUrl(`https://${handle}`);
  }
}

function createDefaultState(): CoachState {
  return {
    profile: {
      name: 'د. نورة النعيمي',
      brandTitle: 'د. نورة النعيمي - لايف كوتش',
      tagline: 'لايف كوتش · مستشار أسري ومرشد مهارات حياتية · متحدثة تحفيزية',
      heroHeadline: 'مساحة آمنة للوضوح، استعادة السكينة الداخلية، وصناعة توازنٍ يليق بحياتك',
      heroSubheadline:
        'أرافقكِ وأرافقك عبر جلسات كوتشينج فردية وورش عمل تفاعلية لاكتشاف البوصلة الذاتية، ترسيخ الثقة بالنفس، وبناء علاقات أسرية وحياتية أكثر وعيًا وهدوءًا عبر جلسات حضورية وأونلاين.',
      bio: [
        'أؤمن بأن لكل إنسان طاقته الهادئة وقدرته الفطرية على إعادة ترتيب أولوياته حين يجد مساحة صادقة للإصغاء والتوجيه الواعي. أعمل كمدربة حياة ومستشارة أسرية ومرشدة مهارات حياتية لمساعدة الأفراد والأسر على تجاوز التشتت اليومي وبناء حياة تنسجم مع قيمهم الحقيقية.',
        'تجمع مسيرتي بين الاعتماد الأكاديمي والمهني الدولي في الإرشاد الأسري والصحة النفسية وتدريب المدربين، وبين الخبرة الميدانية في تقديم البرامج التطويرية للجهات والمؤسسات الحكومية؛ حيث حظيت بتكريمات وشهادات تقدير رسمية من جهات مرموقة مثل المكتب الخاص لسمو الشيخ عمر بن زايد آل نهيان، وحكومة الفجيرة (بلدية دبا)، والبورد الألماني للتدريب والاستشارات.',
      ].join('\n\n'),
    },
    contact: {
      whatsapp: '971501388878',
      phone: '971501388878',
      showPhonePublic: false,
      showWhatsappBtn: true,
      email: 'noura19999@gmail.com',
      showEmailPublic: true,
    },
    socialLinks: [
      {
        id: 'soc_1',
        platform: 'instagram',
        label: '@noura_198024',
        url: 'https://www.instagram.com/noura_198024',
        visible: true,
      },
    ],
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
    courses: [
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
  };
}

function normalizeState(raw: unknown): CoachState {
  const fallback = createDefaultState();
  if (!raw || typeof raw !== 'object') return fallback;
  const input = raw as Record<string, unknown>;
  const prof = (input.profile && typeof input.profile === 'object'
    ? input.profile
    : {}) as Record<string, unknown>;
  const cnt = (input.contact && typeof input.contact === 'object'
    ? input.contact
    : {}) as Record<string, unknown>;

  return {
    profile: {
      name: sanitizeText(prof.name, 100) || fallback.profile.name,
      brandTitle: sanitizeText(prof.brandTitle, 120) || fallback.profile.brandTitle,
      tagline: sanitizeText(prof.tagline, 200) || fallback.profile.tagline,
      heroHeadline: sanitizeText(prof.heroHeadline, 250) || fallback.profile.heroHeadline,
      heroSubheadline: sanitizeText(prof.heroSubheadline, 500) || fallback.profile.heroSubheadline,
      bio: sanitizeText(prof.bio, 2500) || fallback.profile.bio,
    },
    contact: {
      whatsapp:
        typeof cnt.whatsapp === 'string' && !cnt.whatsapp.trim()
          ? ''
          : normalizePhoneDigits(cnt.whatsapp, fallback.contact.whatsapp),
      phone:
        typeof cnt.phone === 'string' && !cnt.phone.trim()
          ? ''
          : normalizePhoneDigits(cnt.phone, fallback.contact.phone),
      showPhonePublic: typeof cnt.showPhonePublic === 'boolean' ? cnt.showPhonePublic : fallback.contact.showPhonePublic,
      showWhatsappBtn: typeof cnt.showWhatsappBtn === 'boolean' ? cnt.showWhatsappBtn : fallback.contact.showWhatsappBtn,
      email:
        typeof cnt.email === 'string' && !cnt.email.trim()
          ? ''
          : normalizeEmailValue(cnt.email, fallback.contact.email),
      showEmailPublic: typeof cnt.showEmailPublic === 'boolean' ? cnt.showEmailPublic : fallback.contact.showEmailPublic,
    },
    socialLinks: Array.isArray(input.socialLinks)
      ? (() => {
          const seen = new Set<string>();
          return input.socialLinks
            .map((item) => {
              const soc = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
              const rawPlatform = sanitizeText(soc.platform, 30).toLowerCase();
              const platform = ALLOWED_PLATFORMS.has(rawPlatform) ? rawPlatform : 'website';
              const url = normalizeSocialUrl(platform, soc.url);
              if (!url) return null;
              if (platform === 'instagram' && /^https?:\/\/(www\.)?instagram\.com\/noura198024\/?$/i.test(url)) {
                return null;
              }
              const dedupeKey = `${platform}:${url.replace(/\/+$/, '').toLowerCase()}`;
              if (seen.has(dedupeKey)) return null;
              seen.add(dedupeKey);
              return {
                id: sanitizeText(soc.id, 40) || `soc_${crypto.randomBytes(4).toString('hex')}`,
                platform,
                label: sanitizeText(soc.label, 80) || url,
                url,
                visible: typeof soc.visible === 'boolean' ? soc.visible : true,
              };
            })
            .filter((x): x is SocialLink => x !== null);
        })()
      : fallback.socialLinks,
    skills: Array.isArray(input.skills)
      ? input.skills.map((s) => sanitizeText(s, 140)).filter(Boolean)
      : fallback.skills,
    specializations: Array.isArray(input.specializations)
      ? input.specializations
          .map((item) => {
            const sp = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
            const title = sanitizeText(sp.title, 120);
            const description = sanitizeText(sp.description, 450);
            if (!title || !description) return null;
            return {
              id: sanitizeText(sp.id, 40) || `spec_${crypto.randomBytes(4).toString('hex')}`,
              title,
              description,
              focus: sanitizeText(sp.focus, 140),
            };
          })
          .filter((x): x is Specialization => x !== null)
      : fallback.specializations,
    certificates: Array.isArray(input.certificates)
      ? input.certificates
          .map((item) => {
            const c = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
            const title = sanitizeText(c.title, 160);
            const issuer = sanitizeText(c.issuer, 160);
            if (!title || !issuer) return null;
            return {
              id: sanitizeText(c.id, 40) || `cert_${crypto.randomBytes(4).toString('hex')}`,
              title,
              issuer,
              year: sanitizeText(c.year, 20) || '2024',
              imageUrl: sanitizeUrl(c.imageUrl),
              description: sanitizeText(c.description, 450),
            };
          })
          .filter((x): x is Certificate => x !== null)
      : fallback.certificates,
    courses: (() => {
      return Array.isArray(input.courses)
        ? input.courses
            .map((item) => {
              const cr = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
              const title = sanitizeText(cr.title, 160);
              const description = sanitizeText(cr.description, 450);
              if (!title || !description) return null;
              return {
                id: sanitizeText(cr.id, 40) || `crs_${crypto.randomBytes(4).toString('hex')}`,
                title,
                type: sanitizeText(cr.type, 40) || 'كورس',
                duration: sanitizeText(cr.duration, 100),
                description,
                registrationUrl: sanitizeUrl(cr.registrationUrl) || '#booking',
              };
            })
            .filter((x): x is Course => x !== null)
        : fallback.courses;
    })(),
    events: (() => {
      const validCourses = Array.isArray(input.courses)
        ? input.courses
            .map((item) => {
              const cr = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
              const title = sanitizeText(cr.title, 160);
              const description = sanitizeText(cr.description, 450);
              const id = sanitizeText(cr.id, 40);
              return title && description && id ? id : '';
            })
            .filter(Boolean)
        : fallback.courses.map((c) => c.id);
      const normalizedCourseIds = new Set(validCourses);
      return Array.isArray(input.events)
        ? input.events
            .map((item) => {
              const ev = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
              const title = sanitizeText(ev.title, 160);
              if (!title) return null;
              const dateStr = typeof ev.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ev.date)
                ? ev.date
                : '2026-12-05';
              const rawCourseId = sanitizeText(ev.courseId, 40);
              return {
                id: sanitizeText(ev.id, 40) || `evt_${crypto.randomBytes(4).toString('hex')}`,
                title,
                type: sanitizeText(ev.type, 40) || 'ورشة',
                date: dateStr,
                time: sanitizeText(ev.time, 80),
                mode: sanitizeText(ev.mode, 80) || 'أونلاين',
                notes: sanitizeText(ev.notes, 450),
                courseId: rawCourseId && normalizedCourseIds.has(rawCourseId) ? rawCourseId : '',
              };
            })
            .filter((x): x is CalendarEvent => x !== null)
        : fallback.events;
    })(),
  };
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function readContentFromDisk(): CoachState {
  try {
    if (!fs.existsSync(CONTENT_FILE)) {
      return createDefaultState();
    }
    const raw = fs.readFileSync(CONTENT_FILE, 'utf8');
    return normalizeState(JSON.parse(raw));
  } catch {
    return createDefaultState();
  }
}

function writeContentToDisk(state: CoachState): void {
  ensureDataDir();
  const tmpFile = `${CONTENT_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, CONTENT_FILE);
}

function readAuthRecord(): StoredAuthRecord | null {
  try {
    if (!fs.existsSync(AUTH_FILE)) return null;
    const raw = fs.readFileSync(AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredAuthRecord>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return {
        salt: parsed.salt,
        hash: parsed.hash,
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function getEnvAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

function isAdminConfigured(): boolean {
  return Boolean(getEnvAdminPassword() || readAuthRecord());
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const digestA = crypto.createHmac('sha256', SIGNING_SECRET).update(a, 'utf8').digest();
  const digestB = crypto.createHmac('sha256', SIGNING_SECRET).update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function verifyAdminPassword(candidate: string): boolean {
  const envPass = getEnvAdminPassword();
  if (envPass) {
    return timingSafeStringEqual(candidate, envPass);
  }
  const record = readAuthRecord();
  if (!record) return false;
  const computed = hashPassword(candidate, record.salt);
  return timingSafeStringEqual(computed.hash, record.hash);
}

function issueSignedToken(): string {
  const payload = {
    jti: crypto.randomBytes(12).toString('hex'),
    role: 'admin',
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

function pruneRevokedTokens(now: number): void {
  for (const [jti, exp] of revokedTokenIds.entries()) {
    if (exp <= now) {
      revokedTokenIds.delete(jti);
    }
  }
}

function verifySignedToken(token: string): { jti: string; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, sig] = parts;
  if (!encodedPayload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  if (!timingSafeStringEqual(sig, expectedSig)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as {
      jti?: string;
      role?: string;
      exp?: number;
    };
    const now = Date.now();
    pruneRevokedTokens(now);
    if (
      payload.role !== 'admin' ||
      typeof payload.jti !== 'string' ||
      typeof payload.exp !== 'number' ||
      payload.exp <= now ||
      revokedTokenIds.has(payload.jti)
    ) {
      return null;
    }
    return { jti: payload.jti, exp: payload.exp };
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim() || null;
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token || !verifySignedToken(token)) {
    res.status(401).json({ error: 'غير مصرح. يرجى تسجيل الدخول أولاً.' });
    return;
  }
  next();
}

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function pruneLoginFailures(now: number): void {
  for (const [key, entry] of loginFailures.entries()) {
    const expiredLock = entry.lockedUntil > 0 && entry.lockedUntil <= now;
    const staleAttempt = entry.lockedUntil === 0 && now - entry.updatedAt > LOCKOUT_WINDOW_MS;
    if (expiredLock || staleAttempt) {
      loginFailures.delete(key);
    }
  }
  while (loginFailures.size >= MAX_TRACKED_IPS) {
    const oldestKey = loginFailures.keys().next().value;
    if (!oldestKey) break;
    loginFailures.delete(oldestKey);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use(express.json({ limit: '512kb' }));

  // Public read-only content endpoint
  app.get('/api/content', (_req, res) => {
    const content = readContentFromDisk();
    res.json(content);
  });

  // Admin status check (never exposes secrets)
  app.get('/api/admin/status', (req, res) => {
    const token = extractBearerToken(req);
    const authenticated = Boolean(token && verifySignedToken(token));
    res.json({
      configured: isAdminConfigured(),
      authenticated,
    });
  });

  // One-time first-run password setup (only available when no env password and no saved hash exist)
  app.post('/api/admin/setup', (req, res) => {
    if (isAdminConfigured()) {
      res.status(403).json({ error: 'تم إعداد كلمة مرور الإدارة مسبقاً.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.trim().length < 8 || password.length > 128) {
      res.status(400).json({ error: 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.' });
      return;
    }

    ensureDataDir();
    const { salt, hash } = hashPassword(password);
    const record: StoredAuthRecord = {
      salt,
      hash,
      createdAt: new Date().toISOString(),
    };

    try {
      // Atomic exclusive create (`wx`) prevents race conditions on one-time setup
      fs.writeFileSync(AUTH_FILE, JSON.stringify(record, null, 2), {
        encoding: 'utf8',
        mode: 0o600,
        flag: 'wx',
      });
    } catch {
      res.status(403).json({ error: 'تم إعداد كلمة مرور الإدارة مسبقاً.' });
      return;
    }

    const token = issueSignedToken();
    res.status(201).json({ token });
  });

  // Admin login with brute-force rate limiting
  app.post('/api/admin/login', (req, res) => {
    if (!isAdminConfigured()) {
      res.status(400).json({ error: 'يرجى إعداد كلمة مرور الإدارة أولاً.' });
      return;
    }

    const ip = getClientIp(req);
    const now = Date.now();
    pruneLoginFailures(now);
    const record = loginFailures.get(ip);
    if (record && record.lockedUntil > now) {
      res.status(429).json({
        error: 'تم تجاوز الحد المسموح لمحاولات الدخول. يرجى الانتظار 15 دقيقة.',
      });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password || !verifyAdminPassword(password)) {
      const nextCount = (record && record.lockedUntil <= now ? 0 : record?.count || 0) + 1;
      loginFailures.set(ip, {
        count: nextCount,
        lockedUntil: nextCount >= MAX_LOGIN_ATTEMPTS ? now + LOCKOUT_WINDOW_MS : 0,
        updatedAt: now,
      });
      res.status(401).json({ error: 'كلمة المرور غير صحيحة.' });
      return;
    }

    loginFailures.delete(ip);
    const token = issueSignedToken();
    res.json({ token });
  });

  // Admin logout (revokes active token in memory until expiry)
  app.post('/api/admin/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      const verified = verifySignedToken(token);
      if (verified) {
        revokedTokenIds.set(verified.jti, verified.exp);
      }
    }
    res.json({ ok: true });
  });

  // Authenticated content update
  app.put('/api/content', requireAdminAuth, (req, res) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      res.status(400).json({ error: 'صيغة البيانات المرسلة غير صالحة.' });
      return;
    }
    const normalized = normalizeState(req.body);
    writeContentToDisk(normalized);
    res.json(normalized);
  });

  // Authenticated reset to default dataset
  app.post('/api/content/reset', requireAdminAuth, (_req, res) => {
    const defaults = createDefaultState();
    writeContentToDisk(defaults);
    res.json(defaults);
  });

  // Ensure unknown API endpoints return JSON 404 rather than HTML fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'المسار غير موجود.' });
  });

  // Mount Vite in dev or serve built assets in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
