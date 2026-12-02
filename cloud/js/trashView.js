/**
 * trashView.js - Trash Management View for Personal Cloud
 * Supports Restore (single & bulk) and Delete Forever (single, bulk & Empty Trash).
 */

import { showToast } from './toast.js';
import { confirmDialog } from './modal.js';
import { cloudFetch, getMediaUrl } from './api.js';

let trashedItems = [];
let selectedTrashIds = new Set();

export async function renderTrashView(container) {
  selectedTrashIds.clear();

  container.innerHTML = `
    <div class="trash-view-container">
      <!-- 30-Day Auto-Purge Notice Banner -->
      <div class="trash-notice-banner p-3 mb-4 flex items-center justify-between" style="background: rgba(255, 71, 87, 0.1); border: 1px solid rgba(255, 71, 87, 0.3); border-radius: 8px;">
        <div class="flex items-center gap-2">
          <span style="font-size: 18px;">🗑️</span>
          <span class="text-xs text-muted">Items in Trash are permanently deleted automatically after 30 days.</span>
        </div>
        <button id="empty-trash-btn" class="btn btn-danger btn-xs">Empty Trash</button>
      </div>

      <!-- Header with bulk restore & delete-forever actions -->
      <div class="trash-header flex items-center justify-between mb-4">
        <div>
          <h1 class="text-xl font-bold">Trash</h1>
          <p id="trash-meta-count" class="text-xs text-muted">Loading trashed items...</p>
        </div>
        <div id="trash-bulk-actions" class="flex items-center gap-2 hidden">
          <button id="trash-bulk-restore-btn" class="btn btn-primary btn-sm">Restore Selected</button>
          <button id="trash-bulk-delete-btn" class="btn btn-danger btn-sm">Delete Forever</button>
        </div>
      </div>

      <!-- Trashed Items Grid -->
      <div id="trash-grid" class="photos-grid">
        <div class="p-8 text-center text-muted">Loading trash...</div>
      </div>
    </div>
  `;

  setupTrashEvents(container);
  await loadTrash(container);
}

function setupTrashEvents(container) {
  // Empty trash
  container.querySelector('#empty-trash-btn')?.addEventListener('click', async () => {
    if (trashedItems.length === 0) {
      showToast('Trash is already empty');
      return;
    }
    const ok = await confirmDialog({
      title: 'Empty Trash',
      message: 'Permanently delete all items in Trash? This cannot be undone.',
      confirmText: 'Delete Forever',
      isDanger: true,
    });
    if (!ok) return;

    try {
      const res = await cloudFetch('/api/media/trash', { method: 'DELETE' });
      if (res.ok) {
        showToast('Trash emptied permanently');
        await loadTrash(container);
      } else {
        showToast('Failed to empty trash', { type: 'error' });
      }
    } catch {
      showToast('Network error', { type: 'error' });
    }
  });

  // Bulk restore
  container.querySelector('#trash-bulk-restore-btn')?.addEventListener('click', async () => {
    if (selectedTrashIds.size === 0) return;
    const ids = Array.from(selectedTrashIds);

    try {
      const res = await cloudFetch('/api/media/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_ids: ids }),
      });
      if (res.ok) {
        showToast(`Restored ${ids.length} item${ids.length === 1 ? '' : 's'}`);
        window.dispatchEvent(new CustomEvent('media-uploaded'));
        await loadTrash(container);
      } else {
        showToast('Failed to restore items', { type: 'error' });
      }
    } catch {
      showToast('Network error', { type: 'error' });
    }
  });

  // Bulk permanent delete
  container.querySelector('#trash-bulk-delete-btn')?.addEventListener('click', async () => {
    if (selectedTrashIds.size === 0) return;
    const ids = Array.from(selectedTrashIds);
    const ok = await confirmDialog({
      title: 'Delete Forever',
      message: `Permanently delete ${ids.length} selected item(s)? This cannot be undone.`,
      confirmText: 'Delete Forever',
      isDanger: true,
    });
    if (!ok) return;

    try {
      const res = await cloudFetch('/api/media/trash', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_ids: ids }),
      });
      if (res.ok) {
        showToast(`Permanently deleted ${ids.length} items`);
        await loadTrash(container);
      } else {
        showToast('Failed to delete items', { type: 'error' });
      }
    } catch {
      showToast('Network error', { type: 'error' });
    }
  });
}

async function loadTrash(container) {
  const gridEl = container.querySelector('#trash-grid');
  const metaEl = container.querySelector('#trash-meta-count');

  try {
    const res = await cloudFetch('/api/media/trash');
    if (!res.ok) throw new Error('Failed to load trash');
    const data = await res.json();
    trashedItems = data.items || [];
    selectedTrashIds.clear();

    if (metaEl) {
      metaEl.textContent = `${trashedItems.length} item${trashedItems.length === 1 ? '' : 's'} in trash`;
    }

    if (trashedItems.length === 0) {
      gridEl.innerHTML = `
        <div class="empty-state p-12 text-center col-span-full">
          <div style="font-size: 40px; margin-bottom: 12px;">🗑️</div>
          <h3 class="text-base font-bold mb-1">Trash is empty</h3>
          <p class="text-xs text-muted">Deleted photos and videos will appear here for 30 days before being permanently removed.</p>
        </div>
      `;
      updateTrashSelection(container);
      return;
    }

    let html = '';
    for (const item of trashedItems) {
      const isSelected = selectedTrashIds.has(item.id);
      const isVideo = item.media_type === 'video';
      const thumbUrl = await getMediaUrl(`/api/media/thumb/${item.id}?size=320`);

      html += `
        <div class="photo-card trash-card ${isSelected ? 'selected' : ''}" data-id="${item.id}">
          <div class="photo-card-aspect">
            <img class="photo-card-img" src="${thumbUrl}" alt="${item.original_name || item.filename}" loading="lazy" />
            ${isVideo ? '<div class="video-indicator">▶ VIDEO</div>' : ''}
            <div class="photo-select-checkbox ${isSelected ? 'checked' : ''}" aria-label="Select item">
              ${isSelected ? '✓' : ''}
            </div>
            <div class="trash-actions-overlay flex gap-1" style="position:absolute;bottom:6px;right:6px;z-index:6;">
              <button class="btn btn-primary btn-xs restore-single-btn" data-id="${item.id}">Restore</button>
              <button class="btn btn-danger btn-xs purge-single-btn" data-id="${item.id}">Delete Forever</button>
            </div>
          </div>
        </div>
      `;
    }

    gridEl.innerHTML = html;
    bindTrashCardEvents(container);
    updateTrashSelection(container);
  } catch (err) {
    if (gridEl) {
      gridEl.innerHTML = `<div class="p-8 text-center text-danger col-span-full">Failed to load trash: ${err.message}</div>`;
    }
  }
}

function bindTrashCardEvents(container) {
  container.querySelectorAll('.restore-single-btn').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = parseInt(btn.dataset.id, 10);
      try {
        const res = await cloudFetch('/api/media/restore', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ item_ids: [id] }),
        });
        if (res.ok) {
          showToast('Item restored to library');
          window.dispatchEvent(new CustomEvent('media-uploaded'));
          await loadTrash(container);
        } else {
          showToast('Failed to restore item', { type: 'error' });
        }
      } catch {
        showToast('Network error', { type: 'error' });
      }
    });
  });

  container.querySelectorAll('.purge-single-btn').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = parseInt(btn.dataset.id, 10);
      const ok = await confirmDialog({
        title: 'Delete Forever',
        message: 'Permanently delete this item? This cannot be undone.',
        confirmText: 'Delete Forever',
        isDanger: true,
      });
      if (!ok) return;

      try {
        const res = await cloudFetch('/api/media/trash', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ item_ids: [id] }),
        });
        if (res.ok) {
          showToast('Item deleted forever');
          await loadTrash(container);
        } else {
          showToast('Failed to delete item', { type: 'error' });
        }
      } catch {
        showToast('Network error', { type: 'error' });
      }
    });
  });

  container.querySelectorAll('.photo-card').forEach((card) => {
    card.addEventListener('click', () => {
      const id = parseInt(card.dataset.id, 10);
      if (selectedTrashIds.has(id)) {
        selectedTrashIds.delete(id);
      } else {
        selectedTrashIds.add(id);
      }
      card.classList.toggle('selected', selectedTrashIds.has(id));
      const cb = card.querySelector('.photo-select-checkbox');
      if (cb) {
        cb.classList.toggle('checked', selectedTrashIds.has(id));
        cb.textContent = selectedTrashIds.has(id) ? '✓' : '';
      }
      updateTrashSelection(container);
    });
  });
}

function updateTrashSelection(container) {
  const bulkBar = container.querySelector('#trash-bulk-actions');
  if (!bulkBar) return;
  if (selectedTrashIds.size > 0) {
    bulkBar.classList.remove('hidden');
    const restoreBtn = container.querySelector('#trash-bulk-restore-btn');
    if (restoreBtn) restoreBtn.textContent = `Restore (${selectedTrashIds.size})`;
  } else {
    bulkBar.classList.add('hidden');
  }
}
