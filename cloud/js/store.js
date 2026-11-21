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

// IndexedDB Cache Helper
class CacheDB {
  static open() {
    return new Promise((resolve, reject) => {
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
      categories: [],
      libraryVersion: null,
      isOwner: isOwner(),
      authenticated: true,

      activeTab: 'folders', // 'folders' | 'songs'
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

    // 3. Fetch all tracks for library view
    try {
      const res = await cloudFetch('/api/tracks');
      if (res.ok) {
        const data = await res.json();
        const tracks = data.tracks || [];
        this.registerTracks(tracks);
        this.setState({ allTracks: tracks });
      }
    } catch (err) {
      console.warn('Tracks fetch failed:', err);
    }
  }

  applyBootstrapData(data) {
    const updates = {};
    if (data.folders) updates.folders = data.folders;
    if (data.daily_mix) {
      updates.dailyMix = data.daily_mix;
      if (data.daily_mix.tracks) this.registerTracks(data.daily_mix.tracks);
    }
    if (data.recent_tracks) {
      updates.recentTracks = data.recent_tracks;
      this.registerTracks(data.recent_tracks);
    }
    if (data.library_version) updates.libraryVersion = data.library_version;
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
    const queue = [...this.state.queue, id];
    this.setState({ queue });
    this.persistQueue();
  }
}

export const store = new Store();

// Export apiFetch globally so old code runs transparently
export async function apiFetch(url, options = {}) {
  return await cloudFetch(url, options);
}

if (typeof window !== 'undefined') {
  window.fetch = apiFetch;
}

export function lockOwnerSession() {
  lockCloud();
}
