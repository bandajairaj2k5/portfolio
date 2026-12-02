/**
 * photosView.js - Personal Cloud Photos & Videos Timeline Grid
 * Includes:
 * - All | Photos | Videos filter tabs (/api/media/items?type=all|photo|video)
 * - Immediate refresh on upload (media-uploaded) and trash
 * - Explicit Select button + multi-select floating bar (Select All, Add to Album, Download, Trash, Done)
 */

import { mediaViewer } from './mediaViewer.js';
import { showToast } from './toast.js';
import { confirmDialog } from './modal.js';
import { cloudFetch, getMediaUrl } from './api.js';

let allItems = [];
let nextCursor = null;
let hasMore = true;
let isLoading = false;
let currentFilter = 'all'; // 'all' | 'photo' | 'video'
let selectedIds = new Set();
let isSelecting = false;
let lastSelectedIndex = -1;
let longPressTimer = null;
let uploadHandler = null;
let trashHandler = null;

export async function renderPhotosView(container) {
  allItems = [];
  nextCursor = null;
  hasMore = true;
  isLoading = false;
  currentFilter = 'all';
  selectedIds.clear();
  isSelecting = false;
  lastSelectedIndex = -1;

  container.innerHTML = `
    <div class="photos-view-container">
      <!-- Top Action Toolbar -->
      <div class="photos-header flex items-center justify-between flex-wrap gap-2 mb-3">
        <div>
          <div class="flex items-center gap-2">
            <h1 class="text-xl font-bold">Photos &amp; Videos</h1>
            <span id="photos-backup-badge" class="hidden text-xs px-2 py-0.5 rounded" style="font-size: 11px;"></span>
          </div>
          <p id="photos-count-meta" class="text-xs text-muted">Loading your media...</p>
        </div>
        <div class="photos-actions flex items-center gap-2">
          <button id="photos-select-mode-btn" class="btn btn-outline btn-sm">Select</button>
          <button id="photos-refresh-btn" class="btn btn-outline btn-sm">Refresh</button>
        </div>
      </div>

      <!-- Media Type Filter Tabs -->
      <div class="media-filter-tabs flex items-center gap-2 mb-4">
        <button id="filter-all-btn" class="btn btn-primary btn-xs media-filter-btn active" data-filter="all">All</button>
        <button id="filter-photos-btn" class="btn btn-outline btn-xs media-filter-btn" data-filter="photo">Photos</button>
        <button id="filter-videos-btn" class="btn btn-outline btn-xs media-filter-btn" data-filter="video">Videos</button>
      </div>

      <!-- Multi-select Floating Bar -->
      <div id="photos-selection-bar" class="selection-floating-bar hidden">
        <div class="selection-left">
          <button id="photos-cancel-select" class="icon-btn-sm" aria-label="Cancel selection">&times;</button>
          <span id="photos-selected-count" class="font-bold text-sm">0 selected</span>
        </div>
        <div class="selection-actions">
          <button id="photos-select-all-btn" class="btn btn-outline btn-xs">Select All</button>
          <button id="photos-bulk-album-btn" class="btn btn-outline btn-xs">Add to Album</button>
          <button id="photos-bulk-download-btn" class="btn btn-primary btn-xs">Download</button>
          <button id="photos-bulk-trash-btn" class="btn btn-danger btn-xs">Trash</button>
        </div>
      </div>

      <!-- Photos Timeline Feed -->
      <div id="photos-feed" class="photos-feed">
        <div class="p-8 text-center text-muted">Loading timeline...</div>
      </div>

      <!-- Infinite scroll sentinel -->
      <div id="photos-sentinel" class="h-10"></div>
    </div>
  `;

  setupPhotosEvents(container);
  await loadPhotos(container, true);
  setupInfiniteScroll(container);
  checkBackupStatus(container);
}

function setupPhotosEvents(container) {
  container.querySelector('#photos-refresh-btn')?.addEventListener('click', () => {
    loadPhotos(container, true);
  });

  // Explicit Select mode toggle
  container.querySelector('#photos-select-mode-btn')?.addEventListener('click', () => {
    if (isSelecting) {
      clearSelection(container);
    } else {
      isSelecting = true;
      updateSelectionBar(container);
      renderSelectionState(container);
    }
  });

  // Media Type Filter Tabs (All / Photos / Videos)
  container.querySelectorAll('.media-filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextFilter = btn.dataset.filter || 'all';
      if (nextFilter === currentFilter) return;
      currentFilter = nextFilter;
      container.querySelectorAll('.media-filter-btn').forEach((b) => {
        const isActive = b.dataset.filter === currentFilter;
        b.classList.toggle('active', isActive);
        b.className = `btn ${isActive ? 'btn-primary' : 'btn-outline'} btn-xs media-filter-btn${isActive ? ' active' : ''}`;
      });
      clearSelection(container);
      loadPhotos(container, true);
    });
  });

  // Cancel selection
  container.querySelector('#photos-cancel-select')?.addEventListener('click', () => {
    clearSelection(container);
  });

  // Select all
  container.querySelector('#photos-select-all-btn')?.addEventListener('click', () => {
    isSelecting = true;
    allItems.forEach((item) => selectedIds.add(item.id));
    updateSelectionBar(container);
    renderSelectionState(container);
  });

  // Add to Album
  container.querySelector('#photos-bulk-album-btn')?.addEventListener('click', async () => {
    if (selectedIds.size === 0) return;
    try {
      const albRes = await cloudFetch('/api/media/albums');
      if (!albRes.ok) throw new Error('Failed to load albums');
      const albData = await albRes.json();
      const albums = albData.albums || [];
      const chosenAlbum = await pickAlbumModal(albums);
      if (!chosenAlbum) return;

      const res = await cloudFetch(`/api/media/albums/${chosenAlbum.id}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ media_ids: Array.from(selectedIds) }),
      });
      if (res.ok) {
        showToast(`Added ${selectedIds.size} item(s) to "${chosenAlbum.name}"`);
        clearSelection(container);
      } else {
        showToast('Failed to add items to album', { type: 'error' });
      }
    } catch {
      showToast('Failed to add to album', { type: 'error' });
    }
  });

  // Bulk Download
  container.querySelector('#photos-bulk-download-btn')?.addEventListener('click', async () => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds).join(',');
    const downloadUrl = await getMediaUrl(`/api/media/download/bulk?ids=${encodeURIComponent(ids)}`);
    window.location.href = downloadUrl;
    showToast(`Downloading ${selectedIds.size} items as ZIP`);
    clearSelection(container);
  });

  // Bulk Trash (soft-delete)
  container.querySelector('#photos-bulk-trash-btn')?.addEventListener('click', async () => {
    if (selectedIds.size === 0) return;
    const count = selectedIds.size;
    const ok = await confirmDialog({
      title: 'Move to Trash',
      message: `Move ${count} item(s) to Trash? You can restore them for 30 days.`,
      confirmText: 'Move to Trash',
      isDanger: true,
    });
    if (!ok) return;

    try {
      const res = await cloudFetch('/api/media/trash', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_ids: Array.from(selectedIds) }),
      });
      if (res.ok) {
        showToast(`Moved ${count} item(s) to Trash`);
        clearSelection(container);
        await loadPhotos(container, true);
      } else {
        showToast('Failed to move items to trash', { type: 'error' });
      }
    } catch {
      showToast('Network error', { type: 'error' });
    }
  });

  // Deduplicated listeners so uploaded / trashed items update the grid right away
  if (uploadHandler) window.removeEventListener('media-uploaded', uploadHandler);
  if (trashHandler) window.removeEventListener('media-trashed', trashHandler);

  uploadHandler = async () => {
    if (container.querySelector('.photos-view-container')) {
      await loadPhotos(container, true);
    }
  };
  trashHandler = async () => {
    if (container.querySelector('.photos-view-container')) {
      await loadPhotos(container, true);
    }
  };

  window.addEventListener('media-uploaded', uploadHandler);
  window.addEventListener('media-trashed', trashHandler);
}

async function loadPhotos(container, reset = false) {
  if (isLoading && !reset) return;
  if (!reset && !hasMore) return;

  isLoading = true;
  if (reset) {
    nextCursor = null;
    hasMore = true;
    allItems = [];
  }

  const feedEl = container.querySelector('#photos-feed');
  const metaEl = container.querySelector('#photos-count-meta');

  try {
    let url = `/api/media/items?type=${encodeURIComponent(currentFilter)}&limit=50`;
    if (nextCursor) {
      url += `&cursor=${encodeURIComponent(nextCursor)}`;
    }

    const res = await cloudFetch(url);
    if (!res.ok) throw new Error('Failed to fetch media');
    const data = await res.json();

    const items = data.items || [];
    nextCursor = data.next_cursor;
    hasMore = !!data.has_more;

    if (reset) {
      allItems = items;
    } else {
      allItems = allItems.concat(items);
    }

    if (metaEl) {
      const label = currentFilter === 'photo' ? 'photo' : currentFilter === 'video' ? 'video' : 'item';
      metaEl.textContent = `${allItems.length} ${label}${allItems.length === 1 ? '' : 's'}`;
    }

    await renderTimeline(feedEl, allItems);
    bindMediaCardEvents(container);
    renderSelectionState(container);
  } catch (err) {
    if (feedEl && allItems.length === 0) {
      feedEl.innerHTML = `<div class="p-8 text-center text-danger">Failed to load media: ${err.message}</div>`;
    }
  } finally {
    isLoading = false;
  }
}

async function renderTimeline(feedEl, items) {
  if (!items || items.length === 0) {
    feedEl.innerHTML = `
      <div class="empty-state p-12 text-center">
        <div style="font-size: 40px; margin-bottom: 12px;">📷</div>
        <h3 class="text-base font-bold mb-1">No media in this view</h3>
        <p class="text-xs text-muted">Use the + Upload button or drag &amp; drop files to get started.</p>
      </div>
    `;
    return;
  }

  const groups = new Map();
  items.forEach((item, index) => {
    const groupName = item.date_group || item.day || 'Undated';
    if (!groups.has(groupName)) {
      groups.set(groupName, []);
    }
    groups.get(groupName).push({ item, index });
  });

  let html = '';
  for (const [groupName, groupItems] of groups.entries()) {
    html += `
      <div class="photo-date-section mb-6">
        <div class="sticky-date-header py-2 font-bold text-sm tracking-wide bg-backdrop">
          ${groupName}
          <span class="text-xs text-muted font-normal ml-2">(${groupItems.length})</span>
        </div>
        <div class="photos-grid">
    `;

    for (const { item, index } of groupItems) {
      const isSelected = selectedIds.has(item.id);
      const isVideo = item.media_type === 'video';
      const durationStr = isVideo && item.duration ? formatDuration(item.duration) : '';
      const thumbUrl = await getMediaUrl(`/api/media/thumb/${item.id}?size=320`);

      html += `
        <div class="photo-card ${isSelected ? 'selected' : ''}" data-id="${item.id}" data-index="${index}" data-media-type="${item.media_type}">
          <div class="photo-card-aspect">
            <img class="photo-card-img" src="${thumbUrl}" alt="${item.original_name || item.filename}" loading="lazy" />
            ${isVideo ? `<div class="video-indicator">▶ ${durationStr}</div>` : ''}
            <div class="photo-select-checkbox ${isSelected ? 'checked' : ''}" aria-label="Select item">
              ${isSelected ? '✓' : ''}
            </div>
          </div>
        </div>
      `;
    }

    html += `
        </div>
      </div>
    `;
  }

  feedEl.innerHTML = html;
}

function bindMediaCardEvents(container) {
  const cards = container.querySelectorAll('.photo-card');
  cards.forEach((card) => {
    const id = parseInt(card.dataset.id, 10);
    const index = parseInt(card.dataset.index, 10);

    const checkbox = card.querySelector('.photo-select-checkbox');
    checkbox?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleItemSelection(id, container, index, e.shiftKey);
    });

    card.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      longPressTimer = setTimeout(() => {
        isSelecting = true;
        toggleItemSelection(id, container, index, false);
      }, 450);
    });

    card.addEventListener('pointerup', () => clearTimeout(longPressTimer));
    card.addEventListener('pointercancel', () => clearTimeout(longPressTimer));

    card.addEventListener('click', (e) => {
      if (isSelecting) {
        toggleItemSelection(id, container, index, e.shiftKey);
      } else {
        mediaViewer.open(allItems, index);
      }
    });
  });
}

function toggleItemSelection(id, container, index, isShift) {
  isSelecting = true;

  if (isShift && lastSelectedIndex !== -1) {
    const start = Math.min(lastSelectedIndex, index);
    const end = Math.max(lastSelectedIndex, index);
    for (let i = start; i <= end; i++) {
      if (allItems[i]) selectedIds.add(allItems[i].id);
    }
  } else {
    if (selectedIds.has(id)) {
      selectedIds.delete(id);
    } else {
      selectedIds.add(id);
    }
    lastSelectedIndex = index;
  }

  if (selectedIds.size === 0) {
    isSelecting = false;
  }

  updateSelectionBar(container);
  renderSelectionState(container);
}

function clearSelection(container) {
  selectedIds.clear();
  isSelecting = false;
  lastSelectedIndex = -1;
  updateSelectionBar(container);
  renderSelectionState(container);
}

function updateSelectionBar(container) {
  const bar = container.querySelector('#photos-selection-bar');
  const countEl = container.querySelector('#photos-selected-count');
  const modeBtn = container.querySelector('#photos-select-mode-btn');
  if (modeBtn) modeBtn.textContent = isSelecting ? 'Done' : 'Select';
  if (!bar || !countEl) return;

  if (isSelecting || selectedIds.size > 0) {
    bar.classList.remove('hidden');
    countEl.textContent = `${selectedIds.size} selected`;
  } else {
    bar.classList.add('hidden');
  }
}

function renderSelectionState(container) {
  const cards = container.querySelectorAll('.photo-card');
  cards.forEach((card) => {
    const id = parseInt(card.dataset.id, 10);
    const isSelected = selectedIds.has(id);
    card.classList.toggle('selected', isSelected);
    const cb = card.querySelector('.photo-select-checkbox');
    if (cb) {
      cb.classList.toggle('checked', isSelected);
      cb.textContent = isSelected ? '✓' : '';
      cb.style.opacity = isSelecting || isSelected ? '1' : '';
    }
  });
}

function pickAlbumModal(albums) {
  return new Promise((resolve) => {
    const modal = document.createElement('div');
    modal.className = 'cloud-modal-overlay';
    modal.innerHTML = `
      <div class="cloud-modal-backdrop"></div>
      <div class="cloud-modal-card">
        <div class="flex justify-between items-center mb-3">
          <h3 class="text-base font-bold">Add to Album</h3>
          <button class="icon-btn-sm alb-picker-close">&times;</button>
        </div>
        <div class="flex flex-col gap-2 max-h-60 overflow-y-auto">
          ${
            albums.length === 0
              ? '<p class="text-xs text-muted py-2">No albums exist yet. Create one in the Albums tab.</p>'
              : albums
                  .map(
                    (a) => `<button class="btn btn-outline btn-sm text-left alb-pick-btn" data-id="${a.id}">🖼️ ${a.name} (${a.item_count || 0})</button>`
                  )
                  .join('')
          }
        </div>
      </div>
    `;
    const done = (val) => {
      modal.remove();
      resolve(val);
    };
    modal.querySelector('.cloud-modal-backdrop').onclick = () => done(null);
    modal.querySelector('.alb-picker-close').onclick = () => done(null);
    modal.querySelectorAll('.alb-pick-btn').forEach((btn) => {
      btn.onclick = () => {
        const aid = Number(btn.dataset.id);
        done(albums.find((a) => Number(a.id) === aid) || null);
      };
    });
    document.body.appendChild(modal);
  });
}

function setupInfiniteScroll(container) {
  const sentinel = container.querySelector('#photos-sentinel');
  if (!sentinel) return;

  const observer = new IntersectionObserver(
    (entries) => {
      if (entries[0].isIntersecting && !isLoading && hasMore) {
        loadPhotos(container, false);
      }
    },
    { rootMargin: '300px' }
  );

  observer.observe(sentinel);
}

async function checkBackupStatus(container) {
  try {
    const res = await cloudFetch('/api/media/backup/status');
    if (!res.ok) return;
    const data = await res.json();
    const badge = container.querySelector('#photos-backup-badge');
    if (!badge || !data.has_backup) return;

    badge.classList.remove('hidden');
    if (data.is_stale) {
      badge.textContent = `⚠️ Backup Stale (${data.hours_ago}h ago)`;
      badge.style.background = 'rgba(255, 71, 87, 0.2)';
      badge.style.color = '#ff6b81';
      badge.style.border = '1px solid rgba(255, 71, 87, 0.4)';
    } else {
      badge.textContent = `✓ Backed up ${data.hours_ago}h ago`;
      badge.style.background = 'rgba(0, 255, 136, 0.15)';
      badge.style.color = '#00ff88';
      badge.style.border = '1px solid rgba(0, 255, 136, 0.3)';
    }
  } catch (_) {}
}

function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}
