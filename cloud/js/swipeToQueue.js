/**
 * Swipe to Queue Handler
 * Axis-locked, touch and pointer event compliant right-swipe action.
 * Adds track to end of queue, plays haptic feedback, reveals queue icon, and shows toast with Undo.
 */

import { store } from '../store.js';
import { showToast } from './toast.js';

const SWIPE_THRESHOLD = 72; // px to trigger action
const MAX_SWIPE = 110;

/**
 * Attaches swipe-to-queue gesture to a song row element.
 * @param {HTMLElement} rowEl The row container
 * @param {Object} track The track object
 */
export function attachSwipeToQueue(rowEl, track) {
  if (!rowEl || !track) return;

  // Ensure row has relative positioning and overflow hidden
  rowEl.classList.add('swipeable-row');

  // Background reveal action container
  let revealEl = rowEl.querySelector('.swipe-reveal-bg');
  if (!revealEl) {
    revealEl = document.createElement('div');
    revealEl.className = 'swipe-reveal-bg';
    revealEl.innerHTML = `
      <div class="swipe-reveal-icon">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <line x1="8" y1="6" x2="21" y2="6"></line>
          <line x1="8" y1="12" x2="21" y2="12"></line>
          <line x1="8" y1="18" x2="16" y2="18"></line>
          <line x1="3" y1="6" x2="3.01" y2="6"></line>
          <line x1="3" y1="12" x2="3.01" y2="12"></line>
          <line x1="3" y1="18" x2="3.01" y2="18"></line>
          <line x1="19" y1="16" x2="19" y2="22"></line>
          <line x1="16" y1="19" x2="22" y2="19"></line>
        </svg>
      </div>
    `;
    rowEl.prepend(revealEl);
  }

  // Get or wrap content element that slides
  let contentEl = rowEl.querySelector('.swipe-content');
  if (!contentEl) {
    // If not wrapped, we slide children other than .swipe-reveal-bg
    contentEl = document.createElement('div');
    contentEl.className = 'swipe-content';
    const children = Array.from(rowEl.children).filter((c) => c !== revealEl);
    children.forEach((c) => contentEl.appendChild(c));
    rowEl.appendChild(contentEl);
  }

  let startX = 0;
  let startY = 0;
  let currentX = 0;
  let isSwiping = false;
  let isAxisLocked = false;
  let hapticFired = false;
  let activePointerId = null;

  function onPointerDown(e) {
    // Only primary touch or left mouse button
    if (e.isPrimary === false || (e.button !== undefined && e.button !== 0)) return;

    // Do not initiate swipe if clicking directly on a button or menu trigger
    if (e.target.closest('button') || e.target.closest('.track-menu-btn') || e.target.closest('a')) {
      return;
    }

    startX = e.clientX;
    startY = e.clientY;
    currentX = 0;
    isSwiping = false;
    isAxisLocked = false;
    hapticFired = false;
    activePointerId = e.pointerId;

    contentEl.style.transition = 'none';
  }

  function onPointerMove(e) {
    if (activePointerId === null || e.pointerId !== activePointerId) return;

    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    // Initial direction detection
    if (!isSwiping && !isAxisLocked) {
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (absDy >= absDx && absDy > 6) {
        // Vertical scroll dominates: lock out swipe to preserve smooth vertical scrolling!
        isAxisLocked = true;
        resetSwipeUI();
        return;
      }

      // Only right-swipe is supported
      if (dx > 8 && absDx > absDy) {
        isSwiping = true;
        try {
          rowEl.setPointerCapture(e.pointerId);
        } catch {
          // pointer capture unsupported or failed
        }
      }
    }

    if (!isSwiping) return;

    // Calculate clamped translation
    const rawX = Math.max(0, dx);
    currentX = Math.min(rawX, MAX_SWIPE);

    contentEl.style.transform = `translateX(${currentX}px)`;
    const progress = Math.min(1, currentX / SWIPE_THRESHOLD);
    revealEl.style.opacity = progress;

    if (currentX >= SWIPE_THRESHOLD) {
      revealEl.classList.add('ready');
      if (!hapticFired) {
        if (navigator.vibrate) {
          try { navigator.vibrate(8); } catch {}
        }
        hapticFired = true;
      }
    } else {
      revealEl.classList.remove('ready');
      hapticFired = false;
    }
  }

  function onPointerEnd(e) {
    if (activePointerId === null || e.pointerId !== activePointerId) return;

    if (isSwiping) {
      if (currentX >= SWIPE_THRESHOLD) {
        // Trigger queue action
        const undo = store.addToQueue(track.id);
        const qCount = store.state.queue.length;
        showToast(`Added to queue (${qCount})`, {
          actionText: 'Undo',
          onAction: () => {
            if (undo) undo();
            showToast('Removed from queue');
          }
        });
      }
    }

    resetSwipeUI();
    activePointerId = null;
    isSwiping = false;
    isAxisLocked = false;
  }

  function resetSwipeUI() {
    contentEl.style.transition = 'transform 0.22s cubic-bezier(0.2, 0.9, 0.4, 1)';
    contentEl.style.transform = 'translateX(0px)';
    revealEl.style.opacity = '0';
    revealEl.classList.remove('ready');
  }

  rowEl.addEventListener('pointerdown', onPointerDown, { passive: true });
  rowEl.addEventListener('pointermove', onPointerMove, { passive: true });
  rowEl.addEventListener('pointerup', onPointerEnd, { passive: true });
  rowEl.addEventListener('pointercancel', onPointerEnd, { passive: true });
}
