/**
 * Deterministic SVG Cover Generator (Zero Network Requests)
 * Generates standalone SVG Data URIs derived from track ID and title.
 */

const PALETTES = [
  ['#4F46E5', '#7C3AED'],
  ['#7C3AED', '#DB2777'],
  ['#2563EB', '#0D9488'],
  ['#059669', '#10B981'],
  ['#D97706', '#DC2626'],
  ['#9333EA', '#4F46E5'],
  ['#E11D48', '#F97316'],
  ['#0284C7', '#6366F1'],
];

export function getDeterministicCover(trackId, title = '') {
  const idNum = Math.abs(parseInt(trackId, 10) || 0);
  const [c1, c2] = PALETTES[idNum % PALETTES.length];
  const char = (title && typeof title === 'string' && title.trim().length > 0)
    ? title.trim().charAt(0).toUpperCase()
    : '♫';

  // Safe XML escaping
  const safeChar = char === '&' ? '&amp;' : char === '<' ? '&lt;' : char === '>' ? '&gt;' : char;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${c1}"/>
      <stop offset="100%" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect width="320" height="320" rx="16" fill="url(#g)"/>
  <circle cx="160" cy="160" r="70" fill="rgba(255,255,255,0.08)"/>
  <circle cx="160" cy="160" r="24" fill="rgba(255,255,255,0.12)"/>
  <text x="160" y="178" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif" font-size="52" font-weight="700" fill="rgba(255,255,255,0.9)" text-anchor="middle">${safeChar}</text>
</svg>`;

  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

/**
 * Attaches automatic deterministic fallback to an <img> element on error.
 */
export function setCoverImage(imgEl, track, size = 96) {
  if (!imgEl) return;
  const fallback = getDeterministicCover(track ? track.id : 0, track ? track.title : '');
  if (!track || (!track.thumbnail_path && !track.thumbnail_url)) {
    imgEl.src = fallback;
    return;
  }
  const srcUrl = `/api/thumb/${track.id}?s=${size}`;
  imgEl.src = srcUrl;
  imgEl.onerror = () => {
    imgEl.onerror = null;
    imgEl.src = fallback;
  };
}
