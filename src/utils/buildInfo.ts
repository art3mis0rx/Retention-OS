export interface BuildInfo {
  version: string;
  baseVersion: string;
  buildNumber: number | null;
  buildCode: string;
  commitSha: string | null;
  builtAtISO: string;
  environment: 'production' | 'preview' | 'development';
  shortDate: string;
  fullDate: string;
  footerLabel: string;
}

function readRawMeta() {
  if (typeof __APP_BUILD_META__ !== 'undefined') {
    return __APP_BUILD_META__;
  }
  return {
    version: '1.0.0',
    baseVersion: '1.0.0',
    buildNumber: null,
    buildCode: 'local',
    commitSha: null,
    builtAtISO: new Date().toISOString(),
    environment: 'development' as const,
  };
}

function formatDate(iso: string, includeYear: boolean): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Current';
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      ...(includeYear ? { year: 'numeric' } : {}),
    });
  } catch {
    return 'Current';
  }
}

const raw = readRawMeta();
const shortDate = formatDate(raw.builtAtISO, false);
const fullDate = formatDate(raw.builtAtISO, true);

export const BUILD_INFO: BuildInfo = {
  ...raw,
  shortDate,
  fullDate,
  footerLabel: `v${raw.version} · ${shortDate}`,
};
