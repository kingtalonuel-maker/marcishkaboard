(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SBoardCore = factory();
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function worldToScreen(wx, wy, camera) {
    return {
      x: wx * camera.zoom + camera.x,
      y: wy * camera.zoom + camera.y
    };
  }

  function screenToWorld(sx, sy, camera) {
    return {
      x: (sx - camera.x) / camera.zoom,
      y: (sy - camera.y) / camera.zoom
    };
  }

  function snapValue(val, step, enabled) {
    if (!enabled || !step) return val;
    return Math.round(val / step) * step;
  }

  function rotatePoint(px, py, cx, cy, angle) {
    if (!angle) return { x: px, y: py };
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const dx = px - cx;
    const dy = py - cy;
    return {
      x: cx + dx * cos - dy * sin,
      y: cy + dx * sin + dy * cos
    };
  }

  // Layers Helpers
  function ensureBoardLayers(board) {
    if (!board) return null;
    const migratedImages = [];
    if (Array.isArray(board.layers)) {
      const legacyTiles = board.layers.filter(l => l && l.kind === 'raster');
      for (const rl of legacyTiles) {
        if (rl.tiles && typeof rl.tiles === 'object') {
          for (const [key, src] of Object.entries(rl.tiles)) {
            if (!src) continue;
            const parts = String(key).split(',');
            const tx = Number(parts[0]);
            const ty = Number(parts[1]);
            if (parts.length !== 2 || !Number.isInteger(tx) || !Number.isInteger(ty)) continue;
            migratedImages.push({
              x: tx * 512,
              y: ty * 512,
              w: 512,
              h: 512,
              src,
              locked: Boolean(rl.locked)
            });
          }
        }
      }
      board.layers = board.layers.filter(l => l && l.kind !== 'raster');
    }
    if (!Array.isArray(board.layers) || board.layers.length === 0) {
      const vecId = uid();
      board.layers = [
        { id: vecId, name: 'Вектор', kind: 'vector', visible: true, locked: false, opacity: 1 }
      ];
      board.activeLayerId = vecId;
    }
    for (const layer of board.layers) {
      if (layer.visible === undefined) layer.visible = true;
      if (layer.locked === undefined) layer.locked = false;
      if (layer.opacity === undefined) layer.opacity = 1;
      layer.kind = 'vector';
      if ('tiles' in layer) delete layer.tiles;
      if (!layer.name) layer.name = 'Слой';
    }
    const layerIds = new Set(board.layers.map(l => l.id));
    if (!board.activeLayerId || !layerIds.has(board.activeLayerId)) {
      board.activeLayerId = board.layers[board.layers.length - 1].id;
    }
    const fallbackLayerId = board.layers[0].id;
    if (!Array.isArray(board.items)) board.items = [];
    for (const item of board.items) {
      if (!item.layerId || !layerIds.has(item.layerId)) {
        item.layerId = fallbackLayerId;
      }
    }
    for (const mi of migratedImages) {
      board.items.unshift({
        id: uid(),
        layerId: fallbackLayerId,
        type: 'image',
        x: mi.x,
        y: mi.y,
        w: mi.w,
        h: mi.h,
        src: mi.src,
        locked: mi.locked
      });
    }
    return board;
  }

  function getTargetVectorLayer(board) {
    if (!board || !Array.isArray(board.layers)) return null;
    const active = board.layers.find(l => l.id === board.activeLayerId);
    if (active) return active;
    for (let i = board.layers.length - 1; i >= 0; i--) {
      const l = board.layers[i];
      if (l.visible && !l.locked) return l;
    }
    return board.layers[board.layers.length - 1] || null;
  }

  function computeBoardContentBounds(board) {
    if (!board) return null;
    const visibleItems = (board.items || []).filter(it => isItemVisible(it, board));
    return computeContentBounds(visibleItems);
  }

  function getLayerMap(board) {
    const map = new Map();
    if (board && Array.isArray(board.layers)) {
      for (const l of board.layers) map.set(l.id, l);
    }
    return map;
  }

  function isItemVisible(item, board) {
    if (!board || !Array.isArray(board.layers)) return true;
    const layer = board.layers.find(l => l.id === item.layerId);
    return layer ? layer.visible !== false : true;
  }

  function isItemEditable(item, board) {
    if (!item || item.locked === true) return false;
    if (!board || !Array.isArray(board.layers)) return true;
    const layer = board.layers.find(l => l.id === item.layerId);
    if (!layer) return true;
    return layer.visible !== false && layer.locked !== true;
  }

  function getUnrotatedBounds(item, allItems, visited = new Set()) {
    if (!item) return { x: 0, y: 0, w: 0, h: 0 };

    if (item.type === 'stroke') {
      if (!item.points || item.points.length === 0) {
        return { x: 0, y: 0, w: 0, h: 0 };
      }
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of item.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      const pad = Math.max(6, (item.width || 4) / 2);
      return {
        x: minX - pad,
        y: minY - pad,
        w: Math.max(12, maxX - minX + pad * 2),
        h: Math.max(12, maxY - minY + pad * 2)
      };
    }

    if (item.type === 'connector') {
      const pts = resolveConnectorEndpoints(item, allItems || [], visited);
      const minX = Math.min(pts.x1, pts.x2);
      const minY = Math.min(pts.y1, pts.y2);
      const maxX = Math.max(pts.x1, pts.x2);
      const maxY = Math.max(pts.y1, pts.y2);
      return {
        x: minX - 6,
        y: minY - 6,
        w: Math.max(12, maxX - minX + 12),
        h: Math.max(12, maxY - minY + 12)
      };
    }

    if (item.type === 'shape') {
      const x = Math.min(item.x, item.x + item.w);
      const y = Math.min(item.y, item.y + item.h);
      const w = Math.abs(item.w);
      const h = Math.abs(item.h);
      return { x, y, w: Math.max(8, w), h: Math.max(8, h) };
    }

    const rawW = item.w !== undefined && item.w !== null ? item.w : 160;
    const rawH = item.h !== undefined && item.h !== null ? item.h : 40;
    const nx = rawW < 0 ? item.x + rawW : item.x;
    const ny = rawH < 0 ? item.y + rawH : item.y;
    return {
      x: nx,
      y: ny,
      w: Math.max(20, Math.abs(rawW)),
      h: Math.max(20, Math.abs(rawH))
    };
  }

  function getItemBounds(item, allItems, visited = new Set()) {
    const b = getUnrotatedBounds(item, allItems, visited);
    if (!item || !item.rotation || Math.abs(item.rotation) < 1e-6) return b;
    if (item.type === 'stroke' || item.type === 'connector') return b;

    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const corners = [
      rotatePoint(b.x, b.y, cx, cy, item.rotation),
      rotatePoint(b.x + b.w, b.y, cx, cy, item.rotation),
      rotatePoint(b.x + b.w, b.y + b.h, cx, cy, item.rotation),
      rotatePoint(b.x, b.y + b.h, cx, cy, item.rotation)
    ];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const c of corners) {
      if (c.x < minX) minX = c.x;
      if (c.y < minY) minY = c.y;
      if (c.x > maxX) maxX = c.x;
      if (c.y > maxY) maxY = c.y;
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  function getItemCenter(item, allItems, visited = new Set()) {
    const b = getItemBounds(item, allItems, visited);
    return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  }

  function getAnchorPoint(item, towardX, towardY, allItems, visited = new Set()) {
    const b = getItemBounds(item, allItems, visited);
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const dx = towardX - cx;
    const dy = towardY - cy;
    if (dx === 0 && dy === 0) return { x: cx, y: cy };

    if (Math.abs(dx) / Math.max(1, b.w) > Math.abs(dy) / Math.max(1, b.h)) {
      return { x: dx > 0 ? b.x + b.w : b.x, y: cy };
    } else {
      return { x: cx, y: dy > 0 ? b.y + b.h : b.y };
    }
  }

  function resolveConnectorEndpoints(connector, allItems, visited = new Set()) {
    let x1 = connector.x1;
    let y1 = connector.y1;
    let x2 = connector.x2;
    let y2 = connector.y2;

    if (visited.has(connector.id)) {
      return { x1, y1, x2, y2 };
    }
    const nextVisited = new Set(visited);
    nextVisited.add(connector.id);

    const items = allItems || [];
    const startItem = connector.startId && !nextVisited.has(connector.startId)
      ? items.find(i => i.id === connector.startId)
      : null;
    const endItem = connector.endId && !nextVisited.has(connector.endId)
      ? items.find(i => i.id === connector.endId)
      : null;

    const targetForStart = endItem ? getItemCenter(endItem, items, nextVisited) : { x: x2, y: y2 };
    const targetForEnd = startItem ? getItemCenter(startItem, items, nextVisited) : { x: x1, y: y1 };

    if (startItem) {
      const a = getAnchorPoint(startItem, targetForStart.x, targetForStart.y, items, nextVisited);
      x1 = a.x;
      y1 = a.y;
    }
    if (endItem) {
      const a = getAnchorPoint(endItem, targetForEnd.x, targetForEnd.y, items, nextVisited);
      x2 = a.x;
      y2 = a.y;
    }
    return { x1, y1, x2, y2 };
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    if (dx === 0 && dy === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy);
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function cubicBezierPoint(p0, p1, p2, p3, t) {
    const mt = 1 - t;
    const mt2 = mt * mt;
    const t2 = t * t;
    return {
      x: mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x,
      y: mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y
    };
  }

  function hitTestShapeOutline(item, wx, wy, tol) {
    const b = getUnrotatedBounds(item);
    const left = b.x;
    const top = b.y;
    const right = b.x + b.w;
    const bottom = b.y + b.h;
    const cx = left + b.w / 2;
    const cy = top + b.h / 2;
    const edgeTol = tol + (item.width || 3) / 2;

    if (item.shape === 'ellipse') {
      const rx = Math.max(4, b.w / 2);
      const ry = Math.max(4, b.h / 2);
      const dx = wx - cx;
      const dy = wy - cy;
      const nx = dx / rx;
      const ny = dy / ry;
      const norm = Math.hypot(nx, ny);
      if (norm === 0) return Math.min(rx, ry) <= edgeTol;
      const grad = Math.hypot(dx / (rx * rx), dy / (ry * ry));
      const approxDist = Math.abs(norm - 1) * (norm / Math.max(1e-9, grad));
      return approxDist <= edgeTol;
    }

    if (item.shape === 'triangle') {
      const pts = [[cx, top], [right, bottom], [left, bottom]];
      return (
        distToSegment(wx, wy, pts[0][0], pts[0][1], pts[1][0], pts[1][1]) <= edgeTol ||
        distToSegment(wx, wy, pts[1][0], pts[1][1], pts[2][0], pts[2][1]) <= edgeTol ||
        distToSegment(wx, wy, pts[2][0], pts[2][1], pts[0][0], pts[0][1]) <= edgeTol
      );
    }

    if (item.shape === 'diamond') {
      const pts = [[cx, top], [right, cy], [cx, bottom], [left, cy]];
      for (let i = 0; i < 4; i++) {
        const nxt = (i + 1) % 4;
        if (distToSegment(wx, wy, pts[i][0], pts[i][1], pts[nxt][0], pts[nxt][1]) <= edgeTol) return true;
      }
      return false;
    }

    if (item.shape === 'hexagon') {
      const rx = b.w / 2;
      const ry = b.h / 2;
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
      }
      for (let i = 0; i < 6; i++) {
        const nxt = (i + 1) % 6;
        if (distToSegment(wx, wy, pts[i][0], pts[i][1], pts[nxt][0], pts[nxt][1]) <= edgeTol) return true;
      }
      return false;
    }

    if (item.shape === 'star') {
      const rx = b.w / 2;
      const ry = b.h / 2;
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI / 5) * i - Math.PI / 2;
        const rMul = i % 2 === 0 ? 1 : 0.42;
        pts.push([cx + rx * rMul * Math.cos(a), cy + ry * rMul * Math.sin(a)]);
      }
      for (let i = 0; i < 10; i++) {
        const nxt = (i + 1) % 10;
        if (distToSegment(wx, wy, pts[i][0], pts[i][1], pts[nxt][0], pts[nxt][1]) <= edgeTol) return true;
      }
      return false;
    }

    return (
      distToSegment(wx, wy, left, top, right, top) <= edgeTol ||
      distToSegment(wx, wy, right, top, right, bottom) <= edgeTol ||
      distToSegment(wx, wy, right, bottom, left, bottom) <= edgeTol ||
      distToSegment(wx, wy, left, bottom, left, top) <= edgeTol
    );
  }

  function hitTestItem(item, wx, wy, zoom = 1, allItems = [], options = null) {
    const tol = 8 / Math.max(0.1, zoom);
    const outlineOnly = options && options.outlineOnlyUnfilled;

    if (item.type === 'stroke') {
      const pts = item.points || [];
      const radius = ((item.width || 4) * (item.alpha < 1 ? 3 : 1)) / 2 + tol;
      for (let i = 0; i < pts.length - 1; i++) {
        if (distToSegment(wx, wy, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) <= radius) {
          return true;
        }
      }
      if (pts.length === 1) {
        return Math.hypot(wx - pts[0].x, wy - pts[0].y) <= radius;
      }
      return false;
    }

    if (item.type === 'connector') {
      const { x1, y1, x2, y2 } = resolveConnectorEndpoints(item, allItems);
      const dx = x2 - x1;
      const p0 = { x: x1, y: y1 };
      const p1 = { x: x1 + dx * 0.5, y: y1 };
      const p2 = { x: x1 + dx * 0.5, y: y2 };
      const p3 = { x: x2, y: y2 };
      const threshold = tol + (item.width || 3) / 2;
      const steps = 20;
      let prev = p0;
      for (let i = 1; i <= steps; i++) {
        const curr = cubicBezierPoint(p0, p1, p2, p3, i / steps);
        if (distToSegment(wx, wy, prev.x, prev.y, curr.x, curr.y) <= threshold) {
          return true;
        }
        prev = curr;
      }
      return false;
    }

    // Transform pointer into item's unrotated coordinate space when rotated
    const ub = getUnrotatedBounds(item, allItems);
    let tx = wx;
    let ty = wy;
    if (item.rotation && Math.abs(item.rotation) > 1e-6) {
      const rotated = rotatePoint(wx, wy, ub.x + ub.w / 2, ub.y + ub.h / 2, -item.rotation);
      tx = rotated.x;
      ty = rotated.y;
    }

    if (item.type === 'shape' && (item.shape === 'line' || item.shape === 'arrow' || item.shape === 'doubleArrow')) {
      return distToSegment(tx, ty, item.x, item.y, item.x + item.w, item.y + item.h) <= tol + (item.width || 4) / 2;
    }

    if (item.type === 'shape' && outlineOnly && !item.fill) {
      return hitTestShapeOutline(item, tx, ty, tol);
    }

    if (item.type === 'frame') {
      const hs = item.headerScale || 1;
      const badgeW = Math.max(80 * hs, ((item.title || 'Фрейм').length * 8.5 * hs) + 20 * hs);
      const inBadge = tx >= ub.x - tol && tx <= ub.x + badgeW + tol && ty >= ub.y - 28 * hs - tol && ty <= ub.y;
      if (inBadge) return true;
      if (outlineOnly) {
        return (
          distToSegment(tx, ty, ub.x, ub.y, ub.x + ub.w, ub.y) <= tol ||
          distToSegment(tx, ty, ub.x + ub.w, ub.y, ub.x + ub.w, ub.y + ub.h) <= tol ||
          distToSegment(tx, ty, ub.x + ub.w, ub.y + ub.h, ub.x, ub.y + ub.h) <= tol ||
          distToSegment(tx, ty, ub.x, ub.y + ub.h, ub.x, ub.y) <= tol
        );
      }
      return tx >= ub.x - tol && tx <= ub.x + ub.w + tol && ty >= ub.y - tol && ty <= ub.y + ub.h + tol;
    }

    return tx >= ub.x - tol && tx <= ub.x + ub.w + tol && ty >= ub.y - tol && ty <= ub.y + ub.h + tol;
  }

  function segmentIntersectsRect(ax, ay, bx, by, rx1, ry1, rx2, ry2) {
    if ((ax >= rx1 && ax <= rx2 && ay >= ry1 && ay <= ry2) || (bx >= rx1 && bx <= rx2 && by >= ry1 && by <= ry2)) {
      return true;
    }
    let t0 = 0;
    let t1 = 1;
    const dx = bx - ax;
    const dy = by - ay;
    const checks = [
      [-dx, ax - rx1],
      [dx, rx2 - ax],
      [-dy, ay - ry1],
      [dy, ry2 - ay]
    ];
    for (const [p, q] of checks) {
      if (p === 0) {
        if (q < 0) return false;
      } else {
        const r = q / p;
        if (p < 0) {
          if (r > t1) return false;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return false;
          if (r < t1) t1 = r;
        }
      }
    }
    return t0 <= t1;
  }

  function itemIntersectsRect(item, rx1, ry1, rx2, ry2, allItems = []) {
    const x1 = Math.min(rx1, rx2);
    const y1 = Math.min(ry1, ry2);
    const x2 = Math.max(rx1, rx2);
    const y2 = Math.max(ry1, ry2);

    if (item.type === 'stroke') {
      const pts = item.points || [];
      if (pts.length === 1) {
        return pts[0].x >= x1 && pts[0].x <= x2 && pts[0].y >= y1 && pts[0].y <= y2;
      }
      for (let i = 0; i < pts.length - 1; i++) {
        if (segmentIntersectsRect(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, x1, y1, x2, y2)) {
          return true;
        }
      }
      return false;
    }

    if (item.type === 'shape' && (item.shape === 'line' || item.shape === 'arrow' || item.shape === 'doubleArrow')) {
      const ub = getUnrotatedBounds(item, allItems);
      const cx = ub.x + ub.w / 2;
      const cy = ub.y + ub.h / 2;
      const p1 = item.rotation ? rotatePoint(item.x, item.y, cx, cy, item.rotation) : { x: item.x, y: item.y };
      const p2 = item.rotation ? rotatePoint(item.x + item.w, item.y + item.h, cx, cy, item.rotation) : { x: item.x + item.w, y: item.y + item.h };
      return segmentIntersectsRect(p1.x, p1.y, p2.x, p2.y, x1, y1, x2, y2);
    }

    if (item.type === 'connector') {
      const { x1: cx1, y1: cy1, x2: cx2, y2: cy2 } = resolveConnectorEndpoints(item, allItems);
      const dx = cx2 - cx1;
      const p0 = { x: cx1, y: cy1 };
      const p1 = { x: cx1 + dx * 0.5, y: cy1 };
      const p2 = { x: cx1 + dx * 0.5, y: cy2 };
      const p3 = { x: cx2, y: cy2 };
      let prev = p0;
      for (let i = 1; i <= 12; i++) {
        const pt = cubicBezierPoint(p0, p1, p2, p3, i / 12);
        if (segmentIntersectsRect(prev.x, prev.y, pt.x, pt.y, x1, y1, x2, y2)) return true;
        prev = pt;
      }
      return false;
    }

    if (item.rotation && Math.abs(item.rotation) > 1e-6) {
      const ub = getUnrotatedBounds(item, allItems);
      const cx = ub.x + ub.w / 2;
      const cy = ub.y + ub.h / 2;
      const corners = [
        rotatePoint(ub.x, ub.y, cx, cy, item.rotation),
        rotatePoint(ub.x + ub.w, ub.y, cx, cy, item.rotation),
        rotatePoint(ub.x + ub.w, ub.y + ub.h, cx, cy, item.rotation),
        rotatePoint(ub.x, ub.y + ub.h, cx, cy, item.rotation)
      ];
      for (let i = 0; i < 4; i++) {
        const a = corners[i];
        const b = corners[(i + 1) % 4];
        if (segmentIntersectsRect(a.x, a.y, b.x, b.y, x1, y1, x2, y2)) return true;
      }
      const rectCorners = [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
      for (const [rx, ry] of rectCorners) {
        const local = rotatePoint(rx, ry, cx, cy, -item.rotation);
        if (local.x >= ub.x && local.x <= ub.x + ub.w && local.y >= ub.y && local.y <= ub.y + ub.h) {
          return true;
        }
      }
      return false;
    }

    const b = getItemBounds(item, allItems);
    return b.x < x2 && b.x + b.w > x1 && b.y < y2 && b.y + b.h > y1;
  }

  // Area / Partial Stroke Splitter: cuts out circular eraser region from a stroke
  function eraseStrokeByCircle(stroke, cx, cy, radius) {
    const pts = stroke.points || [];
    if (pts.length === 0) return [];
    const r = Math.max(2, radius);

    if (pts.length === 1) {
      const d = Math.hypot(pts[0].x - cx, pts[0].y - cy);
      return d <= r ? [] : [stroke];
    }

    const segmentsOut = [];
    let current = [];
    let didCut = false;

    const pushPt = (pt) => {
      if (current.length === 0) {
        current.push(pt);
      } else {
        const prev = current[current.length - 1];
        if (Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.05) {
          current.push(pt);
        }
      }
    };

    const flush = () => {
      if (current.length >= 2) {
        segmentsOut.push({
          ...stroke,
          id: segmentsOut.length === 0 ? stroke.id : uid(),
          points: current
        });
      }
      current = [];
    };

    const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const fx = a.x - cx;
      const fy = a.y - cy;
      const A = dx * dx + dy * dy;

      if (A === 0) continue;

      const B = 2 * (fx * dx + fy * dy);
      const C = fx * fx + fy * fy - r * r;
      const disc = B * B - 4 * A * C;

      if (disc <= 0) {
        if (C >= 0) {
          pushPt({ x: a.x, y: a.y });
          pushPt({ x: b.x, y: b.y });
        } else {
          didCut = true;
          flush();
        }
        continue;
      }

      const sq = Math.sqrt(disc);
      const t1 = (-B - sq) / (2 * A);
      const t2 = (-B + sq) / (2 * A);

      if (t2 <= 0 || t1 >= 1) {
        pushPt({ x: a.x, y: a.y });
        pushPt({ x: b.x, y: b.y });
        continue;
      }

      didCut = true;

      if (t1 <= 0 && t2 >= 1) {
        flush();
        continue;
      }

      if (t1 > 0 && t1 < 1) {
        pushPt({ x: a.x, y: a.y });
        pushPt(lerp(a, b, t1));
        flush();
      } else {
        flush();
      }

      if (t2 > 0 && t2 < 1) {
        pushPt(lerp(a, b, t2));
        pushPt({ x: b.x, y: b.y });
      }
    }

    if (!didCut) return [stroke];

    flush();
    return segmentsOut;
  }

  // Grouping Helpers
  function expandSelectionWithGroups(items, targetIds, board = null) {
    const out = new Set(targetIds);
    const groupIds = new Set();
    for (const item of items) {
      if (out.has(item.id) && item.groupId) groupIds.add(item.groupId);
    }
    if (groupIds.size === 0) return out;
    for (const item of items) {
      if (item.groupId && groupIds.has(item.groupId)) {
        if (!board || isItemEditable(item, board)) {
          out.add(item.id);
        }
      }
    }
    return out;
  }

  function groupSelectedItems(items, selectedIds) {
    if (!selectedIds || selectedIds.size < 2) return null;
    const gid = uid();
    for (const item of items) {
      if (selectedIds.has(item.id)) item.groupId = gid;
    }
    return gid;
  }

  function ungroupSelectedItems(items, selectedIds) {
    if (!selectedIds || selectedIds.size === 0) return false;
    let changed = false;
    for (const item of items) {
      if (selectedIds.has(item.id) && item.groupId) {
        delete item.groupId;
        changed = true;
      }
    }
    return changed;
  }

  // Smart Alignment Snap Guides
  function computeSnapGuides(dragBounds, otherItems, zoom = 1) {
    if (!dragBounds || !otherItems || otherItems.length === 0) {
      return { dx: 0, dy: 0, guides: [] };
    }
    const tol = 6 / Math.max(0.2, zoom);
    const dragXAnchors = [dragBounds.x, dragBounds.x + dragBounds.w / 2, dragBounds.x + dragBounds.w];
    const dragYAnchors = [dragBounds.y, dragBounds.y + dragBounds.h / 2, dragBounds.y + dragBounds.h];

    let bestDx = null;
    let bestDistX = tol;
    let bestTargetX = null;
    let bestDy = null;
    let bestDistY = tol;
    let bestTargetY = null;

    for (const other of otherItems) {
      if (other.type === 'stroke' || other.type === 'connector') continue;
      const ob = getItemBounds(other, otherItems);
      const oxs = [ob.x, ob.x + ob.w / 2, ob.x + ob.w];
      const oys = [ob.y, ob.y + ob.h / 2, ob.y + ob.h];

      for (const da of dragXAnchors) {
        for (const oa of oxs) {
          const dist = Math.abs(oa - da);
          if (dist < bestDistX) {
            bestDistX = dist;
            bestDx = oa - da;
            bestTargetX = { pos: oa, minY: Math.min(dragBounds.y, ob.y), maxY: Math.max(dragBounds.y + dragBounds.h, ob.y + ob.h) };
          }
        }
      }
      for (const da of dragYAnchors) {
        for (const oa of oys) {
          const dist = Math.abs(oa - da);
          if (dist < bestDistY) {
            bestDistY = dist;
            bestDy = oa - da;
            bestTargetY = { pos: oa, minX: Math.min(dragBounds.x, ob.x), maxX: Math.max(dragBounds.x + dragBounds.w, ob.x + ob.w) };
          }
        }
      }
    }

    const guides = [];
    if (bestTargetX) guides.push({ axis: 'x', pos: bestTargetX.pos, from: bestTargetX.minY - 20, to: bestTargetX.maxY + 20 });
    if (bestTargetY) guides.push({ axis: 'y', pos: bestTargetY.pos, from: bestTargetY.minX - 20, to: bestTargetY.maxX + 20 });

    return {
      dx: bestDx ?? 0,
      dy: bestDy ?? 0,
      guides
    };
  }

  function getSelectionBounds(items, selectedIds) {
    if (!selectedIds || selectedIds.size === 0) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const item of items) {
      if (!selectedIds.has(item.id)) continue;
      const b = getItemBounds(item, items);
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.w);
      maxY = Math.max(maxY, b.y + b.h);
    }
    if (!isFinite(minX)) return null;
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  function computeContentBounds(items) {
    if (!items || items.length === 0) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const item of items) {
      const b = getItemBounds(item, items);
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.w);
      maxY = Math.max(maxY, b.y + b.h);
    }
    if (!isFinite(minX)) return null;
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  function searchItems(items, query) {
    const q = (query || '').trim().toLowerCase();
    if (!q) return [];
    return items.filter(item => {
      if (item.text && item.text.toLowerCase().includes(q)) return true;
      if (item.title && item.title.toLowerCase().includes(q)) return true;
      if (Array.isArray(item.comments) && item.comments.some(c => c.text && c.text.toLowerCase().includes(q))) return true;
      return false;
    });
  }

  function detachConnectorLinksForRemoved(items, removedIds) {
    if (!removedIds || removedIds.size === 0) return;
    for (const item of items) {
      if (item.type !== 'connector' || removedIds.has(item.id)) continue;
      const needsStart = item.startId && removedIds.has(item.startId);
      const needsEnd = item.endId && removedIds.has(item.endId);
      if (needsStart || needsEnd) {
        const resolved = resolveConnectorEndpoints(item, items);
        if (needsStart) {
          item.x1 = resolved.x1;
          item.y1 = resolved.y1;
          item.startId = null;
        }
        if (needsEnd) {
          item.x2 = resolved.x2;
          item.y2 = resolved.y2;
          item.endId = null;
        }
      }
    }
  }

  function cloneItemsWithNewIds(itemsToClone, offsetX = 24, offsetY = 24, allItems = null) {
    const idMap = new Map();
    const groupMap = new Map();
    const sourceItems = allItems || itemsToClone;
    const cloned = itemsToClone.map(orig => {
      const copy = JSON.parse(JSON.stringify(orig));
      const newId = uid();
      idMap.set(orig.id, newId);
      copy.id = newId;
      if (copy.groupId) {
        if (!groupMap.has(copy.groupId)) groupMap.set(copy.groupId, uid());
        copy.groupId = groupMap.get(copy.groupId);
      }
      if (copy.type === 'stroke') {
        copy.points = copy.points.map(p => ({ x: p.x + offsetX, y: p.y + offsetY }));
      } else if (copy.type === 'connector') {
        const resolved = resolveConnectorEndpoints(orig, sourceItems);
        copy.x1 = resolved.x1 + offsetX;
        copy.y1 = resolved.y1 + offsetY;
        copy.x2 = resolved.x2 + offsetX;
        copy.y2 = resolved.y2 + offsetY;
      } else {
        copy.x += offsetX;
        copy.y += offsetY;
      }
      return copy;
    });

    for (const c of cloned) {
      if (c.type === 'connector') {
        c.startId = c.startId && idMap.has(c.startId) ? idMap.get(c.startId) : null;
        c.endId = c.endId && idMap.has(c.endId) ? idMap.get(c.endId) : null;
      }
    }
    return cloned;
  }

  function reorderItems(items, selectedIds, direction) {
    const selected = items.filter(i => selectedIds.has(i.id));
    const others = items.filter(i => !selectedIds.has(i.id));
    if (direction === 'front') return [...others, ...selected];
    if (direction === 'back') return [...selected, ...others];
    return items;
  }

  return {
    uid,
    worldToScreen,
    screenToWorld,
    snapValue,
    rotatePoint,
    ensureBoardLayers,
    getTargetVectorLayer,
    computeBoardContentBounds,
    getLayerMap,
    isItemVisible,
    isItemEditable,
    getUnrotatedBounds,
    getItemBounds,
    getItemCenter,
    getAnchorPoint,
    resolveConnectorEndpoints,
    distToSegment,
    segmentIntersectsRect,
    hitTestItem,
    itemIntersectsRect,
    eraseStrokeByCircle,
    expandSelectionWithGroups,
    groupSelectedItems,
    ungroupSelectedItems,
    computeSnapGuides,
    getSelectionBounds,
    computeContentBounds,
    searchItems,
    detachConnectorLinksForRemoved,
    cloneItemsWithNewIds,
    reorderItems
  };
});
