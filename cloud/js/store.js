/**
 * store.js - Reactive State Store for Cloud Music Subsystem
 * Uses cloudFetch from api.js for Bearer authentication & dynamic tunnel routing.
 */

import { showToast } from './toast.js';
import { cloudFetch, lockCloud, tokenLogin, isOwner } from './api.js';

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

      activeTab: 'folders', // 'folders' | 'songs' | 'trash'
      activeFolderId: null,
      searchQuery: '',

      isSelecting: false,
      selectedTrackIds: new Set(),

      queue: [],
      queueIndex: -1,
      currentTrack: null,
      isPlaying: false,
      currentTime: 0,
      duration: 0,
      volume: 1.0,
      isMuted: false,
      repeatMode: 'off',
      shuffle: false,

      isNowPlayingOpen: false,
      isQueueDrawerOpen: false,
      accentColor: '#00f0ff',
    };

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
  }

  addToQueue(trackId) {
    const id = Number(trackId);
    const prevQueue = [...this.state.queue];
    const queue = [...this.state.queue, id];
    this.setState({ queue });
    this.persistQueue();
    return () => {
      this.setState({ queue: prevQueue });
      this.persistQueue();
    };
  }

  playNext(trackId) {
    const id = Number(trackId);
    const queue = [...this.state.queue];
    const insertAt = this.state.queueIndex >= 0 ? this.state.queueIndex + 1 : 0;
    queue.splice(insertAt, 0, id);
    this.setState({ queue });
    this.persistQueue();
  }

  clearQueue() {
    this.setState({ queue: [], queueIndex: -1 });
    this.persistQueue();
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
