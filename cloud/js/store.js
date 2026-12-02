/**
 * store.js - Reactive State Store for Cloud Music Subsystem
 * Uses cloudFetch from api.js for Bearer authentication & dynamic tunnel routing.
 */

import { showToast } from './toast.js';
import { cloudFetch, lockCloud, tokenLogin, isOwner } from './api.js';
import { musicPrefs } from './musicPrefs.js';

const DB_NAME = 'MyMusicCloudIDB';
const DB_VERSION = 1;
const STORE_BOOTSTRAP = 'bootstrap_cache';
const STORE_QUEUE = 'queue_cache';

/**
 * Normalizes /api/tracks response:
 * Unpaginated /api/tracks returns a raw JSON array `[...]` (music_app.py:list_tracks),
 * whereas paginated /api/tracks?cursor=... returns `{ tracks: [...], next_cursor, has_more }`.
 */
export function parseTracksResponse(data) {
  if (Array.isArray(data)) {
    return data;
  }
  if (data && Array.isArray(data.tracks)) {
    return data.tracks;
  }
  return [];
}

/**
 * Normalizes /api/folders response whether raw array or `{ folders: [...] }`.
 */
export function parseFoldersResponse(data) {
  if (Array.isArray(data)) {
    return data;
  }
  if (data && Array.isArray(data.folders)) {
    return data.folders;
  }
  return [];
}

// IndexedDB Cache Helper (safe when indexedDB is absent in Node tests)
class CacheDB {
  static open() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_BOOTSTRAP)) {
          db.createObjectStore(STORE_BOOTSTRAP, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          db.createObjectStore(STORE_QUEUE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  static async get(storeName, key) {
    try {
      const db = await this.open();
      return new Promise((resolve) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result ? req.result.data : null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  static async set(storeName, key, data) {
    try {
      const db = await this.open();
      return new Promise((resolve) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put({ key, data, timestamp: Date.now() });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch {
      return false;
    }
  }
}

class Store {
  constructor() {
    this.trackMap = new Map();

    const savedSettings = musicPrefs.getSettings();
    const savedSnap = musicPrefs.getPlaybackSnapshot();

    this.state = {
      folders: [],
      dailyMix: null,
      recentTracks: [],
      allTracks: [],
      trashedTracks: [],
      categories: [],
      libraryVersion: null,
      isOwner: typeof sessionStorage !== 'undefined' ? isOwner() : false,
      authenticated: true,

      activeTab: 'browse', // 'browse' | 'search' | 'folders' | 'songs' | 'liked' | 'recent' | 'added' | 'playlist' | 'settings' | 'trash'
      activeFolderId: null,
      activePlaylistId: null,
      searchQuery: '',

      isSelecting: false,
      selectedTrackIds: new Set(),

      queue: Array.isArray(savedSnap?.queue) ? savedSnap.queue : [],
      queueIndex: typeof savedSnap?.queueIndex === 'number' ? savedSnap.queueIndex : -1,
      manualQueueIds: musicPrefs.getManualQueueIds(),
      currentTrack: savedSnap?.currentTrack || null,
      isPlaying: false,
      currentTime: typeof savedSnap?.currentTime === 'number' ? savedSnap.currentTime : 0,
      duration: savedSnap?.currentTrack?.duration || 0,
      volume: savedSettings.volume,
      prevVolume: savedSettings.prevVolume,
      isMuted: savedSettings.isMuted,
      repeatMode: savedSettings.repeatMode,
      shuffle: savedSettings.shuffle,
      playbackRate: savedSettings.playbackRate,
      autoplay: savedSettings.autoplay,
      settings: savedSettings,

      likedIds: new Set(musicPrefs.getLikedIds()),
      customPlaylists: musicPrefs.getCustomPlaylists(),
      recentlyPlayed: musicPrefs.getRecentlyPlayed(),
      recentSearches: musicPrefs.getRecentSearches(),

      sleepTimerEndsAt: null,
      sleepTimerMode: null, // null | 'minutes' | 'end_of_track'

      isNowPlayingOpen: false,
      isQueueDrawerOpen: false,
      accentColor: '#00f0ff',
    };

    if (this.state.currentTrack) {
      this.registerTracks(this.state.currentTrack);
    }

    this.listeners = new Set();
  }

  registerTracks(tracks) {
    if (!tracks) return;
    const arr = Array.isArray(tracks) ? tracks : [tracks];
    for (const t of arr) {
      if (t && t.id != null) {
        this.trackMap.set(Number(t.id), t);
      }
    }
  }

  getTrack(trackId) {
    return this.trackMap.get(Number(trackId)) || null;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  setState(updates) {
    this.state = { ...this.state, ...updates };
    this.listeners.forEach((fn) => fn(this.state));
  }

  async loadBootstrap() {
    // 1. Check local IndexedDB cache
    const cached = await CacheDB.get(STORE_BOOTSTRAP, 'bootstrap');
    if (cached) {
      this.applyBootstrapData(cached);
    }

    // 2. Fetch fresh bootstrap from phone
    try {
      const res = await cloudFetch('/api/bootstrap');
      if (res.ok) {
        const data = await res.json();
        this.applyBootstrapData(data);
        await CacheDB.set(STORE_BOOTSTRAP, 'bootstrap', data);
      }
    } catch (err) {
      console.warn('Bootstrap fetch failed:', err);
    }

    // 3. Fetch all tracks for library view (handles both raw array and {tracks: [...]})
    try {
      const res = await cloudFetch('/api/tracks');
      if (res.ok) {
        const data = await res.json();
        const tracks = parseTracksResponse(data);
        this.registerTracks(tracks);
        this.setState({ allTracks: tracks });
      }
    } catch (err) {
      console.warn('Tracks fetch failed:', err);
    }
  }

  async loadTrashedTracks() {
    try {
      const res = await cloudFetch('/api/tracks/trash');
      if (res.ok) {
        const data = await res.json();
        const tracks = parseTracksResponse(data);
        this.setState({ trashedTracks: tracks });
        return tracks;
      }
    } catch (err) {
      console.warn('Trashed tracks fetch failed:', err);
    }
    return [];
  }

  applyBootstrapData(data) {
    const updates = {};
    if (data.folders) updates.folders = parseFoldersResponse(data.folders);
    if (data.daily_mix) {
      updates.dailyMix = data.daily_mix;
      if (data.daily_mix.tracks) this.registerTracks(data.daily_mix.tracks);
    }
    if (data.recent_tracks) {
      updates.recentTracks = data.recent_tracks;
      this.registerTracks(data.recent_tracks);
    }
    if (data.library_version) updates.libraryVersion = data.library_version;
    if (data.auth && typeof data.auth.is_owner === 'boolean') {
      updates.isOwner = data.auth.is_owner;
    }
    this.setState(updates);
  }

  persistQueue() {
    CacheDB.set(STORE_QUEUE, 'current_queue', {
      queue: this.state.queue,
      queueIndex: this.state.queueIndex,
    });
    musicPrefs.saveManualQueueIds(this.state.manualQueueIds || []);
    musicPrefs.savePlaybackSnapshot({
      queue: this.state.queue,
      queueIndex: this.state.queueIndex,
      currentTrack: this.state.currentTrack,
      currentTime: this.state.currentTime,
    });
  }

  addToQueue(trackId) {
    const id = Number(trackId);
    const prevQueue = [...this.state.queue];
    const prevManual = [...(this.state.manualQueueIds || [])];
    const queue = [...this.state.queue, id];
    const manualQueueIds = Array.from(new Set([...prevManual, id]));
    this.setState({ queue, manualQueueIds });
    this.persistQueue();
    return () => {
      this.setState({ queue: prevQueue, manualQueueIds: prevManual });
      this.persistQueue();
    };
  }

  playNext(trackId) {
    const id = Number(trackId);
    const queue = [...this.state.queue];
    const insertAt = this.state.queueIndex >= 0 ? this.state.queueIndex + 1 : 0;
    queue.splice(insertAt, 0, id);
    const manualQueueIds = Array.from(new Set([...(this.state.manualQueueIds || []), id]));
    this.setState({ queue, manualQueueIds });
    this.persistQueue();
  }

  removeFromQueue(index) {
    const idx = Number(index);
    const queue = [...this.state.queue];
    if (idx < 0 || idx >= queue.length) return;
    const [removedId] = queue.splice(idx, 1);
    let queueIndex = this.state.queueIndex;
    if (idx < queueIndex) queueIndex -= 1;
    else if (idx === queueIndex && queueIndex >= queue.length) queueIndex = queue.length - 1;
    const manualQueueIds = (this.state.manualQueueIds || []).filter((id) => Number(id) !== Number(removedId));
    this.setState({ queue, queueIndex, manualQueueIds });
    this.persistQueue();
  }

  reorderQueue(fromIdx, toIdx) {
    const from = Number(fromIdx);
    const to = Number(toIdx);
    const queue = [...this.state.queue];
    if (from < 0 || from >= queue.length || to < 0 || to >= queue.length || from === to) return;
    const [moved] = queue.splice(from, 1);
    queue.splice(to, 0, moved);
    let queueIndex = this.state.queueIndex;
    if (queueIndex === from) queueIndex = to;
    else if (from < queueIndex && to >= queueIndex) queueIndex -= 1;
    else if (from > queueIndex && to <= queueIndex) queueIndex += 1;
    this.setState({ queue, queueIndex });
    this.persistQueue();
  }

  clearManualQueue() {
    const { queue, queueIndex, manualQueueIds } = this.state;
    const manualSet = new Set((manualQueueIds || []).map(Number));
    const currentId = queueIndex >= 0 ? Number(queue[queueIndex]) : null;
    const nextQueue = [];
    let nextIndex = -1;
    queue.forEach((tid, idx) => {
      const n = Number(tid);
      if (idx === queueIndex || !manualSet.has(n)) {
        if (idx === queueIndex) nextIndex = nextQueue.length;
        nextQueue.push(tid);
      }
    });
    if (currentId != null && nextIndex === -1 && nextQueue.length > 0) nextIndex = 0;
    this.setState({ queue: nextQueue, queueIndex: nextIndex, manualQueueIds: [] });
    this.persistQueue();
  }

  clearQueue() {
    this.setState({ queue: [], queueIndex: -1, manualQueueIds: [] });
    this.persistQueue();
  }

  isLiked(trackId) {
    return this.state.likedIds.has(Number(trackId));
  }

  toggleLike(trackId) {
    const id = Number(trackId);
    const next = new Set(this.state.likedIds);
    let liked = false;
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
      liked = true;
    }
    musicPrefs.saveLikedIds(Array.from(next));
    this.setState({ likedIds: next });
    return liked;
  }

  createCustomPlaylist({ name, description = '', artwork = '' }) {
    const cleanName = String(name || '').trim();
    if (!cleanName) return null;
    const playlist = {
      id: 'pl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      name: cleanName,
      description: String(description || '').trim(),
      artwork: artwork || '',
      trackIds: [],
      createdAt: Date.now(),
    };
    const next = [...this.state.customPlaylists, playlist];
    musicPrefs.saveCustomPlaylists(next);
    this.setState({ customPlaylists: next });
    return playlist;
  }

  updateCustomPlaylist(playlistId, updates) {
    const next = this.state.customPlaylists.map((pl) =>
      pl.id === playlistId ? { ...pl, ...updates } : pl
    );
    musicPrefs.saveCustomPlaylists(next);
    this.setState({ customPlaylists: next });
  }

  deleteCustomPlaylist(playlistId) {
    const next = this.state.customPlaylists.filter((pl) => pl.id !== playlistId);
    musicPrefs.saveCustomPlaylists(next);
    this.setState({
      customPlaylists: next,
      activePlaylistId: this.state.activePlaylistId === playlistId ? null : this.state.activePlaylistId,
    });
  }

  addTrackToCustomPlaylist(playlistId, trackId) {
    const id = Number(trackId);
    let added = false;
    let duplicate = false;
    const next = this.state.customPlaylists.map((pl) => {
      if (pl.id !== playlistId) return pl;
      if (pl.trackIds.includes(id)) {
        duplicate = true;
        return pl;
      }
      added = true;
      return { ...pl, trackIds: [...pl.trackIds, id] };
    });
    if (added) {
      musicPrefs.saveCustomPlaylists(next);
      this.setState({ customPlaylists: next });
    }
    return { added, duplicate };
  }

  removeTrackFromCustomPlaylist(playlistId, trackId) {
    const id = Number(trackId);
    const next = this.state.customPlaylists.map((pl) =>
      pl.id === playlistId
        ? { ...pl, trackIds: pl.trackIds.filter((tid) => Number(tid) !== id) }
        : pl
    );
    musicPrefs.saveCustomPlaylists(next);
    this.setState({ customPlaylists: next });
  }

  recordPlay(track) {
    if (!track || track.id == null) return;
    const id = Number(track.id);
    this.registerTracks(track);
    const filtered = (this.state.recentlyPlayed || []).filter((item) => Number(item.id) !== id);
    const next = [{ id, playedAt: Date.now() }, ...filtered].slice(0, 50);
    musicPrefs.saveRecentlyPlayed(next);
    this.setState({ recentlyPlayed: next });
  }

  addSearchHistory(query) {
    const q = String(query || '').trim();
    if (!q) return;
    const next = [q, ...(this.state.recentSearches || []).filter((s) => s.toLowerCase() !== q.toLowerCase())].slice(0, 12);
    musicPrefs.saveRecentSearches(next);
    this.setState({ recentSearches: next });
  }

  clearSearchHistory() {
    musicPrefs.saveRecentSearches([]);
    this.setState({ recentSearches: [] });
  }

  clearListeningHistory() {
    musicPrefs.clearListeningHistory();
    this.setState({ recentlyPlayed: [] });
  }

  updateSettings(partial) {
    const next = musicPrefs.saveSettings(partial);
    const stateUpdates = { settings: next };
    if ('volume' in partial) stateUpdates.volume = next.volume;
    if ('prevVolume' in partial) stateUpdates.prevVolume = next.prevVolume;
    if ('isMuted' in partial) stateUpdates.isMuted = next.isMuted;
    if ('shuffle' in partial) stateUpdates.shuffle = next.shuffle;
    if ('repeatMode' in partial) stateUpdates.repeatMode = next.repeatMode;
    if ('playbackRate' in partial) stateUpdates.playbackRate = next.playbackRate;
    if ('autoplay' in partial) stateUpdates.autoplay = next.autoplay;
    this.setState(stateUpdates);
    return next;
  }

  resetPreferences() {
    musicPrefs.clearAllPreferences();
    const s = musicPrefs.getSettings();
    this.setState({
      settings: s,
      volume: s.volume,
      prevVolume: s.prevVolume,
      isMuted: s.isMuted,
      shuffle: s.shuffle,
      repeatMode: s.repeatMode,
      playbackRate: s.playbackRate,
      autoplay: s.autoplay,
      recentSearches: [],
    });
  }

  optimisticRemoveTrack(trackId, onCommit, onUndo) {
    const id = Number(trackId);
    const prevTracks = [...this.state.allTracks];
    this.setState({
      allTracks: prevTracks.filter((t) => Number(t.id) !== id),
    });
    const timer = setTimeout(() => {
      if (onCommit) onCommit();
    }, 3500);
    return () => {
      clearTimeout(timer);
      this.setState({ allTracks: prevTracks });
      if (onUndo) onUndo();
    };
  }
}

export const store = new Store();

export async function apiFetch(url, options = {}) {
  return await cloudFetch(url, options);
}

export function lockOwnerSession() {
  lockCloud();
}
