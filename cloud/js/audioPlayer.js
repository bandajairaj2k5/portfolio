/**
 * audioPlayer.js - Full-Featured Audio Player Engine for Cloud Music Subsystem
 * Supports Shuffle, Repeat (off/all/one), Volume/Mute, Playback Speed,
 * Sleep Timer, Persistent Playback State, Error Handling, and Web Audio EQ/Normalization.
 */

import { store } from './store.js';
import { getMediaUrl } from './api.js';
import { showToast } from './toast.js';
import { getTrackAccentColor } from './defaultCover.js';

const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000];

export const EQ_PRESETS = {
  flat: [0, 0, 0, 0, 0],
  bass: [6, 4, 0, -1, -1],
  vocal: [-2, 0, 4, 3, 1],
  electronic: [5, 3, -1, 3, 4],
  acoustic: [2, 1, 2, 2, 1],
};

class AudioPlayer {
  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.audio.crossOrigin = 'anonymous';

    this.audioCtx = null;
    this.sourceNode = null;
    this.eqFilters = [];
    this.compressorNode = null;
    this.gainNode = null;
    this.webAudioFailed = false;

    this.sleepTimeoutId = null;
    this.lastPersistAt = 0;
    this.pendingResumeTime = null;

    this.applySavedAudioState();
    this.setupListeners();
  }

  applySavedAudioState() {
    const { volume, isMuted, playbackRate } = store.state;
    this.audio.volume = isMuted ? 0 : Math.max(0, Math.min(1, volume ?? 1));
    this.audio.playbackRate = playbackRate || 1.0;
    if (store.state.currentTrack && store.state.currentTime > 0) {
      this.pendingResumeTime = store.state.currentTime;
    }
  }

  ensureAudioGraph() {
    if (this.webAudioFailed || this.audioCtx) return;
    const { eqEnabled, normalizeAudio } = store.state.settings || {};
    if (!eqEnabled && !normalizeAudio) return;

    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) {
        this.webAudioFailed = true;
        return;
      }
      this.audioCtx = new Ctx();
      this.sourceNode = this.audioCtx.createMediaElementSource(this.audio);

      let prevNode = this.sourceNode;
      this.eqFilters = EQ_FREQUENCIES.map((freq, idx) => {
        const filter = this.audioCtx.createBiquadFilter();
        filter.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = 1.0;
        filter.gain.value = 0;
        prevNode.connect(filter);
        prevNode = filter;
        return filter;
      });

      this.compressorNode = this.audioCtx.createDynamicsCompressor();
      this.compressorNode.threshold.value = -18;
      this.compressorNode.knee.value = 24;
      this.compressorNode.ratio.value = 4;
      this.compressorNode.attack.value = 0.005;
      this.compressorNode.release.value = 0.25;

      this.gainNode = this.audioCtx.createGain();
      this.gainNode.gain.value = 1.0;

      prevNode.connect(this.compressorNode);
      this.compressorNode.connect(this.gainNode);
      this.gainNode.connect(this.audioCtx.destination);

      this.applyAudioProcessing();
    } catch (err) {
      console.warn('Web Audio EQ/Normalization unavailable, falling back to native audio:', err);
      this.webAudioFailed = true;
    }
  }

  applyAudioProcessing() {
    const settings = store.state.settings || {};
    if ((settings.eqEnabled || settings.normalizeAudio) && !this.audioCtx && !this.webAudioFailed) {
      this.ensureAudioGraph();
    }
    if (!this.audioCtx || this.webAudioFailed) return;

    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }

    const bands = settings.eqBands || [0, 0, 0, 0, 0];
    this.eqFilters.forEach((f, idx) => {
      f.gain.value = settings.eqEnabled ? Number(bands[idx] || 0) : 0;
    });

    if (this.compressorNode) {
      this.compressorNode.ratio.value = settings.normalizeAudio ? 6 : 1;
      this.compressorNode.threshold.value = settings.normalizeAudio ? -20 : 0;
    }
    if (this.gainNode) {
      this.gainNode.gain.value = settings.normalizeAudio ? 1.15 : 1.0;
    }
  }

  setupListeners() {
    this.audio.addEventListener('play', () => {
      this.applyAudioProcessing();
      store.setState({ isPlaying: true });
    });

    this.audio.addEventListener('pause', () => {
      store.setState({ isPlaying: false });
      store.persistQueue();
    });

    this.audio.addEventListener('timeupdate', () => {
      const cur = this.audio.currentTime || 0;
      const dur = this.audio.duration || store.state.duration || 0;
      store.setState({ currentTime: cur, duration: dur });

      const now = Date.now();
      if (now - this.lastPersistAt > 4000) {
        this.lastPersistAt = now;
        store.persistQueue();
      }
    });

    this.audio.addEventListener('loadedmetadata', () => {
      const dur = this.audio.duration || 0;
      store.setState({ duration: dur });
      if (this.pendingResumeTime && dur > 0 && this.pendingResumeTime < dur - 1) {
        this.audio.currentTime = this.pendingResumeTime;
      }
      this.pendingResumeTime = null;
    });

    this.audio.addEventListener('ended', () => {
      if (store.state.sleepTimerMode === 'end_of_track') {
        this.clearSleepTimer();
        store.setState({ isPlaying: false });
        showToast('Sleep timer stopped playback');
        return;
      }

      if (store.state.repeatMode === 'one') {
        this.audio.currentTime = 0;
        this.audio.play().catch(() => {});
        return;
      }

      if (store.state.autoplay === false) {
        store.setState({ isPlaying: false });
        return;
      }

      this.next(true);
    });

    this.audio.addEventListener('error', () => {
      const track = store.state.currentTrack;
      const name = track?.title || 'Track';
      store.setState({ isPlaying: false });
      showToast(`Audio unavailable for "${name}"`, { type: 'error' });
    });
  }

  async playTrack(trackOrId, queue = null, startAtSeconds = 0) {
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
    if (queue && queue.length > 0) {
      if (typeof queue[0] === 'object') {
        store.registerTracks(queue);
      }
      q = queue.map((t) => (typeof t === 'object' ? Number(t.id) : Number(t)));
    } else {
      q = store.state.queue.length > 0 ? [...store.state.queue] : [trackId];
      if (!q.includes(trackId)) q.push(trackId);
    }

    const idx = q.indexOf(trackId);
    const manualQueueIds = (store.state.manualQueueIds || []).filter((id) => Number(id) !== trackId);

    this.pendingResumeTime = startAtSeconds > 0 ? startAtSeconds : null;

    store.setState({
      currentTrack: track,
      queue: q,
      queueIndex: idx !== -1 ? idx : 0,
      manualQueueIds,
      currentTime: startAtSeconds || 0,
      duration: track.duration || 0,
      accentColor: getTrackAccentColor(trackId),
    });
    store.recordPlay(track);
    store.persistQueue();

    try {
      const streamUrl = await getMediaUrl(`/stream/${trackId}`);
      this.audio.src = streamUrl;
      this.audio.playbackRate = store.state.playbackRate || 1.0;
      this.audio.volume = store.state.isMuted ? 0 : (store.state.volume ?? 1.0);
      this.audio.load();
      await this.audio.play();
    } catch (err) {
      console.warn('Playback failed or blocked:', err);
      store.setState({ isPlaying: false });
      if (err && err.name !== 'NotAllowedError') {
        showToast(`Could not play "${track.title || 'track'}"`, { type: 'error' });
      }
    }
  }

  togglePlay() {
    if (!this.audio.src) {
      if (store.state.currentTrack) {
        this.playTrack(store.state.currentTrack, store.state.queue, store.state.currentTime || 0);
        return;
      }
      if (store.state.queue.length > 0) {
        const id = store.state.queue[store.state.queueIndex >= 0 ? store.state.queueIndex : 0];
        this.playTrack(id);
        return;
      }
      if (store.state.allTracks.length > 0) {
        this.playTrack(store.state.allTracks[0], store.state.allTracks);
      }
      return;
    }

    if (this.audio.paused) {
      this.audio.play().catch((err) => {
        if (err && err.name !== 'NotAllowedError') {
          showToast('Unable to resume playback', { type: 'error' });
        }
      });
    } else {
      this.audio.pause();
    }
  }

  seek(seconds) {
    const dur = this.audio.duration || store.state.duration || 0;
    if (this.audio && dur > 0) {
      const clamped = Math.max(0, Math.min(seconds, dur));
      this.audio.currentTime = clamped;
      store.setState({ currentTime: clamped });
    }
  }

  seekPercent(percent) {
    const dur = this.audio.duration || store.state.duration || 0;
    if (dur > 0) {
      this.seek((Math.max(0, Math.min(100, percent)) / 100) * dur);
    }
  }

  next(fromEnded = false) {
    const { queue, queueIndex, shuffle, repeatMode, manualQueueIds } = store.state;
    if (!queue || queue.length === 0) return;

    // Manually queued tracks always play next in order before shuffling
    if (queueIndex + 1 < queue.length) {
      const nextTid = Number(queue[queueIndex + 1]);
      if ((manualQueueIds || []).includes(nextTid)) {
        this.playTrack(nextTid);
        return;
      }
    }

    if (shuffle && queue.length > 1) {
      const candidates = queue
        .map((id, i) => ({ id, i }))
        .filter((item) => item.i !== queueIndex);
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      if (pick) {
        this.playTrack(pick.id);
        return;
      }
    }

    const nextIdx = queueIndex + 1;
    if (nextIdx < queue.length) {
      this.playTrack(queue[nextIdx]);
    } else if (repeatMode === 'all' || !fromEnded) {
      if (repeatMode === 'all') {
        this.playTrack(queue[0]);
      } else {
        store.setState({ isPlaying: false });
      }
    } else {
      store.setState({ isPlaying: false });
    }
  }

  prev() {
    const { queue, queueIndex, repeatMode } = store.state;
    if (!queue || queue.length === 0) return;
    if (this.audio.currentTime > 3) {
      this.audio.currentTime = 0;
      store.setState({ currentTime: 0 });
      return;
    }
    const prevIdx = queueIndex - 1;
    if (prevIdx >= 0) {
      this.playTrack(queue[prevIdx]);
    } else if (repeatMode === 'all') {
      this.playTrack(queue[queue.length - 1]);
    } else {
      this.seek(0);
    }
  }

  setVolume(vol) {
    const v = Math.max(0, Math.min(1, Number(vol)));
    this.audio.volume = v;
    const isMuted = v === 0;
    store.updateSettings({
      volume: v,
      prevVolume: v > 0 ? v : store.state.prevVolume,
      isMuted,
    });
  }

  toggleMute() {
    const { isMuted, volume, prevVolume } = store.state;
    if (isMuted || volume === 0) {
      const restored = prevVolume > 0 ? prevVolume : 0.8;
      this.audio.volume = restored;
      store.updateSettings({ isMuted: false, volume: restored });
    } else {
      this.audio.volume = 0;
      store.updateSettings({ isMuted: true, prevVolume: volume > 0 ? volume : 0.8 });
    }
  }

  toggleShuffle() {
    const next = !store.state.shuffle;
    store.updateSettings({ shuffle: next });
    showToast(next ? 'Shuffle enabled' : 'Shuffle off');
    return next;
  }

  cycleRepeat() {
    const order = ['off', 'all', 'one'];
    const cur = store.state.repeatMode || 'off';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    store.updateSettings({ repeatMode: next });
    const labels = { off: 'Repeat off', all: 'Repeat all', one: 'Repeat one' };
    showToast(labels[next]);
    return next;
  }

  setPlaybackRate(rate) {
    const r = Math.max(0.5, Math.min(2.0, Number(rate) || 1.0));
    this.audio.playbackRate = r;
    store.updateSettings({ playbackRate: r });
    showToast(`Playback speed ${r}x`);
  }

  setSleepTimer(modeOrMinutes) {
    this.clearSleepTimer(true);
    if (!modeOrMinutes) {
      showToast('Sleep timer cancelled');
      return;
    }
    if (modeOrMinutes === 'end_of_track') {
      store.setState({ sleepTimerMode: 'end_of_track', sleepTimerEndsAt: null });
      showToast('Sleep timer: stop at end of current song');
      return;
    }
    const mins = Number(modeOrMinutes);
    if (!mins || mins <= 0) return;
    const endsAt = Date.now() + mins * 60 * 1000;
    store.setState({ sleepTimerMode: 'minutes', sleepTimerEndsAt: endsAt });
    this.sleepTimeoutId = setTimeout(() => {
      this.audio.pause();
      this.clearSleepTimer(true);
      showToast('Sleep timer paused playback');
    }, mins * 60 * 1000);
    showToast(`Sleep timer set for ${mins} min`);
  }

  clearSleepTimer(silent = false) {
    if (this.sleepTimeoutId) {
      clearTimeout(this.sleepTimeoutId);
      this.sleepTimeoutId = null;
    }
    store.setState({ sleepTimerMode: null, sleepTimerEndsAt: null });
    if (!silent) showToast('Sleep timer off');
  }
}

export const player = new AudioPlayer();
