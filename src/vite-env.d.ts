/// <reference types="vite/client" />

declare const __APP_BUILD_META__: {
  version: string;
  baseVersion: string;
  buildNumber: number | null;
  buildCode: string;
  commitSha: string | null;
  builtAtISO: string;
  environment: 'production' | 'preview' | 'development';
};
