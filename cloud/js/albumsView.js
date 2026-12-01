/**
 * albumsView.js - Albums Management View for Portfolio Cloud Subsystem
 */

import { mediaViewer } from './mediaViewer.js';
import { showToast } from './toast.js';
import { confirmDialog, promptFolderName } from './modal.js';
import { cloudFetch, getMediaUrl } from './api.js';

let currentAlbums = [];
let activeAlbumId = null;
let activeAlbumData = null;

export async function renderAlbumsView(container) {
  activeAlbumId = null;
  activeAlbumData = null;

  container.innerHTML = `
    <div class="albums-view-container">
      <div id="albums-list-screen">
        <div class="albums-header flex items-center justify-between mb-4">
          <div>
            <h1 class="text-xl font-bold">Albums</h1>
            <p id="albums-count-meta" class="text-xs text-muted">Organize your photos and videos</p>
          </div>
          <button id="create-album-btn" class="btn btn-primary btn-sm">+ New Album</button>
        </div>

        <div id="albums-grid" class="albums-grid">
          <div class="p-8 text-center text-muted">Loading albums...</div>
        </div>
      </div>

      <div id="album-detail-screen" class="hidden">
        <div class="album-detail-header mb-4">
          <button id="album-back-btn" class="btn btn-outline btn-xs mb-3">← Back to Albums</button>
          <div class="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h1 id="album-detail-title" class="text-xl font-bold">Album Name</h1>
              <p id="album-detail-meta" class="text-xs text-muted">0 items</p>
            </div>
            <div class="flex items-center gap-2">
              <button id="album-rename-btn" class="btn btn-outline btn-xs">Rename</button>
              <button id="album-delete-btn" class="btn btn-danger btn-xs">Delete Album</button>
            </div>
          </div>
        </div>

        <div id="album-items-grid" class="photos-grid">
          <div class="p-8 text-center text-muted">No items in this album</div>
        </div>
      </div>
    </div>
  `;

  setupAlbumsEvents(container);
  await loadAlbums(container);
}

function setupAlbumsEvents(container) {
  container.querySelector('#create-album-btn')?.addEventListener('click', async () => {
    const title = await promptFolderName({ title: 'Create New Album' });
    if (!title || !title.trim()) return;
    try {
      const res = await cloudFetch('/api/media/albums', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: title.trim() }),
      });
      if (res.ok) {
        showToast(`Created album "${title.trim()}"`);
        await loadAlbums(container);
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Failed to create album', { type: 'error' });
      }
    } catch {
      showToast('Network error creating album', { type: 'error' });
    }
  });

  container.querySelector('#album-back-btn')?.addEventListener('click', () => {
    container.querySelector('#album-detail-screen')?.classList.add('hidden');
    container.querySelector('#albums-list-screen')?.classList.remove('hidden');
    activeAlbumId = null;
    loadAlbums(container);
  });

  container.querySelector('#album-rename-btn')?.addEventListener('click', async () => {
    if (!activeAlbumId || !activeAlbumData) return;
    const newTitle = await promptFolderName({
      title: 'Rename Album',
      initialValue: activeAlbumData.name,
    });
    if (!newTitle || !newTitle.trim() || newTitle.trim() === activeAlbumData.name) return;

    try {
      const res = await cloudFetch(`/api/media/albums/${activeAlbumId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newTitle.trim() }),
      });
      if (res.ok) {
        activeAlbumData.name = newTitle.trim();
        container.querySelector('#album-detail-title').textContent = newTitle.trim();
        showToast('Album renamed');
      } else {
        showToast('Failed to rename album', { type: 'error' });
      }
    } catch {
      showToast('Network error renaming album', { type: 'error' });
    }
  });

  container.querySelector('#album-delete-btn')?.addEventListener('click', async () => {
    if (!activeAlbumId || !activeAlbumData) return;
    const ok = await confirmDialog({
      title: 'Delete Album',
      message: `Delete album "${activeAlbumData.name}"? Photos and videos remain safely in your library.`,
      confirmText: 'Delete Album',
      isDanger: true,
    });
    if (!ok) return;

    try {
      const res = await cloudFetch(`/api/media/albums/${activeAlbumId}`, { method: 'DELETE' });
      if (res.ok) {
        showToast('Album deleted');
        container.querySelector('#album-detail-screen')?.classList.add('hidden');
        container.querySelector('#albums-list-screen')?.classList.remove('hidden');
        activeAlbumId = null;
        loadAlbums(container);
      } else {
        showToast('Failed to delete album', { type: 'error' });
      }
    } catch {
      showToast('Network error deleting album', { type: 'error' });
    }
  });
}

async function loadAlbums(container) {
  const grid = container.querySelector('#albums-grid');
  const meta = container.querySelector('#albums-count-meta');
  if (!grid) return;

  try {
    const res = await cloudFetch('/api/media/albums');
    if (!res.ok) throw new Error('Failed to load albums');
    const data = await res.json();
    currentAlbums = data.albums || [];
    if (meta) {
      meta.textContent = `${currentAlbums.length} album${currentAlbums.length === 1 ? '' : 's'}`;
    }

    if (currentAlbums.length === 0) {
      grid.innerHTML = '<div class="p-8 text-center text-muted col-span-full">No albums yet</div>';
      return;
    }

    let html = '';
    for (const a of currentAlbums) {
      let thumbHtml = '<div class="text-3xl flex items-center justify-center h-full text-muted">🖼️</div>';
      if (a.cover_media_id) {
        const tUrl = await getMediaUrl(`/api/media/thumb/${a.cover_media_id}?size=320`);
        thumbHtml = `<img class="album-card-cover" src="${tUrl}" alt="${escapeHtml(a.name)}" loading="lazy" />`;
      }
      html += `
        <div class="album-card" data-id="${a.id}">
          <div class="album-card-cover-wrap">${thumbHtml}</div>
          <div class="album-card-info">
            <div class="album-card-title truncate">${escapeHtml(a.name)}</div>
            <div class="text-xs text-muted">${a.item_count || 0} items</div>
          </div>
        </div>
      `;
    }
    grid.innerHTML = html;

    grid.querySelectorAll('.album-card').forEach((card) => {
      card.addEventListener('click', () => {
        openAlbumDetail(container, Number(card.dataset.id));
      });
    });
  } catch (err) {
    grid.innerHTML = `<div class="p-8 text-center text-danger col-span-full">Failed to load albums: ${err.message}</div>`;
  }
}

async function openAlbumDetail(container, albumId) {
  activeAlbumId = albumId;
  container.querySelector('#albums-list-screen')?.classList.add('hidden');
  container.querySelector('#album-detail-screen')?.classList.remove('hidden');

  const grid = container.querySelector('#album-items-grid');
  const titleEl = container.querySelector('#album-detail-title');
  const metaEl = container.querySelector('#album-detail-meta');

  try {
    const res = await cloudFetch(`/api/media/albums/${albumId}`);
    if (!res.ok) throw new Error('Album not found');
    const data = await res.json();
    activeAlbumData = data.album;
    const items = data.items || [];

    titleEl.textContent = data.album.name;
    metaEl.textContent = `${items.length} item${items.length === 1 ? '' : 's'}`;

    if (items.length === 0) {
      grid.innerHTML = '<div class="p-8 text-center text-muted col-span-full">No items in this album yet. Select photos in Photos tab to add.</div>';
      return;
    }

    let html = '';
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const thumbUrl = await getMediaUrl(`/api/media/thumb/${item.id}?size=320`);
      html += `
        <div class="photo-card" data-id="${item.id}" data-index="${i}">
          <div class="photo-card-aspect">
            <img class="photo-card-img" src="${thumbUrl}" alt="${escapeHtml(item.original_name || item.filename)}" loading="lazy" />
            ${item.media_type === 'video' ? '<div class="video-indicator">▶ VIDEO</div>' : ''}
            <button class="album-remove-photo-btn" data-id="${item.id}" aria-label="Remove from album">&times;</button>
          </div>
        </div>
      `;
    }
    grid.innerHTML = html;

    grid.querySelectorAll('.photo-card').forEach((card) => {
      const idx = Number(card.dataset.index);
      card.addEventListener('click', (e) => {
        if (e.target.closest('.album-remove-photo-btn')) return;
        mediaViewer.open(items, idx);
      });
    });

    grid.querySelectorAll('.album-remove-photo-btn').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const mid = Number(btn.dataset.id);
        const r = await cloudFetch(`/api/media/albums/${albumId}/items`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ media_ids: [mid] }),
        });
        if (r.ok) {
          showToast('Removed from album');
          openAlbumDetail(container, albumId);
        }
      });
    });
  } catch (err) {
    grid.innerHTML = `<div class="p-8 text-center text-danger col-span-full">${err.message}</div>`;
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
