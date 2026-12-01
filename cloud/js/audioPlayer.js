/**
 * audioPlayer.js - Audio Player Engine for Cloud Music Subsystem
 * Uses getMediaUrl from api.js to append dynamic media tickets (?t=).
 */

import { store } from './store.js';
import { getMediaUrl } from './api.js';

class AudioPlayer {
  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.audio.crossOrigin = 'anonymous';

    this.setupListeners();
  }

  setupListeners() {
    this.audio.addEventListener('play', () => {
      store.setState({ isPlaying: true });
    });

    this.audio.addEventListener('pause', () => {
      store.setState({ isPlaying: false });
    });

    this.audio.addEventListener('timeupdate', () => {
      const cur = this.audio.currentTime || 0;
      const dur = this.audio.duration || 0;
      store.setState({ currentTime: cur, duration: dur });
    });

    this.audio.addEventListener('loadedmetadata', () => {
      store.setState({ duration: this.audio.duration || 0 });
    });

    this.audio.addEventListener('ended', () => {
      this.next();
    });
  }

  async playTrack(trackOrId, queue = null) {
    if (!trackOrId) return;

    let track = null;
    let trackId = null;

    if (typeof trackOrId === 'object') {
      track = trackOrId;
      trackId = Number(track.id);
      store.registerTracks(track);
    } else {
      trackId = Number(trackOrId);
      track = store.getTrack(trackId) || { id: trackId, title: `Track ${trackId}`, artist: 'Unknown' };
    }

    let q = null;
    if (queue) {
      if (queue.length > 0 && typeof queue[0] === 'object') {
        store.registerTracks(queue);
      }
      q = queue.map((t) => (typeof t === 'object' ? Number(t.id) : Number(t)));
    } else {
      q = store.state.queue.length > 0 ? store.state.queue : [trackId];
    }

    const idx = q.indexOf(trackId);

    store.setState({
      currentTrack: track,
      queue: q,
      queueIndex: idx !== -1 ? idx : 0,
      currentTime: 0,
      duration: track.duration || 0,
    });
    store.persistQueue();

    // Stream URL with media ticket (?t=)
    const streamUrl = await getMediaUrl(`/stream/${trackId}`);
    this.audio.src = streamUrl;
    this.audio.load();
    this.audio.play().catch((err) => {
      console.warn('Autoplay prevented or interrupted:', err);
    });
  }

  togglePlay() {
    if (!this.audio.src) {
      if (store.state.queue.length > 0) {
        const id = store.state.queue[store.state.queueIndex >= 0 ? store.state.queueIndex : 0];
        this.playTrack(id);
      }
      return;
    }
    if (this.audio.paused) {
      this.audio.play().catch(() => {});
    } else {
      this.audio.pause();
    }
  }

  seek(seconds) {
    if (this.audio && this.audio.duration) {
      this.audio.currentTime = Math.max(0, Math.min(seconds, this.audio.duration));
    }
  }

  next() {
    const { queue, queueIndex } = store.state;
    if (!queue || queue.length === 0) return;
    const nextIdx = queueIndex + 1;
    if (nextIdx < queue.length) {
      this.playTrack(queue[nextIdx]);
    } else {
      store.setState({ isPlaying: false });
    }
  }

  prev() {
    const { queue, queueIndex } = store.state;
    if (!queue || queue.length === 0) return;
    if (this.audio.currentTime > 3) {
      this.audio.currentTime = 0;
      return;
    }
    const prevIdx = queueIndex - 1;
    if (prevIdx >= 0) {
      this.playTrack(queue[prevIdx]);
    }
  }
}

export const player = new AudioPlayer();
