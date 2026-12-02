/**
 * uploadManager.js - Resumable Chunked Uploader for Personal Cloud
 * Adapted for Portfolio Cloud Subsystem with dynamic API_BASE & Bearer tokens.
 */

import { showToast } from './toast.js';
import { cloudFetch } from './api.js';

const CHUNK_SIZE = 5 * 1024 * 1024; // 5 MB chunks
const MAX_CONCURRENT_UPLOADS = 2;

class UploadManager {
  constructor() {
    this.queue = [];
    this.activeUploads = 0;
    this.isDrawerOpen = false;

    // DOM Elements
    this.drawerEl = null;
    this.fabEl = null;
    this.fileInputEl = null;
    this.dropOverlayEl = null;
  }

  init() {
    this.drawerEl = document.getElementById('cloud-upload-drawer');
    this.fabEl = document.getElementById('cloud-upload-fab');
    this.fileInputEl = document.getElementById('cloud-file-input');
    this.dropOverlayEl = document.getElementById('cloud-drop-overlay');

    if (this.fabEl && this.fileInputEl) {
      this.fabEl.addEventListener('click', () => {
        this.fileInputEl.click();
      });

      this.fileInputEl.addEventListener('change', (e) => {
        if (e.target.files && e.target.files.length > 0) {
          this.enqueueFiles(Array.from(e.target.files));
          e.target.value = '';
        }
      });
    }

    this.setupDragAndDrop();
    this.setupDrawerEvents();
  }

  setupDragAndDrop() {
    window.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (this.dropOverlayEl) this.dropOverlayEl.classList.remove('hidden');
    });

    window.addEventListener('dragleave', (e) => {
      if (e.relatedTarget === null && this.dropOverlayEl) {
        this.dropOverlayEl.classList.add('hidden');
      }
    });

    window.addEventListener('drop', (e) => {
      e.preventDefault();
      if (this.dropOverlayEl) this.dropOverlayEl.classList.add('hidden');
      if (e.dataTransfer && e.dataTransfer.files.length > 0) {
        this.enqueueFiles(Array.from(e.dataTransfer.files));
      }
    });
  }

  setupDrawerEvents() {
    document.getElementById('upload-drawer-close')?.addEventListener('click', () => {
      this.closeDrawer();
    });
  }

  enqueueFiles(files) {
    const validFiles = files.filter((f) => {
      const ext = f.name.toLowerCase();
      return (
        ext.endsWith('.jpg') ||
        ext.endsWith('.jpeg') ||
        ext.endsWith('.png') ||
        ext.endsWith('.webp') ||
        ext.endsWith('.heic') ||
        ext.endsWith('.heif') ||
        ext.endsWith('.gif') ||
        ext.endsWith('.mp4') ||
        ext.endsWith('.m4v') ||
        ext.endsWith('.mov') ||
        ext.endsWith('.webm')
      );
    });

    if (validFiles.length === 0) {
      showToast('No supported photo or video files selected', { type: 'error' });
      return;
    }

    validFiles.forEach((file) => {
      const task = {
        id: 'upload_' + Math.random().toString(36).substring(2, 9),
        file,
        filename: file.name,
        size: file.size,
        status: 'queued', // queued | uploading | paused | completed | error
        progress: 0,
        uploadedChunks: [],
        totalChunks: Math.ceil(file.size / CHUNK_SIZE),
        chunkSize: CHUNK_SIZE,
        uploadId: null,
        speedStr: '',
        errorMessage: null,
      };
      this.queue.push(task);
    });

    this.openDrawer();
    this.renderDrawer();
    this.processNext();
  }

  openDrawer() {
    this.isDrawerOpen = true;
    if (this.drawerEl) this.drawerEl.classList.remove('hidden');
  }

  closeDrawer() {
    this.isDrawerOpen = false;
    if (this.drawerEl) this.drawerEl.classList.add('hidden');
  }

  renderDrawer() {
    if (!this.drawerEl) return;
    const listEl = document.getElementById('upload-tasks-list');
    const badgeEl = document.getElementById('upload-active-count');
    if (!listEl) return;

    if (badgeEl) {
      const pending = this.queue.filter((t) => t.status === 'queued' || t.status === 'uploading').length;
      badgeEl.textContent = `${pending} active`;
    }

    if (this.queue.length === 0) {
      listEl.innerHTML = '<div class="text-xs text-muted text-center py-4">No active uploads</div>';
      return;
    }

    listEl.innerHTML = this.queue
      .map(
        (task) => `
        <div class="upload-task-item p-2 mb-2 rounded bg-surface border border-subtle">
          <div class="flex justify-between items-center text-xs mb-1">
            <span class="font-bold truncate" style="max-width: 180px;">${task.filename}</span>
            <span class="text-muted font-mono">${task.speedStr || task.status}</span>
          </div>
          <div class="w-full bg-slate-800 rounded-full h-1.5 mb-1 overflow-hidden">
            <div class="bg-primary h-1.5 rounded-full transition-all duration-200" style="width: ${task.progress}%"></div>
          </div>
          <div class="flex justify-between items-center text-2xs text-muted">
            <span>${this.formatBytes((task.progress / 100) * task.size)} / ${this.formatBytes(task.size)}</span>
            <div class="flex gap-2">
              ${task.status === 'uploading' ? `<button class="upload-cancel-btn text-danger" data-id="${task.id}">Cancel</button>` : ''}
              ${task.status === 'error' ? `<button class="upload-retry-btn text-primary" data-id="${task.id}">Retry</button>` : ''}
            </div>
          </div>
          ${task.errorMessage ? `<div class="text-2xs text-danger mt-1">${task.errorMessage}</div>` : ''}
        </div>
      `
      )
      .join('');

    // Bind item buttons
    listEl.querySelectorAll('.upload-cancel-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.cancelTask(btn.dataset.id));
    });
    listEl.querySelectorAll('.upload-retry-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.retryTask(btn.dataset.id));
    });
  }

  cancelTask(taskId) {
    const idx = this.queue.findIndex((t) => t.id === taskId);
    if (idx === -1) return;
    const task = this.queue[idx];
    if (task.abortController) task.abortController.abort();
    this.queue.splice(idx, 1);
    this.renderDrawer();
    this.processNext();
  }

  retryTask(taskId) {
    const task = this.queue.find((t) => t.id === taskId);
    if (!task) return;
    task.status = 'queued';
    task.errorMessage = null;
    this.renderDrawer();
    this.processNext();
  }

  async processNext() {
    if (this.activeUploads >= MAX_CONCURRENT_UPLOADS) return;
    const nextTask = this.queue.find((t) => t.status === 'queued');
    if (!nextTask) return;

    this.activeUploads++;
    nextTask.status = 'uploading';
    this.renderDrawer();

    try {
      await this.uploadFile(nextTask);
    } catch (err) {
      nextTask.status = 'error';
      nextTask.errorMessage = err.message || 'Upload failed';
      showToast(`Upload failed: ${nextTask.filename}`, { type: 'error' });
    } finally {
      this.activeUploads = Math.max(0, this.activeUploads - 1);
      this.renderDrawer();
      this.processNext();
    }
  }

  async uploadFile(task) {
    task.abortController = new AbortController();
    const signal = task.abortController.signal;

    // 1. Initialize Chunked Upload
    if (!task.uploadId) {
      const initRes = await cloudFetch('/api/media/upload/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: task.filename,
          file_size: task.size,
          chunk_size: task.chunkSize,
          total_chunks: task.totalChunks,
        }),
        signal,
      });

      if (!initRes.ok) {
        const err = await initRes.json().catch(() => ({}));
        throw new Error(err.error || `Init failed (${initRes.status})`);
      }

      const initData = await initRes.json();
      task.uploadId = initData.upload_id;
      task.uploadedChunks = initData.uploaded_chunks || [];
    }

    const uploadedSet = new Set(task.uploadedChunks);

    // 2. Upload missing chunks
    for (let i = 0; i < task.totalChunks; i++) {
      if (uploadedSet.has(i)) continue;

      const start = i * task.chunkSize;
      const end = Math.min(task.size, start + task.chunkSize);
      const chunkBlob = task.file.slice(start, end);

      const formData = new FormData();
      formData.append('upload_id', task.uploadId);
      formData.append('chunk_index', i.toString());
      formData.append('chunk', chunkBlob, 'chunk.bin');

      const chunkRes = await cloudFetch('/api/media/upload/chunk', {
        method: 'POST',
        body: formData,
        signal,
      });

      if (!chunkRes.ok) {
        const err = await chunkRes.json().catch(() => ({}));
        throw new Error(err.error || `Chunk ${i} failed`);
      }

      uploadedSet.add(i);
      task.uploadedChunks.push(i);
      task.progress = Math.round((uploadedSet.size / task.totalChunks) * 100);
      task.speedStr = `${task.progress}%`;
      this.renderDrawer();
    }

    // 3. Complete Upload
    const completeRes = await cloudFetch('/api/media/upload/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ upload_id: task.uploadId }),
      signal,
    });

    if (!completeRes.ok) {
      const err = await completeRes.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to complete media processing');
    }

    const completeData = await completeRes.json().catch(() => ({}));
    task.status = 'completed';
    task.progress = 100;
    task.speedStr = 'Complete';
    showToast(`Uploaded ${task.filename}`);
    window.dispatchEvent(new CustomEvent('media-uploaded', { detail: { item: completeData.item || null } }));
  }

  formatBytes(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
  }
}

export const uploadManager = new UploadManager();
