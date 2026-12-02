/**
 * musicPrefs.js - Local browser persistence for My Music
 * Stores user preferences, liked songs, custom playlists, queue,
 * listening history, and search history without touching server audio files.
 */

const PREFIX = 'mymusic_v1_';

const DEFAULT_SETTINGS = {
  volume: 1.0,
  prevVolume: 1.0,
  isMuted: false,
  shuffle: false,
  repeatMode: 'off', // 'off' | 'all' | 'one'
  playbackRate: 1.0,
  autoplay: true,
  normalizeAudio: false,
  eqEnabled: false,
  eqPreset: 'flat',
  eqBands: [0, 0, 0, 0, 0], // 60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz
  compactLibrary: false,
  showRemainingTime: false,
  sidebarCollapsed: false,
};

function readJson(key, fallback) {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const musicPrefs = {
  getSettings() {
    return { ...DEFAULT_SETTINGS, ...readJson('settings', {}) };
  },

  saveSettings(partial) {
    const next = { ...this.getSettings(), ...partial };
    writeJson('settings', next);
    return next;
  },

  resetSettings() {
    writeJson('settings', { ...DEFAULT_SETTINGS });
    return { ...DEFAULT_SETTINGS };
  },

  getLikedIds() {
    const arr = readJson('liked_ids', []);
    return Array.isArray(arr) ? arr.map(Number).filter((n) => !Number.isNaN(n)) : [];
  },

  saveLikedIds(ids) {
    writeJson('liked_ids', Array.from(new Set(ids.map(Number))));
  },

  getCustomPlaylists() {
    const arr = readJson('custom_playlists', []);
    return Array.isArray(arr) ? arr : [];
  },

  saveCustomPlaylists(playlists) {
    writeJson('custom_playlists', Array.isArray(playlists) ? playlists : []);
  },

  getRecentlyPlayed() {
    const arr = readJson('recently_played', []);
    return Array.isArray(arr) ? arr : [];
  },

  saveRecentlyPlayed(items) {
    writeJson('recently_played', Array.isArray(items) ? items.slice(0, 50) : []);
  },

  getRecentSearches() {
    const arr = readJson('recent_searches', []);
    return Array.isArray(arr) ? arr : [];
  },

  saveRecentSearches(items) {
    writeJson('recent_searches', Array.isArray(items) ? items.slice(0, 12) : []);
  },

  getPlaybackSnapshot() {
    return readJson('playback_snapshot', null);
  },

  savePlaybackSnapshot(snapshot) {
    writeJson('playback_snapshot', snapshot);
  },

  getManualQueueIds() {
    const arr = readJson('manual_queue_ids', []);
    return Array.isArray(arr) ? arr.map(Number) : [];
  },

  saveManualQueueIds(ids) {
    writeJson('manual_queue_ids', Array.from(new Set(ids.map(Number))));
  },

  clearListeningHistory() {
    writeJson('recently_played', []);
  },

  clearAllPreferences() {
    this.resetSettings();
    writeJson('recent_searches', []);
    writeJson('playback_snapshot', null);
  },
};

export { DEFAULT_SETTINGS };
