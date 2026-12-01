/**
 * Song Options Menu & Folder Picker
 * Mobile bottom sheet / Desktop popover menu
 * Includes Play Next, Add to Queue, Clear Queue, Change Thumbnail, Revert Thumbnail, and Folder actions.
 */

import { store } from '../store.js';
import { player } from '../audioPlayer.js';
import { confirmDialog } from './modal.js';
import { showToast } from './toast.js';
import { setCoverImage } from './defaultCover.js';

let activeMenuEl = null;

export function openSongMenu(track, currentFolderId = null, anchorEl = null) {
  closeSongMenu();

  const isOwner = store.state.isOwner;
  const menu = document.createElement('div');
  menu.className = 'song-menu-sheet';

  // Backdrop
  const backdrop = document.createElement('div');
  backdrop.className = 'menu-backdrop';
  backdrop.addEventListener('click', closeSongMenu);

  const container = document.createElement('div');
  container.className = 'song-menu-content';

  // Header
  const header = document.createElement('div');
  header.className = 'song-menu-header';

  const thumbImg = document.createElement('img');
  thumbImg.className = 'song-menu-thumb';
  setCoverImage(thumbImg, track, 96);

  const metaDiv = document.createElement('div');
  metaDiv.className = 'song-menu-meta truncate';

  const titleEl = document.createElement('div');
  titleEl.className = 'song-menu-title truncate';
  titleEl.textContent = track.title || 'Unknown Title';

  const artistEl = document.createElement('div');
  artistEl.className = 'song-menu-artist truncate';
  artistEl.textContent = track.artist || 'Unknown Artist';

  metaDiv.appendChild(titleEl);
  metaDiv.appendChild(artistEl);
  header.appendChild(thumbImg);
  header.appendChild(metaDiv);
  container.appendChild(header);

  // Actions List
  const actionsList = document.createElement('div');
  actionsList.className = 'song-menu-actions';

  // 1. Play Next
  addActionItem(actionsList, 'Play Next', () => {
    closeSongMenu();
    store.playNext(track.id);
    showToast(`Queued "${track.title}" to play next`);
  });

  // 2. Add to Queue
  addActionItem(actionsList, 'Add to Queue', () => {
    closeSongMenu();
    const undo = store.addToQueue(track.id);
    const count = store.state.queue.length;
    showToast(`Added to queue (${count})`, {
      actionText: 'Undo',
      onAction: () => {
        if (undo) undo();
        showToast('Removed from queue');
      }
    });
  });

  // 3. Clear Queue
  addActionItem(actionsList, 'Clear Queue', () => {
    closeSongMenu();
    store.clearQueue();
    showToast('Queue cleared');
  });

  // 4. Change Thumbnail (Owner only)
  if (isOwner) {
    addActionItem(actionsList, 'Change Thumbnail', () => {
      closeSongMenu();
      promptThumbnailUpload(track);
    });

    if (track.is_custom_thumb || track.original_thumbnail_path) {
      addActionItem(actionsList, 'Use YouTube Thumbnail', async () => {
        closeSongMenu();
        try {
          const res = await fetch(`/api/tracks/${track.id}/revert-thumbnail`, { method: 'POST' });
          if (res.ok) {
            const data = await res.json();
            track.is_custom_thumb = 0;
            track.thumbnail_path = data.thumbnail_path;
            showToast('Reverted to YouTube thumbnail');
            store.loadBootstrap();
          } else {
            const err = await res.json().catch(() => ({}));
            showToast(err.error || 'Failed to revert thumbnail', { type: 'error' });
          }
        } catch {
          showToast('Network error reverting thumbnail', { type: 'error' });
        }
      });
    }
  }

  // 5. Add / Copy to Folder
  addActionItem(actionsList, 'Add to Folder...', async () => {
    closeSongMenu();
    const targetFolder = await pickFolder('Add Song to Folder');
    if (!targetFolder) return;

    // Optimistic UI: notify user immediately
    showToast(`Added to "${targetFolder.name}"`);

    try {
      const res = await fetch(`/api/folders/${targetFolder.id}/tracks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ track_id: track.id })
      });
      if (res.ok) {
        store.loadBootstrap();
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Failed to add song to folder', { type: 'error' });
        store.loadBootstrap();
      }
    } catch {
      showToast('Network error adding to folder', { type: 'error' });
      store.loadBootstrap();
    }
  });

  // 6. Move to Folder (only if currently inside a folder and owner)
  if (currentFolderId && isOwner) {
    addActionItem(actionsList, 'Move to another Folder...', async () => {
      closeSongMenu();
      const targetFolder = await pickFolder('Move Song to Folder');
      if (!targetFolder || targetFolder.id === currentFolderId) return;

      // Optimistic UI
      showToast(`Moved to "${targetFolder.name}"`);
      window.dispatchEvent(new CustomEvent('folder-updated', { detail: { folderId: currentFolderId } }));

      try {
        const res = await fetch(`/api/folders/${targetFolder.id}/move`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ source_folder_id: currentFolderId, track_ids: [track.id] })
        });
        if (res.ok) {
          store.loadBootstrap();
          window.dispatchEvent(new CustomEvent('folder-updated', { detail: { folderId: currentFolderId } }));
        } else {
          showToast('Failed to move song', { type: 'error' });
          store.loadBootstrap();
          window.dispatchEvent(new CustomEvent('folder-updated', { detail: { folderId: currentFolderId } }));
        }
      } catch {
        showToast('Network error moving song', { type: 'error' });
        store.loadBootstrap();
        window.dispatchEvent(new CustomEvent('folder-updated', { detail: { folderId: currentFolderId } }));
      }
    });

    // Remove from this folder
    addActionItem(actionsList, 'Remove from this Folder', async () => {
      closeSongMenu();

      // Optimistic UI: notify and update UI immediately
      showToast('Removed from folder');
      window.dispatchEvent(new CustomEvent('folder-updated', { detail: { folderId: currentFolderId, removedTrackId: track.id } }));

      try {
        const res = await fetch(`/api/folders/${currentFolderId}/tracks/${track.id}`, { method: 'DELETE' });
        if (res.ok) {
          store.loadBootstrap();
          window.dispatchEvent(new CustomEvent('folder-updated', { detail: { folderId: currentFolderId } }));
        } else {
          showToast('Failed to remove from folder', { type: 'error' });
          store.loadBootstrap();
          window.dispatchEvent(new CustomEvent('folder-updated', { detail: { folderId: currentFolderId } }));
        }
      } catch {
        showToast('Failed to remove from folder', { type: 'error' });
        store.loadBootstrap();
        window.dispatchEvent(new CustomEvent('folder-updated', { detail: { folderId: currentFolderId } }));
      }
    });
  }

  // 7. Download to Device
  addActionItem(actionsList, 'Download Song', () => {
    closeSongMenu();
    const link = document.createElement('a');
    link.href = `/api/download/${track.id}`;
    link.setAttribute('download', '');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Download started');
  });

  // 8. Delete from Phone (Owner only)
  if (isOwner) {
    addActionItem(actionsList, 'Delete from Phone', async () => {
      closeSongMenu();
      const confirmed = await confirmDialog({
        title: 'Delete Song Permanently',
        message: `Are you sure you want to delete "${track.title}"? This permanently removes the audio file from the phone storage.`,
        confirmText: 'Delete Song',
        isDanger: true
      });

      if (!confirmed) return;

      const undo = store.optimisticRemoveTrack(
        track.id,
        async () => {
          try {
            const res = await fetch(`/api/tracks/${track.id}`, { method: 'DELETE' });
            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              showToast(err.error || 'Failed to delete song', { type: 'error' });
              undo();
            } else {
              store.loadBootstrap();
            }
          } catch {
            showToast('Network error deleting song', { type: 'error' });
            undo();
          }
        },
        () => showToast(`Restored "${track.title}"`)
      );

      showToast(`Deleted "${track.title}"`, {
        actionText: 'Undo',
        onAction: undo
      });
    }, true);
  }

  container.appendChild(actionsList);
  menu.appendChild(backdrop);
  menu.appendChild(container);
  document.body.appendChild(menu);
  activeMenuEl = menu;

  requestAnimationFrame(() => menu.classList.add('visible'));
  window.dispatchEvent(new CustomEvent('overlay-opened', { detail: { id: 'song-menu' } }));
}

export function closeSongMenu() {
  if (activeMenuEl) {
    activeMenuEl.classList.remove('visible');
    const el = activeMenuEl;
    setTimeout(() => el.remove(), 200);
    activeMenuEl = null;
    window.dispatchEvent(new CustomEvent('overlay-closed', { detail: { id: 'song-menu' } }));
  }
}

window.addEventListener('close-song-menu-request', closeSongMenu);

function addActionItem(listEl, label, onClick, isDanger = false) {
  const item = document.createElement('button');
  item.className = `song-menu-item ${isDanger ? 'text-danger' : ''}`;
  item.textContent = label;
  item.addEventListener('click', onClick);
  listEl.appendChild(item);
}

function promptThumbnailUpload(track) {
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'image/jpeg,image/png,image/webp';
  fileInput.style.display = 'none';

  fileInput.onchange = async () => {
    const file = fileInput.files[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      showToast('Image file too large (max 8MB)', { type: 'error' });
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    showToast('Uploading thumbnail...');

    try {
      const res = await fetch(`/api/tracks/${track.id}/thumbnail`, {
        method: 'POST',
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        track.is_custom_thumb = 1;
        track.thumb_96 = data.thumb_96;
        track.thumb_320 = data.thumb_320;
        showToast('Thumbnail updated successfully');
        store.loadBootstrap();
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Failed to update thumbnail', { type: 'error' });
      }
    } catch {
      showToast('Network error uploading thumbnail', { type: 'error' });
    }
  };

  document.body.appendChild(fileInput);
  fileInput.click();
  setTimeout(() => fileInput.remove(), 60000);
}

// Folder Picker Modal
export function pickFolder(dialogTitle = 'Choose Folder') {
  return new Promise((resolve) => {
    const folders = store.state.folders.filter((f) => !f.is_daily_mix);

    const modal = document.createElement('div');
    modal.className = 'modal-backdrop visible';

    const content = document.createElement('div');
    content.className = 'modal-card';
    content.innerHTML = `
      <div class="modal-header">
        <h3 class="modal-title">${dialogTitle}</h3>
        <button class="modal-close-btn">&times;</button>
      </div>
      <div class="modal-body max-h-60 overflow-y-auto">
        <div class="folders-picker-list"></div>
      </div>
    `;

    const list = content.querySelector('.folders-picker-list');
    if (folders.length === 0) {
      list.innerHTML = '<p class="text-muted text-xs py-3">No user folders exist yet.</p>';
    } else {
      folders.forEach((f) => {
        const item = document.createElement('button');
        item.className = 'folder-picker-item';
        item.textContent = f.name;
        item.onclick = () => {
          cleanup();
          resolve(f);
        };
        list.appendChild(item);
      });
    }

    const closeBtn = content.querySelector('.modal-close-btn');
    const cleanup = () => {
      modal.remove();
      window.dispatchEvent(new CustomEvent('overlay-closed', { detail: { id: 'folder-picker' } }));
    };

    closeBtn.onclick = () => {
      cleanup();
      resolve(null);
    };

    modal.onclick = (e) => {
      if (e.target === modal) {
        cleanup();
        resolve(null);
      }
    };

    modal.appendChild(content);
    document.body.appendChild(modal);
    window.dispatchEvent(new CustomEvent('overlay-opened', { detail: { id: 'folder-picker' } }));
  });
}
