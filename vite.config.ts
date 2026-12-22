import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

function computeSourceHash(rootDir: string): string {
  const hash = crypto.createHash('sha256');
  const walk = (dir: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (
        entry.name === 'node_modules' ||
        entry.name === 'dist' ||
        entry.name === '.git' ||
        entry.name === 'build-meta.json'
      ) {
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        try {
          hash.update(path.relative(rootDir, fullPath));
          hash.update(fs.readFileSync(fullPath));
        } catch {
          // Ignore unreadable transient files
        }
      }
    }
  };

  walk(path.join(rootDir, 'src'));
  for (const single of ['index.html', 'package.json', 'server.ts']) {
    const p = path.join(rootDir, single);
    try {
      if (fs.existsSync(p)) {
        hash.update(single);
        hash.update(fs.readFileSync(p));
      }
    } catch {
      // Ignore unreadable files
    }
  }
  return hash.digest('hex');
}

function readOrBumpLocalBuildNumber(
  rootDir: string,
  sourceHash: string,
): number {
  const metaPath = path.join(rootDir, 'build-meta.json');
  let storedNumber = 0;
  let storedHash = '';

  try {
    if (fs.existsSync(metaPath)) {
      const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
        buildNumber?: number;
        lastHash?: string;
      };
      if (typeof parsed.buildNumber === 'number' && Number.isFinite(parsed.buildNumber) && parsed.buildNumber >= 0) {
        storedNumber = Math.floor(parsed.buildNumber);
      }
      if (typeof parsed.lastHash === 'string') {
        storedHash = parsed.lastHash;
      }
    }
  } catch {
    storedNumber = 0;
    storedHash = '';
  }

  let nextNumber = storedNumber > 0 ? storedNumber : 1;
  if (sourceHash !== storedHash) {
    nextNumber = storedNumber + 1;
    try {
      fs.writeFileSync(
        metaPath,
        `${JSON.stringify({ buildNumber: nextNumber, lastHash: sourceHash }, null, 2)}\n`,
        'utf8',
      );
    } catch {
      // Ignore write failures on read-only containers
    }
  }
  return nextNumber;
}

function resolveBuildMeta(mode: string) {
  let baseVersion = '2.4.0';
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
  const sourceHash = computeSourceHash(__dirname);

  const envBuildRaw = Number.parseInt(
    process.env.BUILD_NUMBER || process.env.GITHUB_RUN_NUMBER || '',
    10,
  );
  const localBuildNumber =
    gitCount === null && !(Number.isFinite(envBuildRaw) && envBuildRaw > 0)
      ? readOrBumpLocalBuildNumber(__dirname, sourceHash)
      : null;

  const buildNumber =
    gitCount !== null && gitCount > 0
      ? gitCount
      : Number.isFinite(envBuildRaw) && envBuildRaw > 0
        ? envBuildRaw
        : localBuildNumber;

  const [maj = '2', minor = '4'] = baseVersion.split('.');
  const version =
    buildNumber !== null
      ? `${maj}.${minor}.${buildNumber}`
      : `${maj}.${minor}.0`;

  const vercelDeployId = (process.env.VERCEL_DEPLOYMENT_ID || '').trim();
  const buildCode = commitSha
    ? commitSha
    : vercelDeployId
      ? vercelDeployId.replace(/^dpl_/, '').slice(0, 7).toLowerCase()
      : sourceHash.slice(0, 7).toLowerCase();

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
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png', 'displacement-map.png', 'push-sw.js'],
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
          importScripts: ['/push-sw.js'],
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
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
