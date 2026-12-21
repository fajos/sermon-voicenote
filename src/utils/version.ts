import appJson from '../../app.json';

export const INSTALLED_APP_VERSION: string = appJson.expo.version || '1.0.0';

function parseSemver(version: string): [number, number, number] {
  const parts = String(version || '0.0.0')
    .trim()
    .replace(/^v/i, '')
    .split('.')
    .map((p) => {
      const n = parseInt(p.replace(/[^0-9].*$/, ''), 10);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    });
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

/**
 * Returns true if `currentVersion` is strictly lower than `minVersion`.
 */
export function isVersionOutdated(
  currentVersion: string,
  minVersion: string | null | undefined
): boolean {
  if (!minVersion || !minVersion.trim()) return false;
  const [cMaj, cMin, cPat] = parseSemver(currentVersion);
  const [mMaj, mMin, mPat] = parseSemver(minVersion);

  if (cMaj !== mMaj) return cMaj < mMaj;
  if (cMin !== mMin) return cMin < mMin;
  return cPat < mPat;
}
