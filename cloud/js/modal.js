/**
 * Accessible Modal System for Confirmations & Folder Editing
 */

export function confirmDialog(options = {}) {
  return new Promise((resolve) => {
    const modal = document.getElementById('confirm-modal');
    const titleEl = document.getElementById('confirm-title');
    const messageEl = document.getElementById('confirm-message');
    const okBtn = document.getElementById('confirm-ok-btn');
    const cancelBtn = document.getElementById('confirm-cancel-btn');
    const backdrop = document.getElementById('confirm-backdrop');
    const closeBtn = document.getElementById('close-confirm-btn');

    if (!modal) {
      resolve(confirm(options.message || 'Are you sure?'));
      return;
    }

    titleEl.textContent = options.title || 'Confirm Action';
    messageEl.textContent = options.message || 'Are you sure you want to proceed?';
    okBtn.textContent = options.confirmText || 'Confirm';
    cancelBtn.textContent = options.cancelText || 'Cancel';

    if (options.isDanger) {
      okBtn.className = 'btn btn-danger';
    } else {
      okBtn.className = 'btn btn-primary';
    }

    function cleanup() {
      modal.classList.add('hidden');
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      backdrop.removeEventListener('click', onCancel);
      closeBtn.removeEventListener('click', onCancel);
      document.removeEventListener('keydown', onKeyDown);
    }

    function onOk() {
      cleanup();
      resolve(true);
    }

    function onCancel() {
      cleanup();
      resolve(false);
    }

    function onKeyDown(e) {
      if (e.key === 'Escape') onCancel();
    }

    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    backdrop.addEventListener('click', onCancel);
    closeBtn.addEventListener('click', onCancel);
    document.addEventListener('keydown', onKeyDown);

    modal.classList.remove('hidden');
    okBtn.focus();
  });
}

export function promptFolderName(options = {}) {
  return new Promise((resolve) => {
    const modal = document.getElementById('folder-name-modal');
    const titleEl = document.getElementById('folder-name-modal-title');
    const inputEl = document.getElementById('folder-title-input');
    const formEl = document.getElementById('folder-name-form');
    const backdrop = document.getElementById('folder-name-backdrop');
    const closeBtn = document.getElementById('close-folder-name-btn');

    if (!modal) {
      resolve(prompt(options.title || 'Folder name:', options.initialValue || ''));
      return;
    }

    titleEl.textContent = options.title || 'New Folder';
    inputEl.value = options.initialValue || '';

    function cleanup() {
      modal.classList.add('hidden');
      formEl.removeEventListener('submit', onSubmit);
      backdrop.removeEventListener('click', onCancel);
      closeBtn.removeEventListener('click', onCancel);
      document.removeEventListener('keydown', onKeyDown);
    }

    function onSubmit(e) {
      e.preventDefault();
      const val = inputEl.value.trim();
      cleanup();
      resolve(val || null);
    }

    function onCancel() {
      cleanup();
      resolve(null);
    }

    function onKeyDown(e) {
      if (e.key === 'Escape') onCancel();
    }

    formEl.addEventListener('submit', onSubmit);
    backdrop.addEventListener('click', onCancel);
    closeBtn.addEventListener('click', onCancel);
    document.addEventListener('keydown', onKeyDown);

    modal.classList.remove('hidden');
    inputEl.focus();
    inputEl.select();
  });
}
