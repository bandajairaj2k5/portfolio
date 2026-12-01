/**
 * mediaViewer.js - Full-screen Lightbox Media Viewer for Photos & Videos
 * Adapted for Portfolio Cloud Subsystem with dynamic API_BASE & Media Tickets (?t=).
 */

import { showToast } from './toast.js';
import { getMediaUrl } from './api.js';

class MediaViewer {
  constructor() {
    this.items = [];
    this.currentIndex = -1;
    this.isOpen = false;
    this.isChromeVisible = true;
    this.zoomScale = 1.0;
    this.lastTapTime = 0;

    // DOM Elements
    this.modalEl = null;
    this.photoImg = null;
    this.videoEl = null;
    this.photoContainer = null;
    this.videoContainer = null;

    // Video Controls
    this.vidPlayBtn = null;
    this.vidSeekInput = null;
    this.vidTimeSpan = null;
    this.vidMuteBtn = null;
    this.vidSpeedSelect = null;
    this.vidFsBtn = null;

    // Header / Footer
    this.titleEl = null;
    this.dateEl = null;
    this.counterEl = null;

    // Gestures
    this.touchStartX = 0;
    this.touchStartY = 0;
  }

  init() {
    if (this.modalEl) return;

    const el = document.createElement('div');
    el.id = 'media-lightbox-modal';
    el.className = 'media-lightbox hidden';
    el.innerHTML = `
      <!-- Top Chrome -->
      <div class="lightbox-chrome lightbox-header">
        <button id="lb-close-btn" class="icon-btn-lg" aria-label="Close viewer">&times;</button>
        <div class="lightbox-title-area">
          <div id="lb-title" class="lightbox-title text-sm font-bold truncate">Media</div>
          <div id="lb-date" class="lightbox-date text-xs text-muted"></div>
        </div>
        <div id="lb-counter" class="text-xs text-muted font-mono">1 of 1</div>
      </div>

      <!-- Main Media Stage -->
      <div id="lb-stage" class="lightbox-stage">
        <!-- Photo Container -->
        <div id="lb-photo-box" class="lightbox-media-box">
          <img id="lb-photo-img" class="lightbox-img" alt="Fullscreen Photo" />
        </div>

        <!-- Video Container -->
        <div id="lb-video-box" class="lightbox-media-box hidden">
          <video id="lb-video-player" class="lightbox-video" playsinline preload="auto"></video>
          
          <!-- Custom Video Controls -->
          <div class="video-custom-controls">
            <button id="vid-play-btn" class="vid-btn" aria-label="Play/Pause">▶</button>
            <input type="range" id="vid-seek" class="vid-seek-slider" min="0" max="100" value="0" step="0.1" />
            <span id="vid-time" class="vid-time-text font-mono text-xs">0:00 / 0:00</span>
            <button id="vid-mute-btn" class="vid-btn" aria-label="Mute/Unmute">🔊</button>
            <select id="vid-speed-select" class="vid-speed-btn" aria-label="Playback speed">
              <option value="0.5">0.5x</option>
              <option value="1" selected>1x</option>
              <option value="1.5">1.5x</option>
              <option value="2">2x</option>
            </select>
          </div>
        </div>
      </div>

      <!-- Navigation Arrows (Desktop) -->
      <button id="lb-prev-btn" class="lightbox-nav-btn lb-prev" aria-label="Previous">&lsaquo;</button>
      <button id="lb-next-btn" class="lightbox-nav-btn lb-next" aria-label="Next">&rsaquo;</button>
    `;

    document.body.appendChild(el);
    this.modalEl = el;

    // Cache elements
    this.photoImg = el.querySelector('#lb-photo-img');
    this.videoEl = el.querySelector('#lb-video-player');
    this.photoContainer = el.querySelector('#lb-photo-box');
    this.videoContainer = el.querySelector('#lb-video-box');
    this.titleEl = el.querySelector('#lb-title');
    this.dateEl = el.querySelector('#lb-date');
    this.counterEl = el.querySelector('#lb-counter');

    // Video controls
    this.vidPlayBtn = el.querySelector('#vid-play-btn');
    this.vidSeekInput = el.querySelector('#vid-seek');
    this.vidTimeSpan = el.querySelector('#vid-time');
    this.vidMuteBtn = el.querySelector('#vid-mute-btn');
    this.vidSpeedSelect = el.querySelector('#vid-speed-select');

    this.bindEvents();
  }

  bindEvents() {
    this.modalEl.querySelector('#lb-close-btn')?.addEventListener('click', () => this.close());
    this.modalEl.querySelector('#lb-prev-btn')?.addEventListener('click', () => this.prev());
    this.modalEl.querySelector('#lb-next-btn')?.addEventListener('click', () => this.next());

    // Keyboard navigation
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.key === 'Escape') this.close();
      if (e.key === 'ArrowLeft') this.prev();
      if (e.key === 'ArrowRight') this.next();
      if (e.key === ' ') {
        if (this.items[this.currentIndex]?.media_type === 'video') {
          e.preventDefault();
          this.toggleVideoPlay();
        }
      }
    });

    // Tap/Click to toggle chrome
    this.modalEl.querySelector('#lb-stage')?.addEventListener('click', (e) => {
      if (e.target.closest('.video-custom-controls') || e.target.closest('.lightbox-chrome')) return;
      
      const now = Date.now();
      if (now - this.lastTapTime < 300) {
        // Double tap zoom
        this.toggleZoom();
      } else {
        this.toggleChrome();
      }
      this.lastTapTime = now;
    });

    // Touch Swipe Gestures
    this.modalEl.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        this.touchStartX = e.touches[0].clientX;
        this.touchStartY = e.touches[0].clientY;
      }
    }, { passive: true });

    this.modalEl.addEventListener('touchend', (e) => {
      if (e.changedTouches.length === 1 && this.zoomScale === 1.0) {
        const diffX = e.changedTouches[0].clientX - this.touchStartX;
        const diffY = e.changedTouches[0].clientY - this.touchStartY;
        if (Math.abs(diffX) > 60 && Math.abs(diffY) < 50) {
          if (diffX > 0) this.prev();
          else this.next();
        } else if (diffY > 100 && Math.abs(diffX) < 40) {
          this.close(); // Swipe down to close
        }
      }
    }, { passive: true });

    // Video Player Events
    if (this.videoEl) {
      this.videoEl.addEventListener('timeupdate', () => this.onVideoTimeUpdate());
      this.videoEl.addEventListener('play', () => { if (this.vidPlayBtn) this.vidPlayBtn.textContent = '⏸'; });
      this.videoEl.addEventListener('pause', () => { if (this.vidPlayBtn) this.vidPlayBtn.textContent = '▶'; });
      this.videoEl.addEventListener('ended', () => { if (this.vidPlayBtn) this.vidPlayBtn.textContent = '▶'; });
    }

    this.vidPlayBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleVideoPlay();
    });

    this.vidSeekInput?.addEventListener('input', (e) => {
      e.stopPropagation();
      if (this.videoEl && this.videoEl.duration) {
        this.videoEl.currentTime = (parseFloat(e.target.value) / 100) * this.videoEl.duration;
      }
    });

    this.vidMuteBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.videoEl) {
        this.videoEl.muted = !this.videoEl.muted;
        this.vidMuteBtn.textContent = this.videoEl.muted ? '🔇' : '🔊';
      }
    });

    this.vidSpeedSelect?.addEventListener('change', (e) => {
      e.stopPropagation();
      if (this.videoEl) {
        this.videoEl.playbackRate = parseFloat(e.target.value);
      }
    });
  }

  open(items, startIndex = 0) {
    this.init();
    this.items = items;
    this.currentIndex = startIndex;
    this.isOpen = true;
    this.isChromeVisible = true;
    this.modalEl.classList.remove('hidden');
    this.modalEl.classList.remove('chrome-hidden');
    document.body.style.overflow = 'hidden';

    this.renderCurrentItem();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.modalEl.classList.add('hidden');
    document.body.style.overflow = '';
    if (this.videoEl) {
      this.videoEl.pause();
      this.videoEl.src = '';
    }
    if (this.photoImg) {
      this.photoImg.src = '';
    }
  }

  async renderCurrentItem() {
    const item = this.items[this.currentIndex];
    if (!item) return;

    this.resetZoom();

    // Update Header
    if (this.titleEl) this.titleEl.textContent = item.filename || item.original_name || 'Media';
    if (this.dateEl) this.dateEl.textContent = item.taken_at ? item.taken_at.substring(0, 10) : '';
    if (this.counterEl) this.counterEl.textContent = `${this.currentIndex + 1} of ${this.items.length}`;

    if (item.media_type === 'video') {
      this.photoContainer?.classList.add('hidden');
      this.videoContainer?.classList.remove('hidden');
      if (this.videoEl) {
        const videoStreamUrl = await getMediaUrl(`/api/media/file/${item.id}`);
        this.videoEl.src = videoStreamUrl;
        this.videoEl.load();
        this.videoEl.play().catch(() => {});
      }
    } else {
      if (this.videoEl) {
        this.videoEl.pause();
        this.videoEl.src = '';
      }
      this.videoContainer?.classList.add('hidden');
      this.photoContainer?.classList.remove('hidden');

      // Blur-up: 320 thumbnail then 1080 preview
      const lowRes = await getMediaUrl(`/api/media/thumb/${item.id}?size=320`);
      const highRes = await getMediaUrl(`/api/media/thumb/${item.id}?size=1080`);

      if (this.photoImg) {
        this.photoImg.src = lowRes;
        const fullImg = new Image();
        fullImg.src = highRes;
        fullImg.onload = () => {
          if (this.isOpen && this.items[this.currentIndex]?.id === item.id) {
            this.photoImg.src = highRes;
          }
        };
      }
    }

    this.preloadAdjacent();
  }

  async preloadAdjacent() {
    if (this.currentIndex + 1 < this.items.length) {
      const nextItem = this.items[this.currentIndex + 1];
      if (nextItem.media_type === 'photo') {
        const nextUrl = await getMediaUrl(`/api/media/thumb/${nextItem.id}?size=1080`);
        const img = new Image();
        img.src = nextUrl;
      }
    }
  }

  prev() {
    if (this.currentIndex > 0) {
      this.currentIndex--;
      this.renderCurrentItem();
    }
  }

  next() {
    if (this.currentIndex < this.items.length - 1) {
      this.currentIndex++;
      this.renderCurrentItem();
    }
  }

  toggleChrome() {
    this.isChromeVisible = !this.isChromeVisible;
    this.modalEl?.classList.toggle('chrome-hidden', !this.isChromeVisible);
  }

  toggleZoom() {
    if (this.zoomScale > 1.0) {
      this.resetZoom();
    } else {
      this.zoomScale = 2.5;
      if (this.photoImg) {
        this.photoImg.style.transform = `scale(${this.zoomScale})`;
        this.photoImg.style.transition = 'transform 0.25s ease';
      }
    }
  }

  resetZoom() {
    this.zoomScale = 1.0;
    if (this.photoImg) {
      this.photoImg.style.transform = 'scale(1)';
      this.photoImg.style.transition = 'transform 0.2s ease';
    }
  }

  toggleVideoPlay() {
    if (!this.videoEl) return;
    if (this.videoEl.paused) {
      this.videoEl.play().catch(() => {});
    } else {
      this.videoEl.pause();
    }
  }

  onVideoTimeUpdate() {
    if (!this.videoEl || !this.vidSeekInput || !this.vidTimeSpan) return;
    const cur = this.videoEl.currentTime || 0;
    const dur = this.videoEl.duration || 0;
    if (dur > 0) {
      this.vidSeekInput.value = (cur / dur) * 100;
    }
    this.vidTimeSpan.textContent = `${this.fmtTime(cur)} / ${this.fmtTime(dur)}`;
  }

  fmtTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }
}

export const mediaViewer = new MediaViewer();
