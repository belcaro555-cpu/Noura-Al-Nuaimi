import tailwindcss from '@tailwindcss/vite';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function escapeXml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeBaseUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[a-z0-9.-]+(:\d+)?(\/.*)?$/i.test(trimmed)) {
    return trimmed;
  }
  return 'https://nouraalnuaimi.netlify.app';
}

function readSeoContext(rootDir: string): {siteUrl: string; lastmod: string; coachName: string} {
  const contentPath = path.resolve(rootDir, 'public/data/site-content.json');
  const indexPath = path.resolve(rootDir, 'index.html');
  let siteUrlFromJson = '';
  let coachName = 'المدربة نورة النعيمي';
  let latestMtimeMs = Date.now();

  try {
    const statIndex = fs.statSync(indexPath);
    latestMtimeMs = statIndex.mtimeMs;
  } catch {
    // Ignore missing index stat
  }

  try {
    const statContent = fs.statSync(contentPath);
    if (statContent.mtimeMs > latestMtimeMs) {
      latestMtimeMs = statContent.mtimeMs;
    }
    const parsed = JSON.parse(fs.readFileSync(contentPath, 'utf8'));
    if (typeof parsed?.seo?.siteUrl === 'string') {
      siteUrlFromJson = parsed.seo.siteUrl;
    }
    if (typeof parsed?.profile?.name === 'string' && parsed.profile.name.trim()) {
      coachName = parsed.profile.name
        .trim()
        .replace(/الدكتورة\s+نورة/g, 'المدربة نورة')
        .replace(/د\.\s*نورة/g, 'المدربة نورة');
    }
  } catch {
    // Fallback cleanly if site-content.json cannot be parsed
  }

  const envUrl =
    process.env.VITE_SITE_URL ||
    process.env.SITE_URL ||
    process.env.URL ||
    process.env.DEPLOY_PRIME_URL ||
    '';
  const resolvedUrl = normalizeBaseUrl(envUrl || siteUrlFromJson);
  const lastmod = new Date(latestMtimeMs).toISOString().slice(0, 10);

  return {siteUrl: resolvedUrl, lastmod, coachName};
}

function buildSitemapXml(baseUrl: string, lastmod: string, coachName: string): string {
  const cleanBase = normalizeBaseUrl(baseUrl);
  const images = [
    {
      loc: `${cleanBase}/assets/aistudio/noura_pic_profile_616a1ba1.png`,
      title: `الصورة الشخصية الرسمية — ${coachName}`,
      caption: `${coachName}، لايف كوتش ومستشارة أسرية ومرشدة مهارات حياتية في الإمارات`,
    },
    {
      loc: `${cleanBase}/src/assets/images/coaching_atelier_1795859256097.jpg`,
      title: `مساحة جلسات الكوتشينج والتأمل — ${coachName}`,
      caption: `بيئة هادئة مخصصة لجلسات الكوتشينج الفردية والإرشاد الأسري والتأمل الواعي`,
    },
    {
      loc: `${cleanBase}/src/assets/images/workshop_gathering_1795859257139.jpg`,
      title: `ورش العمل والدورات التدريبية — ${coachName}`,
      caption: `ورشة عمل تدريبية تفاعلية لتطوير المهارات الحياتية والتواصل الأسري والذكاء العاطفي`,
    },
    {
      loc: `${cleanBase}/assets/aistudio/logo_7527b24b.jpeg`,
      title: `الشعار الرسمي — ${coachName}`,
      caption: `الشعار الرسمي لمنصة ${coachName} للاستشارات الأسرية والكوتشينج`,
    },
  ];

  const imageXml = images
    .map(
      (img) => `    <image:image>
      <image:loc>${escapeXml(img.loc)}</image:loc>
      <image:title>${escapeXml(img.title)}</image:title>
      <image:caption>${escapeXml(img.caption)}</image:caption>
    </image:image>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"
>
  <url>
    <loc>${escapeXml(cleanBase)}/</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
${imageXml}
  </url>
</urlset>
`;
}

function buildRobotsTxt(baseUrl: string): string {
  const cleanBase = normalizeBaseUrl(baseUrl);
  return `User-agent: *
Allow: /

Sitemap: ${cleanBase}/sitemap.xml
`;
}

function dynamicSitemapPlugin(): Plugin {
  const rootDir = import.meta.dirname;

  return {
    name: 'dynamic-sitemap-generator',
    generateBundle() {
      const {siteUrl, lastmod, coachName} = readSeoContext(rootDir);
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: buildSitemapXml(siteUrl, lastmod, coachName),
      });
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: buildRobotsTxt(siteUrl),
      });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url || '';
        const reqPath = rawUrl.split('?')[0];

        if (rawUrl.includes('html-proxy&index=')) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(
            `(async () => {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {}
  try {
    if (!sessionStorage.getItem('vite_proxy_reloaded')) {
      sessionStorage.setItem('vite_proxy_reloaded', '1');
      window.location.reload();
    }
  } catch {}
})();\n`
          );
          return;
        }

        if (reqPath === '/dev-sw.js' || reqPath === '/sw.js') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(
            `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      await self.registration.unregister();
      const clients = await self.clients.matchAll({ type: 'window' });
      for (const client of clients) {
        client.navigate(client.url);
      }
    } catch {}
  })());
});\n`
          );
          return;
        }

        if (reqPath !== '/sitemap.xml' && reqPath !== '/robots.txt') {
          return next();
        }
        const {lastmod, coachName} = readSeoContext(rootDir);
        const host = req.headers.host || 'localhost:3000';
        const protoHeader = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
        const proto = protoHeader === 'https' || protoHeader === 'http' ? protoHeader : 'http';
        const liveBaseUrl = `${proto}://${host}`;
        if (reqPath === '/sitemap.xml') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/xml; charset=utf-8');
          res.end(buildSitemapXml(liveBaseUrl, lastmod, coachName));
          return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(buildRobotsTxt(liveBaseUrl));
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const reqPath = (req.url || '').split('?')[0];
        if (reqPath !== '/sitemap.xml' && reqPath !== '/robots.txt') {
          return next();
        }
        const {lastmod, coachName} = readSeoContext(rootDir);
        const host = req.headers.host || 'localhost:3000';
        const protoHeader = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
        const proto = protoHeader === 'https' || protoHeader === 'http' ? protoHeader : 'http';
        const liveBaseUrl = `${proto}://${host}`;
        if (reqPath === '/sitemap.xml') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/xml; charset=utf-8');
          res.end(buildSitemapXml(liveBaseUrl, lastmod, coachName));
          return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(buildRobotsTxt(liveBaseUrl));
      });
    },
  };
}

export default defineConfig(() => {
  return {
    base: '/',
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(import.meta.dirname, 'index.html'),
          admin: path.resolve(import.meta.dirname, 'admin.html'),
        },
      },
    },
    plugins: [
      dynamicSitemapPlugin(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'favicon-32x32.png',
          'apple-touch-icon.png',
          'data/site-content.json',
          'assets/aistudio/logo_7527b24b.webp',
          'assets/aistudio/logo_7527b24b.jpeg',
          'assets/aistudio/noura_pic_profile_616a1ba1.webp',
        ],
        manifest: {
          id: '/',
          name: 'المدربة نورة النعيمي - لايف كوتش ومستشارة أسرية - مدرب دولي معتمد',
          short_name: 'المدربة نورة',
          description:
            'الموقع الرسمي للمدربة نورة النعيمي - لايف كوتش ومستشارة أسرية - مدرب دولي معتمد.',
          lang: 'ar',
          dir: 'rtl',
          theme_color: '#FAF7F2',
          background_color: '#FAF7F2',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,webp,svg,woff,woff2,json}'],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/admin/, /^\/\.netlify\//],
          runtimeCaching: [
            {
              urlPattern: /^\/\.netlify\/.*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /\/data\/site-content\.json$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'site-content-cache',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 5,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const rootDir = import.meta.dirname;
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
