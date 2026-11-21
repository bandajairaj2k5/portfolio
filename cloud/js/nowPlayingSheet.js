/**
 * Now Playing System: Floating Mini-Player & Fullscreen Sheet + Desktop Bottom Bar
 * Integrated with VirtualList inside Queue Drawer, Remove Item buttons, and Clear Queue.
 */

import { store } from '../store.js';
import { player } from '../audioPlayer.js';
import { VirtualList } from '../virtualList.js';
import { setCoverImage } from './defaultCover.js';

let queueVirtualList = null;

export function setupNowPlayingUI() {
  // Mini Player Elements
  const miniPlayer = document.getElementById('mini-player');
  const miniThumb = document.getElementById('mini-thumb');
  const miniTitle = document.getElementById('mini-title');
  const miniArtist = document.getElementById('mini-artist');
  const miniPlayBtn = document.getElementById('mini-play-btn');
  const miniNextBtn = document.getElementById('mini-next-btn');
  const miniProgress = document.getElementById('mini-progress-bar');

  // Full Now Playing Sheet Elements
  const npSheet = document.getElementById('now-playing-sheet');
  const npCloseBtn = document.getElementById('np-close-btn');
  const npArtwork = document.getElementById('np-artwork');
  const npTitle = document.getElementById('np-title');
  const npArtist = document.getElementById('np-artist');
  const npAlbum = document.getElementById('np-album');
  const npTimeCur = document.getElementById('np-time-current');
  const npTimeTotal = document.getElementById('np-time-total');
  const npSeekSlider = document.getElementById('np-seek-slider');
  const npPlayBtn = document.getElementById('np-play-btn');
  const npPrevBtn = document.getElementById('np-prev-btn');
  const npNextBtn = document.getElementById('np-next-btn');
  const npShuffleBtn = document.getElementById('np-shuffle-btn');
  const npRepeatBtn = document.getElementById('np-repeat-btn');
  const npQueueBtn = document.getElementById('np-queue-btn');
  const npQueueList = document.getElementById('np-queue-list');
  const npQueueDrawer = document.getElementById('np-queue-drawer');

  // Add Clear Queue button to drawer header if not already present
  if (npQueueDrawer) {
    let clearBtn = npQueueDrawer.querySelector('#np-clear-queue-btn');
    if (!clearBtn) {
      const headerTitle = npQueueDrawer.querySelector('h4');
      const headerRow = document.createElement('div');
      headerRow.className = 'queue-drawer-header flex items-center justify-between mb-3';
      if (headerTitle) {
        headerTitle.classList.remove('mb-3');
        headerRow.appendChild(headerTitle);
      } else {
        const title = document.createElement('h4');
        title.className = 'font-bold text-sm';
        title.textContent = 'Up Next in Queue';
        headerRow.appendChild(title);
      }
      clearBtn = document.createElement('button');
      clearBtn.id = 'np-clear-queue-btn';
      clearBtn.className = 'btn btn-outline btn-xs';
      clearBtn.textContent = 'Clear Queue';
      clearBtn.onclick = () => store.clearQueue();
      headerRow.appendChild(clearBtn);
      npQueueDrawer.prepend(headerRow);
    }
  }

  // Desktop Player Elements
  const desktopPlayBtn = document.getElementById('desktop-play-btn');
  const desktopPrevBtn = document.getElementById('desktop-prev-btn');
  const desktopNextBtn = document.getElementById('desktop-next-btn');
  const desktopShuffleBtn = document.getElementById('desktop-shuffle-btn');
  const desktopRepeatBtn = document.getElementById('desktop-repeat-btn');
  const desktopSeekSlider = document.getElementById('desktop-seek-slider');
  const desktopVolSlider = document.getElementById('desktop-vol-slider');
  const desktopVolIcon = document.getElementById('desktop-vol-icon');

  function formatTime(secs) {
    if (!secs || isNaN(secs) || secs < 0) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  // Update Mini Player & Full Player
  function updateTrackDisplay(track) {
    if (!track) {
      if (miniPlayer) miniPlayer.classList.add('hidden');
      return;
    }
    if (miniPlayer) miniPlayer.classList.remove('hidden');

    // Mini
    if (miniTitle) miniTitle.textContent = track.title || 'Unknown Title';
    if (miniArtist) miniArtist.textContent = track.artist || 'Unknown Artist';
    if (miniThumb) setCoverImage(miniThumb, track, 96);

    // Full Sheet
    if (npTitle) npTitle.textContent = track.title || 'Unknown Title';
    if (npArtist) npArtist.textContent = track.artist || 'Unknown Artist';
    if (npAlbum) npAlbum.textContent = track.album || '';
    if (npArtwork) {
      if (track.thumb_placeholder) {
        npArtwork.style.backgroundImage = `url("${track.thumb_placeholder}")`;
      }
      setCoverImage(npArtwork, track, 320);
    }

    // Render Queue drawer
    renderQueueVirtualList();
  }

  function updatePlayPauseIcons(isPlaying) {
    const playSvg = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
    const pauseSvg = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>';

    const iconHtml = isPlaying ? pauseSvg : playSvg;
    if (miniPlayBtn) miniPlayBtn.innerHTML = iconHtml;
    if (npPlayBtn) npPlayBtn.innerHTML = iconHtml;
    if (desktopPlayBtn) desktopPlayBtn.innerHTML = iconHtml;
  }

  function updateProgress(currentTime, duration) {
    const percent = duration > 0 ? (currentTime / duration) * 100 : 0;

    if (miniProgress) miniProgress.style.width = `${percent}%`;
    if (npTimeCur) npTimeCur.textContent = formatTime(currentTime);
    if (npTimeTotal) npTimeTotal.textContent = formatTime(duration);

    if (npSeekSlider && !npSeekSlider.matches(':active')) {
      npSeekSlider.value = percent;
    }
    if (desktopSeekSlider && !desktopSeekSlider.matches(':active')) {
      desktopSeekSlider.value = percent;
    }
  }

  function renderQueueVirtualList() {
    if (!npQueueList) return;
    const { queue, queueIndex } = store.state;

    // Map track IDs to item data
    const items = queue.map((tid, idx) => {
      const track = store.getTrack(tid) || { id: tid, title: `Track #${tid}`, artist: 'Unknown' };
      return { track, idx, isCurrent: idx === queueIndex };
    });

    if (!queueVirtualList) {
      queueVirtualList = new VirtualList({
        container: npQueueList,
        scrollContainer: npQueueList,
        itemHeight: 52,
        items,
        renderRow: (item, index) => {
          const row = document.createElement('div');
          row.className = `queue-item ${item.isCurrent ? 'active-track' : ''}`;
          row.innerHTML = `
            <span class="queue-pos text-xs text-muted">${item.idx + 1}</span>
            <div class="queue-meta truncate flex-1 min-w-0 pr-2">
              <div class="queue-title truncate text-sm">${item.track.title}</div>
              <div class="queue-artist truncate text-xs text-muted">${item.track.artist || ''}</div>
            </div>
            <button class="queue-remove-btn icon-btn-xs text-muted" title="Remove from queue" aria-label="Remove from queue">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          `;

          // Play when row clicked (except remove button)
          row.addEventListener('click', (e) => {
            if (e.target.closest('.queue-remove-btn')) return;
            player.playTrack(item.track, queue);
          });

          // Remove item
          const removeBtn = row.querySelector('.queue-remove-btn');
          removeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            store.removeFromQueue(item.idx);
          });

          return row;
        }
      });
    } else {
      queueVirtualList.setItems(items);
    }
  }

  // Bind Store Events
  store.subscribe((state, changes) => {
    if ('currentTrack' in changes) updateTrackDisplay(state.currentTrack);
    if ('isPlaying' in changes) updatePlayPauseIcons(state.isPlaying);
    if ('currentTime' in changes || 'duration' in changes) {
      updateProgress(state.currentTime, state.duration);
    }
    if ('queue' in changes || 'queueIndex' in changes) {
      renderQueueVirtualList();
    }
    if ('shuffle' in changes) {
      const active = state.shuffle;
      if (npShuffleBtn) npShuffleBtn.classList.toggle('active', active);
      if (desktopShuffleBtn) desktopShuffleBtn.classList.toggle('active', active);
    }
    if ('repeatMode' in changes) {
      const mode = state.repeatMode;
      const isRepeat = mode !== 'off';
      if (npRepeatBtn) {
        npRepeatBtn.classList.toggle('active', isRepeat);
        npRepeatBtn.title = `Repeat: ${mode}`;
      }
      if (desktopRepeatBtn) {
        desktopRepeatBtn.classList.toggle('active', isRepeat);
        desktopRepeatBtn.title = `Repeat: ${mode}`;
      }
    }
  });

  // User Actions
  if (miniPlayBtn) miniPlayBtn.addEventListener('click', (e) => { e.stopPropagation(); player.togglePlay(); });
  if (miniNextBtn) miniNextBtn.addEventListener('click', (e) => { e.stopPropagation(); player.next(); });

  if (miniPlayer) {
    miniPlayer.addEventListener('click', () => {
      openNowPlayingSheet();
    });
  }

  if (npCloseBtn) {
    npCloseBtn.addEventListener('click', () => {
      closeNowPlayingSheet();
    });
  }

  function openNowPlayingSheet() {
    if (npSheet) npSheet.classList.add('open');
    store.setState({ isNowPlayingOpen: true });
    window.dispatchEvent(new CustomEvent('overlay-opened', { detail: { id: 'now-playing' } }));
  }

  function closeNowPlayingSheet() {
    if (npSheet) npSheet.classList.remove('open');
    store.setState({ isNowPlayingOpen: false });
    window.dispatchEvent(new CustomEvent('overlay-closed', { detail: { id: 'now-playing' } }));
  }

  window.addEventListener('close-now-playing-request', closeNowPlayingSheet);

  if (npPlayBtn) npPlayBtn.addEventListener('click', () => player.togglePlay());
  if (npPrevBtn) npPrevBtn.addEventListener('click', () => player.prev());
  if (npNextBtn) npNextBtn.addEventListener('click', () => player.next());

  if (npShuffleBtn) {
    npShuffleBtn.addEventListener('click', () => {
      store.setState({ shuffle: !store.state.shuffle });
    });
  }

  if (npRepeatBtn) {
    npRepeatBtn.addEventListener('click', () => {
      const current = store.state.repeatMode;
      const next = current === 'off' ? 'all' : current === 'all' ? 'one' : 'off';
      store.setState({ repeatMode: next });
    });
  }

  if (npQueueBtn) {
    npQueueBtn.addEventListener('click', () => {
      if (npQueueDrawer) npQueueDrawer.classList.toggle('open');
      renderQueueVirtualList();
    });
  }

  // Scrubber Events
  function handleSeekInput(slider) {
    const percent = parseFloat(slider.value);
    const duration = store.state.duration || 0;
    const seekTime = (percent / 100) * duration;
    player.seek(seekTime);
  }

  if (npSeekSlider) {
    npSeekSlider.addEventListener('change', () => handleSeekInput(npSeekSlider));
  }
  if (desktopSeekSlider) {
    desktopSeekSlider.addEventListener('change', () => handleSeekInput(desktopSeekSlider));
  }

  // Desktop Controls
  if (desktopPlayBtn) desktopPlayBtn.addEventListener('click', () => player.togglePlay());
  if (desktopPrevBtn) desktopPrevBtn.addEventListener('click', () => player.prev());
  if (desktopNextBtn) desktopNextBtn.addEventListener('click', () => player.next());
  if (desktopShuffleBtn) desktopShuffleBtn.addEventListener('click', () => store.setState({ shuffle: !store.state.shuffle }));
  if (desktopRepeatBtn) {
    desktopRepeatBtn.addEventListener('click', () => {
      const current = store.state.repeatMode;
      const next = current === 'off' ? 'all' : current === 'all' ? 'one' : 'off';
      store.setState({ repeatMode: next });
    });
  }

  if (desktopVolSlider) {
    desktopVolSlider.addEventListener('input', () => {
      player.setVolume(parseFloat(desktopVolSlider.value));
    });
  }

  if (desktopVolIcon) {
    desktopVolIcon.addEventListener('click', () => player.toggleMute());
  }
}
