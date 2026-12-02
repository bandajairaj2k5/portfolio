/**
 * libraryView.js - Music Library View for Portfolio Cloud Subsystem
 * Full feature parity with phone app:
 * - Folders Grid (+ New folder, Rename folder, Delete folder)
 * - Folder Detail View (Play All, Shuffle, Add Songs, Back -> Folders -> Hub)
 * - Add Song Sheet with 2 paths: Upload Audio File (/api/tracks/upload) & Paste YouTube Link (/api/download)
 * - Song List with Select Mode (Select All, Rename, Copy/Move to Folder, Delete to Trash)
 * - Music Trash tab (Restore, Delete Forever)
 */

import { store } from './store.js';
import { player } from './audioPlayer.js';
import { showToast } from './toast.js';
import { confirmDialog, promptFolderName } from './modal.js';
import { cloudFetch, isOwner } from './api.js';

export function renderLibraryView(container) {
  const owner = isOwner();

  container.innerHTML = `
    <div class="library-container">
      <!-- Library Subnav Tabs -->
      <div class="library-subnav flex flex-wrap items-center justify-between gap-2 mb-4 border-b border-subtle pb-2">
        <div class="flex flex-wrap gap-2">
          <button id="subnav-folders-btn" class="btn btn-outline btn-sm active">Folders</button>
          <button id="subnav-songs-btn" class="btn btn-outline btn-sm">All Songs</button>
          ${owner ? '<button id="subnav-trash-btn" class="btn btn-outline btn-sm">Trash</button>' : ''}
        </div>
        ${owner ? '<button id="music-add-song-btn" class="btn btn-primary btn-xs">+ Add Song</button>' : ''}
      </div>

      <!-- 1. Folders Pane -->
      <div id="folders-pane" class="library-pane active">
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
            <div id="folder-actions" class="flex flex-wrap gap-2"></div>
          </div>
          <h2 id="folder-title" class="text-lg font-bold">Folder</h2>
          <p id="folder-subtitle" class="text-xs text-muted">0 songs</p>
        </div>
        <div class="flex justify-between items-center mb-2">
          <span class="text-xs text-muted">Tracks</span>
          <button id="folder-select-mode-btn" class="btn btn-outline btn-xs">Select</button>
        </div>
        <div id="folder-tracks-list" class="tracks-list"></div>
      </div>

      <!-- 3. All Songs Pane -->
      <div id="songs-pane" class="library-pane hidden">
        <div class="flex justify-between items-center mb-3">
          <span id="songs-count-label" class="text-xs text-muted font-mono">0 Songs</span>
          <button id="toggle-select-mode-btn" class="btn btn-outline btn-xs">Select</button>
        </div>
        <div id="all-songs-viewport" class="tracks-list"></div>
      </div>

      <!-- 4. Music Trash Pane -->
      <div id="music-trash-pane" class="library-pane hidden">
        <div class="flex justify-between items-center mb-3">
          <div>
            <h2 class="text-base font-bold">Music Trash</h2>
            <p id="music-trash-count-label" class="text-xs text-muted">0 trashed songs</p>
          </div>
          <div class="flex gap-2">
            <button id="music-empty-trash-btn" class="btn btn-danger btn-xs">Empty Trash</button>
          </div>
        </div>
        <div id="music-trash-list" class="tracks-list"></div>
      </div>

      <!-- Multi-Select Bulk Action Bar -->
      <div id="bulk-bar" class="selection-floating-bar hidden" style="bottom: 84px;">
        <div class="selection-left">
          <button id="bulk-cancel-btn" class="icon-btn-sm" aria-label="Done selecting">&times;</button>
          <span id="bulk-count" class="font-bold text-sm">0 selected</span>
        </div>
        <div class="selection-actions flex flex-wrap gap-2">
          <button id="bulk-select-all-btn" class="btn btn-outline btn-xs">Select All</button>
          ${owner ? '<button id="bulk-rename-btn" class="btn btn-outline btn-xs">Rename</button>' : ''}
          ${owner ? '<button id="bulk-move-btn" class="btn btn-outline btn-xs">Move to Folder</button>' : ''}
          <button id="bulk-copy-btn" class="btn btn-outline btn-xs">Copy</button>
          ${owner ? '<button id="bulk-delete-btn" class="btn btn-danger btn-xs">Trash</button>' : ''}
        </div>
      </div>
    </div>
  `;

  let activeView = 'folders'; // 'folders' | 'folder-detail' | 'songs' | 'trash'
  let currentFolder = null;
  let currentFolderTracks = [];
  let isSelecting = false;
  const selectedIds = new Set();

  const foldersPane = container.querySelector('#folders-pane');
  const folderDetailPane = container.querySelector('#folder-detail-pane');
  const songsPane = container.querySelector('#songs-pane');
  const trashPane = container.querySelector('#music-trash-pane');

  const subnavFoldersBtn = container.querySelector('#subnav-folders-btn');
  const subnavSongsBtn = container.querySelector('#subnav-songs-btn');
  const subnavTrashBtn = container.querySelector('#subnav-trash-btn');

  function clearSelection() {
    isSelecting = false;
    selectedIds.clear();
    updateBulkBar();
    updateSelectionCheckboxes();
  }

  function updateBulkBar() {
    const bar = container.querySelector('#bulk-bar');
    const countEl = container.querySelector('#bulk-count');
    const renameBtn = container.querySelector('#bulk-rename-btn');
    if (!bar || !countEl) return;

    if (isSelecting || selectedIds.size > 0) {
      bar.classList.remove('hidden');
      countEl.textContent = `${selectedIds.size} selected`;
      if (renameBtn) {
        renameBtn.disabled = selectedIds.size !== 1;
      }
    } else {
      bar.classList.add('hidden');
    }
  }

  function updateSelectionCheckboxes() {
    const selectBtnSongs = container.querySelector('#toggle-select-mode-btn');
    const selectBtnFolder = container.querySelector('#folder-select-mode-btn');
    if (selectBtnSongs) selectBtnSongs.textContent = isSelecting && activeView === 'songs' ? 'Cancel' : 'Select';
    if (selectBtnFolder) selectBtnFolder.textContent = isSelecting && activeView === 'folder-detail' ? 'Cancel' : 'Select';

    container.querySelectorAll('.track-row').forEach((row) => {
      const id = Number(row.dataset.id);
      const checked = selectedIds.has(id);
      row.classList.toggle('selected', checked);
      const cb = row.querySelector('.track-select-checkbox');
      if (cb) {
        cb.classList.toggle('hidden', !isSelecting);
        cb.checked = checked;
      }
    });
  }

  function showPane(view, pushHistory = true) {
    activeView = view;
    clearSelection();
    [foldersPane, folderDetailPane, songsPane, trashPane].forEach((pane) => {
      pane.classList.add('hidden');
      pane.classList.remove('active');
    });

    subnavFoldersBtn?.classList.remove('active');
    subnavSongsBtn?.classList.remove('active');
    subnavTrashBtn?.classList.remove('active');

    if (view === 'folders') {
      currentFolder = null;
      foldersPane.classList.remove('hidden');
      foldersPane.classList.add('active');
      subnavFoldersBtn?.classList.add('active');
      renderFolders();
    } else if (view === 'folder-detail') {
      folderDetailPane.classList.remove('hidden');
      folderDetailPane.classList.add('active');
      subnavFoldersBtn?.classList.add('active');
      if (pushHistory && typeof window !== 'undefined' && window.history?.pushState) {
        window.history.pushState({ view: 'folder-detail', folderId: currentFolder?.id }, '');
      }
    } else if (view === 'songs') {
      currentFolder = null;
      songsPane.classList.remove('hidden');
      songsPane.classList.add('active');
      subnavSongsBtn?.classList.add('active');
      renderAllSongs();
    } else if (view === 'trash') {
      currentFolder = null;
      trashPane.classList.remove('hidden');
      trashPane.classList.add('active');
      subnavTrashBtn?.classList.add('active');
      loadAndRenderTrash();
    }
  }

  // Browser back button support: folder-detail -> folders -> hub
  if (typeof window !== 'undefined') {
    window.addEventListener('popstate', () => {
      if (activeView === 'folder-detail') {
        showPane('folders', false);
      }
    });
  }

  subnavFoldersBtn?.addEventListener('click', () => showPane('folders', false));
  subnavSongsBtn?.addEventListener('click', () => showPane('songs', false));
  subnavTrashBtn?.addEventListener('click', () => showPane('trash', false));

  container.querySelector('#folder-back-btn')?.addEventListener('click', () => {
    showPane('folders', false);
  });

  // Create Folder
  container.querySelector('#create-folder-btn')?.addEventListener('click', async () => {
    const name = await promptFolderName({ title: 'Create New Folder' });
    if (!name || !name.trim()) return;
    try {
      const res = await cloudFetch('/api/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      if (res.ok) {
        showToast(`Created folder "${name.trim()}"`);
        await store.loadBootstrap();
        renderFolders();
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Failed to create folder', { type: 'error' });
      }
    } catch {
      showToast('Network error creating folder', { type: 'error' });
    }
  });

  // Top + Add Song button (outside folder)
  container.querySelector('#music-add-song-btn')?.addEventListener('click', () => {
    openAddSongModal(null);
  });

  // Select mode toggle buttons
  container.querySelector('#toggle-select-mode-btn')?.addEventListener('click', () => {
    if (isSelecting) clearSelection();
    else {
      isSelecting = true;
      updateBulkBar();
      updateSelectionCheckboxes();
    }
  });

  container.querySelector('#folder-select-mode-btn')?.addEventListener('click', () => {
    if (isSelecting) clearSelection();
    else {
      isSelecting = true;
      updateBulkBar();
      updateSelectionCheckboxes();
    }
  });

  container.querySelector('#bulk-cancel-btn')?.addEventListener('click', clearSelection);

  container.querySelector('#bulk-select-all-btn')?.addEventListener('click', () => {
    const activeTracks = activeView === 'folder-detail' ? currentFolderTracks : (store.state.allTracks || []);
    activeTracks.forEach((t) => selectedIds.add(Number(t.id)));
    isSelecting = true;
    updateBulkBar();
    updateSelectionCheckboxes();
  });

  // Bulk Rename (single selected song)
  container.querySelector('#bulk-rename-btn')?.addEventListener('click', async () => {
    if (selectedIds.size !== 1) return;
    const tid = Array.from(selectedIds)[0];
    const currentList = activeView === 'folder-detail' ? currentFolderTracks : (store.state.allTracks || []);
    const track = currentList.find((t) => Number(t.id) === tid) || store.getTrack(tid);
    const newTitle = await promptFolderName({
      title: 'Rename Song',
      initialValue: track ? track.title : '',
    });
    if (!newTitle || !newTitle.trim()) return;

    try {
      const res = await cloudFetch(`/api/tracks/${tid}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: newTitle.trim() }),
      });
      if (res.ok) {
        showToast(`Renamed to "${newTitle.trim()}"`);
        clearSelection();
        await store.loadBootstrap();
        if (activeView === 'folder-detail' && currentFolder) {
          await openFolder(currentFolder, false);
        } else {
          renderAllSongs();
        }
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Failed to rename song', { type: 'error' });
      }
    } catch {
      showToast('Network error renaming song', { type: 'error' });
    }
  });

  // Bulk Copy to Folder
  container.querySelector('#bulk-copy-btn')?.addEventListener('click', async () => {
    if (selectedIds.size === 0) return;
    const dest = await pickFolderModal('Copy Selected Songs To');
    if (!dest) return;
    try {
      const res = await cloudFetch(`/api/folders/${dest.id}/copy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ track_ids: Array.from(selectedIds) }),
      });
      if (res.ok) {
        showToast(`Copied to "${dest.name}"`);
        clearSelection();
        await store.loadBootstrap();
      } else {
        showToast('Copy failed', { type: 'error' });
      }
    } catch {
      showToast('Network error copying songs', { type: 'error' });
    }
  });

  // Bulk Move to Folder
  container.querySelector('#bulk-move-btn')?.addEventListener('click', async () => {
    if (selectedIds.size === 0) return;
    const dest = await pickFolderModal('Move Selected Songs To');
    if (!dest) return;
    const trackIds = Array.from(selectedIds);
    try {
      let res;
      if (activeView === 'folder-detail' && currentFolder && !currentFolder.is_daily_mix) {
        res = await cloudFetch(`/api/folders/${dest.id}/move`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ source_folder_id: currentFolder.id, track_ids: trackIds }),
        });
      } else {
        res = await cloudFetch(`/api/folders/${dest.id}/tracks`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ track_ids: trackIds }),
        });
      }
      if (res.ok) {
        showToast(`Moved ${trackIds.length} song(s) to "${dest.name}"`);
        clearSelection();
        await store.loadBootstrap();
        if (activeView === 'folder-detail' && currentFolder) {
          await openFolder(currentFolder, false);
        }
      } else {
        showToast('Move failed', { type: 'error' });
      }
    } catch {
      showToast('Network error moving songs', { type: 'error' });
    }
  });

  // Bulk Delete (Move to Trash, NOT permanent)
  container.querySelector('#bulk-delete-btn')?.addEventListener('click', async () => {
    if (selectedIds.size === 0) return;
    const trackIds = Array.from(selectedIds);
    const ok = await confirmDialog({
      title: 'Move Songs to Trash',
      message: `Move ${trackIds.length} selected song(s) to Music Trash? You can restore them later.`,
      confirmText: 'Move to Trash',
      isDanger: true,
    });
    if (!ok) return;

    try {
      const res = await cloudFetch('/api/tracks/trash', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ track_ids: trackIds }),
      });
      if (res.ok) {
        showToast(`Moved ${trackIds.length} song(s) to Trash`);
        clearSelection();
        await store.loadBootstrap();
        if (activeView === 'folder-detail' && currentFolder) {
          await openFolder(currentFolder, false);
        } else {
          renderAllSongs();
        }
      } else {
        showToast('Failed to trash songs', { type: 'error' });
      }
    } catch {
      showToast('Network error trashing songs', { type: 'error' });
    }
  });

  // Empty Music Trash
  container.querySelector('#music-empty-trash-btn')?.addEventListener('click', async () => {
    const trashed = store.state.trashedTracks || [];
    if (trashed.length === 0) {
      showToast('Music Trash is already empty');
      return;
    }
    const ok = await confirmDialog({
      title: 'Empty Music Trash',
      message: `Permanently delete ${trashed.length} trashed song(s) from phone storage?`,
      confirmText: 'Delete Forever',
      isDanger: true,
    });
    if (!ok) return;
    try {
      const res = await cloudFetch('/api/tracks/trash', { method: 'DELETE' });
      if (res.ok) {
        showToast('Music Trash emptied permanently');
        await loadAndRenderTrash();
        await store.loadBootstrap();
      } else {
        showToast('Failed to empty Music Trash', { type: 'error' });
      }
    } catch {
      showToast('Network error emptying Trash', { type: 'error' });
    }
  });

  function updateCounts(state) {
    const fLabel = container.querySelector('#folders-count-label');
    if (fLabel) {
      const total = (state.folders?.length || 0);
      fLabel.textContent = `${total} Folder${total === 1 ? '' : 's'}`;
    }
    const sLabel = container.querySelector('#songs-count-label');
    if (sLabel) {
      const len = state.allTracks?.length || 0;
      sLabel.textContent = `${len} Song${len === 1 ? '' : 's'}`;
    }
  }

  function renderFolders() {
    const grid = container.querySelector('#folders-grid-content');
    if (!grid) return;

    const { folders, dailyMix } = store.state;
    let items = [];

    if (folders && folders.length > 0) {
      items = [...folders];
    } else if (dailyMix) {
      items = [
        {
          id: dailyMix.id || 'daily',
          name: dailyMix.name || 'Daily Mix',
          track_count: dailyMix.track_count || (dailyMix.tracks ? dailyMix.tracks.length : 0),
          is_daily_mix: 1,
          tracks: dailyMix.tracks || [],
        },
      ];
    }

    if (items.length === 0) {
      grid.innerHTML = '<div class="p-8 text-center text-muted col-span-full">No folders yet</div>';
      return;
    }

    grid.innerHTML = items
      .map(
        (folder) => `
        <div class="folder-card p-4 rounded bg-surface border border-subtle cursor-pointer hover:border-primary transition-all" data-id="${folder.id}">
          <div class="text-2xl mb-2">${folder.is_daily_mix || folder.is_daily ? '✨' : '📁'}</div>
          <div class="font-bold text-sm truncate">${escapeHtml(folder.name)}</div>
          <div class="text-xs text-muted">${folder.track_count || 0} songs</div>
        </div>
      `
      )
      .join('');

    grid.querySelectorAll('.folder-card').forEach((card) => {
      card.addEventListener('click', () => {
        const id = card.dataset.id;
        const folder = items.find((f) => String(f.id) === String(id));
        if (folder) openFolder(folder, true);
      });
    });
  }

  async function openFolder(folder, pushHistory = true) {
    currentFolder = folder;
    showPane('folder-detail', pushHistory);

    const titleEl = container.querySelector('#folder-title');
    const subEl = container.querySelector('#folder-subtitle');
    const listEl = container.querySelector('#folder-tracks-list');
    const actionsEl = container.querySelector('#folder-actions');

    titleEl.textContent = folder.name;
    subEl.textContent = `${folder.track_count || 0} songs`;

    const isDaily = Boolean(folder.is_daily_mix || folder.is_daily);
    actionsEl.innerHTML = `
      <button id="folder-play-all-btn" class="btn btn-primary btn-xs">Play All</button>
      <button id="folder-shuffle-btn" class="btn btn-outline btn-xs">Shuffle</button>
      ${owner && !isDaily ? `<button id="folder-add-song-btn" class="btn btn-outline btn-xs">+ Add Song</button>` : ''}
      ${owner && !isDaily ? `<button id="folder-rename-btn" class="btn btn-outline btn-xs">Rename</button>` : ''}
      ${owner && !isDaily ? `<button id="folder-delete-btn" class="btn btn-danger btn-xs">Delete Folder</button>` : ''}
    `;

    currentFolderTracks = folder.tracks || [];
    store.registerTracks(currentFolderTracks);

    actionsEl.querySelector('#folder-play-all-btn')?.addEventListener('click', () => {
      if (currentFolderTracks.length > 0) {
        player.playTrack(currentFolderTracks[0], currentFolderTracks);
      }
    });

    actionsEl.querySelector('#folder-shuffle-btn')?.addEventListener('click', () => {
      if (currentFolderTracks.length > 0) {
        const shuffled = [...currentFolderTracks].sort(() => Math.random() - 0.5);
        player.playTrack(shuffled[0], shuffled);
      }
    });

    actionsEl.querySelector('#folder-add-song-btn')?.addEventListener('click', () => {
      openAddSongModal(folder.id);
    });

    actionsEl.querySelector('#folder-rename-btn')?.addEventListener('click', async () => {
      const newName = await promptFolderName({
        title: 'Rename Folder',
        initialValue: titleEl.textContent,
      });
      if (!newName || !newName.trim() || newName.trim() === titleEl.textContent) return;
      try {
        const res = await cloudFetch(`/api/folders/${folder.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: newName.trim() }),
        });
        if (res.ok) {
          titleEl.textContent = newName.trim();
          currentFolder.name = newName.trim();
          showToast(`Renamed folder to "${newName.trim()}"`);
          await store.loadBootstrap();
        } else {
          const err = await res.json().catch(() => ({}));
          showToast(err.error || 'Failed to rename folder', { type: 'error' });
        }
      } catch {
        showToast('Network error renaming folder', { type: 'error' });
      }
    });

    actionsEl.querySelector('#folder-delete-btn')?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Delete Folder',
        message: `Delete folder "${titleEl.textContent}"? Songs in your library will not be deleted.`,
        confirmText: 'Delete Folder',
        isDanger: true,
      });
      if (!ok) return;
      try {
        const res = await cloudFetch(`/api/folders/${folder.id}`, { method: 'DELETE' });
        if (res.ok) {
          showToast(`Deleted folder "${titleEl.textContent}"`);
          await store.loadBootstrap();
          showPane('folders', false);
        }
      } catch {
        showToast('Failed to delete folder', { type: 'error' });
      }
    });

    try {
      const res = await cloudFetch(`/api/folders/${folder.id}`);
      if (res.ok) {
        const data = await res.json();
        currentFolderTracks = data.tracks || [];
        store.registerTracks(currentFolderTracks);
        titleEl.textContent = data.name || folder.name;
        subEl.textContent = `${currentFolderTracks.length} songs`;
      }
    } catch {}

    renderTrackRows(listEl, currentFolderTracks);
  }

  function renderAllSongs() {
    const listEl = container.querySelector('#all-songs-viewport');
    if (!listEl) return;
    const tracks = store.state.allTracks || [];
    renderTrackRows(listEl, tracks);
  }

  function renderTrackRows(listEl, tracks) {
    if (!tracks || tracks.length === 0) {
      listEl.innerHTML = '<div class="p-8 text-center text-muted">No songs in this view</div>';
      return;
    }

    listEl.innerHTML = tracks
      .map(
        (track, i) => `
        <div class="track-row flex items-center justify-between p-2 rounded hover:bg-surface cursor-pointer border-b border-subtle" data-id="${track.id}" data-index="${i}">
          <div class="flex items-center gap-3 truncate">
            <input type="checkbox" class="track-select-checkbox ${isSelecting ? '' : 'hidden'}" ${selectedIds.has(Number(track.id)) ? 'checked' : ''} aria-label="Select track" />
            <div class="text-xs text-muted font-mono w-6 text-center">${i + 1}</div>
            <div class="truncate">
              <div class="font-bold text-sm truncate">${escapeHtml(track.title || 'Unknown Title')}</div>
              <div class="text-xs text-muted truncate">${escapeHtml(track.artist || 'Unknown Artist')}</div>
            </div>
          </div>
          <div class="flex items-center gap-2 ml-2">
            <span class="text-xs text-muted font-mono">${track.duration ? formatTime(track.duration) : ''}</span>
            ${owner ? `<button class="btn btn-outline btn-xs row-select-trigger" data-id="${track.id}" aria-label="Select track" title="Select">✓</button>` : ''}
          </div>
        </div>
      `
      )
      .join('');

    listEl.querySelectorAll('.track-row').forEach((row) => {
      const tid = Number(row.dataset.id);
      const cb = row.querySelector('.track-select-checkbox');

      cb?.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleSelect(tid);
      });

      row.querySelector('.row-select-trigger')?.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleSelect(tid);
      });

      row.addEventListener('click', () => {
        if (isSelecting) {
          toggleSelect(tid);
        } else {
          player.playTrack(tid, tracks);
        }
      });
    });

    updateSelectionCheckboxes();
  }

  function toggleSelect(tid) {
    isSelecting = true;
    if (selectedIds.has(tid)) selectedIds.delete(tid);
    else selectedIds.add(tid);
    updateBulkBar();
    updateSelectionCheckboxes();
  }

  async function loadAndRenderTrash() {
    const listEl = container.querySelector('#music-trash-list');
    const lbl = container.querySelector('#music-trash-count-label');
    if (!listEl) return;

    listEl.innerHTML = '<div class="p-6 text-center text-muted">Loading trash...</div>';
    const trashed = await store.loadTrashedTracks();
    if (lbl) lbl.textContent = `${trashed.length} trashed song${trashed.length === 1 ? '' : 's'}`;

    if (trashed.length === 0) {
      listEl.innerHTML = '<div class="p-8 text-center text-muted">Music Trash is empty</div>';
      return;
    }

    listEl.innerHTML = trashed
      .map(
        (t) => `
        <div class="track-row flex items-center justify-between p-2 rounded border-b border-subtle" data-id="${t.id}">
          <div class="truncate">
            <div class="font-bold text-sm truncate">${escapeHtml(t.title || 'Unknown Title')}</div>
            <div class="text-xs text-muted truncate">${escapeHtml(t.artist || 'Unknown Artist')}</div>
          </div>
          <div class="flex gap-2">
            <button class="btn btn-primary btn-xs track-restore-btn" data-id="${t.id}">Restore</button>
            <button class="btn btn-danger btn-xs track-purge-btn" data-id="${t.id}">Delete Forever</button>
          </div>
        </div>
      `
      )
      .join('');

    listEl.querySelectorAll('.track-restore-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.id);
        const res = await cloudFetch('/api/tracks/restore', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ track_ids: [id] }),
        });
        if (res.ok) {
          showToast('Song restored to library');
          await store.loadBootstrap();
          await loadAndRenderTrash();
        } else {
          showToast('Failed to restore song', { type: 'error' });
        }
      });
    });

    listEl.querySelectorAll('.track-purge-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.id);
        const ok = await confirmDialog({
          title: 'Delete Song Forever',
          message: 'Permanently delete this song file from phone storage?',
          confirmText: 'Delete Forever',
          isDanger: true,
        });
        if (!ok) return;
        const res = await cloudFetch('/api/tracks/trash', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ track_ids: [id] }),
        });
        if (res.ok) {
          showToast('Song deleted forever');
          await store.loadBootstrap();
          await loadAndRenderTrash();
        } else {
          showToast('Failed to delete song permanently', { type: 'error' });
        }
      });
    });
  }

  function pickFolderModal(titleText) {
    return new Promise((resolve) => {
      const folders = (store.state.folders || []).filter((f) => !f.is_daily_mix && !f.is_daily);
      const modal = document.createElement('div');
      modal.className = 'cloud-modal-overlay';
      modal.innerHTML = `
        <div class="cloud-modal-backdrop"></div>
        <div class="cloud-modal-card">
          <div class="flex justify-between items-center mb-3">
            <h3 class="text-base font-bold">${escapeHtml(titleText)}</h3>
            <button class="icon-btn-sm picker-close-btn">&times;</button>
          </div>
          <div class="picker-list max-h-60 overflow-y-auto flex flex-col gap-2">
            ${
              folders.length === 0
                ? '<p class="text-xs text-muted py-2">No folders exist yet. Create a folder first.</p>'
                : folders
                    .map(
                      (f) => `<button class="btn btn-outline btn-sm text-left picker-folder-btn" data-id="${f.id}">📁 ${escapeHtml(f.name)} (${f.track_count || 0})</button>`
                    )
                    .join('')
            }
          </div>
        </div>
      `;
      const cleanup = (val) => {
        modal.remove();
        resolve(val);
      };
      modal.querySelector('.cloud-modal-backdrop').onclick = () => cleanup(null);
      modal.querySelector('.picker-close-btn').onclick = () => cleanup(null);
      modal.querySelectorAll('.picker-folder-btn').forEach((btn) => {
        btn.onclick = () => {
          const fid = Number(btn.dataset.id);
          cleanup(folders.find((f) => Number(f.id) === fid) || null);
        };
      });
      document.body.appendChild(modal);
    });
  }

  // Subscribe to reactive store updates (fixes empty folders/songs on async bootstrap!)
  store.subscribe((state) => {
    updateCounts(state);
    if (activeView === 'folders') {
      renderFolders();
    } else if (activeView === 'songs') {
      renderAllSongs();
    }
  });

  renderFolders();
}

export function openAddSongModal(defaultFolderId = null, onSuccess = null) {
    const folders = (store.state.folders || []).filter((f) => !f.is_daily_mix && !f.is_daily);
    const folderOptions = [`<option value="">(None — All Songs only)</option>`]
      .concat(
        folders.map(
          (f) => `<option value="${f.id}" ${String(f.id) === String(defaultFolderId) ? 'selected' : ''}>${escapeHtml(f.name)}</option>`
        )
      )
      .join('');

    const modal = document.createElement('div');
    modal.id = 'add-song-modal';
    modal.className = 'cloud-modal-overlay';
    modal.innerHTML = `
      <div class="cloud-modal-backdrop"></div>
      <div class="cloud-modal-card">
        <div class="flex justify-between items-center mb-3">
          <h3 class="text-base font-bold">Add Song</h3>
          <button class="icon-btn-sm add-song-close-btn" aria-label="Close Add Song">&times;</button>
        </div>
        <div class="flex gap-2 mb-4 border-b border-subtle pb-2">
          <button id="add-tab-upload-btn" type="button" class="btn btn-primary btn-xs">Upload Audio File</button>
          <button id="add-tab-yt-btn" type="button" class="btn btn-outline btn-xs">Paste YouTube Link</button>
        </div>

        <div id="add-song-dup-warning" class="hidden mb-3" style="padding:8px 10px;border-radius:6px;background:rgba(255,159,10,0.12);border:1px solid rgba(255,159,10,0.45);color:#ffd180;font-size:12px;"></div>

        <!-- Path 1: Upload File -->
        <form id="add-upload-form">
          <div class="mb-3">
            <label class="text-xs text-muted block mb-1">Audio File (.mp3, .m4a, .opus, .ogg, .flac, .wav, .aac)</label>
            <input id="add-song-file-input" type="file" accept=".mp3,.m4a,.opus,.ogg,.flac,.wav,.aac,.webm,audio/*" class="form-input text-xs" required />
          </div>
          <div class="mb-3">
            <label class="text-xs text-muted block mb-1">Title (optional)</label>
            <input id="add-song-title-input" type="text" class="form-input text-sm" placeholder="Song title..." />
          </div>
          <div class="mb-3">
            <label class="text-xs text-muted block mb-1">Artist (optional)</label>
            <input id="add-song-artist-input" type="text" class="form-input text-sm" placeholder="Artist name..." />
          </div>
          <div class="mb-4">
            <label class="text-xs text-muted block mb-1">Folder</label>
            <select id="add-upload-folder-select" class="form-input text-sm">${folderOptions}</select>
          </div>
          <button id="add-upload-submit-btn" type="submit" class="btn btn-primary btn-sm w-full">Upload Song</button>
        </form>

        <!-- Path 2: YouTube Link -->
        <form id="add-yt-form" class="hidden">
          <div class="mb-3">
            <label class="text-xs text-muted block mb-1">YouTube URL (youtube.com / youtu.be / music.youtube.com)</label>
            <input id="add-yt-url-input" type="url" class="form-input text-sm" placeholder="https://www.youtube.com/watch?v=..." required />
          </div>
          <div class="mb-4">
            <label class="text-xs text-muted block mb-1">Folder</label>
            <select id="add-yt-folder-select" class="form-input text-sm">${folderOptions}</select>
          </div>
          <button id="add-yt-submit-btn" type="submit" class="btn btn-primary btn-sm w-full">Queue YouTube Download</button>
        </form>
      </div>
    `;

    const tabUpload = modal.querySelector('#add-tab-upload-btn');
    const tabYt = modal.querySelector('#add-tab-yt-btn');
    const formUpload = modal.querySelector('#add-upload-form');
    const formYt = modal.querySelector('#add-yt-form');
    const dupWarnEl = modal.querySelector('#add-song-dup-warning');

    function checkDuplicate() {
      const file = modal.querySelector('#add-song-file-input')?.files?.[0];
      const titleVal = (modal.querySelector('#add-song-title-input')?.value || '').trim().toLowerCase();
      const baseFile = file ? file.name.replace(/\.[^/.]+$/, '').trim().toLowerCase() : '';
      const needle = titleVal || baseFile;
      if (!needle) {
        dupWarnEl.classList.add('hidden');
        return;
      }
      const match = (store.state.allTracks || []).find((t) => {
        const tTitle = String(t.title || '').trim().toLowerCase();
        return tTitle === needle || (baseFile && tTitle.includes(baseFile));
      });
      if (match) {
        dupWarnEl.textContent = `Possible duplicate: "${match.title}" is already in your library. You can still upload if intended.`;
        dupWarnEl.classList.remove('hidden');
      } else {
        dupWarnEl.classList.add('hidden');
      }
    }

    modal.querySelector('#add-song-file-input')?.addEventListener('change', checkDuplicate);
    modal.querySelector('#add-song-title-input')?.addEventListener('input', checkDuplicate);

    tabUpload.onclick = () => {
      tabUpload.className = 'btn btn-primary btn-xs';
      tabYt.className = 'btn btn-outline btn-xs';
      formUpload.classList.remove('hidden');
      formYt.classList.add('hidden');
    };

    tabYt.onclick = () => {
      tabYt.className = 'btn btn-primary btn-xs';
      tabUpload.className = 'btn btn-outline btn-xs';
      formYt.classList.remove('hidden');
      formUpload.classList.add('hidden');
    };

    const closeModal = () => modal.remove();
    modal.querySelector('.cloud-modal-backdrop').onclick = closeModal;
    modal.querySelector('.add-song-close-btn').onclick = closeModal;

    formUpload.onsubmit = async (e) => {
      e.preventDefault();
      const fileEl = modal.querySelector('#add-song-file-input');
      const file = fileEl.files[0];
      if (!file) return;
      const submitBtn = modal.querySelector('#add-upload-submit-btn');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Uploading...';

      const fd = new FormData();
      fd.append('file', file);
      const t = modal.querySelector('#add-song-title-input').value.trim();
      const a = modal.querySelector('#add-song-artist-input').value.trim();
      const fid = modal.querySelector('#add-upload-folder-select').value;
      if (t) fd.append('title', t);
      if (a) fd.append('artist', a);
      if (fid) fd.append('folder_id', fid);

      try {
        const res = await cloudFetch('/api/tracks/upload', { method: 'POST', body: fd });
        if (res.ok) {
          showToast(`Uploaded "${file.name}"`);
          closeModal();
          await store.loadBootstrap();
          if (typeof onSuccess === 'function') onSuccess();
        } else {
          const err = await res.json().catch(() => ({}));
          showToast(err.error || 'Upload failed', { type: 'error' });
          submitBtn.disabled = false;
          submitBtn.textContent = 'Upload Song';
        }
      } catch {
        showToast('Network error uploading song', { type: 'error' });
        submitBtn.disabled = false;
        submitBtn.textContent = 'Upload Song';
      }
    };

    formYt.onsubmit = async (e) => {
      e.preventDefault();
      const urlVal = modal.querySelector('#add-yt-url-input').value.trim();
      const fid = modal.querySelector('#add-yt-folder-select').value;
      if (!urlVal) return;
      const submitBtn = modal.querySelector('#add-yt-submit-btn');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Queueing...';

      try {
        const payload = { url: urlVal };
        if (fid) payload.folder_id = Number(fid);
        const res = await cloudFetch('/api/download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          showToast('YouTube download queued cleanly');
          closeModal();
          if (typeof onSuccess === 'function') onSuccess();
        } else {
          const err = await res.json().catch(() => ({}));
          showToast(err.error || 'Failed to queue YouTube link', { type: 'error' });
          submitBtn.disabled = false;
          submitBtn.textContent = 'Queue YouTube Download';
        }
      } catch {
        showToast('Network error queueing YouTube download', { type: 'error' });
        submitBtn.disabled = false;
        submitBtn.textContent = 'Queue YouTube Download';
      }
    };

    document.body.appendChild(modal);
  }

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}
