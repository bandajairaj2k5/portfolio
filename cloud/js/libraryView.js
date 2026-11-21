/**
 * libraryView.js - Music Library View for Portfolio Cloud Subsystem
 * Folders Grid, Folder Detail, and All Songs Virtual List.
 */

import { store } from './store.js';
import { player } from './audioPlayer.js';
import { VirtualList } from './virtualList.js';
import { showToast } from './toast.js';
import { cloudFetch, getMediaUrl, isOwner } from './api.js';

export function renderLibraryView(container) {
  const owner = isOwner();

  container.innerHTML = `
    <div class="library-container">
      <!-- Library Subnav Tabs -->
      <div class="library-subnav flex gap-2 mb-4 border-b border-subtle pb-2">
        <button id="subnav-folders-btn" class="btn btn-outline btn-sm active">Folders</button>
        <button id="subnav-songs-btn" class="btn btn-outline btn-sm">All Songs</button>
      </div>

      <!-- 1. Folders Pane -->
      <div id="folders-pane" class="library-pane">
        <div class="flex justify-between items-center mb-3">
          <span id="folders-count-label" class="text-xs text-muted font-mono">Loading folders...</span>
          ${owner ? '<button id="create-folder-btn" class="btn btn-primary btn-xs">+ New Folder</button>' : ''}
        </div>
        <div id="folders-grid-content" class="folders-grid"></div>
      </div>

      <!-- 2. Folder Detail Pane -->
      <div id="folder-detail-pane" class="library-pane hidden">
        <div class="folder-header mb-4">
          <div class="flex justify-between items-center mb-2">
            <button id="folder-back-btn" class="btn btn-outline btn-xs">← Back to Folders</button>
            <div id="folder-actions" class="flex gap-2"></div>
          </div>
          <h2 id="folder-title" class="text-lg font-bold">Folder</h2>
          <p id="folder-subtitle" class="text-xs text-muted">0 songs</p>
        </div>
        <div id="folder-tracks-list" class="tracks-list"></div>
      </div>

      <!-- 3. All Songs Pane -->
      <div id="songs-pane" class="library-pane hidden">
        <div class="flex justify-between items-center mb-3">
          <span id="songs-count-label" class="text-xs text-muted font-mono">0 Songs</span>
        </div>
        <div id="all-songs-viewport" class="tracks-list"></div>
      </div>
    </div>
  `;

  setupSubnav(container);
  renderFolders(container);

  // Subscribe to store updates
  store.subscribe((state) => {
    updateCounts(container, state);
  });
}

function setupSubnav(container) {
  const foldersBtn = container.querySelector('#subnav-folders-btn');
  const songsBtn = container.querySelector('#subnav-songs-btn');
  const foldersPane = container.querySelector('#folders-pane');
  const folderDetailPane = container.querySelector('#folder-detail-pane');
  const songsPane = container.querySelector('#songs-pane');

  foldersBtn?.addEventListener('click', () => {
    foldersBtn.classList.add('active');
    songsBtn.classList.remove('active');
    foldersPane.classList.remove('hidden');
    folderDetailPane.classList.add('hidden');
    songsPane.classList.add('hidden');
  });

  songsBtn?.addEventListener('click', () => {
    songsBtn.classList.add('active');
    foldersBtn.classList.remove('active');
    songsPane.classList.remove('hidden');
    foldersPane.classList.add('hidden');
    folderDetailPane.classList.add('hidden');
    renderAllSongs(container);
  });

  container.querySelector('#folder-back-btn')?.addEventListener('click', () => {
    folderDetailPane.classList.add('hidden');
    foldersPane.classList.remove('hidden');
  });

  container.querySelector('#create-folder-btn')?.addEventListener('click', async () => {
    const name = prompt('Folder name:');
    if (!name || !name.trim()) return;
    try {
      const res = await cloudFetch('/api/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() })
      });
      if (res.ok) {
        showToast(`Created folder "${name.trim()}"`);
        store.loadBootstrap();
        renderFolders(container);
      }
    } catch {
      showToast('Failed to create folder', { type: 'error' });
    }
  });
}

function updateCounts(container, state) {
  const fLabel = container.querySelector('#folders-count-label');
  if (fLabel) {
    const total = (state.folders?.length || 0) + (state.dailyMix ? 1 : 0);
    fLabel.textContent = `${total} Folder${total === 1 ? '' : 's'}`;
  }
  const sLabel = container.querySelector('#songs-count-label');
  if (sLabel) {
    sLabel.textContent = `${state.allTracks?.length || 0} Songs`;
  }
}

async function renderFolders(container) {
  const grid = container.querySelector('#folders-grid-content');
  if (!grid) return;

  const { folders, dailyMix } = store.state;
  let items = [];

  if (dailyMix) {
    items.push({
      id: dailyMix.id || 'daily',
      name: dailyMix.name || 'Daily Mix',
      track_count: dailyMix.track_count || (dailyMix.tracks ? dailyMix.tracks.length : 0),
      is_daily: true,
      tracks: dailyMix.tracks || [],
    });
  }

  if (folders && folders.length > 0) {
    items = items.concat(folders);
  }

  if (items.length === 0) {
    grid.innerHTML = '<div class="p-8 text-center text-muted col-span-full">No folders yet</div>';
    return;
  }

  grid.innerHTML = items
    .map(
      (folder) => `
      <div class="folder-card p-4 rounded bg-surface border border-subtle cursor-pointer hover:border-primary transition-all" data-id="${folder.id}">
        <div class="text-2xl mb-2">${folder.is_daily ? '✨' : '📁'}</div>
        <div class="font-bold text-sm truncate">${folder.name}</div>
        <div class="text-xs text-muted">${folder.track_count || 0} songs</div>
      </div>
    `
    )
    .join('');

  grid.querySelectorAll('.folder-card').forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.dataset.id;
      const folder = items.find((f) => String(f.id) === String(id));
      if (folder) openFolder(container, folder);
    });
  });
}

async function openFolder(container, folder) {
  const foldersPane = container.querySelector('#folders-pane');
  const detailPane = container.querySelector('#folder-detail-pane');
  const titleEl = container.querySelector('#folder-title');
  const subEl = container.querySelector('#folder-subtitle');
  const listEl = container.querySelector('#folder-tracks-list');
  const actionsEl = container.querySelector('#folder-actions');

  foldersPane.classList.add('hidden');
  detailPane.classList.remove('hidden');

  titleEl.textContent = folder.name;
  subEl.textContent = `${folder.track_count || 0} songs`;

  // Actions: Play All / Delete Folder
  actionsEl.innerHTML = `
    <button id="folder-play-all-btn" class="btn btn-primary btn-xs">Play All</button>
    ${!folder.is_daily && isOwner() ? `<button id="folder-delete-btn" class="btn btn-danger btn-xs">Delete Folder</button>` : ''}
  `;

  let tracks = folder.tracks || [];
  if (tracks.length === 0 && !folder.is_daily) {
    try {
      const res = await cloudFetch(`/api/folders/${folder.id}`);
      if (res.ok) {
        const data = await res.json();
        tracks = data.tracks || [];
      }
    } catch {}
  }

  actionsEl.querySelector('#folder-play-all-btn')?.addEventListener('click', () => {
    if (tracks.length > 0) {
      player.playTrack(tracks[0], tracks);
    }
  });

  actionsEl.querySelector('#folder-delete-btn')?.addEventListener('click', async () => {
    if (!confirm(`Delete folder "${folder.name}"?`)) return;
    try {
      const res = await cloudFetch(`/api/folders/${folder.id}`, { method: 'DELETE' });
      if (res.ok) {
        showToast(`Deleted folder "${folder.name}"`);
        detailPane.classList.add('hidden');
        foldersPane.classList.remove('hidden');
        store.loadBootstrap();
        renderFolders(container);
      }
    } catch {
      showToast('Failed to delete folder', { type: 'error' });
    }
  });

  renderTrackRows(listEl, tracks);
}

function renderAllSongs(container) {
  const listEl = container.querySelector('#all-songs-viewport');
  if (!listEl) return;
  const tracks = store.state.allTracks || [];
  renderTrackRows(listEl, tracks);
}

async function renderTrackRows(container, tracks) {
  if (!tracks || tracks.length === 0) {
    container.innerHTML = '<div class="p-8 text-center text-muted">No songs in this view</div>';
    return;
  }

  container.innerHTML = tracks
    .map(
      (track, i) => `
      <div class="track-row flex items-center justify-between p-2 rounded hover:bg-surface cursor-pointer border-b border-subtle" data-id="${track.id}" data-index="${i}">
        <div class="flex items-center gap-3 truncate">
          <div class="text-xs text-muted font-mono w-6 text-center">${i + 1}</div>
          <div class="truncate">
            <div class="font-bold text-sm truncate">${track.title}</div>
            <div class="text-xs text-muted truncate">${track.artist || 'Unknown Artist'}</div>
          </div>
        </div>
        <div class="text-xs text-muted font-mono ml-2">${track.duration ? formatTime(track.duration) : ''}</div>
      </div>
    `
    )
    .join('');

  container.querySelectorAll('.track-row').forEach((row) => {
    row.addEventListener('click', () => {
      const id = Number(row.dataset.id);
      player.playTrack(id, tracks);
    });
  });
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}
