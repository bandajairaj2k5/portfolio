/**
 * Toast Notification System with Action & Undo Support
 */

let toastContainer = null;

function getContainer() {
  if (!toastContainer) {
    toastContainer = document.getElementById('toast-container');
    if (!toastContainer) {
      toastContainer = document.createElement('div');
      toastContainer.id = 'toast-container';
      toastContainer.className = 'toast-container';
      toastContainer.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastContainer);
    }
  }
  return toastContainer;
}

export function showToast(message, options = {}) {
  const container = getContainer();
  const toast = document.createElement('div');
  toast.className = `toast ${options.type ? 'toast-' + options.type : ''}`;

  const textSpan = document.createElement('span');
  textSpan.className = 'toast-text';
  textSpan.textContent = message;
  toast.appendChild(textSpan);

  if (options.actionText && typeof options.onAction === 'function') {
    const actionBtn = document.createElement('button');
    actionBtn.className = 'toast-action-btn';
    actionBtn.textContent = options.actionText;
    actionBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      options.onAction();
      dismissToast(toast);
    });
    toast.appendChild(actionBtn);
  }

  container.appendChild(toast);

  // Trigger animation
  requestAnimationFrame(() => toast.classList.add('visible'));

  const duration = options.duration || 4000;
  const timeoutId = setTimeout(() => dismissToast(toast), duration);

  toast.addEventListener('click', () => {
    clearTimeout(timeoutId);
    dismissToast(toast);
  });

  return toast;
}

function dismissToast(toast) {
  if (!toast || !toast.parentNode) return;
  toast.classList.remove('visible');
  toast.addEventListener('transitionend', () => {
    if (toast.parentNode) toast.parentNode.removeChild(toast);
  }, { once: true });
}
