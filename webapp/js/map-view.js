/* ------------------------------------------------------------------------- */
/* Shared map renderer                                                       */
/*                                                                           */
/* Renders one of the vector map scenes, applies the .mef colours and        */
/* visibility, and owns the mark/drawing layers plus zoom & pan.             */
/* ------------------------------------------------------------------------- */

import { normalizeHex, hexFromValue } from './classic-data.js';
import {
  MAX_MAP_ZOOM,
  MIN_MAP_ZOOM,
  canvasPanLimits,
  doubleTapTargetZoom,
  fitBoundsZoom,
  isDoubleTap,
  oneFingerZoomTarget,
  pinchView,
  tapSlop,
  wheelZoomFactor,
} from './map-gestures.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const MARK_ICONS = {
  town: '<path fill="currentColor" d="M8 0.8c-3.2 0-5.8 2.5-5.8 5.6 0 4.1 5.8 9.2 5.8 9.2s5.8-5.1 5.8-9.2C13.8 3.3 11.2 0.8 8 0.8Z"/><circle cx="8" cy="6.4" r="2.2" fill="#fff"/>',
  region: '<path fill="currentColor" d="M2.2 1.5h11.6v9.2H8l-2.8 3.1v-3.1H2.2Z"/>',
  district: '<path fill="currentColor" d="M8 0.8 15 8l-7 7.2L1 8Z"/>',
  river: '<path d="M1.5 5.8c2-2.5 3.6 2.4 5.5 0s3.2 2.4 5.5 0M1.5 10.3c2-2.5 3.6 2.4 5.5 0s3.2 2.4 5.5 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  lake: '<path fill="currentColor" d="M8 1.2C5.4 5 3.1 7 3.1 10a4.9 4.9 0 0 0 9.8 0c0-3-2.3-5-4.9-8.8Z"/>',
  sea: '<path d="M1.2 6.1c2-2.2 3.6 2.2 5.6 0s3.6 2.2 5.6 0M1.2 10.3c2-2.2 3.6 2.2 5.6 0s3.6 2.2 5.6 0" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',
  island: '<circle cx="8" cy="8" r="5.4" fill="currentColor"/><path d="M4.6 10.4c1.6 1.5 5.3 1.5 6.8 0" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>',
  reservation: '<path fill="currentColor" d="M8 0.8 14 5v6L8 15.2 2 11V5Z"/><path d="M8 4v7M5.7 6.2 8 8.6l2.3-2.4" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
  geo: '<path fill="currentColor" d="m8 1.4 7 12.6H1Z"/>',
  legend: '<path fill="currentColor" d="m8 1 2 4.3 4.7.6-3.5 3.3.9 4.7L8 11.6 3.9 13.9l.9-4.7L1.3 5.9 6 5.3Z"/>',
  guess: '<circle cx="8" cy="8" r="6.2" fill="none" stroke="#ffffff" stroke-width="3.4"/><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 1.1v2.4M8 12.5v2.4M1.1 8h2.4M12.5 8h2.4" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/><path d="M8 1.1v2.4M8 12.5v2.4M1.1 8h2.4M12.5 8h2.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="8" r="1.7" fill="currentColor"/>',
  target: '<path fill="currentColor" d="M8 0.7c-3.5 0-6.3 2.7-6.3 6.1 0 4.5 6.3 8.7 6.3 8.7s6.3-4.2 6.3-8.7C14.3 3.4 11.5 0.7 8 0.7Z"/><path d="m5.1 6.9 2 2 3.8-4.1" fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  default: '<circle cx="8" cy="8" r="5.6" fill="currentColor"/>',
};

const MARK_COLORS = {
  town: '#d97706',
  region: '#2563eb',
  district: '#0f766e',
  river: '#0284c7',
  lake: '#1d4ed8',
  sea: '#0891b2',
  island: '#0d9488',
  reservation: '#15803d',
  geo: '#a16207',
  legend: '#475569',
  guess: '#dc2626',
  target: '#15803d',
  default: '#334155',
};

const MARK_STYLE = `
.map-mark { cursor: default; }
.map-mark .mark-halo { fill: #fff; stroke: currentColor; stroke-width: 1.5; }
.map-mark .mark-glyph { color: currentColor; }
.map-mark .mark-label-bg { fill: rgba(255,255,255,.94); stroke: rgba(15,23,42,.16); stroke-width: 1; }
.map-mark .mark-label-text { fill: #0f172a; font: 600 11.5px/1 "Segoe UI", system-ui, sans-serif; dominant-baseline: middle; }
.map-mark[data-state="correct"] { color: #15803d !important; }
.map-mark[data-state="correct"] .mark-halo { stroke-width: 2.5; }
.map-mark[data-state="incorrect"] { color: #dc2626 !important; }
.map-mark[data-state="incorrect"] .mark-halo { stroke-width: 2.5; }
.map-mark[data-state="edit"] { color: #4f46e5 !important; }
.map-mark[data-state="user"] { color: #7c3aed !important; }
`;

let markSeq = 0;

export class MapView {
  constructor(viewport, options = {}) {
    this.viewport = viewport;
    this.options = options;
    this.canvas = document.createElement('div');
    this.canvas.className = 'map-canvas';
    this.canvas.setAttribute('aria-hidden', 'false');
    this.viewport.insertBefore(this.canvas, this.viewport.firstChild);

    this.scene = null;
    this.overlay = null;
    this.drawLayer = null;
    this.markLayer = null;
    this.mapDef = null;
    this.mapDoc = null;
    this.W = 1;
    this.H = 1;
    this.entities = new Map();
    this.marks = new Map();
    this.marksVisible = true;
    this.drawingsVisible = true;
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.fitScale = 1;
    this.baseX = 0;
    this.baseY = 0;
    this.interaction = options.interaction || 'pan';
    this.pointers = new Map();
    this.panning = null;
    this.pinch = null;
    this.pointerDragged = false;
    this.suppressClickUntil = 0;
    this.lastTap = null;
    this.doubleTapDrag = null;
    this._fitFrame = 0;
    this._settleTimer = 0;
    this._renderFrame = 0;
    this._gestureTimer = 0;
    this._momentumFrame = 0;
    this._velocityX = 0;
    this._velocityY = 0;
    this._lastMoveTime = 0;
    this.interactivePointer = null;
    this.lastLayout = { w: 0, h: 0 };
    this.mapClickHandler = options.onMapClick || null;
    this.markScale = 1;
    this._initEvents();
    this._resizeObserver = new ResizeObserver(() => this.layout());
    this._resizeObserver.observe(this.viewport);
  }

  destroy() {
    this._eventAbort?.abort();
    this._resizeObserver?.disconnect();
    clearTimeout(this._settleTimer);
    clearTimeout(this._gestureTimer);
    if (this._renderFrame) cancelAnimationFrame(this._renderFrame);
    if (this._momentumFrame) cancelAnimationFrame(this._momentumFrame);
    if (this._fitFrame) cancelAnimationFrame(this._fitFrame);
    this._renderFrame = 0;
    this._momentumFrame = 0;
    this._fitFrame = 0;
    this.doubleTapDrag = null;
    if (this._labelEditor) {
      this._labelEditor.remove();
      this._labelEditor = null;
    }
    this.viewport.replaceChildren();
    this.marks.clear();
    this.entities.clear();
  }

  async load(mapDef, mapDoc, sceneText) {
    this.mapDef = mapDef;
    this.mapDoc = mapDoc;
    const parsed = new DOMParser().parseFromString(sceneText, 'image/svg+xml');
    const err = parsed.querySelector('parsererror');
    if (err) throw new Error('Mapový podklad sa nepodarilo načítať.');
    const svg = document.importNode(parsed.documentElement, true);
    svg.classList.add('map-scene');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.style.width = '100%';
    svg.style.height = '100%';
    svg.style.display = 'block';
    const vb = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number);
    if (vb.length === 4) {
      this.W = vb[2];
      this.H = vb[3];
    } else {
      this.W = mapDef.width || 1000;
      this.H = mapDef.height || 700;
    }

    this.canvas.replaceChildren();
    this.canvas.style.width = `${this.W}px`;
    this.canvas.style.height = `${this.H}px`;
    this.canvas.append(svg);

    this.overlay = document.createElementNS(SVG_NS, 'svg');
    this.overlay.classList.add('map-overlay');
    this.overlay.setAttribute('viewBox', `0 0 ${this.W} ${this.H}`);
    this.overlay.setAttribute('width', '100%');
    this.overlay.setAttribute('height', '100%');
    this.overlay.setAttribute('role', 'group');
    this.overlay.setAttribute('aria-label', 'Značky na mape');
    this.overlay.style.position = 'absolute';
    this.overlay.style.inset = '0';
    this.overlay.style.pointerEvents = 'none';
    this.overlay.style.overflow = 'visible';
    this.drawLayer = document.createElementNS(SVG_NS, 'g');
    this.drawLayer.classList.add('drawing-layer');
    this.guideLayer = document.createElementNS(SVG_NS, 'g');
    this.guideLayer.classList.add('guide-layer');
    this.markLayer = document.createElementNS(SVG_NS, 'g');
    this.markLayer.classList.add('mark-layer');
    this.overlay.append(this.drawLayer, this.guideLayer, this.markLayer);
    this.canvas.append(this.overlay);

    this.scene = svg;
    this.entities.clear();
    for (const el of svg.querySelectorAll('.map-entity')) {
      this.entities.set(el.getAttribute('data-entity'), el);
    }
    this.applyDocument();
    this.redrawDrawings();
    this.marks.clear();
    this.markLayer.replaceChildren();
    this.layout();
    return this;
  }

  /* ---------------------------------------------------------------- */
  /* document -> scene                                                */
  /* ---------------------------------------------------------------- */

  applyDocument() {
    if (!this.mapDoc) return;
    const byEntity = new Map();
    for (const node of this.mapDoc.getElementsByTagName('node')) {
      if (node.hasAttribute('entity')) byEntity.set(node.getAttribute('entity'), node);
    }
    for (const [name, el] of this.entities) {
      const node = byEntity.get(name);
      if (!node) {
        el.style.display = 'none';
        continue;
      }
      const visible = node.getAttribute('nodeVisible') === 'visible';
      el.style.display = visible ? '' : 'none';
      this.setEntityColor(name, node.getAttribute('nodeColor') || '#000000');
    }
  }

  hideAll() {
    for (const el of this.entities.values()) el.style.display = 'none';
  }

  showOnly(names) {
    const set = names instanceof Set ? names : new Set(names);
    for (const [name, el] of this.entities) {
      el.style.display = set.has(name) ? '' : 'none';
    }
  }

  setEntityVisible(name, visible) {
    const el = this.entities.get(name);
    if (el) el.style.display = visible ? '' : 'none';
  }

  isEntityVisible(name) {
    const el = this.entities.get(name);
    return !!el && el.style.display !== 'none';
  }

  setEntityColor(name, colorValue) {
    const el = this.entities.get(name);
    if (!el) return;
    const color = normalizeHex(colorValue) || '#000000';
    const mode = el.getAttribute('data-color-mode');
    if (mode === 'replace') {
      for (const path of el.querySelectorAll('[data-replace-fill]')) {
        const base = path.getAttribute('data-base-fill') || '#ffffff';
        if (!path.hasAttribute('data-base-fill-opacity')) {
          path.setAttribute('data-base-fill-opacity', path.getAttribute('fill-opacity') || '');
        }
        const baseOpacity = path.getAttribute('data-base-fill-opacity');
        if (color === '#010101') {
          path.setAttribute('fill', base);
          if (baseOpacity) path.setAttribute('fill-opacity', baseOpacity);
          else path.removeAttribute('fill-opacity');
        } else {
          path.setAttribute('fill', color);
          // A replacement colour from the .mef is drawn fully opaque, as
          // Editor máp 2 drew it.
          path.setAttribute('fill-opacity', '1');
        }
      }
    } else if (mode === 'add') {
      for (const path of el.querySelectorAll('[data-base-fill], [data-base-stroke]')) {
        if (path.hasAttribute('data-base-fill')) {
          path.setAttribute('fill', additive(path.getAttribute('data-base-fill'), color));
        }
        if (path.hasAttribute('data-base-stroke')) {
          path.setAttribute('stroke', additive(path.getAttribute('data-base-stroke'), color));
        }
      }
    } else if (mode === 'override') {
      for (const path of el.querySelectorAll('path, polygon, polyline, circle, ellipse, rect, line, text')) {
        if (solid(path.getAttribute('fill'))) path.setAttribute('fill', color);
        if (solid(path.getAttribute('stroke'))) path.setAttribute('stroke', color);
      }
    }
    el.setAttribute('data-color', color);
  }

  entityElement(name) {
    return this.entities.get(name) || null;
  }

  entityBBox(name) {
    const el = this.entities.get(name);
    if (!el) return null;
    try {
      return el.getBBox();
    } catch {
      return null;
    }
  }

  entityPosition(name) {
    const el = this.entities.get(name);
    const pos = el && el.querySelector(':scope > .entity-position');
    if (!pos) return { x: 0, y: 0 };
    const x = Number.parseFloat(el.getAttribute('data-x') || '0');
    const y = Number.parseFloat(el.getAttribute('data-y') || '0');
    return { x, y };
  }

  setEntityTranslation(name, x, y) {
    const el = this.entities.get(name);
    const pos = el && el.querySelector(':scope > .entity-position');
    if (!pos) return;
    const scale = el.querySelector(':scope > .entity-position > .entity-scale');
    const matrix = scale ? scale.getAttribute('transform') || '' : '';
    pos.setAttribute('transform', `translate(${x} ${y})`);
    el.setAttribute('data-x', x);
    el.setAttribute('data-y', y);
    // keep the scale child untouched (matrix is part of the original art)
    if (scale && !matrix) scale.setAttribute('transform', 'matrix(1,0,0,1,0,0)');
  }

  centerEntity(name) {
    const el = this.entities.get(name);
    if (!el) return;
    const bbox = this.entityBBox(name);
    if (!bbox) return;
    const orig = this.entityPosition(name);
    const dx = this.W / 2 - (bbox.x + bbox.width / 2);
    const dy = this.H / 2 - (bbox.y + bbox.height / 2);
    this.setEntityTranslation(name, orig.x + dx, orig.y + dy);
  }

  resetEntityPosition(name, origX, origY) {
    this.setEntityTranslation(name, origX, origY);
  }

  showBaseLayers(labels) {
    this.hideAll();
    const shown = showLabelsFromDoc(this.mapDoc, labels);
    for (const name of shown) this.setEntityVisible(name, true);
    return shown;
  }

  /* ---------------------------------------------------------------- */
  /* drawings                                                         */
  /* ---------------------------------------------------------------- */

  setDrawingList(drawingList) {
    this.drawingList = drawingList;
    this.redrawDrawings();
  }

  redrawDrawings() {
    if (!this.drawLayer) return;
    this.drawLayer.replaceChildren();
    const children = this.drawingList ? Array.from(this.drawingList.children) : [];
    for (const record of children) {
      if (record.tagName !== 'drawing') continue;
      this.drawLayer.append(this.createDrawingElement(record));
    }
  }

  createDrawingElement(record) {
    const type = record.getAttribute('type') || 'line';
    const sx = number(record.getAttribute('sx'));
    const sy = number(record.getAttribute('sy'));
    const cx = number(record.getAttribute('cx'));
    const cy = number(record.getAttribute('cy'));
    const fill = record.getAttribute('fill') === 'true';
    const color = hexFromValue(record.getAttribute('color'));
    const thickness = Math.max(0.5, number(record.getAttribute('thickness')));
    const common = {
      fill: fill && (type === 'rect' || type === 'oval') ? color : 'none',
      stroke: color,
      'stroke-width': thickness,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'pointer-events': 'none',
    };

    let el;
    if (type === 'rect') {
      el = svgEl('rect');
      el.setAttribute('x', Math.min(sx, cx));
      el.setAttribute('y', Math.min(sy, cy));
      el.setAttribute('width', Math.abs(cx - sx));
      el.setAttribute('height', Math.abs(cy - sy));
    } else if (type === 'oval') {
      el = svgEl('ellipse');
      el.setAttribute('cx', (sx + cx) / 2);
      el.setAttribute('cy', (sy + cy) / 2);
      el.setAttribute('rx', Math.abs(cx - sx) / 2);
      el.setAttribute('ry', Math.abs(cy - sy) / 2);
    } else if (type === 'free') {
      const xs = String(record.getAttribute('cx') || '').split(',').filter((v) => v !== '');
      const ys = String(record.getAttribute('cy') || '').split(',').filter((v) => v !== '');
      const d = [`M ${sx} ${sy}`];
      for (let i = 0; i < Math.max(xs.length, ys.length); i += 1) {
        if (xs[i] != null && ys[i] != null) d.push(`L ${xs[i]} ${ys[i]}`);
      }
      el = svgEl('path');
      el.setAttribute('d', d.join(' '));
    } else {
      el = svgEl('line');
      el.setAttribute('x1', sx);
      el.setAttribute('y1', sy);
      el.setAttribute('x2', cx);
      el.setAttribute('y2', cy);
    }
    for (const [key, value] of Object.entries(common)) el.setAttribute(key, String(value));
    el.classList.add('map-drawing');
    return el;
  }

  setDrawingsVisible(visible) {
    this.drawingsVisible = visible;
    if (this.drawLayer) this.drawLayer.style.display = visible ? '' : 'none';
  }

  /* ---------------------------------------------------------------- */
  /* marks                                                            */
  /* ---------------------------------------------------------------- */

  addMark(data) {
    const id = data.id || `mark-${++markSeq}`;
    const el = svgEl('g');
    el.classList.add('map-mark');
    el.setAttribute('data-mark-id', id);
    el.setAttribute('data-symbol', data.symbol || 'default');
    el.setAttribute('data-state', data.state || 'ask');
    el.setAttribute('data-label-placement', data.labelPlacement || 'right');
    el.style.color = MARK_COLORS[data.symbol] || MARK_COLORS.default;
    el.style.pointerEvents = 'all';

    const icon = svgEl('g');
    icon.classList.add('mark-icon');
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = `<circle class="mark-hit" r="15" fill="transparent"></circle><circle class="mark-halo" r="9.5" fill="#ffffff"></circle><g transform="translate(-8 -8)" class="mark-glyph">${MARK_ICONS[data.symbol] || MARK_ICONS.default}</g>`;
    el.append(icon);

    const label = svgEl('g');
    label.classList.add('mark-label');
    const stem = svgEl('line');
    stem.classList.add('mark-label-stem');
    const bg = svgEl('rect');
    bg.classList.add('mark-label-bg');
    bg.setAttribute('x', '13');
    bg.setAttribute('y', '-10');
    bg.setAttribute('height', '20');
    bg.setAttribute('rx', '6');
    bg.setAttribute('fill', 'rgba(255, 255, 255, 0.94)');
    bg.setAttribute('stroke', 'rgba(15, 23, 42, 0.16)');
    const text = svgEl('text');
    text.classList.add('mark-label-text');
    text.setAttribute('x', '20');
    text.setAttribute('y', '0');
    text.setAttribute('fill', '#0f172a');
    text.textContent = data.label || '';
    label.append(stem, bg, text);
    el.append(label);

    const mark = {
      id,
      el,
      icon,
      labelGroup: label,
      labelStem: stem,
      labelBg: bg,
      labelText: text,
      x: Number(data.x) || 0,
      y: Number(data.y) || 0,
      label: data.label || '',
      labelPlacement: data.labelPlacement || 'right',
      symbol: data.symbol || 'default',
      state: data.state || 'ask',
      labelVisible: data.labelVisible !== false,
      draggable: data.draggable === true,
      user: data.user === true,
      onClick: data.onClick || null,
      onMove: data.onMove || null,
      onLabelChange: data.onLabelChange || null,
      onContextMenu: data.onContextMenu || null,
      // A quiz pin must not name its object before the answer.
      ariaLabel: data.ariaLabel || '',
      meta: data.meta || {},
    };

    if (mark.draggable) {
      el.style.cursor = 'grab';
      this._bindMarkDrag(mark);
    } else if (mark.onClick) {
      el.style.cursor = 'pointer';
    }
    if (mark.onClick || mark.onLabelChange) {
      el.setAttribute('tabindex', '0');
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', mark.ariaLabel || `Značka: ${mark.label}`);
      el.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        if (mark.onClick) mark.onClick(mark, event);
        else this._editMarkLabel(mark);
      });
    }
    if (mark.onClick) {
      // A touch that starts on a marker cannot pan the map (the marker owns
      // the gesture), so make sure a deliberate drag does not become a tap.
      let tapGuard = null;
      let tapResetTimer = 0;
      el.addEventListener('pointerdown', (event) => {
        clearTimeout(tapResetTimer);
        tapGuard = {
          x: event.clientX,
          y: event.clientY,
          pointerType: event.pointerType || 'mouse',
          moved: false,
        };
      });
      el.addEventListener('pointermove', (event) => {
        if (!tapGuard) return;
        if (Math.hypot(event.clientX - tapGuard.x, event.clientY - tapGuard.y) > tapSlop(tapGuard.pointerType)) {
          tapGuard.moved = true;
        }
      });
      el.addEventListener('pointercancel', () => {
        if (tapGuard) tapGuard.moved = true;
      });
      el.addEventListener('pointerup', () => {
        tapResetTimer = setTimeout(() => {
          if (tapGuard) tapGuard.moved = false;
        }, 500);
      });
      el.addEventListener('click', (event) => {
        event.stopPropagation();
        const pointerClick = event.detail > 0;
        const gestureBlocked = pointerClick && (
          tapGuard?.moved
          || this.pointerDragged
          || performance.now() < this.suppressClickUntil
        );
        if (gestureBlocked) {
          if (tapGuard) tapGuard.moved = false;
          event.preventDefault();
          return;
        }
        tapGuard = null;
        mark.onClick(mark, event);
      });
    }
    if (mark.onLabelChange) {
      el.addEventListener('dblclick', (event) => {
        event.stopPropagation();
        event.preventDefault();
        this._editMarkLabel(mark);
      });
    }
    if (mark.onContextMenu) {
      el.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        event.stopPropagation();
        mark.onContextMenu(mark, event);
      });
    }

    this.markLayer.append(el);
    this.marks.set(id, mark);
    this._positionMark(mark);
    if (!mark.labelVisible) label.style.display = 'none';
    else this._measureMarkLabel(mark);
    this.updateMarkScale();
    return mark;
  }

  _bindMarkDrag(mark) {
    let drag = null;
    let cancelGesture = null;
    const stopGestureListener = () => {
      if (!cancelGesture) return;
      this.viewport.removeEventListener('map:gesturestart', cancelGesture);
      cancelGesture = null;
    };
    mark.el.addEventListener('pointerdown', (event) => {
      if (drag) return;
      if (event.button != null && event.button !== 0) return;
      event.preventDefault();
      const pt = this.toMapPoint(event.clientX, event.clientY);
      drag = { startX: pt.x, startY: pt.y, x: mark.x, y: mark.y, moved: false, pointerId: event.pointerId };
      this.beginInteractiveDrag(event.pointerId);
      try {
        mark.el.setPointerCapture?.(event.pointerId);
      } catch {}
      mark.el.style.cursor = 'grabbing';
      this.options.onMarkDragStart?.(mark);
      stopGestureListener();
      cancelGesture = () => {
        if (!drag) return;
        const { pointerId, x, y } = drag;
        drag = null;
        // A pinch cancels the drag, so put the marker back where it started.
        mark.x = x;
        mark.y = y;
        this._positionMark(mark);
        mark.el.style.cursor = 'grab';
        try {
          mark.el.releasePointerCapture?.(pointerId);
        } catch {}
        this.endInteractiveDrag(pointerId);
        stopGestureListener();
        this.options.onMarkDragCancel?.(mark);
      };
      this.viewport.addEventListener('map:gesturestart', cancelGesture);
    });
    mark.el.addEventListener('pointermove', (event) => {
      if (!drag) return;
      event.preventDefault();
      const pt = this.toMapPoint(event.clientX, event.clientY);
      const dx = pt.x - drag.startX;
      const dy = pt.y - drag.startY;
      if (Math.abs(dx) + Math.abs(dy) > 0.2) drag.moved = true;
      mark.x = clamp(drag.x + dx, -16, this.W + 16);
      mark.y = clamp(drag.y + dy, -16, this.H + 16);
      this._positionMark(mark);
    });
    const finish = (event) => {
      if (!drag) return;
      event?.preventDefault();
      const moved = drag.moved;
      const pointerId = drag.pointerId;
      drag = null;
      stopGestureListener();
      this.endInteractiveDrag(pointerId);
      mark.el.style.cursor = 'grab';
      try {
        mark.el.releasePointerCapture?.(event?.pointerId ?? pointerId);
      } catch {}
      if (moved) mark.onMove?.(mark);
      else mark.onClick?.(mark, event);
    };
    mark.el.addEventListener('pointerup', finish);
    mark.el.addEventListener('pointercancel', finish);
  }

  _positionMark(mark) {
    mark.el.setAttribute('transform', `translate(${mark.x} ${mark.y}) scale(${this.markScale})`);
    mark.el.setAttribute('data-x', mark.x);
    mark.el.setAttribute('data-y', mark.y);
  }

  _measureMarkLabel(mark) {
    if (!mark.labelVisible) return;
    const length = mark.labelText.getComputedTextLength?.() || Math.max(0, mark.label.length * 6.2);
    const width = Math.max(24, length + 18);
    const height = 21;
    const placement = mark.labelPlacement || 'right';
    mark.labelBg.setAttribute('width', String(width));
    mark.labelBg.setAttribute('height', String(height));
    mark.labelBg.setAttribute('rx', '7');

    if (placement === 'above' || placement === 'below') {
      const above = placement === 'above';
      const bgY = above ? -44 : 23;
      // Above/below callouts are centred on the point. Shift only the chip
      // when it would leave the viewport, so edge markers stay readable.
      const rect = this.viewport.getBoundingClientRect();
      const point = this.mapToScreen(mark.x, mark.y);
      const margin = 8;
      let offsetX = 0;
      if (point.x - width / 2 < rect.left + margin) {
        offsetX = rect.left + margin - (point.x - width / 2);
      } else if (point.x + width / 2 > rect.right - margin) {
        offsetX = rect.right - margin - (point.x + width / 2);
      }

      // Avoid placing a callout under the game HUD or result legend. The
      // chip can slide sideways while its stem keeps pointing at the spot.
      const obstacles = (this.options.labelObstacles?.() || []).filter(Boolean);
      const intersects = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      const chipTop = point.y + bgY;
      const chipAt = (dx) => ({
        left: point.x + dx - width / 2,
        right: point.x + dx + width / 2,
        top: chipTop,
        bottom: chipTop + height,
      });
      if (obstacles.length && obstacles.some((obstacle) => intersects(chipAt(offsetX), obstacle))) {
        const candidates = [];
        for (const obstacle of obstacles) {
          candidates.push(obstacle.right + 8 - (point.x - width / 2));
          candidates.push(obstacle.left - 8 - (point.x + width / 2));
        }
        for (const candidate of candidates) {
          const chip = chipAt(candidate);
          const insideViewport = chip.left >= rect.left + margin && chip.right <= rect.right - margin;
          if (insideViewport && !obstacles.some((obstacle) => intersects(chip, obstacle))) {
            offsetX = candidate;
            break;
          }
        }
      }
      mark.labelBg.setAttribute('x', String(offsetX - width / 2));
      mark.labelBg.setAttribute('y', String(bgY));
      mark.labelText.setAttribute('x', String(offsetX));
      mark.labelText.setAttribute('y', String(bgY + height / 2));
      mark.labelText.setAttribute('text-anchor', 'middle');
      mark.labelStem?.setAttribute('x1', '0');
      mark.labelStem?.setAttribute('x2', String(offsetX));
      mark.labelStem?.setAttribute('y1', above ? '-11' : '11');
      mark.labelStem?.setAttribute('y2', above ? '-24' : '24');
      return;
    }

    // An answer near the right edge gets its label on the other side.
    const rect = this.viewport.getBoundingClientRect();
    const answered = mark.state === 'correct' || mark.state === 'incorrect';
    const left = answered && rect.width > 0 && this.mapToScreen(mark.x, mark.y).x + 13 + width > rect.right - 8;
    mark.labelBg.setAttribute('x', String(left ? -13 - width : 13));
    mark.labelBg.setAttribute('y', '-10');
    mark.labelText.setAttribute('x', String(left ? -6 - width : 20));
    mark.labelText.setAttribute('y', '0');
    mark.labelText.setAttribute('text-anchor', 'start');
  }

  updateMark(markOrId, patch = {}) {
    const mark = typeof markOrId === 'string' ? this.marks.get(markOrId) : markOrId;
    if (!mark) return;
    if (patch.x != null) mark.x = patch.x;
    if (patch.y != null) mark.y = patch.y;
    if (patch.state != null) {
      mark.state = patch.state;
      mark.el.setAttribute('data-state', patch.state);
    }
    if (patch.label != null) {
      mark.label = patch.label;
      mark.labelText.textContent = patch.label;
    }
    if (patch.ariaLabel != null) mark.ariaLabel = patch.ariaLabel;
    if ((patch.label != null || patch.ariaLabel != null) && mark.el.hasAttribute('aria-label')) {
      mark.el.setAttribute('aria-label', mark.ariaLabel || `Značka: ${mark.label}`);
    }
    if (patch.labelVisible != null) {
      mark.labelVisible = !!patch.labelVisible;
      mark.labelGroup.style.display = mark.labelVisible ? '' : 'none';
    }
    if (patch.labelPlacement != null) {
      mark.labelPlacement = patch.labelPlacement;
      mark.el.setAttribute('data-label-placement', patch.labelPlacement);
    }
    this._positionMark(mark);
    this._measureMarkLabel(mark);
  }

  removeMark(markOrId) {
    const mark = typeof markOrId === 'string' ? this.marks.get(markOrId) : markOrId;
    if (!mark) return;
    mark.el.remove();
    this.marks.delete(mark.id);
  }

  clearMarks() {
    this.markLayer.replaceChildren();
    this.marks.clear();
    this.clearGuides();
  }

  addGuide({ x1, y1, x2, y2, className = '' } = {}) {
    if (!this.guideLayer) return null;
    const line = svgEl('line');
    line.classList.add('map-guide');
    if (className) line.classList.add(className);
    line.setAttribute('x1', String(Number(x1) || 0));
    line.setAttribute('y1', String(Number(y1) || 0));
    line.setAttribute('x2', String(Number(x2) || 0));
    line.setAttribute('y2', String(Number(y2) || 0));
    line.setAttribute('vector-effect', 'non-scaling-stroke');
    this.guideLayer.append(line);
    return line;
  }

  clearGuides() {
    this.guideLayer?.replaceChildren();
  }

  setMarksVisible(visible) {
    this.marksVisible = visible;
    if (this.markLayer) this.markLayer.style.display = visible ? '' : 'none';
  }

  updateMarkScale() {
    this.markScale = 1 / Math.max(0.001, this.fitScale * this.zoom);
    for (const mark of this.marks.values()) this._positionMark(mark);
    this._refreshPlacedLabels();
  }

  _refreshPlacedLabels() {
    for (const mark of this.marks.values()) {
      if (mark.labelPlacement === 'above' || mark.labelPlacement === 'below') {
        this._measureMarkLabel(mark);
      }
    }
  }

  beginLabelEdit(markOrId) {
    const mark = typeof markOrId === 'string' ? this.marks.get(markOrId) : markOrId;
    if (mark) this._editMarkLabel(mark);
  }

  focusPoint(cx, cy, zoomAtLeast = 2.2) {
    if (this.zoom < zoomAtLeast) this.setZoom(zoomAtLeast);
    const scale = this.fitScale * this.zoom;
    // Pan is measured from the centred view. Moving map point (cx, cy) to the
    // centre means offsetting the centred map by half its size in map units.
    this.panX = (this.W / 2 - cx) * scale;
    this.panY = (this.H / 2 - cy) * scale;
    this._clampPan();
    this._applyTransform();
  }

  focusEntity(name, zoomAtLeast = 2.2) {
    const bbox = this.entityBBox(name);
    if (!bbox) return;
    this.focusPoint(bbox.x + bbox.width / 2, bbox.y + bbox.height / 2, zoomAtLeast);
  }

  /**
   * Reveal every important point after an answer. Both the guess and the
   * correct location must stay on screen, so this zooms out only as much as
   * the pair requires and centres their bounding box. It never zooms in past
   * the player's current level, and it keeps that level when both points are
   * already comfortably visible.
   */
  revealPoints(points, {
    paddingX = 88,
    paddingY = 72,
    paddingTop = paddingY,
    paddingBottom = paddingY,
    duration = 260,
  } = {}) {
    if (!Array.isArray(points) || !points.length || !this.scene) return false;
    const rect = this.viewport.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return false;
    if (this.zoom <= 1.001) return false;

    const visible = points.every((point) => {
      const screen = this.mapToScreen(point.x, point.y);
      return (
        screen.x >= rect.left + paddingX
        && screen.x <= rect.right - paddingX
        && screen.y >= rect.top + paddingTop
        && screen.y <= rect.bottom - paddingBottom
      );
    });
    if (visible) return false;

    const xs = points.map((point) => Number(point.x));
    const ys = points.map((point) => Number(point.y));
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const bbox = { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    const targetZoom = fitBoundsZoom({
      bbox,
      viewport: { width: rect.width, height: rect.height },
      fitScale: this.fitScale,
      currentZoom: this.zoom,
      paddingX,
      paddingTop,
      paddingBottom,
    });
    // Centre the pair inside the usable area, not the raw viewport. This keeps
    // the answer clear of a docked bottom action without moving that action.
    const usableTop = rect.top + paddingTop;
    const usableBottom = rect.bottom - paddingBottom;
    const safeCenterY = usableTop + Math.max(0, usableBottom - usableTop) / 2;
    const viewportCenterY = rect.top + rect.height / 2;
    const scale = Math.max(0.00001, this.fitScale * targetZoom);
    const centerY = bbox.y + bbox.height / 2 + (viewportCenterY - safeCenterY) / scale;
    return this._animateCameraTo(
      { zoom: targetZoom, centerX: bbox.x + bbox.width / 2, centerY },
      duration
    );
  }

  /**
   * Animate a camera move in map space. Interpolating the map centre (rather
   * than screen-space pan) keeps the shot aimed at the same place while the
   * zoom changes, which is what makes a review zoom-out feel like one camera
   * movement instead of a pan and a zoom fighting each other.
   */
  _animateCameraTo({ zoom, centerX, centerY }, duration = 260) {
    if (!this.scene) return false;
    const targetZoom = clamp(Number(zoom) || this.zoom, MIN_MAP_ZOOM, MAX_MAP_ZOOM);
    const startZoom = this.zoom;
    const startScale = this.fitScale * startZoom;
    const startCenterX = this.W / 2 - this.panX / startScale;
    const startCenterY = this.H / 2 - this.panY / startScale;
    const targetScale = this.fitScale * targetZoom;
    const limits = this._panLimits(targetZoom);
    const targetPanX = clamp((this.W / 2 - centerX) * targetScale, -limits.maxX, limits.maxX);
    const targetPanY = clamp((this.H / 2 - centerY) * targetScale, -limits.maxY, limits.maxY);
    const targetCenterX = this.W / 2 - targetPanX / targetScale;
    const targetCenterY = this.H / 2 - targetPanY / targetScale;

    const moved = Math.abs(targetZoom - startZoom) > 0.001
      || Math.abs(targetCenterX - startCenterX) > 0.5
      || Math.abs(targetCenterY - startCenterY) > 0.5;
    if (!moved) return false;

    this._stopMomentum();
    this._clearSettleAnimation();
    const reduced = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      this.zoom = targetZoom;
      this.panX = targetPanX;
      this.panY = targetPanY;
      this._applyTransform();
      this._notifyZoom();
      return false;
    }

    const startedAt = performance.now();
    this._beginGesture();
    const step = (now) => {
      const progress = Math.min(1, Math.max(0, (now - startedAt) / duration));
      const eased = 1 - ((1 - progress) ** 3);
      this.zoom = startZoom + (targetZoom - startZoom) * eased;
      const centerXNow = startCenterX + (targetCenterX - startCenterX) * eased;
      const centerYNow = startCenterY + (targetCenterY - startCenterY) * eased;
      const scale = this.fitScale * this.zoom;
      this.panX = (this.W / 2 - centerXNow) * scale;
      this.panY = (this.H / 2 - centerYNow) * scale;
      this._clampPan();
      this._applyTransform();
      this._notifyZoom();
      if (progress < 1) {
        this._fitFrame = requestAnimationFrame(step);
        return;
      }
      this._fitFrame = 0;
      this.zoom = targetZoom;
      this.panX = targetPanX;
      this.panY = targetPanY;
      this._clampPan();
      this._applyTransform();
      this._notifyZoom();
      this._endGestureSoon();
    };
    this._fitFrame = requestAnimationFrame(step);
    return true;
  }

  _editMarkLabel(mark) {
    if (!mark.onLabelChange || this._labelEditor) return;
    const rect = mark.labelGroup.getBoundingClientRect();
    const input = document.createElement('input');
    input.className = 'mark-label-input';
    input.id = 'editor-mark-label-input';
    input.name = 'markLabel';
    input.setAttribute('aria-label', 'Názov značky');
    input.type = 'text';
    input.value = mark.label;
    input.maxLength = 60;
    input.style.position = 'fixed';
    input.style.left = `${Math.max(8, rect.left)}px`;
    input.style.top = `${Math.max(8, rect.top)}px`;
    input.style.width = `${Math.max(140, rect.width + 30)}px`;
    input.style.zIndex = '10000';
    document.body.append(input);
    this._labelEditor = input;
    let cancelled = false;
    input.focus();
    input.select();
    const commit = () => {
      if (!this._labelEditor) return;
      const value = input.value.trim();
      this._labelEditor = null;
      input.remove();
      if (!cancelled && value && value !== mark.label) {
        this.updateMark(mark, { label: value });
        mark.onLabelChange(mark, value);
      }
    };
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        commit();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        cancelled = true;
        commit();
      }
    });
    input.addEventListener('blur', commit);
  }

  /* ---------------------------------------------------------------- */
  /* viewport, zoom and pan                                           */
  /* ---------------------------------------------------------------- */

  _initEvents() {
    this._eventAbort = new AbortController();
    const { signal } = this._eventAbort;
    this.viewport.addEventListener('pointerdown', (event) => this._onPointerDown(event), { signal });
    // Window-level move/up keeps a drag alive when the finger leaves the map
    // or when a touch started on a marker. Markers must remain part of pinch
    // and pan gestures instead of swallowing them.
    window.addEventListener('pointermove', (event) => this._onPointerMove(event), { signal });
    window.addEventListener('pointerup', (event) => this._onPointerUp(event), { signal });
    window.addEventListener('pointercancel', (event) => this._onPointerCancel(event), { signal });
    window.addEventListener('blur', () => this._onPointerCancel(), { signal });
    this.viewport.addEventListener('wheel', (event) => this._onWheel(event), { passive: false, signal });
    this.viewport.addEventListener('dblclick', (event) => this._onDoubleClick(event), { signal });
    this.viewport.addEventListener('contextmenu', (event) => {
      // Always suppress the browser menu while working with the map. Editor
      // markers install their own contextmenu handler and open the app menu.
      event.preventDefault();
    }, { signal });
  }

  beginInteractiveDrag(pointerId) {
    this.interactivePointer = pointerId;
  }

  endInteractiveDrag(pointerId) {
    if (this.interactivePointer === pointerId) this.interactivePointer = null;
  }

  _beginGesture() {
    clearTimeout(this._gestureTimer);
    this.canvas?.classList.add('is-gesturing');
  }

  _endGestureSoon() {
    clearTimeout(this._gestureTimer);
    this._gestureTimer = setTimeout(() => {
      this.canvas?.classList.remove('is-gesturing');
    }, 180);
  }

  _requestRender() {
    if (this._renderFrame) return;
    this._renderFrame = requestAnimationFrame(() => {
      this._renderFrame = 0;
      this._applyTransform();
      this._notifyZoom();
    });
  }

  _flushRender() {
    if (this._renderFrame) cancelAnimationFrame(this._renderFrame);
    this._renderFrame = 0;
    if (!this.scene) return;
    this._applyTransform();
    this._notifyZoom();
  }

  _onPointerDown(event) {
    if (event.target.closest('.zoom-controls, button, a, input, select, textarea, label')) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.pointerType !== 'mouse') event.preventDefault();
    this._stopMomentum();
    this._clearSettleAnimation();
    this._beginGesture();
    // A fresh contact after every finger was lifted is a deliberate new tap;
    // do not make the user wait for the previous gesture's safety window.
    if (this.pointers.size === 0) this.suppressClickUntil = 0;
    const markTarget = event.target.closest('.map-mark');
    const mark = markTarget ? this.marks.get(markTarget.getAttribute('data-mark-id')) : null;
    const startedOnMark = Boolean(mark && (mark.onClick || mark.onMove || mark.draggable));
    const interactive = this.interactivePointer === event.pointerId;
    this.pointers.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
      pointerType: event.pointerType || 'mouse',
      startedOnMark,
    });

    const canDoubleTap = this.interaction === 'pan' || this.interaction === 'click';
    // In click mode (Aim!) the 200 ms window stays just inside the 210 ms
    // answer timer in classic-activities.js. The second tap cancels the
    // pending answer before it can commit.
    const doubleTap = canDoubleTap
      && event.pointerType !== 'mouse'
      && !startedOnMark
      && !interactive
      && this.pointers.size === 1
      && isDoubleTap(this.lastTap, {
        x: event.clientX,
        y: event.clientY,
        time: performance.now(),
      }, { maxDelay: this.interaction === 'click' ? 200 : 320, slop: 30 });
    if (doubleTap) {
      // A second tap can either become a normal double-tap zoom on release or,
      // as in Google Maps, a continuous one-finger zoom when the finger slides.
      this.panning = null;
      this.doubleTapDrag = {
        startX: event.clientX,
        startY: event.clientY,
        startZoom: this.zoom,
        anchor: { x: event.clientX, y: event.clientY },
        pointerId: event.pointerId,
        moved: false,
        slop: tapSlop(event.pointerType),
      };
      this.lastTap = null;
      this.pointerDragged = false;
      this.suppressClickUntil = performance.now() + 260;
      this.viewport.dispatchEvent(new CustomEvent('map:doubletapstart', { bubbles: true }));
      return;
    }

    if (this.pointers.size === 1) {
      if (interactive) {
        // A drag handle owns the single finger, but the same pointer still
        // participates if a second finger starts a pinch.
        this.panning = null;
        this.pointerDragged = false;
      } else {
        this.panning = {
          startX: event.clientX,
          startY: event.clientY,
          panX: this.panX,
          panY: this.panY,
          moved: false,
          slop: tapSlop(event.pointerType),
          pointerType: event.pointerType || 'mouse',
          startedOnMark,
          offsetX: 0,
          offsetY: 0,
          lastTime: performance.now(),
        };
        this.pointerDragged = false;
        this._velocityX = 0;
        this._velocityY = 0;
        this._lastMoveTime = performance.now();
      }
    } else if (this.pointers.size === 2) {
      this.panning = null;
      this.doubleTapDrag = null;
      const [a, b] = [...this.pointers.values()];
      const startMidpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const anchor = this.toMapPoint(startMidpoint.x, startMidpoint.y);
      const startDistance = Math.hypot(a.x - b.x, a.y - b.y);
      this.pinch = {
        distance: startDistance,
        // If the fingers land very close together, wait until they are far
        // enough apart before enabling zoom. This avoids a 10x jump from a
        // couple of pixels of unintended movement.
        pending: startDistance < 24,
        zoom: this.zoom,
        startMidpoint,
        anchorMapX: anchor.x,
        anchorMapY: anchor.y,
        fitScale: this.fitScale,
        viewportRect: this.viewport.getBoundingClientRect(),
      };
      this.pointerDragged = true;
      this.suppressClickUntil = performance.now() + 220;
      this.lastTap = null;
      this.interactivePointer = null;
      this.viewport.dispatchEvent(new CustomEvent('map:gesturestart', { bubbles: true }));
    }
  }

  _onPointerMove(event) {
    if (!this.pointers.has(event.pointerId)) return;
    this.pointers.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
      pointerType: event.pointerType || this.pointers.get(event.pointerId)?.pointerType || 'mouse',
    });

    if (this.doubleTapDrag && this.doubleTapDrag.pointerId === event.pointerId) {
      const drag = this.doubleTapDrag;
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) > drag.slop) {
        drag.moved = true;
        this.pointerDragged = true;
        this.suppressClickUntil = performance.now() + 260;
      }
      if (!drag.moved) return;
      event.preventDefault();
      this.setZoom(oneFingerZoomTarget(drag.startZoom, dy), drag.anchor);
      return;
    }

    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (this.pinch.pending) {
        if (distance < 24) return;
        const anchor = this.toMapPoint(midpoint.x, midpoint.y);
        this.pinch = {
          ...this.pinch,
          pending: false,
          distance,
          zoom: this.zoom,
          startMidpoint: midpoint,
          anchorMapX: anchor.x,
          anchorMapY: anchor.y,
          fitScale: this.fitScale,
          viewportRect: this.viewport.getBoundingClientRect(),
        };
        return;
      }
      const next = pinchView({
        startZoom: this.pinch.zoom,
        startDistance: this.pinch.distance,
        currentDistance: distance,
        fitScale: this.pinch.fitScale,
        startMidpoint: this.pinch.startMidpoint,
        currentMidpoint: midpoint,
        viewportLeft: this.pinch.viewportRect.left,
        viewportTop: this.pinch.viewportRect.top,
        mapWidth: this.W,
        mapHeight: this.H,
        viewportWidth: this.lastLayout.w,
        viewportHeight: this.lastLayout.h,
        anchorMapX: this.pinch.anchorMapX,
        anchorMapY: this.pinch.anchorMapY,
        minZoom: MIN_MAP_ZOOM,
        maxZoom: MAX_MAP_ZOOM,
      });
      this.zoom = next.zoom;
      this.panX = next.panX;
      this.panY = next.panY;
      this.suppressClickUntil = performance.now() + 220;
      this._clampPan();
      this._requestRender();
      return;
    }
    if (!this.panning) return;
    const dx = event.clientX - this.panning.startX;
    const dy = event.clientY - this.panning.startY;
    const distance = Math.hypot(dx, dy);
    const now = performance.now();
    if (!this.panning.moved && distance > (this.panning.slop ?? 6)) {
      this.panning.moved = true;
      // Remove the touch-slop dead zone from the first pan frame so the map
      // starts moving from zero instead of jumping 10–12 px.
      const scale = (this.panning.slop ?? 6) / distance;
      this.panning.offsetX = dx * scale;
      this.panning.offsetY = dy * scale;
      this.pointerDragged = true;
      this.suppressClickUntil = now + 180;
      this.lastTap = null;
      this.panning.lastTime = now;
      this.viewport.dispatchEvent(new CustomEvent('map:gesturestart', { bubbles: true }));
    }
    if (this.panning.moved && this.interaction !== 'draw') {
      if (this.zoom <= 1.001) {
        // The fitted map is a fixed plate. Keep the tap/drag guard active so
        // the gesture cannot count as an answer, but do not move the map.
        this.panX = 0;
        this.panY = 0;
        this._velocityX = 0;
        this._velocityY = 0;
        this._requestRender();
        return;
      }
      const beforeX = this.panX;
      const beforeY = this.panY;
      const elapsed = Math.max(8, now - (this.panning.lastTime || now - 16));
      const rawX = this.panning.panX + dx - this.panning.offsetX;
      const rawY = this.panning.panY + dy - this.panning.offsetY;
      // Follow the finger one-to-one inside the map. At the edge, and on an
      // axis where the map is smaller than the viewport, use a short elastic
      // overscroll that snaps back on release — the photos-app behaviour.
      this.panX = this._elasticClamp(rawX, this._panLimits().maxX, this.lastLayout.w);
      this.panY = this._elasticClamp(rawY, this._panLimits().maxY, this.lastLayout.h);
      const vx = (this.panX - beforeX) / elapsed;
      const vy = (this.panY - beforeY) / elapsed;
      // Blend a little so a single jittery frame does not decide the throw.
      this._velocityX = this._velocityX * 0.55 + vx * 0.45;
      this._velocityY = this._velocityY * 0.55 + vy * 0.45;
      this.panning.lastTime = now;
      this._requestRender();
    }
  }

  _elasticClamp(value, max, viewportSize) {
    const limit = Math.max(0, Number(max) || 0);
    const bound = Math.min(96, Math.max(42, viewportSize * 0.16));
    if (limit === 0) return clamp(value * 0.3, -bound, bound);
    const magnitude = Math.abs(value);
    if (magnitude <= limit) return value;
    return Math.sign(value) * Math.min(limit + (magnitude - limit) * 0.16, limit + bound);
  }

  _stopMomentum() {
    if (this._momentumFrame) cancelAnimationFrame(this._momentumFrame);
    this._momentumFrame = 0;
    this._velocityX = 0;
    this._velocityY = 0;
  }

  _startMomentum() {
    const speed = Math.hypot(this._velocityX, this._velocityY);
    const { maxX, maxY } = this._panLimits();
    const outOfBounds = Math.abs(this.panX) > maxX + 0.5 || Math.abs(this.panY) > maxY + 0.5;
    if (speed < 0.08 || outOfBounds) {
      this._settlePan();
      return;
    }
    this._beginGesture();
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(34, Math.max(0, now - last));
      last = now;
      if (dt === 0 || !this.scene) {
        this._momentumFrame = 0;
        return;
      }
      const beforeX = this.panX;
      const beforeY = this.panY;
      this.panX += this._velocityX * dt;
      this.panY += this._velocityY * dt;
      this._clampPan();
      const clampedX = Math.abs(this.panX - beforeX - this._velocityX * dt) > 0.5;
      const clampedY = Math.abs(this.panY - beforeY - this._velocityY * dt) > 0.5;
      if (clampedX) this._velocityX = 0;
      if (clampedY) this._velocityY = 0;
      // 0.94 per 16.7 ms gives a short, predictable glide.
      const friction = Math.pow(0.94, dt / 16.7);
      this._velocityX *= friction;
      this._velocityY *= friction;
      this._applyTransform();
      if (Math.hypot(this._velocityX, this._velocityY) < 0.015) {
        this._momentumFrame = 0;
        this._velocityX = 0;
        this._velocityY = 0;
        this._endGestureSoon();
        this._settlePan();
        return;
      }
      this._momentumFrame = requestAnimationFrame(step);
    };
    this._momentumFrame = requestAnimationFrame(step);
  }

  _onPointerUp(event) {
    if (!this.pointers.has(event.pointerId)) return;
    const wasPinching = Boolean(this.pinch);
    const pointerType = this.pointers.get(event.pointerId)?.pointerType || event.pointerType || 'mouse';
    this.pointers.delete(event.pointerId);
    this.endInteractiveDrag(event.pointerId);
    this._flushRender();
    if (this.pointers.size === 0) this._endGestureSoon();

    if (this.doubleTapDrag && this.doubleTapDrag.pointerId === event.pointerId) {
      const drag = this.doubleTapDrag;
      this.doubleTapDrag = null;
      this.lastTap = null;
      if (!drag.moved) {
        this._lastTouchDoubleTapAt = performance.now();
        this._zoomFromDoubleTap({ x: event.clientX, y: event.clientY });
      } else {
        this.pointerDragged = true;
        this.suppressClickUntil = performance.now() + 260;
      }
      return;
    }

    if (this.pinch && this.pointers.size < 2) {
      this.pinch = null;
      this.pointerDragged = true;
      this.suppressClickUntil = performance.now() + 220;
      this._velocityX = 0;
      this._velocityY = 0;
      const remaining = [...this.pointers.values()][0];
      if (remaining) {
        this.panning = {
          startX: remaining.x,
          startY: remaining.y,
          panX: this.panX,
          panY: this.panY,
          moved: false,
          slop: tapSlop(remaining.pointerType),
          pointerType: remaining.pointerType,
          offsetX: 0,
          offsetY: 0,
          lastTime: performance.now(),
        };
      } else {
        this._settlePan();
      }
    }
    if (this.panning) {
      const wasDrag = this.panning.moved;
      const startedOnMark = this.panning.startedOnMark;
      this.panning = null;
      if (wasDrag) this._startMomentum();
      const now = performance.now();
      if (!startedOnMark && !wasPinching && !wasDrag && !this.pointerDragged && now >= this.suppressClickUntil) {
        if (this.interaction === 'click') {
          const pt = this.toMapPoint(event.clientX, event.clientY);
          this.mapClickHandler?.(pt, event);
          this.viewport.dispatchEvent(new CustomEvent('map-click', {
            detail: { ...pt, originalEvent: event },
            bubbles: true,
          }));
          // The distance game commits a tap as an answer. Remember the contact
          // so a quick second tap can cancel that commit and become a zoom.
          if (pointerType !== 'mouse') {
            this.lastTap = { x: event.clientX, y: event.clientY, time: now };
          }
        } else if (this.interaction === 'pan' && pointerType === 'touch') {
          const tap = { x: event.clientX, y: event.clientY, time: now };
          if (isDoubleTap(this.lastTap, tap, { maxDelay: 320, slop: 30 })) {
            this.lastTap = null;
            this._lastTouchDoubleTapAt = now;
            this._zoomFromDoubleTap(tap);
            return;
          }
          this.lastTap = tap;
        }
      }
    }
  }

  _onPointerCancel(event) {
    if (event?.pointerId != null) {
      if (!this.pointers.has(event.pointerId)) return;
      this.pointers.delete(event.pointerId);
      this.endInteractiveDrag(event.pointerId);
    } else {
      this.pointers.clear();
      this.interactivePointer = null;
    }
    this._stopMomentum();
    this.panning = null;
    this.pinch = null;
    this.doubleTapDrag = null;
    this.pointerDragged = true;
    this.suppressClickUntil = performance.now() + 220;
    this._flushRender();
    this._endGestureSoon();
    this._settlePan();
  }

  _onWheel(event) {
    if (this.interaction === 'draw') return;
    event.preventDefault();
    this._stopMomentum();
    this._beginGesture();
    this._endGestureSoon();
    const factor = wheelZoomFactor(
      event.deltaY,
      event.deltaMode,
      event.ctrlKey,
      this.lastLayout.h || this.viewport.clientHeight || 800,
    );
    this.setZoom(this.zoom * factor, { x: event.clientX, y: event.clientY });
  }

  _onDoubleClick(event) {
    if (this.interaction !== 'pan') return;
    if (event.target.closest('.map-mark, .zoom-controls, button, a, input, select, textarea')) return;
    // A touch double tap already zooms on pointerup. Ignore the synthetic
    // dblclick that some browsers fire immediately afterwards.
    if (performance.now() - (this._lastTouchDoubleTapAt || 0) < 500) return;
    event.preventDefault();
    this._zoomFromDoubleTap({ x: event.clientX, y: event.clientY });
  }

  _zoomFromDoubleTap(point) {
    this.zoomAnimated(doubleTapTargetZoom(this.zoom), point);
  }

  layout() {
    if (!this.scene) return;
    // A running fit/pan animation keeps its own view values. Recomputing the
    // fitScale here is enough; cancelling would snap the map to the end state
    // whenever a HUD change or rotation resized the viewport mid-animation.
    const rect = this.viewport.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const padX = this.options.paddingX ?? 32;
    const padY = this.options.paddingY ?? 32;
    this.fitScale = Math.max(0.05, Math.min((w - padX) / this.W, (h - padY) / this.H));
    this.baseX = (w - this.W * this.fitScale) / 2;
    this.baseY = (h - this.H * this.fitScale) / 2;
    this.lastLayout = { w, h };
    this._applyTransform();
    this._notifyZoom();
  }

  _applyTransform() {
    if (this._renderFrame) {
      cancelAnimationFrame(this._renderFrame);
      this._renderFrame = 0;
    }
    const scale = this.fitScale * this.zoom;
    const w = this.lastLayout.w || this.viewport.clientWidth || 0;
    const h = this.lastLayout.h || this.viewport.clientHeight || 0;
    // Keep the map centred at every zoom level. `panX`/`panY` are offsets
    // from that centre, so zero always means "whole map centred" and the
    // pan limits are symmetric and reachable in both directions.
    const originX = (w - this.W * scale) / 2;
    const originY = (h - this.H * scale) / 2;
    this.canvas.style.transformOrigin = '0 0';
    this.canvas.style.transform = `translate(${originX + this.panX}px, ${originY + this.panY}px) scale(${scale})`;
    const markScale = 1 / Math.max(0.001, scale);
    if (Math.abs(markScale - this.markScale) > 0.0001) this.updateMarkScale();
    else this._refreshPlacedLabels();
    this.options.onTransform?.(this);
  }

  _notifyZoom() {
    const percent = this.percent();
    if (percent === this._lastZoomPercent) return;
    this._lastZoomPercent = percent;
    this.options.onZoom?.(this.zoom);
  }

  setZoom(zoom, anchorClient = null, { silent = false } = {}) {
    const next = clamp(zoom, MIN_MAP_ZOOM, MAX_MAP_ZOOM);
    if (Math.abs(next - this.zoom) < 0.0001) return;
    this._clearSettleAnimation();
    if (!anchorClient) {
      // Buttons and programmatic zooms behave like every map viewer: the
      // point under the middle of the viewport stays put.
      const rect = this.viewport.getBoundingClientRect();
      anchorClient = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
    const rect = this.viewport.getBoundingClientRect();
    const w = this.lastLayout.w || rect.width;
    const h = this.lastLayout.h || rect.height;
    const oldScale = this.fitScale * this.zoom;
    const px = anchorClient.x - rect.left;
    const py = anchorClient.y - rect.top;
    const oldOriginX = (w - this.W * oldScale) / 2;
    const oldOriginY = (h - this.H * oldScale) / 2;
    const mapX = (px - oldOriginX - this.panX) / oldScale;
    const mapY = (py - oldOriginY - this.panY) / oldScale;
    this.zoom = next;
    const newScale = this.fitScale * this.zoom;
    const newOriginX = (w - this.W * newScale) / 2;
    const newOriginY = (h - this.H * newScale) / 2;
    this.panX = px - newOriginX - mapX * newScale;
    this.panY = py - newOriginY - mapY * newScale;
    this._clampPan();
    this._applyTransform();
    if (!silent) this._notifyZoom();
  }

  /**
   * Smoothly zoom toward a screen anchor for double tap / double click. The
   * map point under the anchor stays under that anchor every frame, so the
   * gesture reads as one camera move instead of a one-frame jump.
   */
  zoomAnimated(targetZoom, anchorClient, duration = 220) {
    if (!this.scene) return false;
    const target = clamp(Number(targetZoom) || this.zoom, MIN_MAP_ZOOM, MAX_MAP_ZOOM);
    if (Math.abs(target - this.zoom) < 0.0001) return false;
    const rect = this.viewport.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return false;
    const anchor = anchorClient || {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    this._stopMomentum();
    this._clearSettleAnimation();
    const reduced = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      this.setZoom(target, anchor);
      return false;
    }

    const mapPoint = this.toMapPoint(anchor.x, anchor.y);
    const startZoom = this.zoom;
    const startedAt = performance.now();
    const applyZoom = (zoom) => {
      const w = this.lastLayout.w || rect.width;
      const h = this.lastLayout.h || rect.height;
      const scale = this.fitScale * zoom;
      const originX = (w - this.W * scale) / 2;
      const originY = (h - this.H * scale) / 2;
      this.zoom = zoom;
      this.panX = anchor.x - rect.left - originX - mapPoint.x * scale;
      this.panY = anchor.y - rect.top - originY - mapPoint.y * scale;
      this._clampPan();
      this._applyTransform();
      this._notifyZoom();
    };
    this._beginGesture();
    const step = (now) => {
      const progress = Math.min(1, Math.max(0, (now - startedAt) / duration));
      const eased = 1 - ((1 - progress) ** 3);
      applyZoom(startZoom + (target - startZoom) * eased);
      if (progress < 1) {
        this._fitFrame = requestAnimationFrame(step);
        return;
      }
      this._fitFrame = 0;
      applyZoom(target);
      this._endGestureSoon();
    };
    this._fitFrame = requestAnimationFrame(step);
    return true;
  }

  zoomIn(anchor = null) {
    this.setZoom(this.zoom * 1.25, anchor);
  }

  zoomOut(anchor = null) {
    this.setZoom(this.zoom / 1.25, anchor);
  }

  panBy(dx, dy) {
    if (!this.scene) return;
    this._clearSettleAnimation();
    this.panX += Number(dx) || 0;
    this.panY += Number(dy) || 0;
    this._clampPan();
    this._applyTransform();
  }

  fit() {
    this._clearSettleAnimation();
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this._applyTransform();
    this._notifyZoom();
  }

  /**
   * Smoothly return to the fitted view. Uses a short rAF animation rather than
   * a CSS transition so inverse-scaled markers stay anchored while zooming.
   * Reduced-motion users get the instant fit.
   */
  fitAnimated(duration = 240) {
    if (!this.scene) return false;
    this._stopMomentum();
    this._clearSettleAnimation();
    const fits = this.zoom <= 1.001 && Math.abs(this.panX) <= 0.5 && Math.abs(this.panY) <= 0.5;
    if (fits) return false;
    const reduced = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      this.fit();
      return false;
    }
    const startZoom = this.zoom;
    const startX = this.panX;
    const startY = this.panY;
    const startedAt = performance.now();
    this._beginGesture();
    const step = (now) => {
      const progress = Math.min(1, Math.max(0, (now - startedAt) / duration));
      const eased = 1 - ((1 - progress) ** 3);
      this.zoom = startZoom + (1 - startZoom) * eased;
      this.panX = startX * (1 - eased);
      this.panY = startY * (1 - eased);
      this._applyTransform();
      this._notifyZoom();
      if (progress < 1) {
        this._fitFrame = requestAnimationFrame(step);
        return;
      }
      this._fitFrame = 0;
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this._applyTransform();
      this._notifyZoom();
      this._endGestureSoon();
    };
    this._fitFrame = requestAnimationFrame(step);
    return true;
  }

  _panLimits(zoom = this.zoom) {
    if (!this.lastLayout.w) return { maxX: 0, maxY: 0 };
    // The default fitted view is fixed; panning starts only after zooming in.
    if (zoom <= 1.001) return { maxX: 0, maxY: 0 };
    const scale = this.fitScale * zoom;
    const mapW = this.W * scale;
    const mapH = this.H * scale;
    // Keep a generous part of the map reachable in every direction. This is
    // intentionally closer to a map canvas than a photo viewer: a pan must
    // never stop just because a pinch left the anchor near an edge. The home
    // button recentres the table, and at least a slice of the map always stays
    // visible so it cannot be lost.
    return canvasPanLimits({
      mapWidth: mapW,
      mapHeight: mapH,
      viewportWidth: this.lastLayout.w,
      viewportHeight: this.lastLayout.h,
    });
  }

  _clampPan() {
    const { maxX, maxY } = this._panLimits();
    this.panX = clamp(this.panX, -maxX, maxX);
    this.panY = clamp(this.panY, -maxY, maxY);
  }

  _clearSettleAnimation() {
    clearTimeout(this._settleTimer);
    this._settleTimer = 0;
    if (this._fitFrame) cancelAnimationFrame(this._fitFrame);
    this._fitFrame = 0;
    this.canvas.style.transition = '';
  }

  _settlePan() {
    this._stopMomentum();
    const beforeX = this.panX;
    const beforeY = this.panY;
    this._clampPan();
    if (Math.abs(beforeX - this.panX) < 0.1 && Math.abs(beforeY - this.panY) < 0.1) return;
    this.canvas.style.transition = 'transform 180ms cubic-bezier(0.2, 0.7, 0.3, 1)';
    this._applyTransform();
    clearTimeout(this._settleTimer);
    this._settleTimer = setTimeout(() => {
      this.canvas.style.transition = '';
      this._settleTimer = 0;
    }, 220);
  }

  toMapPoint(clientX, clientY) {
    if (!this.scene) return { x: 0, y: 0 };
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: clamp(((clientX - rect.left) / rect.width) * this.W, 0, this.W),
        y: clamp(((clientY - rect.top) / rect.height) * this.H, 0, this.H),
      };
    }
    return { x: 0, y: 0 };
  }

  mapToScreen(x, y) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: rect.left + (x / this.W) * rect.width,
      y: rect.top + (y / this.H) * rect.height,
    };
  }

  effectiveScale() {
    return this.fitScale * this.zoom;
  }

  percent() {
    return Math.round(this.effectiveScale() * 100);
  }

  /* ---------------------------------------------------------------- */
  /* export                                                           */
  /* ---------------------------------------------------------------- */

  buildExportSvg({ crop = 'all', includeMarks = true, includeDrawings = true, watermark = true, watermarkText = 'Mapík · mapik.adriansliacky.sk', credit = '', scale = 1 } = {}) {
    if (!this.scene) return '';
    let x = 0;
    let y = 0;
    let w = this.W;
    let h = this.H;
    if (crop === 'view') {
      const canvasRect = this.canvas.getBoundingClientRect();
      const viewRect = this.viewport.getBoundingClientRect();
      if (canvasRect.width > 0) {
        x = clamp(((viewRect.left - canvasRect.left) / canvasRect.width) * this.W, 0, this.W);
        y = clamp(((viewRect.top - canvasRect.top) / canvasRect.height) * this.H, 0, this.H);
        w = clamp((viewRect.width / canvasRect.width) * this.W, 1, this.W - x);
        h = clamp((viewRect.height / canvasRect.height) * this.H, 1, this.H - y);
      }
    }
    const out = document.createElementNS(SVG_NS, 'svg');
    out.setAttribute('xmlns', SVG_NS);
    out.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
    out.setAttribute('width', String(Math.round(w * scale)));
    out.setAttribute('height', String(Math.round(h * scale)));
    const bg = svgEl('rect');
    bg.setAttribute('x', String(x));
    bg.setAttribute('y', String(y));
    bg.setAttribute('width', String(w));
    bg.setAttribute('height', String(h));
    bg.setAttribute('fill', '#ffffff');
    out.append(bg);
    const sceneClone = this.scene.cloneNode(true);
    sceneClone.removeAttribute('class');
    sceneClone.setAttribute('width', '100%');
    sceneClone.setAttribute('height', '100%');
    out.append(sceneClone);

    if (includeDrawings) {
      const drawClone = this.drawLayer.cloneNode(true);
      drawClone.style.display = this.drawingsVisible ? '' : 'none';
      out.append(drawClone);
    }
    if (includeMarks) {
      const markClone = this.markLayer.cloneNode(true);
      markClone.style.display = '';
      for (const el of markClone.querySelectorAll('.map-mark')) {
        const mx = Number(el.getAttribute('data-x') || '0');
        const my = Number(el.getAttribute('data-y') || '0');
        el.setAttribute('transform', `translate(${mx} ${my})`);
      }
      out.append(markClone);
    }
    const stamp = [watermark ? watermarkText : '', credit].filter(Boolean).join(' · ');
    if (stamp) {
      const stampWidth = Math.max(150, stamp.length * 6.4 + 22);
      // A small crop must still show the whole credit, so shrink it to fit.
      const fit = Math.min(1, Math.max(1, w - 24) / stampWidth);
      const wm = svgEl('g');
      wm.setAttribute('transform', `translate(${x + w - 12} ${y + h - 12}) scale(${fit})`);
      wm.setAttribute('opacity', '0.92');
      const rect = svgEl('rect');
      rect.setAttribute('x', String(-stampWidth));
      rect.setAttribute('y', '-19');
      rect.setAttribute('width', String(stampWidth));
      rect.setAttribute('height', '24');
      rect.setAttribute('rx', '12');
      rect.setAttribute('fill', 'rgba(255,255,255,0.86)');
      const text = svgEl('text');
      text.setAttribute('x', '-8');
      text.setAttribute('y', '-2');
      text.setAttribute('text-anchor', 'end');
      text.setAttribute('font-family', '"Segoe UI", system-ui, sans-serif');
      text.setAttribute('font-size', '11');
      text.setAttribute('font-weight', '600');
      text.setAttribute('fill', '#334155');
      text.textContent = stamp;
      wm.append(rect, text);
      out.append(wm);
    }

    const style = document.createElementNS(SVG_NS, 'style');
    style.textContent = MARK_STYLE;
    out.insertBefore(style, out.firstChild);
    return new XMLSerializer().serializeToString(out);
  }
}

/* ------------------------------------------------------------------------- */
/* helpers                                                                   */
/* ------------------------------------------------------------------------- */

function svgEl(name) {
  return document.createElementNS(SVG_NS, name);
}

function number(value) {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function solid(color) {
  return normalizeHex(color) != null;
}

function additive(base, tint) {
  const b = normalizeHex(base);
  const t = normalizeHex(tint);
  if (!b || !t) return base;
  const br = Number.parseInt(b.slice(1, 3), 16);
  const bg = Number.parseInt(b.slice(3, 5), 16);
  const bb = Number.parseInt(b.slice(5, 7), 16);
  const tr = Number.parseInt(t.slice(1, 3), 16);
  const tg = Number.parseInt(t.slice(3, 5), 16);
  const tb = Number.parseInt(t.slice(5, 7), 16);
  return `#${hex2(Math.min(255, br + tr))}${hex2(Math.min(255, bg + tg))}${hex2(Math.min(255, bb + tb))}`;
}

function hex2(n) {
  return n.toString(16).padStart(2, '0');
}

function showLabelsFromDoc(mapDoc, labels) {
  const shown = new Set();
  if (!mapDoc || !labels) return shown;
  const all = [];
  const walk = (node) => {
    if (node.nodeType !== 1) return;
    if (node.tagName === 'node') all.push(node);
    for (const child of node.children) walk(child);
  };
  walk(mapDoc.documentElement);
  for (const label of labels) {
    for (const source of all) {
      if (source.getAttribute('label') !== label) continue;
      if (source.hasAttribute('entity')) shown.add(source.getAttribute('entity'));
      const addDesc = (node) => {
        for (const child of node.children) {
          if (child.tagName !== 'node') continue;
          if (child.hasAttribute('entity')) shown.add(child.getAttribute('entity'));
          addDesc(child);
        }
      };
      addDesc(source);
    }
  }
  return shown;
}
