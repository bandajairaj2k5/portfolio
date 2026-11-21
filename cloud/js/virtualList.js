/**
 * High-Performance Virtual List
 * Renders only visible items + overscan buffer for 60fps scrolling with 1,000+ tracks.
 * Supports both window scrolling and local container scrolling (options.scrollContainer).
 */

export class VirtualList {
  constructor(options) {
    this.container = options.container;
    this.scrollContainer = options.scrollContainer || null;
    this.itemHeight = options.itemHeight || 58;
    this.renderRow = options.renderRow;
    this.items = options.items || [];
    this.overscan = options.overscan || 6;

    this.viewport = document.createElement('div');
    this.viewport.className = 'virtual-viewport';
    this.viewport.style.position = 'relative';
    this.viewport.style.width = '100%';
    this.viewport.style.overflow = 'hidden';

    this.container.innerHTML = '';
    this.container.appendChild(this.viewport);

    this.pool = new Map(); // index -> DOMElement
    this.ticking = false;

    this.handleScroll = this.onScroll.bind(this);
    if (this.scrollContainer) {
      this.scrollContainer.addEventListener('scroll', this.handleScroll, { passive: true });
    } else {
      window.addEventListener('scroll', this.handleScroll, { passive: true });
    }
    window.addEventListener('resize', this.handleScroll, { passive: true });

    this.render();
  }

  setItems(newItems) {
    this.items = newItems;
    this.render();
  }

  onScroll() {
    if (!this.ticking) {
      requestAnimationFrame(() => {
        this.render();
        this.ticking = false;
      });
      this.ticking = true;
    }
  }

  render() {
    const totalCount = this.items.length;
    const totalHeight = totalCount * this.itemHeight;
    this.viewport.style.height = `${totalHeight}px`;

    if (totalCount === 0) {
      this.pool.forEach((el) => el.remove());
      this.pool.clear();
      return;
    }

    let scrollTop = 0;
    let visibleHeight = 0;

    if (this.scrollContainer) {
      scrollTop = this.scrollContainer.scrollTop;
      visibleHeight = this.scrollContainer.clientHeight || 400;
    } else {
      const rect = this.container.getBoundingClientRect();
      const windowHeight = window.innerHeight || document.documentElement.clientHeight;
      scrollTop = Math.max(0, -rect.top);
      visibleHeight = windowHeight;
    }

    let startIndex = Math.floor(scrollTop / this.itemHeight) - this.overscan;
    startIndex = Math.max(0, startIndex);

    let endIndex = Math.ceil((scrollTop + visibleHeight) / this.itemHeight) + this.overscan;
    endIndex = Math.min(totalCount - 1, endIndex);

    const neededIndices = new Set();
    for (let i = startIndex; i <= endIndex; i++) {
      neededIndices.add(i);
    }

    // Remove rows no longer visible
    for (const [idx, el] of this.pool.entries()) {
      if (!neededIndices.has(idx)) {
        el.remove();
        this.pool.delete(idx);
      }
    }

    // Add or update visible rows
    for (const idx of neededIndices) {
      const item = this.items[idx];
      let rowEl = this.pool.get(idx);

      if (!rowEl) {
        rowEl = this.renderRow(item, idx);
        rowEl.style.position = 'absolute';
        rowEl.style.top = '0';
        rowEl.style.left = '0';
        rowEl.style.width = '100%';
        rowEl.style.height = `${this.itemHeight}px`;
        rowEl.style.transform = `translateY(${idx * this.itemHeight}px)`;
        rowEl.style.willChange = 'transform';
        this.viewport.appendChild(rowEl);
        this.pool.set(idx, rowEl);
      } else {
        // Position update
        rowEl.style.transform = `translateY(${idx * this.itemHeight}px)`;
      }
    }
  }

  destroy() {
    if (this.scrollContainer) {
      this.scrollContainer.removeEventListener('scroll', this.handleScroll);
    } else {
      window.removeEventListener('scroll', this.handleScroll);
    }
    window.removeEventListener('resize', this.handleScroll);
    this.pool.forEach((el) => el.remove());
    this.pool.clear();
  }
}
