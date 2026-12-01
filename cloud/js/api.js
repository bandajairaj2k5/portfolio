// ==============================================================================
// cloud/js/api.js - Unified Cloud API Client & Authentication Manager
// Handles Cloudflare Quick Tunnel discovery, Bearer tokens, and Media Tickets.
// ==============================================================================

const STATE_RAW_URL = 'https://raw.githubusercontent.com/bandajairaj2k5/portfolio/cloud-state/cloud.json';
const TUNNEL_REGEX = /^https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com\/?$/;
const LOCAL_DEV_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/;
const nativeFetch = (typeof globalThis !== 'undefined' && typeof globalThis.fetch === 'function')
  ? globalThis.fetch.bind(globalThis)
  : (...args) => fetch(...args);

function isAllowedApiBase(url) {
  if (!url) return false;
  if (TUNNEL_REGEX.test(url)) return true;
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
    LOCAL_DEV_REGEX.test(url)
  ) {
    return true;
  }
  return false;
}

let activeApiBase = null;
let cachedTicket = null;
let ticketExpiresAt = 0;

/**
 * Resolves the active backend endpoint.
 * Discovers from GitHub raw branch cloud-state and verifies /healthz.
 */
export async function getApiBase(forceRefresh = false) {
  if (!forceRefresh && activeApiBase) {
    return activeApiBase;
  }

  // Check sessionStorage cache first
  const cached = sessionStorage.getItem('cloud_api_base');
  if (!forceRefresh && isAllowedApiBase(cached)) {
    try {
      const controller = new AbortController();
      const tid = setTimeout(() => controller.abort(), 3000);
      const res = await nativeFetch(`${cached.replace(/\/+$/, '')}/healthz`, {
        signal: controller.signal,
        cache: 'no-cache'
      });
      clearTimeout(tid);
      if (res.ok) {
        activeApiBase = cached.replace(/\/+$/, '');
        return activeApiBase;
      }
    } catch (_) {
      // Fall through to rediscovery
    }
  }

  // Fetch cloud.json from raw.githubusercontent.com with 1-minute cache bust
  const minuteBucket = Math.floor(Date.now() / 60000);
  const discoveryUrl = `${STATE_RAW_URL}?t=${minuteBucket}`;

  let rawUrl = '';
  try {
    const res = await nativeFetch(discoveryUrl, { cache: 'no-cache' });
    if (!res.ok) {
      throw new Error(`Unable to fetch cloud state (HTTP ${res.status})`);
    }
    const data = await res.json();
    rawUrl = (data && typeof data.url === 'string') ? data.url.trim() : '';
  } catch (err) {
    throw new Error('Phone server offline or restarting');
  }

  if (!rawUrl || !TUNNEL_REGEX.test(rawUrl)) {
    throw new Error('No valid cloud tunnel URL found in state registry');
  }

  const normalized = rawUrl.replace(/\/+$/, '');

  // Probe /healthz on the discovered tunnel URL
  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), 4000);
  try {
    const health = await nativeFetch(`${normalized}/healthz`, {
      signal: controller.signal,
      cache: 'no-cache'
    });
    clearTimeout(tid);
    if (!health.ok) {
      throw new Error('Discovered tunnel endpoint returned unhealthy status');
    }
  } catch (err) {
    clearTimeout(tid);
    throw new Error('Phone server offline or unreachable via tunnel');
  }

  activeApiBase = normalized;
  sessionStorage.setItem('cloud_api_base', normalized);
  return activeApiBase;
}

/**
 * Returns stored auth token if present in sessionStorage.
 */
export function getAuthToken() {
  return sessionStorage.getItem('cloud_auth_token') || '';
}

/**
 * Returns stored user role ('owner' | 'listener')
 */
export function getUserRole() {
  return sessionStorage.getItem('cloud_user_role') || '';
}

export function isOwner() {
  return getUserRole() === 'owner';
}

/**
 * Authenticates user password against phone API and stores Bearer token.
 */
export async function tokenLogin(password) {
  const base = await getApiBase();
  const res = await nativeFetch(`${base}/api/auth/token-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password })
  });

  const data = await res.json().catch(() => ({}));

  if (res.status === 429) {
    const retrySec = data.retry_after || 900;
    throw new Error(data.error || `Too many failed attempts. Locked out for ${Math.ceil(retrySec / 60)} minutes.`);
  }

  if (!res.ok || !data.token) {
    throw new Error(data.error || 'Invalid password');
  }

  sessionStorage.setItem('cloud_auth_token', data.token);
  sessionStorage.setItem('cloud_user_role', data.role || (data.is_owner ? 'owner' : 'listener'));
  return data;
}

/**
 * Clears sessionStorage token and locks application.
 */
export function lockCloud() {
  sessionStorage.removeItem('cloud_auth_token');
  sessionStorage.removeItem('cloud_user_role');
  cachedTicket = null;
  ticketExpiresAt = 0;
  window.location.assign('index.html');
}

/**
 * Obtains a 5-minute media ticket for streaming <img>, <video>, <audio>.
 */
export async function getMediaTicket(force = false) {
  const now = Date.now();
  if (!force && cachedTicket && now < ticketExpiresAt) {
    return cachedTicket;
  }

  const res = await cloudFetch('/api/auth/media-ticket', { method: 'POST' });
  if (!res.ok) {
    throw new Error('Failed to obtain media ticket');
  }
  const data = await res.json();
  cachedTicket = data.ticket;
  ticketExpiresAt = now + ((data.expires_in || 300) - 30) * 1000;
  return cachedTicket;
}

/**
 * Formats a media URL with ticket for <img>, <video>, or <audio>.
 */
export async function getMediaUrl(endpoint) {
  const base = await getApiBase();
  const ticket = await getMediaTicket();
  const cleanPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const separator = cleanPath.includes('?') ? '&' : '?';
  return `${base}${cleanPath}${separator}t=${encodeURIComponent(ticket)}`;
}

/**
 * Authenticated Fetch wrapper.
 * Automatically injects Bearer token and triggers re-authentication on 401.
 */
export async function cloudFetch(endpoint, options = {}) {
  const base = await getApiBase();
  const url = endpoint.startsWith('http') ? endpoint : `${base}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  const headers = new Headers(options.headers || {});
  const token = getAuthToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const opts = {
    ...options,
    headers
  };

  const response = await nativeFetch(url, opts);

  if (response.status === 401) {
    // Show unlock modal if present, or redirect to password screen
    promptReauth();
  }

  return response;
}

/**
 * Displays session expired unlock modal if available, else redirects to index.html.
 */
function promptReauth() {
  const modal = document.getElementById('cloud-unlock-modal');
  if (modal) {
    modal.style.display = 'flex';
  } else {
    sessionStorage.removeItem('cloud_auth_token');
    window.location.assign('index.html?expired=1');
  }
}
