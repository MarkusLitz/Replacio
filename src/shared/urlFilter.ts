import type { Settings } from './types';

function escapeRegex(value: string): string {
  return value.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
}

function globToRegExp(glob: string): RegExp {
  const escaped = escapeRegex(glob).replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`, 'i');
}

export function normalizeSitePattern(raw: string): string {
  let cleaned = raw.trim();
  if (!cleaned) return '';

  // Strip scheme if user pasted a full URL
  cleaned = cleaned.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, '');
  // Strip query string and hash unless wildcard explicitly targets it
  const hashIdx = cleaned.indexOf('#');
  if (hashIdx !== -1) cleaned = cleaned.slice(0, hashIdx);
  const queryIdx = cleaned.indexOf('?');
  if (queryIdx !== -1) cleaned = cleaned.slice(0, queryIdx);

  // Strip trailing slash for bare domains (e.g. "github.com/" -> "github.com")
  if (cleaned.endsWith('/') && cleaned.indexOf('/') === cleaned.length - 1) {
    cleaned = cleaned.slice(0, -1);
  }

  const slashPos = cleaned.indexOf('/');
  if (slashPos === -1) {
    return cleaned.toLowerCase();
  }

  const hostPart = cleaned.slice(0, slashPos).toLowerCase();
  const pathPart = cleaned.slice(slashPos);
  return `${hostPart}${pathPart}`;
}

export function isSupportedWebUrl(urlStr: string): boolean {
  if (!urlStr) return false;
  try {
    const parsed = new URL(urlStr);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'file:';
  } catch {
    return false;
  }
}

export function matchesSitePattern(urlStr: string, rawPattern: string): boolean {
  const pattern = normalizeSitePattern(rawPattern);
  if (!pattern || !urlStr) return false;

  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    // Allow user to type bare host/path in the pattern tester without "https://"
    try {
      parsed = new URL(`https://${urlStr}`);
    } catch {
      return false;
    }
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:' && parsed.protocol !== 'file:') {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  if (!host) return false;

  const pathname = parsed.pathname || '/';
  const slashIndex = pattern.indexOf('/');

  // 1. Host + Path pattern (e.g. "docs.google.com/spreadsheets/*" or "*.example.com/app/*")
  if (slashIndex !== -1) {
    const hostPattern = pattern.slice(0, slashIndex);
    const pathPattern = pattern.slice(slashIndex);

    if (!matchesHostPattern(host, hostPattern)) {
      return false;
    }

    // Treat trailing "/*" as matching both "/foo" and "/foo/..."
    if (pathPattern.endsWith('/*')) {
      const basePath = pathPattern.slice(0, -2);
      if (pathname.toLowerCase() === basePath.toLowerCase()) {
        return true;
      }
    }

    return globToRegExp(pathPattern).test(pathname);
  }

  // 2. Host-only pattern
  return matchesHostPattern(host, pattern);
}

function matchesHostPattern(host: string, hostPattern: string): boolean {
  if (hostPattern === '*') return true;

  // "*.example.com" matches both "sub.example.com" and "example.com"
  if (hostPattern.startsWith('*.') && !hostPattern.slice(2).includes('*')) {
    const baseDomain = hostPattern.slice(2);
    return host === baseDomain || host.endsWith(`.${baseDomain}`);
  }

  // Exact domain without wildcards matches the domain itself and its subdomains
  if (!hostPattern.includes('*')) {
    return host === hostPattern || host.endsWith(`.${hostPattern}`);
  }

  return globToRegExp(hostPattern).test(host);
}

export function isUrlAllowed(
  urlStr: string,
  settings: Pick<Settings, 'siteFilterMode' | 'sitePatterns'>,
): boolean {
  if (!isSupportedWebUrl(urlStr)) {
    return false;
  }

  const hasMatch = settings.sitePatterns.some((pattern) => matchesSitePattern(urlStr, pattern));
  if (settings.siteFilterMode === 'blacklist') {
    return !hasMatch;
  }
  return hasMatch;
}

export function toggleHostnameInSettings(hostname: string, settings: Settings): Settings {
  const cleanHost = normalizeSitePattern(hostname);
  if (!cleanHost) return settings;

  const syntheticUrl = `https://${cleanHost}/`;
  const currentlyAllowed = isUrlAllowed(syntheticUrl, settings);
  const nextPatterns = [...settings.sitePatterns];

  if (settings.siteFilterMode === 'blacklist') {
    if (currentlyAllowed) {
      if (!nextPatterns.includes(cleanHost)) {
        nextPatterns.push(cleanHost);
      }
    } else {
      return {
        ...settings,
        sitePatterns: nextPatterns.filter((p) => !matchesSitePattern(syntheticUrl, p)),
      };
    }
  } else {
    // whitelist mode
    if (currentlyAllowed) {
      return {
        ...settings,
        sitePatterns: nextPatterns.filter((p) => !matchesSitePattern(syntheticUrl, p)),
      };
    } else if (!nextPatterns.includes(cleanHost)) {
      nextPatterns.push(cleanHost);
    }
  }

  return {
    ...settings,
    sitePatterns: nextPatterns,
  };
}
