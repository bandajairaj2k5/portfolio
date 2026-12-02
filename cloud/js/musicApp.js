/**
 * musicApp.js — Spotify-inspired Personal Music Experience for My Cloud
 * Modular controller integrating playback, queue, playlists, search,
 * lyrics, settings, keyboard shortcuts, and existing Add Song / Folder APIs.
 */

import { store, parseTracksResponse } from './store.js';
import { player, EQ_PRESETS } from './audioPlayer.js';
import { showToast } from './toast.js';
import { confirmDialog, promptFolderName } from './modal.js';
import { cloudFetch, isOwner } from './api.js';
import { setCoverImage, getDeterministicCover, getTrackPalette } from './defaultCover.js';
import { openAddSongModal } from './libraryView.js';

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtTime(sec) {
  if (!sec || isNaN(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function parseLrc(raw) {
  if (!raw || typeof raw !== 'string') return { synced: false, lines: [] };
  const lines = [];
  const regex = /^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/;
  let hasTimestamp = false;
  for (const row of raw.split(/\r?\n/)) {
    const m = row.match(regex);
    if (m) {
      hasTimestamp = true;
      const mins = Number(m[1]);
      const secs = Number(m[2]);
      const ms = m[3] ? Number(m[3].padEnd(3, '0')) / 1000 : 0;
      lines.push({ time: mins * 60 + secs + ms, text: m[4] || '♪' });
    } else if (row.trim()) {
      lines.push({ time: null, text: row.trim() });
    }
  }
  return { synced: hasTimestamp, lines };
}

export function initMusicApp() {
  const owner = isOwner();

  const sidebarEl = document.getElementById('mp-sidebar');
  const mainEl = document.getElementById('mp-main');
  const playlistsNavEl = document.getElementById('mp-sidebar-playlists');
  const queueDrawerEl = document.getElementById('mp-queue-drawer');
  const npOverlayEl = document.getElementById('mp-now-playing-overlay');

  let currentView = 'browse';
  let activeFolder = null;
  let activeFolderTracks = [];
  let activePlaylistId = null;
  let searchFilter = { artist: 'all', genre: 'all' };
  let songsSort = 'recent';
  let playlistSearch = '';
  let playlistSort = 'order';
  let isSelecting = false;
  const selectedIds = new Set();
  let queueTab = 'queue';
  let ctxMenuEl = null;

  // Restore sidebar collapsed state
  if (store.state.settings?.sidebarCollapsed && sidebarEl) {
    sidebarEl.classList.add('collapsed');
  }

  document.getElementById('mp-sidebar-toggle-btn')?.addEventListener('click', () => {
    if (window.innerWidth <= 820) {
      sidebarEl?.classList.toggle('mobile-open');
    } else {
      const collapsed = sidebarEl?.classList.toggle('collapsed');
      store.updateSettings({ sidebarCollapsed: Boolean(collapsed) });
    }
  });

  // Prominent + Add Song button in sidebar (preserves existing Upload + YouTube modal)
  document.getElementById('mp-sidebar-add-song')?.addEventListener('click', () => {
    openAddSongModal(activeFolder?.id || null, () => {
      if (currentView === 'folder-detail' && activeFolder) {
        openFolder(activeFolder);
      } else {
        renderMain();
      }
    });
  });

  // New Custom Playlist button
  document.getElementById('mp-new-playlist-btn')?.addEventListener('click', () => {
    openPlaylistEditorModal(null);
  });

  // Sidebar nav clicks
  document.querySelectorAll('.mp-nav-item[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setView(btn.dataset.view);
      if (window.innerWidth <= 820) sidebarEl?.classList.remove('mobile-open');
    });
  });

  function setView(view, opts = {}) {
    currentView = view;
    if (opts.folder) activeFolder = opts.folder;
    if (opts.playlistId) activePlaylistId = opts.playlistId;
    isSelecting = false;
    selectedIds.clear();

    document.querySelectorAll('.mp-nav-item[data-view]').forEach((b) => {
      b.classList.toggle('active', b.dataset.view === view);
    });
    renderSidebarPlaylists();
    renderMain();
  }

  function renderSidebarPlaylists() {
    if (!playlistsNavEl) return;
    const pls = store.state.customPlaylists || [];
    if (pls.length === 0) {
      playlistsNavEl.innerHTML = `<div class="text-xs text-dim px-2 py-1 mp-nav-label">No custom playlists</div>`;
      return;
    }
    playlistsNavEl.innerHTML = pls
      .map((pl) => {
        const active = currentView === 'playlist' && activePlaylistId === pl.id ? 'active' : '';
        const art = pl.artwork
          ? `<img src="${esc(pl.artwork)}" class="mp-playlist-thumb" alt="" />`
          : `<span class="mp-playlist-thumb">🎵</span>`;
        return `
          <button class="mp-playlist-row ${active}" data-playlist-id="${esc(pl.id)}">
            ${art}
            <span class="mp-playlist-name truncate">${esc(pl.name)}</span>
          </button>
        `;
      })
      .join('');

    playlistsNavEl.querySelectorAll('.mp-playlist-row').forEach((row) => {
      row.addEventListener('click', () => {
        setView('playlist', { playlistId: row.dataset.playlistId });
        if (window.innerWidth <= 820) sidebarEl?.classList.remove('mobile-open');
      });
    });
  }

  function closeContextMenu() {
    if (ctxMenuEl) {
      ctxMenuEl.remove();
      ctxMenuEl = null;
    }
  }
  document.addEventListener('click', closeContextMenu);

  function openTrackContextMenu(e, track, contextPlaylistId = null) {
    e.preventDefault();
    e.stopPropagation();
    closeContextMenu();

    const menu = document.createElement('div');
    menu.className = 'mp-context-menu';
    const liked = store.isLiked(track.id);

    const items = [
      { label: '▶ Play Now', action: () => player.playTrack(track) },
      {
        label: '⏭ Play Next',
        action: () => {
          store.playNext(track.id);
          showToast(`"${track.title}" will play next`);
        },
      },
      {
        label: '➕ Add to Queue',
        action: () => {
          const undo = store.addToQueue(track.id);
          showToast(`Added "${track.title}" to queue`, {
            actionText: 'Undo',
            onAction: () => undo && undo(),
          });
        },
      },
      { sep: true },
      {
        label: liked ? '💔 Remove from Liked Songs' : '❤️ Add to Liked Songs',
        action: () => {
          const nowLiked = store.toggleLike(track.id);
          showToast(nowLiked ? 'Added to Liked Songs' : 'Removed from Liked Songs');
        },
      },
      { label: '🎶 Add to Custom Playlist...', action: () => openAddToPlaylistPicker(track) },
      { label: '📁 Add to Server Folder...', action: () => openAddToFolderPicker(track) },
    ];

    if (contextPlaylistId) {
      items.push({
        label: '🗑 Remove from This Playlist',
        action: () => {
          store.removeTrackFromCustomPlaylist(contextPlaylistId, track.id);
          showToast('Removed from playlist');
          renderMain();
        },
      });
    }

    items.push(
      { sep: true },
      {
        label: '📋 Copy Song Info',
        action: async () => {
          const info = `${track.title || 'Unknown'} — ${track.artist || 'Unknown Artist'}`;
          try {
            await navigator.clipboard.writeText(info);
            showToast('Copied song info');
          } catch {
            showToast(info);
          }
        },
      },
      {
        label: '🔗 Share Song Link',
        action: async () => {
          const shareUrl = `${window.location.origin}${window.location.pathname}#track=${track.id}`;
          if (navigator.share) {
            try {
              await navigator.share({ title: track.title || 'Song', text: track.artist || '', url: shareUrl });
              return;
            } catch {}
          }
          try {
            await navigator.clipboard.writeText(shareUrl);
            showToast('Song link copied to clipboard');
          } catch {
            showToast('Share link: ' + shareUrl);
          }
        },
      }
    );

    if (owner) {
      items.push(
        { sep: true },
        {
          label: '🗑 Move to Trash',
          action: async () => {
            const ok = await confirmDialog({
              title: 'Move to Trash',
              message: `Move "${track.title}" to Music Trash?`,
              confirmText: 'Move to Trash',
              isDanger: true,
            });
            if (!ok) return;
            const res = await cloudFetch(`/api/tracks/${track.id}`, { method: 'DELETE' });
            if (res.ok) {
              showToast(`Moved "${track.title}" to Trash`);
              await store.loadBootstrap();
              renderMain();
            } else {
              showToast('Failed to trash song', { type: 'error' });
            }
          },
        }
      );
    }

    menu.innerHTML = items
      .map((it, idx) =>
        it.sep
          ? '<div class="mp-ctx-sep"></div>'
          : `<button class="mp-ctx-item" data-idx="${idx}">${esc(it.label)}</button>`
      )
      .join('');

    document.body.appendChild(menu);
    const rect = menu.getBoundingClientRect();
    const x = Math.min(e.clientX || 120, window.innerWidth - rect.width - 12);
    const y = Math.min(e.clientY || 120, window.innerHeight - rect.height - 12);
    menu.style.left = `${Math.max(8, x)}px`;
    menu.style.top = `${Math.max(8, y)}px`;

    menu.querySelectorAll('.mp-ctx-item').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const item = items[Number(btn.dataset.idx)];
        closeContextMenu();
        if (item?.action) item.action();
      });
    });

    ctxMenuEl = menu;
  }

  function renderTrackList(container, tracks, opts = {}) {
    if (!container) return;
    if (!tracks || tracks.length === 0) {
      container.innerHTML = `<div class="p-8 text-center text-muted text-sm">${esc(opts.emptyText || 'No songs found here.')}</div>`;
      return;
    }

    const compact = Boolean(store.state.settings?.compactLibrary);
    const curId = store.state.currentTrack?.id != null ? Number(store.state.currentTrack.id) : null;
    const isPlaying = store.state.isPlaying;

    container.innerHTML = `
      <div class="mp-tracks-list ${compact ? 'compact' : ''}">
        ${tracks
          .map((t, i) => {
            const tid = Number(t.id);
            const playingThis = curId === tid;
            const liked = store.isLiked(tid);
            const selected = selectedIds.has(tid);
            return `
              <div class="mp-track-row ${playingThis ? 'playing' : ''} ${selected ? 'selected' : ''}" data-id="${tid}" data-index="${i}">
                <div class="mp-track-idx-cell">
                  ${
                    isSelecting
                      ? `<input type="checkbox" class="mp-row-check" ${selected ? 'checked' : ''} aria-label="Select ${esc(t.title)}" />`
                      : playingThis
                      ? `<span class="mp-eq-bars ${isPlaying ? '' : 'paused'}" aria-label="Playing"><span></span><span></span><span></span></span>`
                      : `<span class="mp-row-num">${i + 1}</span>`
                  }
                  <button class="mp-row-play-hover" title="Play" aria-label="Play ${esc(t.title)}">▶</button>
                </div>
                <div class="mp-track-main">
                  <img class="mp-track-thumb" data-thumb-id="${tid}" alt="" />
                  <div class="min-w-0">
                    <div class="mp-track-title">${esc(t.title || 'Unknown Title')}</div>
                    <div class="mp-track-sub">${esc(t.artist || 'Unknown Artist')}${t.genre ? ` · ${esc(t.genre)}` : ''}${t.album ? ` · ${esc(t.album)}` : ''}</div>
                  </div>
                </div>
                <div class="mp-track-actions">
                  <button class="mp-icon-btn mp-like-btn ${liked ? 'liked' : ''}" title="${liked ? 'Unlike' : 'Like'}" aria-label="Like">${liked ? '♥' : '♡'}</button>
                  <span class="mp-time">${t.duration ? fmtTime(t.duration) : ''}</span>
                  <button class="mp-icon-btn mp-more-btn" title="More options" aria-label="Song options">⋮</button>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;

    container.querySelectorAll('.mp-track-row').forEach((row, idx) => {
      const track = tracks[idx];
      const tid = Number(track.id);
      const imgEl = row.querySelector('.mp-track-thumb');
      setCoverImage(imgEl, track, 96);

      row.addEventListener('click', (e) => {
        if (e.target.closest('.mp-like-btn') || e.target.closest('.mp-more-btn')) return;
        if (isSelecting || e.target.classList.contains('mp-row-check')) {
          if (selectedIds.has(tid)) selectedIds.delete(tid);
          else selectedIds.add(tid);
          renderMain();
          return;
        }
        player.playTrack(track, tracks);
      });

      row.addEventListener('contextmenu', (e) => {
        openTrackContextMenu(e, track, opts.playlistId || null);
      });

      row.querySelector('.mp-like-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const nowLiked = store.toggleLike(tid);
        showToast(nowLiked ? `Liked "${track.title}"` : `Unliked "${track.title}"`);
        renderMain();
      });

      row.querySelector('.mp-more-btn')?.addEventListener('click', (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        openTrackContextMenu(
          { preventDefault() {}, stopPropagation() {}, clientX: rect.left - 160, clientY: rect.bottom + 4 },
          track,
          opts.playlistId || null
        );
      });
    });
  }

  function renderMain() {
    if (!mainEl) return;
    if (currentView === 'browse') renderBrowseView();
    else if (currentView === 'search') renderSearchView();
    else if (currentView === 'songs') renderAllSongsView();
    else if (currentView === 'folders') renderFoldersView();
    else if (currentView === 'folder-detail') renderFolderDetailView();
    else if (currentView === 'liked') renderLikedView();
    else if (currentView === 'recent') renderRecentlyPlayedView();
    else if (currentView === 'added') renderRecentlyAddedView();
    else if (currentView === 'playlist') renderCustomPlaylistView();
    else if (currentView === 'settings') renderSettingsView();
    else if (currentView === 'trash') renderTrashView();
  }

  function renderBrowseView() {
    const all = store.state.allTracks || [];
    const likedCount = store.state.likedIds.size;
    const recentCount = (store.state.recentlyPlayed || []).length;
    const folderCount = (store.state.folders || []).length;

    // Derive artist & genre/mood chips strictly from real track metadata
    const artists = Array.from(new Set(all.map((t) => t.artist).filter((a) => a && a !== 'Unknown' && a !== 'Unknown Artist'))).slice(0, 12);
    const genres = Array.from(new Set(all.map((t) => t.genre || t.mood).filter(Boolean))).slice(0, 10);

    // Similar songs based on current or most recent track metadata
    const seedTrack = store.state.currentTrack || (store.state.recentlyPlayed[0] ? store.getTrack(store.state.recentlyPlayed[0].id) : null);
    let similar = [];
    if (seedTrack) {
      similar = all
        .filter((t) => Number(t.id) !== Number(seedTrack.id))
        .filter(
          (t) =>
            (seedTrack.artist && t.artist && t.artist.toLowerCase() === seedTrack.artist.toLowerCase()) ||
            (seedTrack.genre && t.genre && t.genre.toLowerCase() === seedTrack.genre.toLowerCase()) ||
            (seedTrack.folder_id && t.folder_id === seedTrack.folder_id)
        )
        .slice(0, 6);
    }

    const recentAdded = [...all].sort((a, b) => Number(b.id) - Number(a.id)).slice(0, 6);

    mainEl.innerHTML = `
      <div class="mp-view-header">
        <div>
          <h1 class="mp-view-title">Browse Library</h1>
          <p class="mp-view-sub">Phone-hosted personal music stream · ${all.length} songs · ${folderCount} folders</p>
        </div>
        ${owner ? `<button id="browse-add-song-btn" class="btn btn-primary btn-sm">+ Add Song</button>` : ''}
      </div>

      <div class="mp-quick-grid">
        <div class="mp-quick-card" data-jump="liked">
          <div class="mp-quick-art" style="background:linear-gradient(135deg,#ff0055,#7c5cff);">❤️</div>
          <div class="mp-quick-info">
            <div class="mp-quick-title">Liked Songs</div>
            <div class="mp-quick-meta">${likedCount} tracks</div>
          </div>
        </div>
        <div class="mp-quick-card" data-jump="recent">
          <div class="mp-quick-art" style="background:linear-gradient(135deg,#00a8b3,#2563eb);">🕒</div>
          <div class="mp-quick-info">
            <div class="mp-quick-title">Recently Played</div>
            <div class="mp-quick-meta">${recentCount} tracks</div>
          </div>
        </div>
        <div class="mp-quick-card" data-jump="added">
          <div class="mp-quick-art" style="background:linear-gradient(135deg,#059669,#10b981);">✨</div>
          <div class="mp-quick-info">
            <div class="mp-quick-title">Recently Added</div>
            <div class="mp-quick-meta">${all.length} total</div>
          </div>
        </div>
        <div class="mp-quick-card" data-jump="folders">
          <div class="mp-quick-art" style="background:linear-gradient(135deg,#d97706,#dc2626);">📁</div>
          <div class="mp-quick-info">
            <div class="mp-quick-title">Server Folders</div>
            <div class="mp-quick-meta">${folderCount} folders</div>
          </div>
        </div>
      </div>

      ${
        artists.length > 0 || genres.length > 0
          ? `
        <h2 class="text-sm font-bold mb-2">Filter by Artist / Genre Metadata</h2>
        <div class="mp-chips">
          ${genres.map((g) => `<button class="mp-chip" data-filter-genre="${esc(g)}"># ${esc(g)}</button>`).join('')}
          ${artists.map((a) => `<button class="mp-chip" data-filter-artist="${esc(a)}">${esc(a)}</button>`).join('')}
        </div>
      `
          : ''
      }

      ${
        similar.length > 0
          ? `
        <h2 class="text-base font-bold mb-3">Similar to "${esc(seedTrack.title)}" (Based on Local Metadata)</h2>
        <div class="mp-cards-grid" id="browse-similar-grid"></div>
      `
          : ''
      }

      <h2 class="text-base font-bold mb-3">Recently Added</h2>
      <div class="mp-cards-grid" id="browse-recent-grid"></div>
    `;

    mainEl.querySelector('#browse-add-song-btn')?.addEventListener('click', () => {
      openAddSongModal(null, () => renderMain());
    });

    mainEl.querySelectorAll('.mp-quick-card[data-jump]').forEach((card) => {
      card.addEventListener('click', () => setView(card.dataset.jump));
    });

    mainEl.querySelectorAll('[data-filter-artist]').forEach((chip) => {
      chip.addEventListener('click', () => {
        searchFilter = { artist: chip.dataset.filterArtist, genre: 'all' };
        setView('songs');
      });
    });
    mainEl.querySelectorAll('[data-filter-genre]').forEach((chip) => {
      chip.addEventListener('click', () => {
        searchFilter = { artist: 'all', genre: chip.dataset.filterGenre };
        setView('songs');
      });
    });

    renderTrackCardsGrid(mainEl.querySelector('#browse-similar-grid'), similar);
    renderTrackCardsGrid(mainEl.querySelector('#browse-recent-grid'), recentAdded);
  }

  function renderTrackCardsGrid(gridEl, tracks) {
    if (!gridEl) return;
    if (!tracks || tracks.length === 0) {
      gridEl.innerHTML = `<div class="text-xs text-muted">No tracks yet.</div>`;
      return;
    }
    gridEl.innerHTML = tracks
      .map(
        (t) => `
      <div class="mp-media-card" data-id="${t.id}">
        <div class="mp-card-cover-wrap">
          <img data-cover="${t.id}" alt="${esc(t.title)}" />
          <button class="mp-card-play-fab" aria-label="Play ${esc(t.title)}">▶</button>
        </div>
        <div class="font-bold text-sm truncate">${esc(t.title || 'Unknown Title')}</div>
        <div class="text-xs text-muted truncate">${esc(t.artist || 'Unknown Artist')}</div>
      </div>
    `
      )
      .join('');

    gridEl.querySelectorAll('.mp-media-card').forEach((card, i) => {
      const track = tracks[i];
      setCoverImage(card.querySelector('img'), track, 180);
      card.addEventListener('click', () => player.playTrack(track, tracks));
      card.addEventListener('contextmenu', (e) => openTrackContextMenu(e, track));
    });
  }

  function renderSearchView() {
    const q = store.state.searchQuery || '';
    const recent = store.state.recentSearches || [];
    const norm = q.trim().toLowerCase();

    const all = store.state.allTracks || [];
    const folders = store.state.folders || [];
    const playlists = store.state.customPlaylists || [];

    const matchedTracks = norm
      ? all.filter(
          (t) =>
            String(t.title || '').toLowerCase().includes(norm) ||
            String(t.artist || '').toLowerCase().includes(norm) ||
            String(t.album || '').toLowerCase().includes(norm) ||
            String(t.genre || '').toLowerCase().includes(norm)
        )
      : [];

    const matchedPlaylists = norm
      ? playlists.filter((p) => p.name.toLowerCase().includes(norm))
      : [];
    const matchedFolders = norm
      ? folders.filter((f) => f.name.toLowerCase().includes(norm))
      : [];

    mainEl.innerHTML = `
      <div class="mp-view-header">
        <div>
          <h1 class="mp-view-title">Search</h1>
          <p class="mp-view-sub">Instant search across songs, artists, folders, and playlists</p>
        </div>
      </div>

      <div class="mp-search-box mb-4">
        <span>🔍</span>
        <input id="mp-search-input" type="search" class="mp-search-input" value="${esc(q)}" placeholder="Search songs, artists, albums, playlists..." autocomplete="off" />
      </div>

      ${
        recent.length > 0
          ? `
        <div class="flex items-center justify-between mb-2">
          <span class="text-xs text-muted font-mono">RECENT SEARCHES</span>
          <button id="mp-clear-searches-btn" class="btn btn-outline btn-xs">Clear History</button>
        </div>
        <div class="mp-chips mb-4">
          ${recent.map((s) => `<button class="mp-chip mp-recent-search-chip" data-q="${esc(s)}">${esc(s)}</button>`).join('')}
        </div>
      `
          : ''
      }

      ${
        norm
          ? `
        ${
          matchedPlaylists.length > 0 || matchedFolders.length > 0
            ? `
          <h2 class="text-sm font-bold mb-2">Playlists & Folders (${matchedPlaylists.length + matchedFolders.length})</h2>
          <div class="mp-quick-grid mb-4">
            ${matchedPlaylists
              .map(
                (p) => `
              <div class="mp-quick-card" data-open-pl="${esc(p.id)}">
                <div class="mp-quick-art">🎶</div>
                <div class="mp-quick-info">
                  <div class="mp-quick-title">${esc(p.name)}</div>
                  <div class="mp-quick-meta">Custom Playlist · ${p.trackIds.length} songs</div>
                </div>
              </div>
            `
              )
              .join('')}
            ${matchedFolders
              .map(
                (f) => `
              <div class="mp-quick-card" data-open-folder="${f.id}">
                <div class="mp-quick-art">📁</div>
                <div class="mp-quick-info">
                  <div class="mp-quick-title">${esc(f.name)}</div>
                  <div class="mp-quick-meta">Folder · ${f.track_count || 0} songs</div>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        `
            : ''
        }
        <h2 class="text-sm font-bold mb-2">Songs (${matchedTracks.length})</h2>
        <div id="mp-search-results"></div>
      `
          : `<div class="text-sm text-muted">Type to search your library by song title, artist, album, or playlist name.</div>`
      }
    `;

    const inputEl = mainEl.querySelector('#mp-search-input');
    inputEl?.focus();
    inputEl?.setSelectionRange(inputEl.value.length, inputEl.value.length);

    inputEl?.addEventListener('input', (e) => {
      store.setState({ searchQuery: e.target.value });
      renderSearchView();
    });
    inputEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && inputEl.value.trim()) {
        store.addSearchHistory(inputEl.value.trim());
      }
    });

    mainEl.querySelector('#mp-clear-searches-btn')?.addEventListener('click', () => {
      store.clearSearchHistory();
      renderSearchView();
    });

    mainEl.querySelectorAll('.mp-recent-search-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        store.setState({ searchQuery: chip.dataset.q });
        renderSearchView();
      });
    });

    mainEl.querySelectorAll('[data-open-pl]').forEach((el) => {
      el.addEventListener('click', () => setView('playlist', { playlistId: el.dataset.openPl }));
    });
    mainEl.querySelectorAll('[data-open-folder]').forEach((el) => {
      el.addEventListener('click', () => {
        const f = folders.find((x) => String(x.id) === el.dataset.openFolder);
        if (f) openFolder(f);
      });
    });

    if (norm) {
      renderTrackList(mainEl.querySelector('#mp-search-results'), matchedTracks, {
        emptyText: `No songs matched "${q}".`,
      });
    }
  }

  function renderAllSongsView() {
    let tracks = [...(store.state.allTracks || [])];
    if (searchFilter.artist !== 'all') {
      tracks = tracks.filter((t) => t.artist === searchFilter.artist);
    }
    if (searchFilter.genre !== 'all') {
      tracks = tracks.filter((t) => (t.genre || t.mood) === searchFilter.genre);
    }

    if (songsSort === 'title') tracks.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
    else if (songsSort === 'artist') tracks.sort((a, b) => String(a.artist || '').localeCompare(String(b.artist || '')));
    else if (songsSort === 'duration') tracks.sort((a, b) => Number(b.duration || 0) - Number(a.duration || 0));
    else tracks.sort((a, b) => Number(b.id) - Number(a.id));

    mainEl.innerHTML = `
      <div class="mp-view-header">
        <div>
          <h1 class="mp-view-title">All Songs</h1>
          <p class="mp-view-sub">${tracks.length} songs${searchFilter.artist !== 'all' ? ` · Artist: ${esc(searchFilter.artist)}` : ''}${searchFilter.genre !== 'all' ? ` · Genre: ${esc(searchFilter.genre)}` : ''}</p>
        </div>
        <div class="flex flex-wrap gap-2 items-center">
          ${(searchFilter.artist !== 'all' || searchFilter.genre !== 'all') ? `<button id="songs-clear-filter-btn" class="btn btn-outline btn-xs">Clear Filter</button>` : ''}
          <select id="songs-sort-select" class="form-input text-xs" style="width:auto;padding:5px 8px;">
            <option value="recent" ${songsSort === 'recent' ? 'selected' : ''}>Recently Added</option>
            <option value="title" ${songsSort === 'title' ? 'selected' : ''}>Title (A–Z)</option>
            <option value="artist" ${songsSort === 'artist' ? 'selected' : ''}>Artist (A–Z)</option>
            <option value="duration" ${songsSort === 'duration' ? 'selected' : ''}>Duration</option>
          </select>
          <button id="songs-play-all-btn" class="btn btn-primary btn-xs">▶ Play All</button>
          <button id="songs-select-btn" class="btn btn-outline btn-xs">${isSelecting ? 'Cancel' : 'Select'}</button>
        </div>
      </div>

      ${
        isSelecting
          ? `
        <div class="flex flex-wrap items-center gap-2 mb-3 p-2 rounded" style="background:var(--mp-card);border:1px solid var(--mp-border);">
          <span class="text-xs font-bold">${selectedIds.size} selected</span>
          <button id="bulk-select-all" class="btn btn-outline btn-xs">Select All</button>
          <button id="bulk-like" class="btn btn-outline btn-xs">♥ Like Selected</button>
          <button id="bulk-add-pl" class="btn btn-outline btn-xs">+ Add to Playlist</button>
        </div>
      `
          : ''
      }

      <div id="all-songs-list"></div>
    `;

    mainEl.querySelector('#songs-clear-filter-btn')?.addEventListener('click', () => {
      searchFilter = { artist: 'all', genre: 'all' };
      renderAllSongsView();
    });
    mainEl.querySelector('#songs-sort-select')?.addEventListener('change', (e) => {
      songsSort = e.target.value;
      renderAllSongsView();
    });
    mainEl.querySelector('#songs-play-all-btn')?.addEventListener('click', () => {
      if (tracks.length > 0) player.playTrack(tracks[0], tracks);
    });
    mainEl.querySelector('#songs-select-btn')?.addEventListener('click', () => {
      isSelecting = !isSelecting;
      if (!isSelecting) selectedIds.clear();
      renderAllSongsView();
    });

    mainEl.querySelector('#bulk-select-all')?.addEventListener('click', () => {
      tracks.forEach((t) => selectedIds.add(Number(t.id)));
      renderAllSongsView();
    });
    mainEl.querySelector('#bulk-like')?.addEventListener('click', () => {
      selectedIds.forEach((id) => {
        if (!store.isLiked(id)) store.toggleLike(id);
      });
      showToast(`Liked ${selectedIds.size} songs`);
      isSelecting = false;
      selectedIds.clear();
      renderAllSongsView();
    });
    mainEl.querySelector('#bulk-add-pl')?.addEventListener('click', async () => {
      if (selectedIds.size === 0) return;
      const pls = store.state.customPlaylists || [];
      if (pls.length === 0) {
        showToast('Create a custom playlist first', { type: 'error' });
        return;
      }
      const picked = await openPlaylistPickerModal();
      if (!picked) return;
      let added = 0;
      selectedIds.forEach((id) => {
        const res = store.addTrackToCustomPlaylist(picked.id, id);
        if (res.added) added += 1;
      });
      showToast(`Added ${added} song(s) to "${picked.name}"`);
      isSelecting = false;
      selectedIds.clear();
      renderAllSongsView();
    });

    renderTrackList(mainEl.querySelector('#all-songs-list'), tracks, {
      emptyText: 'No songs in your library yet. Click "+ Add Song" to upload or download one!',
    });
  }

  function renderFoldersView() {
    const folders = store.state.folders || [];
    mainEl.innerHTML = `
      <div class="mp-view-header">
        <div>
          <h1 class="mp-view-title">Server Folders</h1>
          <p class="mp-view-sub">${folders.length} folders stored on your phone</p>
        </div>
        <div class="flex gap-2">
          ${owner ? `<button id="mp-new-folder-btn" class="btn btn-primary btn-xs">+ New Folder</button>` : ''}
        </div>
      </div>
      <div class="mp-cards-grid" id="mp-folders-grid"></div>
    `;

    mainEl.querySelector('#mp-new-folder-btn')?.addEventListener('click', async () => {
      const name = await promptFolderName({ title: 'Create New Folder' });
      if (!name || !name.trim()) return;
      const res = await cloudFetch('/api/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      if (res.ok) {
        showToast(`Created folder "${name.trim()}"`);
        await store.loadBootstrap();
        renderFoldersView();
      } else {
        showToast('Failed to create folder', { type: 'error' });
      }
    });

    const grid = mainEl.querySelector('#mp-folders-grid');
    if (folders.length === 0) {
      grid.innerHTML = `<div class="text-sm text-muted">No server folders yet.</div>`;
      return;
    }
    grid.innerHTML = folders
      .map(
        (f) => `
      <div class="mp-media-card" data-fid="${f.id}">
        <div class="mp-card-cover-wrap" style="display:flex;align-items:center;justify-content:center;font-size:48px;">
          ${f.is_daily_mix || f.is_daily ? '✨' : '📁'}
        </div>
        <div class="font-bold text-sm truncate">${esc(f.name)}</div>
        <div class="text-xs text-muted">${f.track_count || 0} songs</div>
      </div>
    `
      )
      .join('');

    grid.querySelectorAll('.mp-media-card').forEach((card, i) => {
      card.addEventListener('click', () => openFolder(folders[i]));
    });
  }

  async function openFolder(folder) {
    activeFolder = folder;
    activeFolderTracks = folder.tracks || [];
    currentView = 'folder-detail';
    renderFolderDetailView();

    try {
      const res = await cloudFetch(`/api/folders/${folder.id}`);
      if (res.ok) {
        const data = await res.json();
        activeFolderTracks = data.tracks || [];
        store.registerTracks(activeFolderTracks);
        if (currentView === 'folder-detail') renderFolderDetailView();
      }
    } catch {}
  }

  function renderFolderDetailView() {
    if (!activeFolder) return;
    const isDaily = Boolean(activeFolder.is_daily_mix || activeFolder.is_daily);
    mainEl.innerHTML = `
      <div class="mb-3">
        <button id="mp-folder-back" class="btn btn-outline btn-xs">← Back to Folders</button>
      </div>
      <div class="mp-playlist-hero">
        <div class="mp-playlist-hero-art">${isDaily ? '✨' : '📁'}</div>
        <div class="flex-1 min-w-0">
          <div class="text-xs text-muted font-mono mb-1">SERVER FOLDER</div>
          <h1 class="mp-view-title">${esc(activeFolder.name)}</h1>
          <p class="mp-view-sub">${activeFolderTracks.length} songs</p>
          <div class="flex flex-wrap gap-2 mt-3">
            <button id="fd-play-all" class="btn btn-primary btn-xs">▶ Play All</button>
            <button id="fd-shuffle" class="btn btn-outline btn-xs">🔀 Shuffle</button>
            ${owner && !isDaily ? `<button id="fd-add-song" class="btn btn-outline btn-xs">+ Add Song</button>` : ''}
            ${owner && !isDaily ? `<button id="fd-rename" class="btn btn-outline btn-xs">Rename</button>` : ''}
            ${owner && !isDaily ? `<button id="fd-delete" class="btn btn-danger btn-xs">Delete</button>` : ''}
          </div>
        </div>
      </div>
      <div id="fd-tracks-list"></div>
    `;

    mainEl.querySelector('#mp-folder-back')?.addEventListener('click', () => setView('folders'));
    mainEl.querySelector('#fd-play-all')?.addEventListener('click', () => {
      if (activeFolderTracks.length > 0) player.playTrack(activeFolderTracks[0], activeFolderTracks);
    });
    mainEl.querySelector('#fd-shuffle')?.addEventListener('click', () => {
      if (activeFolderTracks.length > 0) {
        const sh = [...activeFolderTracks].sort(() => Math.random() - 0.5);
        player.playTrack(sh[0], sh);
      }
    });
    mainEl.querySelector('#fd-add-song')?.addEventListener('click', () => {
      openAddSongModal(activeFolder.id, () => openFolder(activeFolder));
    });
    mainEl.querySelector('#fd-rename')?.addEventListener('click', async () => {
      const nextName = await promptFolderName({ title: 'Rename Folder', initialValue: activeFolder.name });
      if (!nextName || !nextName.trim()) return;
      const res = await cloudFetch(`/api/folders/${activeFolder.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: nextName.trim() }),
      });
      if (res.ok) {
        activeFolder.name = nextName.trim();
        showToast(`Renamed to "${nextName.trim()}"`);
        await store.loadBootstrap();
        renderFolderDetailView();
      }
    });
    mainEl.querySelector('#fd-delete')?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Delete Folder',
        message: `Delete folder "${activeFolder.name}"? Songs remain in All Songs.`,
        confirmText: 'Delete',
        isDanger: true,
      });
      if (!ok) return;
      const res = await cloudFetch(`/api/folders/${activeFolder.id}`, { method: 'DELETE' });
      if (res.ok) {
        showToast('Folder deleted');
        await store.loadBootstrap();
        setView('folders');
      }
    });

    renderTrackList(mainEl.querySelector('#fd-tracks-list'), activeFolderTracks);
  }

  function renderLikedView() {
    const ids = Array.from(store.state.likedIds);
    const tracks = ids.map((id) => store.getTrack(id)).filter(Boolean);
    mainEl.innerHTML = `
      <div class="mp-playlist-hero">
        <div class="mp-playlist-hero-art" style="background:linear-gradient(135deg,#ff0055,#7c5cff);">❤️</div>
        <div class="flex-1 min-w-0">
          <div class="text-xs text-muted font-mono mb-1">COLLECTION</div>
          <h1 class="mp-view-title">Liked Songs</h1>
          <p class="mp-view-sub">${tracks.length} liked songs</p>
          <div class="flex gap-2 mt-3">
            <button id="liked-play-all" class="btn btn-primary btn-xs">▶ Play All</button>
            <button id="liked-shuffle" class="btn btn-outline btn-xs">🔀 Shuffle</button>
          </div>
        </div>
      </div>
      <div id="liked-tracks-list"></div>
    `;
    mainEl.querySelector('#liked-play-all')?.addEventListener('click', () => {
      if (tracks.length > 0) player.playTrack(tracks[0], tracks);
    });
    mainEl.querySelector('#liked-shuffle')?.addEventListener('click', () => {
      if (tracks.length > 0) {
        const sh = [...tracks].sort(() => Math.random() - 0.5);
        player.playTrack(sh[0], sh);
      }
    });
    renderTrackList(mainEl.querySelector('#liked-tracks-list'), tracks, {
      emptyText: 'No liked songs yet. Tap ♡ on any track to save it here.',
    });
  }

  function renderRecentlyPlayedView() {
    const tracks = (store.state.recentlyPlayed || [])
      .map((item) => store.getTrack(item.id))
      .filter(Boolean);
    mainEl.innerHTML = `
      <div class="mp-view-header">
        <div>
          <h1 class="mp-view-title">Recently Played</h1>
          <p class="mp-view-sub">${tracks.length} tracks in listening history</p>
        </div>
        <div class="flex gap-2">
          <button id="rp-play-all" class="btn btn-primary btn-xs">▶ Play All</button>
          <button id="rp-clear" class="btn btn-outline btn-xs">Clear History</button>
        </div>
      </div>
      <div id="rp-tracks-list"></div>
    `;
    mainEl.querySelector('#rp-play-all')?.addEventListener('click', () => {
      if (tracks.length > 0) player.playTrack(tracks[0], tracks);
    });
    mainEl.querySelector('#rp-clear')?.addEventListener('click', () => {
      store.clearListeningHistory();
      showToast('Cleared listening history');
      renderRecentlyPlayedView();
    });
    renderTrackList(mainEl.querySelector('#rp-tracks-list'), tracks, {
      emptyText: 'Play a song to build your listening history.',
    });
  }

  function renderRecentlyAddedView() {
    const tracks = [...(store.state.allTracks || [])].sort((a, b) => Number(b.id) - Number(a.id));
    mainEl.innerHTML = `
      <div class="mp-view-header">
        <div>
          <h1 class="mp-view-title">Recently Added</h1>
          <p class="mp-view-sub">Newest additions to your phone library</p>
        </div>
        <button id="ra-play-all" class="btn btn-primary btn-xs">▶ Play All</button>
      </div>
      <div id="ra-tracks-list"></div>
    `;
    mainEl.querySelector('#ra-play-all')?.addEventListener('click', () => {
      if (tracks.length > 0) player.playTrack(tracks[0], tracks);
    });
    renderTrackList(mainEl.querySelector('#ra-tracks-list'), tracks);
  }

  function renderCustomPlaylistView() {
    const pl = (store.state.customPlaylists || []).find((p) => p.id === activePlaylistId);
    if (!pl) {
      setView('browse');
      return;
    }
    let tracks = (pl.trackIds || []).map((id) => store.getTrack(id)).filter(Boolean);
    if (playlistSearch.trim()) {
      const q = playlistSearch.trim().toLowerCase();
      tracks = tracks.filter(
        (t) => String(t.title || '').toLowerCase().includes(q) || String(t.artist || '').toLowerCase().includes(q)
      );
    }
    if (playlistSort === 'title') tracks.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
    else if (playlistSort === 'artist') tracks.sort((a, b) => String(a.artist || '').localeCompare(String(b.artist || '')));

    const artHtml = pl.artwork
      ? `<img src="${esc(pl.artwork)}" alt="${esc(pl.name)}" style="width:100%;height:100%;object-fit:cover;" />`
      : '🎶';

    mainEl.innerHTML = `
      <div class="mp-playlist-hero">
        <div class="mp-playlist-hero-art">${artHtml}</div>
        <div class="flex-1 min-w-0">
          <div class="text-xs text-muted font-mono mb-1">CUSTOM PLAYLIST</div>
          <h1 class="mp-view-title">${esc(pl.name)}</h1>
          <p class="mp-view-sub">${esc(pl.description || 'No description')} · ${pl.trackIds.length} songs</p>
          <div class="flex flex-wrap gap-2 mt-3">
            <button id="pl-play-all" class="btn btn-primary btn-xs">▶ Play All</button>
            <button id="pl-shuffle" class="btn btn-outline btn-xs">🔀 Shuffle</button>
            <button id="pl-edit" class="btn btn-outline btn-xs">Edit Details</button>
            <button id="pl-delete" class="btn btn-danger btn-xs">Delete</button>
          </div>
        </div>
      </div>

      <div class="flex flex-wrap gap-2 items-center justify-between mb-3">
        <input id="pl-search-input" type="search" class="form-input text-xs" style="max-width:260px;" value="${esc(playlistSearch)}" placeholder="Filter songs in playlist..." />
        <select id="pl-sort-select" class="form-input text-xs" style="width:auto;">
          <option value="order" ${playlistSort === 'order' ? 'selected' : ''}>Custom Order</option>
          <option value="title" ${playlistSort === 'title' ? 'selected' : ''}>Title (A–Z)</option>
          <option value="artist" ${playlistSort === 'artist' ? 'selected' : ''}>Artist (A–Z)</option>
        </select>
      </div>

      <div id="pl-tracks-list"></div>
    `;

    mainEl.querySelector('#pl-play-all')?.addEventListener('click', () => {
      if (tracks.length > 0) player.playTrack(tracks[0], tracks);
    });
    mainEl.querySelector('#pl-shuffle')?.addEventListener('click', () => {
      if (tracks.length > 0) {
        const sh = [...tracks].sort(() => Math.random() - 0.5);
        player.playTrack(sh[0], sh);
      }
    });
    mainEl.querySelector('#pl-edit')?.addEventListener('click', () => openPlaylistEditorModal(pl));
    mainEl.querySelector('#pl-delete')?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Delete Playlist',
        message: `Delete playlist "${pl.name}"? Your songs will stay in your library.`,
        confirmText: 'Delete',
        isDanger: true,
      });
      if (!ok) return;
      store.deleteCustomPlaylist(pl.id);
      showToast(`Deleted "${pl.name}"`);
      setView('browse');
    });

    mainEl.querySelector('#pl-search-input')?.addEventListener('input', (e) => {
      playlistSearch = e.target.value;
      renderCustomPlaylistView();
    });
    mainEl.querySelector('#pl-sort-select')?.addEventListener('change', (e) => {
      playlistSort = e.target.value;
      renderCustomPlaylistView();
    });

    renderTrackList(mainEl.querySelector('#pl-tracks-list'), tracks, {
      playlistId: pl.id,
      emptyText: 'Playlist is empty. Right-click or tap ⋮ on any song to add it here.',
    });
  }

  function renderSettingsView() {
    const s = store.state.settings || {};
    const bands = s.eqBands || [0, 0, 0, 0, 0];
    const freqLabels = ['60Hz', '230Hz', '910Hz', '3.6kHz', '14kHz'];

    mainEl.innerHTML = `
      <div class="mp-view-header">
        <div>
          <h1 class="mp-view-title">Music Settings</h1>
          <p class="mp-view-sub">Browser audio processing, playback preferences, and keyboard shortcuts</p>
        </div>
      </div>

      <div class="mp-settings-grid">
        <div class="mp-settings-card">
          <h3 class="text-base font-bold mb-3">Playback & Layout</h3>
          <label class="flex items-center justify-between mb-3 cursor-pointer">
            <span class="text-sm">Autoplay next track</span>
            <input id="set-autoplay" type="checkbox" ${s.autoplay !== false ? 'checked' : ''} />
          </label>
          <label class="flex items-center justify-between mb-3 cursor-pointer">
            <span class="text-sm">Audio Normalization (Web Audio Compressor)</span>
            <input id="set-normalize" type="checkbox" ${s.normalizeAudio ? 'checked' : ''} />
          </label>
          <label class="flex items-center justify-between mb-3 cursor-pointer">
            <span class="text-sm">Compact library rows</span>
            <input id="set-compact" type="checkbox" ${s.compactLibrary ? 'checked' : ''} />
          </label>
          <div class="flex items-center justify-between mb-3">
            <span class="text-sm">Default Playback Speed</span>
            <select id="set-speed" class="form-input text-xs" style="width:auto;">
              ${[0.75, 1, 1.25, 1.5, 2].map((r) => `<option value="${r}" ${Number(s.playbackRate) === r ? 'selected' : ''}>${r}x</option>`).join('')}
            </select>
          </div>
          <div class="p-2 rounded text-xs text-muted" style="background:rgba(255,255,255,0.03);border:1px dashed var(--mp-border);">
            <strong>Crossfade (Unsupported):</strong> Disabled because My Cloud streams a single authenticated audio ticket at a time from the phone server.
          </div>
        </div>

        <div class="mp-settings-card">
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-base font-bold">5-Band Equalizer (Web Audio)</h3>
            <label class="flex items-center gap-2 text-xs cursor-pointer">
              <input id="set-eq-enabled" type="checkbox" ${s.eqEnabled ? 'checked' : ''} />
              Enable EQ
            </label>
          </div>
          <div class="flex gap-2 items-center mb-2">
            <span class="text-xs text-muted">Preset:</span>
            <select id="set-eq-preset" class="form-input text-xs" style="width:auto;">
              ${Object.keys(EQ_PRESETS).map((p) => `<option value="${p}" ${s.eqPreset === p ? 'selected' : ''}>${p.toUpperCase()}</option>`).join('')}
              <option value="custom" ${s.eqPreset === 'custom' ? 'selected' : ''}>CUSTOM</option>
            </select>
          </div>
          <div class="mp-eq-sliders">
            ${freqLabels
              .map(
                (lbl, idx) => `
              <div class="mp-eq-col">
                <span class="text-xs font-mono">${bands[idx] > 0 ? '+' : ''}${bands[idx]}dB</span>
                <input type="range" class="mp-eq-band" data-band="${idx}" min="-12" max="12" step="1" value="${bands[idx]}" style="writing-mode:vertical-lr;direction:rtl;height:100px;" />
                <span class="text-xs text-muted">${lbl}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="mp-settings-card">
          <h3 class="text-base font-bold mb-3">Storage & History</h3>
          <div class="flex flex-col gap-2">
            <button id="set-clear-history" class="btn btn-outline btn-sm">Clear Listening History</button>
            <button id="set-clear-searches" class="btn btn-outline btn-sm">Clear Search History</button>
            <button id="set-reset-prefs" class="btn btn-danger btn-sm">Reset Local Music Preferences</button>
          </div>
        </div>

        <div class="mp-settings-card">
          <h3 class="text-base font-bold mb-3">Keyboard Shortcuts</h3>
          <div class="text-xs text-muted" style="line-height:1.9;">
            <div><code>Space</code> — Play / Pause</div>
            <div><code>←</code> / <code>→</code> — Seek -5s / +5s</div>
            <div><code>N</code> / <code>P</code> — Next / Previous track</div>
            <div><code>M</code> — Mute / Unmute</div>
            <div><code>S</code> — Toggle Shuffle</div>
            <div><code>R</code> — Cycle Repeat (Off / All / One)</div>
            <div><code>L</code> — Like / Unlike current track</div>
            <div><code>/</code> — Open Search</div>
          </div>
        </div>
      </div>
    `;

    mainEl.querySelector('#set-autoplay')?.addEventListener('change', (e) => {
      store.updateSettings({ autoplay: e.target.checked });
      showToast(e.target.checked ? 'Autoplay enabled' : 'Autoplay disabled');
    });
    mainEl.querySelector('#set-normalize')?.addEventListener('change', (e) => {
      store.updateSettings({ normalizeAudio: e.target.checked });
      player.applyAudioProcessing();
      showToast(e.target.checked ? 'Audio normalization enabled' : 'Audio normalization off');
    });
    mainEl.querySelector('#set-compact')?.addEventListener('change', (e) => {
      store.updateSettings({ compactLibrary: e.target.checked });
    });
    mainEl.querySelector('#set-speed')?.addEventListener('change', (e) => {
      player.setPlaybackRate(Number(e.target.value));
    });
    mainEl.querySelector('#set-eq-enabled')?.addEventListener('change', (e) => {
      store.updateSettings({ eqEnabled: e.target.checked });
      player.applyAudioProcessing();
      showToast(e.target.checked ? 'Equalizer enabled' : 'Equalizer disabled');
    });
    mainEl.querySelector('#set-eq-preset')?.addEventListener('change', (e) => {
      const preset = e.target.value;
      if (EQ_PRESETS[preset]) {
        store.updateSettings({ eqPreset: preset, eqBands: [...EQ_PRESETS[preset]], eqEnabled: true });
        player.applyAudioProcessing();
        renderSettingsView();
      }
    });
    mainEl.querySelectorAll('.mp-eq-band').forEach((slider) => {
      slider.addEventListener('input', (e) => {
        const idx = Number(e.target.dataset.band);
        const nextBands = [...(store.state.settings.eqBands || [0, 0, 0, 0, 0])];
        nextBands[idx] = Number(e.target.value);
        store.updateSettings({ eqPreset: 'custom', eqBands: nextBands, eqEnabled: true });
        player.applyAudioProcessing();
        renderSettingsView();
      });
    });

    mainEl.querySelector('#set-clear-history')?.addEventListener('click', () => {
      store.clearListeningHistory();
      showToast('Listening history cleared');
    });
    mainEl.querySelector('#set-clear-searches')?.addEventListener('click', () => {
      store.clearSearchHistory();
      showToast('Search history cleared');
    });
    mainEl.querySelector('#set-reset-prefs')?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Reset Preferences',
        message: 'Reset equalizer, volume, repeat, shuffle, and search history? Liked songs and custom playlists are kept.',
        confirmText: 'Reset',
        isDanger: true,
      });
      if (!ok) return;
      store.resetPreferences();
      player.applySavedAudioState();
      player.applyAudioProcessing();
      showToast('Preferences reset');
      renderSettingsView();
    });
  }

  async function renderTrashView() {
    mainEl.innerHTML = `<div class="p-6 text-muted text-sm">Loading Music Trash...</div>`;
    const trashed = await store.loadTrashedTracks();
    mainEl.innerHTML = `
      <div class="mp-view-header">
        <div>
          <h1 class="mp-view-title">Music Trash</h1>
          <p class="mp-view-sub">${trashed.length} trashed songs</p>
        </div>
        ${trashed.length > 0 ? `<button id="mp-empty-trash" class="btn btn-danger btn-xs">Empty Trash</button>` : ''}
      </div>
      <div id="mp-trash-list"></div>
    `;
    mainEl.querySelector('#mp-empty-trash')?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Empty Music Trash',
        message: 'Permanently delete all songs in Music Trash?',
        confirmText: 'Empty Trash',
        isDanger: true,
      });
      if (!ok) return;
      const res = await cloudFetch('/api/tracks/trash/empty', { method: 'DELETE' });
      if (res.ok) {
        showToast('Trash emptied');
        renderTrashView();
      }
    });
    const listEl = mainEl.querySelector('#mp-trash-list');
    if (trashed.length === 0) {
      listEl.innerHTML = `<div class="text-sm text-muted">Music Trash is empty.</div>`;
      return;
    }
    listEl.innerHTML = trashed
      .map(
        (t) => `
      <div class="mp-track-row" style="grid-template-columns:1fr auto;">
        <div class="min-w-0">
          <div class="mp-track-title">${esc(t.title)}</div>
          <div class="mp-track-sub">${esc(t.artist || 'Unknown Artist')}</div>
        </div>
        <div class="flex gap-2">
          <button class="btn btn-outline btn-xs trash-restore-btn" data-id="${t.id}">Restore</button>
          <button class="btn btn-danger btn-xs trash-del-btn" data-id="${t.id}">Delete</button>
        </div>
      </div>
    `
      )
      .join('');
    listEl.querySelectorAll('.trash-restore-btn').forEach((b) => {
      b.addEventListener('click', async () => {
        const res = await cloudFetch(`/api/tracks/${b.dataset.id}/restore`, { method: 'POST' });
        if (res.ok) {
          showToast('Song restored');
          await store.loadBootstrap();
          renderTrashView();
        }
      });
    });
    listEl.querySelectorAll('.trash-del-btn').forEach((b) => {
      b.addEventListener('click', async () => {
        const res = await cloudFetch(`/api/tracks/${b.dataset.id}?permanent=true`, { method: 'DELETE' });
        if (res.ok) {
          showToast('Song permanently deleted');
          renderTrashView();
        }
      });
    });
  }

  // Modals: Custom Playlist Editor, Add-to-Playlist, Add-to-Folder
  function openPlaylistEditorModal(existing = null) {
    const modal = document.createElement('div');
    modal.className = 'cloud-modal-overlay';
    let artworkDataUrl = existing?.artwork || '';

    modal.innerHTML = `
      <div class="cloud-modal-backdrop"></div>
      <div class="cloud-modal-card">
        <div class="flex justify-between items-center mb-3">
          <h3 class="text-base font-bold">${existing ? 'Edit Playlist' : 'Create Custom Playlist'}</h3>
          <button class="icon-btn-sm pl-close-btn">&times;</button>
        </div>
        <form id="pl-editor-form">
          <div class="mb-3">
            <label class="text-xs text-muted block mb-1">Playlist Name</label>
            <input id="pl-name-input" type="text" class="form-input text-sm" value="${esc(existing?.name || '')}" placeholder="e.g., Night Drive" required />
          </div>
          <div class="mb-3">
            <label class="text-xs text-muted block mb-1">Description (optional)</label>
            <input id="pl-desc-input" type="text" class="form-input text-sm" value="${esc(existing?.description || '')}" placeholder="Mood, notes..." />
          </div>
          <div class="mb-4">
            <label class="text-xs text-muted block mb-1">Custom Artwork (optional image)</label>
            <input id="pl-art-input" type="file" accept="image/*" class="form-input text-xs" />
          </div>
          <div class="flex justify-end gap-2">
            <button type="button" class="btn btn-outline btn-sm pl-cancel-btn">Cancel</button>
            <button type="submit" class="btn btn-primary btn-sm">${existing ? 'Save Changes' : 'Create Playlist'}</button>
          </div>
        </form>
      </div>
    `;

    const close = () => modal.remove();
    modal.querySelector('.cloud-modal-backdrop').onclick = close;
    modal.querySelector('.pl-close-btn').onclick = close;
    modal.querySelector('.pl-cancel-btn').onclick = close;

    modal.querySelector('#pl-art-input').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const size = 180;
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, size, size);
          artworkDataUrl = canvas.toDataURL('image/jpeg', 0.78);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });

    modal.querySelector('#pl-editor-form').onsubmit = (e) => {
      e.preventDefault();
      const name = modal.querySelector('#pl-name-input').value.trim();
      const description = modal.querySelector('#pl-desc-input').value.trim();
      if (!name) return;
      if (existing) {
        store.updateCustomPlaylist(existing.id, { name, description, artwork: artworkDataUrl });
        showToast(`Updated "${name}"`);
        close();
        renderSidebarPlaylists();
        renderMain();
      } else {
        const created = store.createCustomPlaylist({ name, description, artwork: artworkDataUrl });
        showToast(`Created playlist "${name}"`);
        close();
        if (created) setView('playlist', { playlistId: created.id });
      }
    };

    document.body.appendChild(modal);
  }

  function openPlaylistPickerModal() {
    const pls = store.state.customPlaylists || [];
    return new Promise((resolve) => {
      const modal = document.createElement('div');
      modal.className = 'cloud-modal-overlay';
      modal.innerHTML = `
        <div class="cloud-modal-backdrop"></div>
        <div class="cloud-modal-card">
          <div class="flex justify-between items-center mb-3">
            <h3 class="text-base font-bold">Choose Custom Playlist</h3>
            <button class="icon-btn-sm pick-close">&times;</button>
          </div>
          <div class="flex flex-col gap-2">
            ${pls.map((p) => `<button class="btn btn-outline btn-sm w-full pick-pl-btn" data-id="${esc(p.id)}">🎶 ${esc(p.name)} (${p.trackIds.length})</button>`).join('')}
          </div>
        </div>
      `;
      const done = (val) => {
        modal.remove();
        resolve(val);
      };
      modal.querySelector('.cloud-modal-backdrop').onclick = () => done(null);
      modal.querySelector('.pick-close').onclick = () => done(null);
      modal.querySelectorAll('.pick-pl-btn').forEach((b) => {
        b.onclick = () => done(pls.find((x) => x.id === b.dataset.id) || null);
      });
      document.body.appendChild(modal);
    });
  }

  async function openAddToPlaylistPicker(track) {
    const pls = store.state.customPlaylists || [];
    if (pls.length === 0) {
      openPlaylistEditorModal(null);
      showToast('Create a playlist first');
      return;
    }
    const picked = await openPlaylistPickerModal();
    if (!picked) return;
    const res = store.addTrackToCustomPlaylist(picked.id, track.id);
    if (res.duplicate) {
      showToast(`"${track.title}" is already in "${picked.name}"`, { type: 'error' });
    } else if (res.added) {
      showToast(`Added "${track.title}" to "${picked.name}"`);
      renderMain();
    }
  }

  async function openAddToFolderPicker(track) {
    const folders = (store.state.folders || []).filter((f) => !f.is_daily_mix && !f.is_daily);
    if (folders.length === 0) {
      showToast('No server folders available', { type: 'error' });
      return;
    }
    const picked = await new Promise((resolve) => {
      const modal = document.createElement('div');
      modal.className = 'cloud-modal-overlay';
      modal.innerHTML = `
        <div class="cloud-modal-backdrop"></div>
        <div class="cloud-modal-card">
          <div class="flex justify-between items-center mb-3">
            <h3 class="text-base font-bold">Add to Server Folder</h3>
            <button class="icon-btn-sm pick-close">&times;</button>
          </div>
          <div class="flex flex-col gap-2">
            ${folders.map((f) => `<button class="btn btn-outline btn-sm w-full pick-f-btn" data-id="${f.id}">📁 ${esc(f.name)}</button>`).join('')}
          </div>
        </div>
      `;
      const done = (v) => {
        modal.remove();
        resolve(v);
      };
      modal.querySelector('.cloud-modal-backdrop').onclick = () => done(null);
      modal.querySelector('.pick-close').onclick = () => done(null);
      modal.querySelectorAll('.pick-f-btn').forEach((b) => {
        b.onclick = () => done(folders.find((x) => Number(x.id) === Number(b.dataset.id)) || null);
      });
      document.body.appendChild(modal);
    });
    if (!picked) return;
    const res = await cloudFetch(`/api/folders/${picked.id}/tracks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ track_id: track.id }),
    });
    if (res.ok) {
      showToast(`Added "${track.title}" to "${picked.name}"`);
      await store.loadBootstrap();
    } else {
      showToast('Failed to add song to folder', { type: 'error' });
    }
  }

  // Queue & History Drawer
  function renderQueueDrawer() {
    const body = document.getElementById('mp-queue-body');
    if (!body) return;
    document.getElementById('mp-qtab-queue')?.classList.toggle('active', queueTab === 'queue');
    document.getElementById('mp-qtab-recent')?.classList.toggle('active', queueTab === 'recent');

    if (queueTab === 'recent') {
      const rec = (store.state.recentlyPlayed || []).map((r) => store.getTrack(r.id)).filter(Boolean);
      if (rec.length === 0) {
        body.innerHTML = `<div class="text-xs text-muted p-4">No recently played songs yet.</div>`;
        return;
      }
      body.innerHTML = rec
        .map(
          (t) => `
        <div class="mp-queue-item" data-play-id="${t.id}">
          <div class="flex-1 min-w-0">
            <div class="text-sm font-bold truncate">${esc(t.title)}</div>
            <div class="text-xs text-muted truncate">${esc(t.artist || 'Unknown')}</div>
          </div>
          <button class="mp-icon-btn" title="Play">▶</button>
        </div>
      `
        )
        .join('');
      body.querySelectorAll('[data-play-id]').forEach((el, i) => {
        el.addEventListener('click', () => player.playTrack(rec[i], rec));
      });
      return;
    }

    const { queue, queueIndex, manualQueueIds } = store.state;
    if (!queue || queue.length === 0) {
      body.innerHTML = `<div class="text-xs text-muted p-4">Queue is empty. Play any song or add to queue.</div>`;
      return;
    }

    const manualSet = new Set((manualQueueIds || []).map(Number));
    const currentHtml = [];
    const manualHtml = [];
    const upcomingHtml = [];

    queue.forEach((tid, idx) => {
      const t = store.getTrack(tid) || { id: tid, title: `Track ${tid}`, artist: 'Unknown' };
      const isCur = idx === queueIndex;
      const isManual = !isCur && manualSet.has(Number(tid));
      const row = `
        <div class="mp-queue-item ${isCur ? 'current' : ''}" draggable="true" data-qidx="${idx}" data-tid="${tid}">
          <span class="text-xs text-dim">⋮⋮</span>
          <div class="flex-1 min-w-0 mp-q-play" style="cursor:pointer;">
            <div class="text-xs font-bold truncate">${esc(t.title)}</div>
            <div class="text-xs text-muted truncate">${esc(t.artist || 'Unknown')}</div>
          </div>
          <button class="mp-icon-btn mp-q-remove" data-qidx="${idx}" title="Remove from queue" aria-label="Remove">×</button>
        </div>
      `;
      if (isCur) currentHtml.push(row);
      else if (idx > queueIndex && isManual) manualHtml.push(row);
      else if (idx > queueIndex) upcomingHtml.push(row);
    });

    body.innerHTML = `
      ${currentHtml.length ? `<div class="text-xs font-mono text-muted mb-1">NOW PLAYING</div>${currentHtml.join('')}` : ''}
      ${manualHtml.length ? `<div class="text-xs font-mono text-muted mt-3 mb-1">NEXT IN QUEUE (MANUALLY QUEUED)</div>${manualHtml.join('')}` : ''}
      ${upcomingHtml.length ? `<div class="text-xs font-mono text-muted mt-3 mb-1">NEXT FROM PLAYLIST</div>${upcomingHtml.join('')}` : ''}
    `;

    let dragFrom = null;
    body.querySelectorAll('.mp-queue-item').forEach((item) => {
      item.addEventListener('dragstart', () => {
        dragFrom = Number(item.dataset.qidx);
        item.classList.add('dragging');
      });
      item.addEventListener('dragend', () => item.classList.remove('dragging'));
      item.addEventListener('dragover', (e) => e.preventDefault());
      item.addEventListener('drop', (e) => {
        e.preventDefault();
        const dragTo = Number(item.dataset.qidx);
        if (dragFrom !== null && dragFrom !== dragTo) {
          store.reorderQueue(dragFrom, dragTo);
        }
      });
      item.querySelector('.mp-q-play')?.addEventListener('click', () => {
        player.playTrack(Number(item.dataset.tid));
      });
      item.querySelector('.mp-q-remove')?.addEventListener('click', (e) => {
        e.stopPropagation();
        store.removeFromQueue(Number(item.dataset.qidx));
      });
    });
  }

  document.getElementById('mp-qtab-queue')?.addEventListener('click', () => {
    queueTab = 'queue';
    renderQueueDrawer();
  });
  document.getElementById('mp-qtab-recent')?.addEventListener('click', () => {
    queueTab = 'recent';
    renderQueueDrawer();
  });
  document.getElementById('mp-clear-manual-queue')?.addEventListener('click', () => {
    store.clearManualQueue();
    showToast('Cleared manually queued songs');
  });
  document.getElementById('mp-close-queue-btn')?.addEventListener('click', () => {
    queueDrawerEl?.classList.remove('open');
  });

  // Bottom Player & Fullscreen Now Playing Controls
  const pArt = document.getElementById('mp-player-art');
  const pTitle = document.getElementById('mp-player-title');
  const pArtist = document.getElementById('mp-player-artist');
  const pLike = document.getElementById('mp-player-like');
  const pPlay = document.getElementById('mp-play-btn');
  const pPrev = document.getElementById('mp-prev-btn');
  const pNext = document.getElementById('mp-next-btn');
  const pShuffle = document.getElementById('mp-shuffle-btn');
  const pRepeat = document.getElementById('mp-repeat-btn');
  const pSeek = document.getElementById('mp-seek-slider');
  const pTimeCur = document.getElementById('mp-time-cur');
  const pTimeTotal = document.getElementById('mp-time-total');
  const pVol = document.getElementById('mp-vol-slider');
  const pMute = document.getElementById('mp-mute-btn');
  const pSpeed = document.getElementById('mp-speed-btn');
  const pSleep = document.getElementById('mp-sleep-btn');
  const pQueueBtn = document.getElementById('mp-queue-btn');
  const pExpandBtn = document.getElementById('mp-expand-np-btn');

  pPlay?.addEventListener('click', () => player.togglePlay());
  pPrev?.addEventListener('click', () => player.prev());
  pNext?.addEventListener('click', () => player.next());
  pShuffle?.addEventListener('click', () => player.toggleShuffle());
  pRepeat?.addEventListener('click', () => player.cycleRepeat());
  pMute?.addEventListener('click', () => player.toggleMute());

  pLike?.addEventListener('click', () => {
    if (!store.state.currentTrack) return;
    const liked = store.toggleLike(store.state.currentTrack.id);
    showToast(liked ? 'Added to Liked Songs' : 'Removed from Liked Songs');
  });

  pSeek?.addEventListener('input', (e) => {
    player.seekPercent(Number(e.target.value));
  });
  pVol?.addEventListener('input', (e) => {
    player.setVolume(Number(e.target.value));
  });
  pTimeTotal?.addEventListener('click', () => {
    const next = !store.state.settings?.showRemainingTime;
    store.updateSettings({ showRemainingTime: next });
  });

  const speeds = [0.75, 1.0, 1.25, 1.5, 2.0];
  pSpeed?.addEventListener('click', () => {
    const cur = Number(store.state.playbackRate || 1.0);
    const next = speeds[(speeds.indexOf(cur) + 1) % speeds.length] || 1.0;
    player.setPlaybackRate(next);
  });

  pSleep?.addEventListener('click', () => {
    const modal = document.createElement('div');
    modal.className = 'cloud-modal-overlay';
    modal.innerHTML = `
      <div class="cloud-modal-backdrop"></div>
      <div class="cloud-modal-card">
        <div class="flex justify-between items-center mb-3">
          <h3 class="text-base font-bold">Sleep Timer</h3>
          <button class="icon-btn-sm st-close">&times;</button>
        </div>
        <div class="flex flex-col gap-2">
          ${[5, 15, 30, 45, 60].map((m) => `<button class="btn btn-outline btn-sm st-opt" data-val="${m}">${m} minutes</button>`).join('')}
          <button class="btn btn-outline btn-sm st-opt" data-val="end_of_track">End of current song</button>
          <button class="btn btn-danger btn-sm st-opt" data-val="">Turn off timer</button>
        </div>
      </div>
    `;
    const close = () => modal.remove();
    modal.querySelector('.cloud-modal-backdrop').onclick = close;
    modal.querySelector('.st-close').onclick = close;
    modal.querySelectorAll('.st-opt').forEach((b) => {
      b.onclick = () => {
        player.setSleepTimer(b.dataset.val || null);
        close();
      };
    });
    document.body.appendChild(modal);
  });

  pQueueBtn?.addEventListener('click', () => {
    queueDrawerEl?.classList.toggle('open');
    renderQueueDrawer();
  });

  function openNowPlaying() {
    npOverlayEl?.classList.remove('hidden');
    store.setState({ isNowPlayingOpen: true });
    renderNowPlayingOverlay();
  }
  pArt?.addEventListener('click', openNowPlaying);
  document.getElementById('mp-player-meta')?.addEventListener('click', openNowPlaying);
  pExpandBtn?.addEventListener('click', openNowPlaying);
  document.getElementById('mp-np-close')?.addEventListener('click', () => {
    npOverlayEl?.classList.add('hidden');
    store.setState({ isNowPlayingOpen: false });
  });

  // Fullscreen Now Playing controls
  document.getElementById('np-play-btn')?.addEventListener('click', () => player.togglePlay());
  document.getElementById('np-prev-btn')?.addEventListener('click', () => player.prev());
  document.getElementById('np-next-btn')?.addEventListener('click', () => player.next());
  document.getElementById('np-seek-slider')?.addEventListener('input', (e) => player.seekPercent(Number(e.target.value)));

  let lastRenderedNpTrackId = null;
  function renderNowPlayingOverlay() {
    if (!npOverlayEl || npOverlayEl.classList.contains('hidden')) return;
    const track = store.state.currentTrack;
    const titleEl = document.getElementById('np-title');
    const artistEl = document.getElementById('np-artist');
    const metaEl = document.getElementById('np-meta');
    const artEl = document.getElementById('np-art');
    const lyricsEl = document.getElementById('np-lyrics-body');

    if (!track) {
      if (titleEl) titleEl.textContent = 'No Track Selected';
      if (artistEl) artistEl.textContent = 'Pick a song from your library';
      if (lyricsEl) lyricsEl.innerHTML = `<div class="text-sm text-muted">No song is currently playing.</div>`;
      return;
    }

    const [c1, c2] = getTrackPalette(track.id);
    npOverlayEl.style.background = `radial-gradient(circle at top left, ${c1}55, transparent 55%), radial-gradient(circle at bottom right, ${c2}44, transparent 55%), #0a0a0f`;

    if (lastRenderedNpTrackId !== track.id) {
      lastRenderedNpTrackId = track.id;
      if (titleEl) titleEl.textContent = track.title || 'Unknown Title';
      if (artistEl) artistEl.textContent = track.artist || 'Unknown Artist';
      if (metaEl) {
        const parts = [track.album, track.genre, track.duration ? fmtTime(track.duration) : null].filter(Boolean);
        metaEl.textContent = parts.join(' · ') || 'Personal Cloud Audio';
      }
      if (artEl) setCoverImage(artEl, track, 320);

      if (lyricsEl) {
        const rawLyrics = track.lrc || track.lyrics || '';
        const parsed = parseLrc(rawLyrics);
        if (parsed.lines.length === 0) {
          lyricsEl.innerHTML = `<div class="text-sm text-muted">No lyrics metadata available for this track.</div>`;
        } else {
          lyricsEl.innerHTML = parsed.lines
            .map((l, idx) =>
              l.time !== null
                ? `<div class="mp-lyric-line" data-ltime="${l.time}" data-lidx="${idx}">${esc(l.text)}</div>`
                : `<div class="mp-lyric-line">${esc(l.text)}</div>`
            )
            .join('');
          lyricsEl.querySelectorAll('[data-ltime]').forEach((lineEl) => {
            lineEl.addEventListener('click', () => player.seek(Number(lineEl.dataset.ltime)));
          });
        }
      }
    }

    // Highlight active synced lyric line
    if (lyricsEl) {
      const timed = Array.from(lyricsEl.querySelectorAll('[data-ltime]'));
      if (timed.length > 0) {
        const cur = store.state.currentTime || 0;
        let activeNode = null;
        for (const node of timed) {
          if (Number(node.dataset.ltime) <= cur) activeNode = node;
        }
        timed.forEach((n) => n.classList.toggle('active', n === activeNode));
      }
    }
  }

  // Global Keyboard Shortcuts
  document.addEventListener('keydown', (e) => {
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;

    if (e.code === 'Space') {
      e.preventDefault();
      player.togglePlay();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      player.seek((store.state.currentTime || 0) + 5);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      player.seek((store.state.currentTime || 0) - 5);
    } else if (e.key.toLowerCase() === 'n') {
      player.next();
    } else if (e.key.toLowerCase() === 'p') {
      player.prev();
    } else if (e.key.toLowerCase() === 'm') {
      player.toggleMute();
    } else if (e.key.toLowerCase() === 's') {
      player.toggleShuffle();
    } else if (e.key.toLowerCase() === 'r') {
      player.cycleRepeat();
    } else if (e.key.toLowerCase() === 'l' && store.state.currentTrack) {
      store.toggleLike(store.state.currentTrack.id);
    } else if (e.key === '/') {
      e.preventDefault();
      setView('search');
    }
  });

  // Reactive Store Subscription
  let lastTrackId = null;
  let lastTrackCount = -1;
  let lastPlaying = null;

  store.subscribe((state) => {
    const track = state.currentTrack;
    if (track) {
      if (pTitle) pTitle.textContent = track.title || 'Track';
      if (pArtist) pArtist.textContent = track.artist || 'Unknown Artist';
      if (lastTrackId !== track.id) {
        lastTrackId = track.id;
        if (pArt) setCoverImage(pArt, track, 96);
      }
      if (pLike) {
        const liked = store.isLiked(track.id);
        pLike.textContent = liked ? '♥' : '♡';
        pLike.classList.toggle('liked', liked);
      }
    } else if (pArt && !pArt.src) {
      pArt.src = getDeterministicCover(0, '♫');
    }

    if (pPlay) pPlay.textContent = state.isPlaying ? '⏸' : '▶';
    const npPlay = document.getElementById('np-play-btn');
    if (npPlay) npPlay.textContent = state.isPlaying ? '⏸' : '▶';

    if (pShuffle) pShuffle.classList.toggle('active', Boolean(state.shuffle));
    if (pRepeat) {
      const mode = state.repeatMode || 'off';
      pRepeat.textContent = mode === 'one' ? '🔂' : '🔁';
      pRepeat.classList.toggle('active', mode !== 'off');
    }

    const dur = state.duration || 0;
    const cur = state.currentTime || 0;
    const pct = dur > 0 ? (cur / dur) * 100 : 0;
    if (pSeek && !pSeek.matches(':active')) pSeek.value = pct;
    const npSeek = document.getElementById('np-seek-slider');
    if (npSeek && !npSeek.matches(':active')) npSeek.value = pct;

    if (pTimeCur) pTimeCur.textContent = fmtTime(cur);
    const npTimeCur = document.getElementById('np-time-cur');
    if (npTimeCur) npTimeCur.textContent = fmtTime(cur);

    const showRem = Boolean(state.settings?.showRemainingTime);
    const rightTime = showRem && dur > 0 ? `-${fmtTime(Math.max(0, dur - cur))}` : fmtTime(dur);
    if (pTimeTotal) pTimeTotal.textContent = rightTime;
    const npTimeTotal = document.getElementById('np-time-total');
    if (npTimeTotal) npTimeTotal.textContent = rightTime;

    if (pVol && !pVol.matches(':active')) pVol.value = state.isMuted ? 0 : (state.volume ?? 1);
    if (pMute) pMute.textContent = state.isMuted || state.volume === 0 ? '🔇' : '🔊';
    if (pSpeed) pSpeed.textContent = `${state.playbackRate || 1}x`;
    if (pSleep) pSleep.classList.toggle('active', Boolean(state.sleepTimerMode));

    if (queueDrawerEl?.classList.contains('open')) {
      renderQueueDrawer();
    }
    if (state.isNowPlayingOpen) {
      renderNowPlayingOverlay();
    }

    // Re-render main list when tracks arrive or active playing track changes
    const curCount = (state.allTracks || []).length;
    if (curCount !== lastTrackCount || lastPlaying !== state.isPlaying) {
      lastTrackCount = curCount;
      lastPlaying = state.isPlaying;
      renderSidebarPlaylists();
      if (currentView !== 'search' && currentView !== 'settings') {
        renderMain();
      }
    }
  });

  renderSidebarPlaylists();
  renderMain();
}
