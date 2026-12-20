import { execSync } from 'node:child_process';
import fs from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

function resolveBuildMeta(mode: string) {
  let baseVersion = '1.0.0';
  try {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')) as {
      version?: string;
    };
    if (pkg.version && pkg.version !== '0.0.0') {
      baseVersion = pkg.version;
    }
  } catch {
    // Keep default semantic base version
  }

  let gitCount: number | null = null;
  let gitSha: string | null = null;
  try {
    const rawCount = execSync('git rev-list --count HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
    const parsed = Number.parseInt(rawCount, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      gitCount = parsed;
    }
  } catch {
    gitCount = null;
  }

  try {
    const rawSha = execSync('git rev-parse --short=7 HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
    if (/^[a-f0-9]{7,}$/i.test(rawSha)) {
      gitSha = rawSha.slice(0, 7).toLowerCase();
    }
  } catch {
    gitSha = null;
  }

  const envSha = (process.env.VERCEL_GIT_COMMIT_SHA || '').trim();
  const commitSha =
    envSha.length >= 7 ? envSha.slice(0, 7).toLowerCase() : gitSha;

  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const hh = String(now.getUTCHours()).padStart(2, '0');
  const min = String(now.getUTCMinutes()).padStart(2, '0');

  const envBuildRaw = Number.parseInt(
    process.env.BUILD_NUMBER || process.env.GITHUB_RUN_NUMBER || '',
    10,
  );
  const buildNumber =
    gitCount !== null && gitCount > 0
      ? gitCount
      : Number.isFinite(envBuildRaw) && envBuildRaw > 0
        ? envBuildRaw
        : null;

  const [maj = '1', minor = '0'] = baseVersion.split('.');
  const version =
    buildNumber !== null
      ? `${maj}.${minor}.${buildNumber}`
      : `${maj}.${minor}.${yyyy.toString().slice(-2)}${mm}${dd}`;

  const vercelDeployId = (process.env.VERCEL_DEPLOYMENT_ID || '').trim();
  const buildCode = commitSha
    ? commitSha
    : vercelDeployId
      ? vercelDeployId.replace(/^dpl_/, '').slice(0, 7).toLowerCase()
      : `${mm}${dd}-${hh}${min}`;

  const vercelEnv = (process.env.VERCEL_ENV || '').toLowerCase();
  const environment: 'production' | 'preview' | 'development' =
    vercelEnv === 'production'
      ? 'production'
      : vercelEnv === 'preview'
        ? 'preview'
        : mode === 'production'
          ? 'production'
          : 'development';

  return {
    version,
    baseVersion,
    buildNumber,
    buildCode,
    commitSha,
    builtAtISO: now.toISOString(),
    environment,
  };
}

export default defineConfig(({ mode }) => {
  const buildMeta = resolveBuildMeta(mode);

  return {
    define: {
      __APP_BUILD_META__: JSON.stringify(buildMeta),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png', 'displacement-map.png'],
        manifest: {
          id: '/',
          name: 'JEE Recall OS',
          short_name: 'JEE Recall',
          description: 'Active-recall spaced repetition, 1-3-7-21 scheduler, Trap Diary, and JEE mixed quiz coach.',
          theme_color: '#FFF8F5',
          background_color: '#FFF8F5',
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
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallbackDenylist: [/^\/__\/auth/, /^\/api\//],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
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
