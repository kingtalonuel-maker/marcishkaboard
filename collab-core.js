(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SBoardCollabCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PARTICIPANT_COLORS = [
    '#ec4899', // Розовый
    '#16a34a', // Зелёный
    '#3b82f6', // Синий
    '#a855f7', // Фиолетовый
    '#eab308', // Жёлтый
    '#ef4444'  // Красный
  ];

  const REACTION_EMOJIS = ['👍', '❤️', '🔥'];

  function generateRoomCode() {
    const num = Math.floor(1000 + Math.random() * 9000);
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const c1 = chars[Math.floor(Math.random() * chars.length)];
    const c2 = chars[Math.floor(Math.random() * chars.length)];
    return `MB-${c1}${c2}${num}`;
  }

  function normalizeRoomCode(input) {
    return String(input || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  }

  function roomCodeToPeerId(code) {
    const clean = normalizeRoomCode(code).replace(/-/g, '');
    return clean ? `marcishka-room-${clean.toLowerCase()}` : '';
  }

  function isOwnerLockedItem(item) {
    return Boolean(item && item.locked === true && item.lockedByOwner === true);
  }

  function canPeerUnlockItem(item, peerId, peerRole, ownerId) {
    if (!item || item.locked !== true) return true;
    if (isOwnerLockedItem(item)) {
      return peerRole === 'owner' || (ownerId && peerId === ownerId);
    }
    return peerRole !== 'viewer';
  }

  function canPeerEditItem(item, board, peerId, peerRole, ownerId) {
    if (peerRole === 'viewer') return false;
    if (!item) return false;
    if (item.locked === true) {
      return false;
    }
    if (board && Array.isArray(board.layers)) {
      const layer = board.layers.find(l => l.id === item.layerId);
      if (layer && (layer.visible === false || layer.locked === true)) return false;
    }
    return true;
  }

  function sanitizeIncomingItemLock(existingItem, nextItem, senderPeerId, senderRole, ownerId) {
    if (!nextItem) return nextItem;
    const isSenderOwner = senderRole === 'owner' || (ownerId && senderPeerId === ownerId);
    if (existingItem && isOwnerLockedItem(existingItem) && !isSenderOwner) {
      return existingItem;
    }
    const copy = JSON.parse(JSON.stringify(nextItem));
    if (copy.locked === true) {
      if (isSenderOwner) {
        copy.lockedByOwner = true;
      } else if (existingItem && isOwnerLockedItem(existingItem)) {
        copy.lockedByOwner = true;
      } else if (existingItem && existingItem.locked === true) {
        copy.lockedByOwner = false;
      } else {
        // Non-owner cannot lock objects
        copy.locked = false;
        delete copy.lockedByOwner;
      }
    } else {
      delete copy.lockedByOwner;
    }
    return copy;
  }

  function toggleReactionOnItem(item, emoji, peerId) {
    if (!item || !emoji || !peerId) return false;
    if (!item.reactions || typeof item.reactions !== 'object') {
      item.reactions = {};
    }
    const list = Array.isArray(item.reactions[emoji]) ? [...item.reactions[emoji]] : [];
    const idx = list.indexOf(peerId);
    if (idx >= 0) {
      list.splice(idx, 1);
    } else {
      list.push(peerId);
    }
    if (list.length === 0) {
      delete item.reactions[emoji];
    } else {
      item.reactions[emoji] = list;
    }
    return true;
  }

  function addCommentToPin(pinItem, comment) {
    if (!pinItem || pinItem.type !== 'pin' || !comment || !String(comment.text || '').trim()) return false;
    if (!Array.isArray(pinItem.comments)) pinItem.comments = [];
    pinItem.comments.push({
      id: comment.id || `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author: String(comment.author || 'Участник').slice(0, 32),
      color: comment.color || '#ec4899',
      text: String(comment.text).trim().slice(0, 500),
      createdAt: comment.createdAt || Date.now()
    });
    return true;
  }

  function chunkString(str, chunkSize = 12000) {
    if (!str || str.length <= chunkSize) return [str];
    const parts = [];
    for (let i = 0; i < str.length; i += chunkSize) {
      parts.push(str.slice(i, i + chunkSize));
    }
    return parts;
  }

  class ChunkAssembler {
    constructor() {
      this.pending = new Map();
    }

    push(chunkMsg) {
      if (!chunkMsg || chunkMsg.type !== '__chunk__') return null;
      const { msgId, idx, total, data } = chunkMsg;
      if (!msgId || typeof idx !== 'number' || typeof total !== 'number' || total < 1) return null;
      let entry = this.pending.get(msgId);
      if (!entry) {
        entry = { parts: new Array(total), count: 0, total, ts: Date.now() };
        this.pending.set(msgId, entry);
      }
      if (entry.parts[idx] === undefined) {
        entry.parts[idx] = data;
        entry.count++;
      }
      if (entry.count === entry.total) {
        this.pending.delete(msgId);
        return entry.parts.join('');
      }
      return null;
    }

    pruneStale(maxAgeMs = 30000) {
      const now = Date.now();
      for (const [k, v] of this.pending.entries()) {
        if (now - v.ts > maxAgeMs) this.pending.delete(k);
      }
    }
  }

  function bumpItemVersion(item) {
    if (!item || typeof item !== 'object') return item;
    item.version = (Number.isInteger(item.version) ? item.version : 0) + 1;
    item.versionNonce = (Math.floor(Math.random() * 2147483647) || 1);
    return item;
  }

  function compareItemVersions(a, b) {
    const va = (a && Number.isInteger(a.version)) ? a.version : 0;
    const vb = (b && Number.isInteger(b.version)) ? b.version : 0;
    if (va !== vb) return va > vb ? 1 : -1;
    const na = (a && Number.isInteger(a.versionNonce)) ? a.versionNonce : 0;
    const nb = (b && Number.isInteger(b.versionNonce)) ? b.versionNonce : 0;
    if (na !== nb) return na > nb ? 1 : -1;
    return 0;
  }

  function stripOpsForNetwork(ops, tombstones = null) {
    const netOps = [];
    for (const op of ops || []) {
      if (op.kind === 'delete') {
        const nextV = ((op.before && op.before.version) || 1) + 1;
        const nonce = (Math.floor(Math.random() * 2147483647) || 1);
        if (tombstones && typeof tombstones.set === 'function') {
          tombstones.set(op.id, { version: nextV, versionNonce: nonce });
        }
        netOps.push({ kind: 'delete', id: op.id, version: nextV, versionNonce: nonce });
      } else if (op.kind === 'add' || op.kind === 'upsert') {
        const after = op.after ? JSON.parse(JSON.stringify(op.after)) : null;
        if (after && !Number.isInteger(after.version)) {
          bumpItemVersion(after);
        }
        if (tombstones && typeof tombstones.delete === 'function') {
          tombstones.delete(op.id);
        }
        netOps.push({ kind: op.kind, id: op.id, after });
      } else if (op.kind === 'reorder') {
        const afterOrder = Array.isArray(op.afterOrder || op.order) ? [...(op.afterOrder || op.order)] : [];
        netOps.push({ kind: 'reorder', id: op.id || '__order__', afterOrder });
      }
    }
    return netOps;
  }

  function computeBoardDigest(board) {
    if (!board || !Array.isArray(board.items)) return [];
    return board.items.map(it => [
      it.id,
      Number.isInteger(it.version) ? it.version : 1,
      Number.isInteger(it.versionNonce) ? it.versionNonce : 0
    ]);
  }

  function diffItemsSnapshot(prevItems, nextItems, bumpVersionsOnNext = false) {
    const prevList = prevItems || [];
    const nextList = nextItems || [];
    const prevMap = new Map(prevList.map(i => [i.id, i]));
    const nextMap = new Map(nextList.map(i => [i.id, i]));
    const ops = [];

    for (const [id, prevItem] of prevMap.entries()) {
      const nextItem = nextMap.get(id);
      if (!nextItem) {
        ops.push({ kind: 'delete', id, before: JSON.parse(JSON.stringify(prevItem)) });
      } else if (JSON.stringify(prevItem) !== JSON.stringify(nextItem)) {
        if (bumpVersionsOnNext) bumpItemVersion(nextItem);
        ops.push({
          kind: 'upsert',
          id,
          before: JSON.parse(JSON.stringify(prevItem)),
          after: JSON.parse(JSON.stringify(nextItem))
        });
      }
    }

    for (const [id, nextItem] of nextMap.entries()) {
      if (!prevMap.has(id)) {
        if (bumpVersionsOnNext && !Number.isInteger(nextItem.version)) bumpItemVersion(nextItem);
        ops.push({ kind: 'add', id, after: JSON.parse(JSON.stringify(nextItem)) });
      }
    }

    const prevCommon = prevList.map(i => i.id).filter(id => nextMap.has(id));
    const nextCommon = nextList.map(i => i.id).filter(id => prevMap.has(id));
    const orderChanged =
      prevCommon.length === nextCommon.length &&
      prevCommon.some((id, idx) => id !== nextCommon[idx]);
    if (orderChanged) {
      ops.push({
        kind: 'reorder',
        id: '__order__',
        beforeOrder: prevList.map(i => i.id),
        afterOrder: nextList.map(i => i.id)
      });
    }

    return ops;
  }

  function reorderIdList(currentOrder, targetOrder) {
    if (!Array.isArray(targetOrder) || targetOrder.length === 0) return currentOrder;
    const available = new Set(currentOrder);
    const next = [];
    const seen = new Set();
    for (const id of targetOrder) {
      if (available.has(id) && !seen.has(id)) {
        next.push(id);
        seen.add(id);
      }
    }
    for (const id of currentOrder) {
      if (!seen.has(id)) {
        next.push(id);
        seen.add(id);
      }
    }
    return next;
  }

  function applyOpsToItems(items, ops, mode = 'forward') {
    const map = new Map((items || []).map(i => [i.id, JSON.parse(JSON.stringify(i))]));
    let order = (items || []).map(i => i.id);

    for (const op of ops) {
      if (op.kind === 'reorder') {
        const target = mode === 'forward' ? (op.afterOrder || op.order) : (op.beforeOrder || op.order);
        order = reorderIdList(order, target);
        continue;
      }
      if (mode === 'forward') {
        const incoming = op.after || op.item;
        if ((op.kind === 'add' || op.kind === 'upsert') && incoming) {
          if (!map.has(op.id)) order.push(op.id);
          map.set(op.id, JSON.parse(JSON.stringify(incoming)));
        } else if (op.kind === 'delete') {
          map.delete(op.id);
        }
      } else {
        if (op.kind === 'add') {
          map.delete(op.id);
        } else if (op.kind === 'upsert' || op.kind === 'delete') {
          if (!map.has(op.id)) order.push(op.id);
          map.set(op.id, JSON.parse(JSON.stringify(op.before)));
        }
      }
    }

    const result = [];
    for (const id of order) {
      if (map.has(id)) result.push(map.get(id));
    }
    return result;
  }

  function applyRemoteBoardPatch(board, patch, senderPeerId, senderRole, ownerId, options = {}) {
    if (!board || !patch || senderRole === 'viewer') return false;
    const isSenderOwner = senderRole === 'owner' || (ownerId && senderPeerId === ownerId);
    const tombstones = options.tombstones || null;
    const busyItemIds = options.busyItemIds || null;
    const rejectedIds = options.rejectedIds || null;
    let changed = false;

    if (patch.kind === 'items_ops' && Array.isArray(patch.ops)) {
      const currentMap = new Map(board.items.map(i => [i.id, i]));
      const filteredOps = [];

      for (const op of patch.ops) {
        if (op.kind === 'reorder' && Array.isArray(op.afterOrder || op.order)) {
          filteredOps.push({
            kind: 'reorder',
            id: '__order__',
            afterOrder: [...(op.afterOrder || op.order)]
          });
          continue;
        }
        const existing = currentMap.get(op.id);
        if (existing && isOwnerLockedItem(existing) && !isSenderOwner) {
          if (Array.isArray(rejectedIds)) rejectedIds.push(op.id);
          continue;
        }
        if (busyItemIds && typeof busyItemIds.has === 'function' && busyItemIds.has(op.id) && !isSenderOwner) {
          continue;
        }
        if (op.kind === 'delete') {
          if (!existing) {
            if (tombstones) {
              tombstones.set(op.id, {
                version: op.version || 1,
                versionNonce: op.versionNonce || 0
              });
            }
            continue;
          }
          if (!isSenderOwner && Number.isInteger(op.version) && Number.isInteger(existing.version)) {
            if (compareItemVersions(existing, op) > 0) continue;
          }
          if (tombstones) {
            tombstones.set(op.id, {
              version: op.version || ((existing.version || 1) + 1),
              versionNonce: op.versionNonce || 1
            });
          }
          filteredOps.push(op);
        } else if (op.kind === 'add' || op.kind === 'upsert') {
          const incoming = op.after || op.item;
          if (!incoming) continue;
          if (tombstones && typeof tombstones.has === 'function' && tombstones.has(op.id)) {
            const tomb = tombstones.get(op.id);
            if (!isSenderOwner && (!Number.isInteger(incoming.version) || compareItemVersions(incoming, tomb) <= 0)) {
              continue;
            }
            tombstones.delete(op.id);
          }
          if (existing && !isSenderOwner && Number.isInteger(existing.version) && Number.isInteger(incoming.version)) {
            if (compareItemVersions(incoming, existing) <= 0) {
              continue;
            }
          }
          const safeAfter = sanitizeIncomingItemLock(existing, incoming, senderPeerId, senderRole, ownerId);
          if (!isSenderOwner && incoming.locked === true && safeAfter.locked !== true && Array.isArray(rejectedIds)) {
            rejectedIds.push(op.id);
          }
          filteredOps.push({ kind: op.kind, id: op.id, after: safeAfter });
        }
      }

      if (filteredOps.length > 0) {
        board.items = applyOpsToItems(board.items, filteredOps, 'forward');
        changed = true;
      }
    } else if (patch.kind === 'reaction') {
      const item = board.items.find(i => i.id === patch.itemId);
      if (item && toggleReactionOnItem(item, patch.emoji, senderPeerId)) {
        changed = true;
      }
    } else if (patch.kind === 'pin_comment') {
      const pin = board.items.find(i => i.id === patch.itemId && i.type === 'pin');
      if (pin && addCommentToPin(pin, patch.comment)) {
        changed = true;
      }
    } else if (patch.kind === 'layers_sync' && isSenderOwner && Array.isArray(patch.layers)) {
      board.layers = JSON.parse(JSON.stringify(patch.layers)).filter(l => l && l.kind !== 'raster');
      changed = true;
    } else if (patch.kind === 'clear_board') {
      const removedIds = new Set();
      board.items = board.items.filter(it => {
        if (it.locked === true) return true;
        removedIds.add(it.id);
        if (tombstones) {
          tombstones.set(it.id, {
            version: (it.version || 1) + 1,
            versionNonce: 1
          });
        }
        return false;
      });
      changed = removedIds.size > 0;
    }

    return changed;
  }

  return {
    PARTICIPANT_COLORS,
    REACTION_EMOJIS,
    generateRoomCode,
    normalizeRoomCode,
    roomCodeToPeerId,
    isOwnerLockedItem,
    canPeerUnlockItem,
    canPeerEditItem,
    sanitizeIncomingItemLock,
    toggleReactionOnItem,
    addCommentToPin,
    chunkString,
    ChunkAssembler,
    bumpItemVersion,
    compareItemVersions,
    stripOpsForNetwork,
    computeBoardDigest,
    diffItemsSnapshot,
    applyOpsToItems,
    applyRemoteBoardPatch
  };
});
