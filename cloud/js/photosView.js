/**
 * photosView.js - Personal Cloud Photos & Videos Timeline Grid
 * Adapted for Portfolio Cloud Subsystem with dynamic API_BASE, Bearer tokens & Media tickets.
 */

import { mediaViewer } from './mediaViewer.js';
import { showToast } from './toast.js';
import { cloudFetch, getMediaUrl } from './api.js';

let allItems = [];
let nextCursor = null;
let hasMore = true;
let isLoading = false;
let selectedIds = new Set();
let isSelecting = false;
let lastSelectedIndex = -1;
let longPressTimer = null;

export async function renderPhotosView(container) {
  allItems = [];
  nextCursor = null;
  hasMore = true;
  isLoading = false;
  selectedIds.clear();
  isSelecting = false;
  lastSelectedIndex = -1;

  container.innerHTML = `
    <div class="photos-view-container">
      <!-- Top Action Toolbar -->
      <div class="photos-header flex items-center justify-between mb-4">
        <div>
          <div class="flex items-center gap-2">
            <h1 class="text-xl font-bold">Photos &amp; Videos</h1>
            <span id="photos-backup-badge" class="hidden text-xs px-2 py-0.5 rounded" style="font-size: 11px;"></span>
          </div>
          <p id="photos-count-meta" class="text-xs text-muted">Loading your media...</p>
        </div>
        <div class="photos-actions flex items-center gap-2">
          <button id="photos-refresh-btn" class="btn btn-outline btn-sm">Refresh</button>
        </div>
      </div>

      <!-- Multi-select Floating Bar -->
      <div id="photos-selection-bar" class="selection-floating-bar hidden">
        <div class="selection-left">
          <button id="photos-cancel-select" class="icon-btn-sm" aria-label="Cancel selection">&times;</button>
          <span id="photos-selected-count" class="font-bold text-sm">0 selected</span>
        </div>
        <div class="selection-actions">
          <button id="photos-select-all-btn" class="btn btn-outline btn-xs">Select All</button>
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

  // Cancel selection
  container.querySelector('#photos-cancel-select')?.addEventListener('click', () => {
    clearSelection(container);
  });

  // Select all
  container.querySelector('#photos-select-all-btn')?.addEventListener('click', () => {
    allItems.forEach((item) => selectedIds.add(item.id));
    updateSelectionBar(container);
    renderSelectionState(container);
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

  // Bulk Trash
  container.querySelector('#photos-bulk-trash-btn')?.addEventListener('click', async () => {
    if (selectedIds.size === 0) return;
    const count = selectedIds.size;
    if (!confirm(`Move ${count} items to trash?`)) return;

    try {
      const res = await cloudFetch('/api/media/trash', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });
      if (res.ok) {
        showToast(`Moved ${count} items to trash`);
        clearSelection(container);
        loadPhotos(container, true);
      } else {
        showToast('Failed to move items to trash', { type: 'error' });
      }
    } catch {
      showToast('Network error', { type: 'error' });
    }
  });

  // Auto-refresh when new media is uploaded
  window.addEventListener('media-uploaded', () => {
    if (document.querySelector('.photos-view-container')) {
      loadPhotos(container, true);
    }
  });

  // Auto-refresh when media is trashed
  window.addEventListener('media-trashed', () => {
    if (document.querySelector('.photos-view-container')) {
      loadPhotos(container, true);
    }
  });
}

async function loadPhotos(container, reset = false) {
  if (isLoading) return;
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
    let url = '/api/media/items?limit=50';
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
      metaEl.textContent = `${allItems.length} photo${allItems.length === 1 ? '' : 's'} & video${allItems.length === 1 ? '' : 's'}`;
    }

    await renderTimeline(feedEl, allItems);
    bindMediaCardEvents(container);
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
        <h3 class="text-base font-bold mb-1">No photos or videos yet</h3>
        <p class="text-xs text-muted">Use the Upload button or drag &amp; drop files to get started.</p>
      </div>
    `;
    return;
  }

  // Group items by date group
  const groups = new Map();
  items.forEach((item, index) => {
    const groupName = item.date_group || 'Undated';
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
        <div class="photo-card ${isSelected ? 'selected' : ''}" data-id="${item.id}" data-index="${index}">
          <div class="photo-card-aspect">
            <img class="photo-card-img" src="${thumbUrl}" alt="${item.filename}" loading="lazy" />
            ${isVideo ? `<div class="video-indicator">▶ ${durationStr}</div>` : ''}
            <div class="photo-select-checkbox ${isSelected ? 'checked' : ''}" aria-label="Select photo">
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

    // Desktop checkbox click
    const checkbox = card.querySelector('.photo-select-checkbox');
    checkbox?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleItemSelection(id, container, index, e.shiftKey);
    });

    // Mobile long press
    card.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      longPressTimer = setTimeout(() => {
        isSelecting = true;
        toggleItemSelection(id, container, index, false);
      }, 450);
    });

    card.addEventListener('pointerup', () => clearTimeout(longPressTimer));
    card.addEventListener('pointercancel', () => clearTimeout(longPressTimer));

    // Card Click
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
  if (!bar || !countEl) return;

  if (selectedIds.size > 0) {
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
    }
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
