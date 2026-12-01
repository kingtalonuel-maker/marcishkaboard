const Core = window.SBoardCore;
const CollabCore = window.SBoardCollabCore;
const CollabRTC = window.SBoardCollabRTC;

const canvas = document.getElementById('board-canvas');
const ctx = canvas.getContext('2d');
const minimapCanvas = document.getElementById('minimap-canvas');
const minimapCtx = minimapCanvas.getContext('2d');
const minimapPanel = document.getElementById('minimap-panel');
const inlineEditor = document.getElementById('inline-editor');
const boardTitleInput = document.getElementById('board-title');
const zoomLabel = document.getElementById('zoom-label');
const btnUndo = document.getElementById('btn-undo');
const btnRedo = document.getElementById('btn-redo');
const btnFillToggle = document.getElementById('btn-fill-toggle');
const btnDashToggle = document.getElementById('btn-dash-toggle');
const btnBoldToggle = document.getElementById('btn-bold-toggle');
const textFormatBar = document.getElementById('text-format-bar');
const fontFamilySelect = document.getElementById('font-family-select');
const btnFontDec = document.getElementById('btn-font-dec');
const fontSizeInput = document.getElementById('font-size-input');
const btnFontInc = document.getElementById('btn-font-inc');
const btnFontAuto = document.getElementById('btn-font-auto');
const btnFmtBold = document.getElementById('btn-fmt-bold');
const btnItalicToggle = document.getElementById('btn-italic-toggle');
const btnTextColor = document.getElementById('btn-text-color');
const textColorBar = document.getElementById('text-color-bar');
const textColorPopover = document.getElementById('text-color-popover');
const textColorInput = document.getElementById('text-color-input');
const btnGroup = document.getElementById('btn-group');
const btnUngroup = document.getElementById('btn-ungroup');
const btnLockToggle = document.getElementById('btn-lock-toggle');
const ctxLockBtn = document.getElementById('ctx-lock-btn');
const btnSnap = document.getElementById('btn-snap');
const btnMinimap = document.getElementById('btn-minimap');
const btnLayers = document.getElementById('btn-layers');
const layersPanel = document.getElementById('layers-panel');
const layersListEl = document.getElementById('layers-list');
const layerOpacitySlider = document.getElementById('layer-opacity-slider');
const layerOpacityValue = document.getElementById('layer-opacity-value');
const sizeSlider = document.getElementById('size-slider');
const sizeValueEl = document.getElementById('size-value');
const selectionActions = document.getElementById('selection-actions');
const shapePopover = document.getElementById('shape-popover');
const boardsDrawer = document.getElementById('boards-drawer');
const drawerBackdrop = document.getElementById('drawer-backdrop');
const boardsListEl = document.getElementById('boards-list');
const helpModal = document.getElementById('help-modal');
const searchBar = document.getElementById('search-bar');
const searchInput = document.getElementById('search-input');
const searchCountEl = document.getElementById('search-count');
const contextMenu = document.getElementById('context-menu');
const ctxLayersTarget = document.getElementById('ctx-layers-target');
const btnCollab = document.getElementById('btn-collab');
const collabStatusDot = document.getElementById('collab-status-dot');
const collabLabel = document.getElementById('btn-collab-label');
const collabPeersBar = document.getElementById('collab-peers-bar');
const collabAvatars = document.getElementById('collab-avatars');
const btnCollabSummon = document.getElementById('btn-collab-summon');
const collabModal = document.getElementById('collab-modal');
const collabSessionStatus = document.getElementById('collab-session-status');
const collabNameInput = document.getElementById('collab-name-input');
const collabColorDots = document.getElementById('collab-color-dots');
const collabConnectPanels = document.getElementById('collab-connect-panels');
const collabRoomBadge = document.getElementById('collab-room-badge');
const collabRoomCodeText = document.getElementById('collab-room-code-text');
const btnCopyRoomLink = document.getElementById('btn-copy-room-link');
const collabJoinCodeInput = document.getElementById('collab-join-code-input');
const collabDirectToken = document.getElementById('collab-direct-token');
const collabParticipantsWrap = document.getElementById('collab-participants-wrap');
const collabParticipantsList = document.getElementById('collab-participants-list');
const btnCollabResync = document.getElementById('btn-collab-resync');
const btnCollabSaveCopy = document.getElementById('btn-collab-save-copy');
const btnCollabLeave = document.getElementById('btn-collab-leave');
const collabRelayUrlInput = document.getElementById('collab-relay-url');
const collabTurnUrlInput = document.getElementById('collab-turn-url');
const collabTurnUserInput = document.getElementById('collab-turn-user');
const collabTurnPassInput = document.getElementById('collab-turn-pass');
const collabToast = document.getElementById('collab-toast');
const pinPopover = document.getElementById('pin-popover');
const pinCommentsList = document.getElementById('pin-comments-list');
const pinCommentInput = document.getElementById('pin-comment-input');
const btnPinDelete = document.getElementById('btn-pin-delete');

const GRID_STEP = 40;
const scratchCanvas = document.createElement('canvas');
const scratchCtx = scratchCanvas.getContext('2d');

// Performance Caches
const eraseCache = new Map(); // itemId -> { canvas, ctx, key, epCount, lastEpPtCount, ow, oh, pad }
const strokePathCache = new WeakMap(); // strokeObj -> { key, path }

const state = {
  boards: [],
  activeBoardId: null,
  theme: 'light',
  gridMode: 'grid', // 'grid' | 'dots' | 'none'
  snapToGrid: false,
  showMinimap: false,
  showLayers: false,
  tool: 'select',
  shapeType: 'rect',
  color: '#1e293b',
  strokeWidth: 4,
  eraserSize: 24,
  fontSize: 22,
  fontFamily: '"Segoe UI", sans-serif',
  fillEnabled: false,
  dashedEnabled: false,
  boldEnabled: false,
  italicEnabled: false,
  textAlign: 'center',
  textColor: null,
  autoFontEnabled: true,
  camera: { x: 0, y: 0, zoom: 1 },
  selectedIds: new Set(),
  history: [],
  historyIndex: -1
};

const imageCache = new Map();
let internalClipboard = [];
let preferInternalPaste = false;
let laserStrokes = [];
let laserRafId = null;
let renderRafId = null;
let searchMatches = [];
let searchIdx = -1;

// Interaction state
let isPanning = false;
let panPointerButton = -1;
let panMovedDistance = 0;
let spacePressed = false;
let panStart = { x: 0, y: 0, camX: 0, camY: 0 };
let isDrawing = false;
let activeStroke = null;
let activeLaser = null;
let activeShape = null;
let activeConnector = null;
let hoverTargetId = null;
let isDraggingSelection = false;
let dragStartScreen = null;
let isRotatingSelection = false;
let rotateStartAngle = 0;
let rotateInitialAngle = 0;
let rotateCenter = { x: 0, y: 0 };
let rotateItemId = null;
let activeSnapGuides = [];
let didTransformSelection = false;
let dragStartWorld = { x: 0, y: 0 };
let dragInitialItems = new Map();
let resizeHandle = null;
let resizeInitialBounds = null;
let marqueeBox = null;
let editingItemId = null;
let editingInitialText = '';
let editingIsNew = false;
let activePointerId = null;
let isDraggingMinimap = false;
let minimapTransform = null;
let autosaveTimer = null;
let pointerWorldPos = null;
let eraserDidModify = false;
let lastEraserWorld = null;
let activeErasePaths = new Map();

// Collaboration state
const COLLAB_PROFILE_KEY = 'sboard_collab_profile_v1';
function loadCollabProfile() {
  try {
    const raw = localStorage.getItem(COLLAB_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        name: typeof parsed.name === 'string' ? parsed.name.slice(0, 24) : 'Участник',
        color: parsed.color || CollabCore.PARTICIPANT_COLORS[0]
      };
    }
  } catch {}
  return { name: 'Участник', color: CollabCore.PARTICIPANT_COLORS[0] };
}
const DEFAULT_RELAY_URL = 'wss://marcishkaboard-relay.marcishka-board.workers.dev';
const COLLAB_NET_KEY = 'sboard_collab_net_v2';
const LEGACY_COLLAB_NET_KEY = 'sboard_collab_net_v1';
function loadCollabNetworkSettings() {
  try {
    const raw = localStorage.getItem(COLLAB_NET_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        relayUrl: typeof p.relayUrl === 'string' ? p.relayUrl.trim() : DEFAULT_RELAY_URL,
        turnUrl: String(p.turnUrl || '').trim(),
        turnUser: String(p.turnUser || '').trim(),
        turnPass: String(p.turnPass || '').trim()
      };
    }
    const legacyRaw = localStorage.getItem(LEGACY_COLLAB_NET_KEY);
    if (legacyRaw) {
      const lp = JSON.parse(legacyRaw);
      const customRelay = String(lp.relayUrl || '').trim();
      return {
        relayUrl: customRelay || DEFAULT_RELAY_URL,
        turnUrl: String(lp.turnUrl || '').trim(),
        turnUser: String(lp.turnUser || '').trim(),
        turnPass: String(lp.turnPass || '').trim()
      };
    }
  } catch {}
  return { relayUrl: DEFAULT_RELAY_URL, turnUrl: '', turnUser: '', turnPass: '' };
}
let collabNetSettings = loadCollabNetworkSettings();

function saveCollabNetworkSettings(next) {
  collabNetSettings = {
    relayUrl: String(next?.relayUrl || '').trim(),
    turnUrl: String(next?.turnUrl || '').trim(),
    turnUser: String(next?.turnUser || '').trim(),
    turnPass: String(next?.turnPass || '').trim()
  };
  try {
    localStorage.setItem(COLLAB_NET_KEY, JSON.stringify(collabNetSettings));
  } catch {}
  if (collabManager && typeof collabManager.setNetworkSettings === 'function') {
    collabManager.setNetworkSettings(collabNetSettings);
  }
}

function syncCollabNetInputs() {
  if (collabRelayUrlInput) collabRelayUrlInput.value = collabNetSettings.relayUrl || '';
  if (collabTurnUrlInput) collabTurnUrlInput.value = collabNetSettings.turnUrl || '';
  if (collabTurnUserInput) collabTurnUserInput.value = collabNetSettings.turnUser || '';
  if (collabTurnPassInput) collabTurnPassInput.value = collabNetSettings.turnPass || '';
}

function applyCollabNetFromInputs() {
  saveCollabNetworkSettings({
    relayUrl: collabRelayUrlInput ? collabRelayUrlInput.value : collabNetSettings.relayUrl,
    turnUrl: collabTurnUrlInput ? collabTurnUrlInput.value : collabNetSettings.turnUrl,
    turnUser: collabTurnUserInput ? collabTurnUserInput.value : collabNetSettings.turnUser,
    turnPass: collabTurnPassInput ? collabTurnPassInput.value : collabNetSettings.turnPass
  });
}

let collabProfile = loadCollabProfile();
const collabState = {
  peers: new Map(), // peerId -> { peerId, name, color, role, cursor, selectedIds, editingId, camera }
  roles: new Map(), // owner-authoritative peerId -> 'owner' | 'editor' | 'viewer'
  remoteActiveStrokes: new Map(), // peerId -> stroke
  remoteLaserByStrokeId: new Map(), // strokeId -> laserObj
  followingPeerId: null,
  openPinId: null,
  isApplyingRemote: false,
  lastCommittedItems: [],
  lastCommittedLayersJson: '',
  collabUndoStack: [],
  collabRedoStack: [],
  reactionHitboxes: [],
  tombstones: new Map(),
  syncedPeerIds: new Set(),
  lastSentStrokeIdx: 0,
  lastSentLaserIdx: 0,
  digestTimer: null,
  lastLocalEditAt: 0,
  savedLocalSession: null,
  hadInitialFullSync: false
};
let collabToastTimer = null;
let lastCursorBroadcastAt = 0;
let lastLaserBroadcastAt = 0;
let lastPaintPreviewAt = 0;

function scheduleRender() {
  if (renderRafId !== null) return;
  renderRafId = requestAnimationFrame(() => {
    renderRafId = null;
    render();
  });
}

function getActiveBoard() {
  const b = state.boards.find(b => b.id === state.activeBoardId) || state.boards[0];
  return Core.ensureBoardLayers(b);
}

function getActiveLayer(board = getActiveBoard()) {
  if (!board) return null;
  return board.layers.find(l => l.id === board.activeLayerId) || board.layers[0];
}

function getItems() {
  const b = getActiveBoard();
  return b ? b.items : [];
}

function setItems(items) {
  const b = getActiveBoard();
  if (b) b.items = items;
}

function getVisibleItems() {
  const b = getActiveBoard();
  if (!b) return [];
  return b.items.filter(it => Core.isItemVisible(it, b));
}

function worldToScreen(wx, wy) {
  return Core.worldToScreen(wx, wy, state.camera);
}

function screenToWorld(sx, sy) {
  return Core.screenToWorld(sx, sy, state.camera);
}

function maybeSnap(val) {
  return Core.snapValue(val, GRID_STEP / 2, state.snapToGrid);
}

// ==========================================
// Collaboration P2P (WebRTC) Manager & Logic
// ==========================================
function isCollabActive() {
  return Boolean(collabManager && collabManager.active);
}

function isCollabOwner() {
  return !isCollabActive() || collabManager.role === 'owner';
}

function isCollabViewer() {
  return isCollabActive() && collabManager.role === 'viewer';
}

function canLocalUnlockItem(item) {
  if (!isCollabActive()) return true;
  return CollabCore.canPeerUnlockItem(item, collabManager.myPeerId, collabManager.role || 'owner', collabManager.ownerId);
}

function canLocalEditItem(item, board) {
  if (isCollabViewer()) return false;
  return Core.isItemEditable(item, board);
}

function showCollabToast(text, duration = 2800) {
  if (!collabToast) return;
  collabToast.textContent = text;
  collabToast.classList.remove('hidden');
  clearTimeout(collabToastTimer);
  collabToastTimer = setTimeout(() => {
    collabToast.classList.add('hidden');
  }, duration);
}

function saveCollabProfile() {
  try {
    localStorage.setItem(COLLAB_PROFILE_KEY, JSON.stringify(collabProfile));
  } catch {}
}

function setCollabProfile(name, color) {
  if (typeof name === 'string') {
    collabProfile.name = name.slice(0, 24);
  }
  if (color) {
    collabProfile.color = color;
  }
  saveCollabProfile();
  if (collabNameInput) {
    collabNameInput.classList.toggle('input-error', !collabNameInput.value.trim() && document.activeElement !== collabNameInput && collabProfile.name === '');
    if (document.activeElement !== collabNameInput && collabNameInput.value !== collabProfile.name) {
      collabNameInput.value = collabProfile.name;
    }
    if (collabNameInput.value.trim()) {
      collabNameInput.classList.remove('input-error');
    }
  }
  if (collabColorDots) {
    collabColorDots.querySelectorAll('.collab-color-dot').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.color === collabProfile.color);
    });
  }
  if (isCollabActive()) {
    const safeName = (collabProfile.name || '').trim() || 'Участник';
    collabManager.broadcast({ type: 'profile_update', profile: { name: safeName, color: collabProfile.color } });
    updateCollabUI();
  }
}

function ensureValidCollabName() {
  const raw = collabNameInput ? collabNameInput.value : collabProfile.name;
  const clean = String(raw || '').trim().slice(0, 24);
  if (!clean) {
    if (collabNameInput) {
      collabNameInput.classList.add('input-error');
      collabNameInput.focus();
    }
    if (collabSessionStatus) {
      collabSessionStatus.textContent = 'Введите ваше имя (поле имени не может быть пустым).';
    }
    showCollabToast('Введите ваше имя');
    return false;
  }
  collabProfile.name = clean;
  saveCollabProfile();
  if (collabNameInput) collabNameInput.classList.remove('input-error');
  return true;
}

function getEffectivePeerRole(peerId) {
  if (collabManager && collabManager.ownerId && peerId === collabManager.ownerId) return 'owner';
  return collabState.roles.get(peerId) || 'editor';
}

function getAuthoritativeRolesObject() {
  const obj = {};
  if (collabManager.ownerId) obj[collabManager.ownerId] = 'owner';
  for (const peerId of collabManager.peers.keys()) {
    obj[peerId] = getEffectivePeerRole(peerId);
  }
  return obj;
}

function captureLocalSessionForGuest() {
  if (collabState.savedLocalSession) return;
  if (editingItemId) {
    editingItemId = null;
    editingIsNew = false;
    inlineEditor.classList.add('hidden');
  }
  collabState.savedLocalSession = {
    boards: JSON.parse(JSON.stringify(state.boards)),
    activeBoardId: state.activeBoardId,
    camera: { ...state.camera }
  };
}

function restoreLocalSessionAfterGuest() {
  const saved = collabState.savedLocalSession;
  collabState.savedLocalSession = null;
  if (!saved || !Array.isArray(saved.boards) || saved.boards.length === 0) return;
  if (editingItemId) {
    editingItemId = null;
    editingIsNew = false;
    inlineEditor.classList.add('hidden');
  }
  state.boards = saved.boards.map(b => Core.ensureBoardLayers(b));
  const hasMatch = state.boards.some(b => b.id === saved.activeBoardId);
  state.activeBoardId = hasMatch ? saved.activeBoardId : state.boards[0].id;
  if (saved.camera && Number.isFinite(saved.camera.zoom)) {
    state.camera = {
      x: Number(saved.camera.x) || 0,
      y: Number(saved.camera.y) || 0,
      zoom: Number(saved.camera.zoom) || 1
    };
  }
  const b = getActiveBoard();
  boardTitleInput.value = b ? b.name : 'Доска';
  state.selectedIds.clear();
  eraseCache.clear();
  resetHistory();
  scheduleAutosave();
}

function saveCollabCopyLocally() {
  if (!isCollabActive() || isCollabOwner()) return false;
  const board = getActiveBoard();
  if (!board) return false;
  const copy = Core.ensureBoardLayers(JSON.parse(JSON.stringify(board)));
  copy.id = Core.uid();
  copy.name = `${board.name || 'Совместная доска'} (копия)`;
  if (!collabState.savedLocalSession) captureLocalSessionForGuest();
  if (collabState.savedLocalSession && Array.isArray(collabState.savedLocalSession.boards)) {
    collabState.savedLocalSession.boards.push(copy);
    window.sboardAPI.saveAutosave({
      boards: collabState.savedLocalSession.boards,
      activeBoardId: collabState.savedLocalSession.activeBoardId,
      theme: state.theme,
      gridMode: state.gridMode,
      snapToGrid: state.snapToGrid,
      showMinimap: state.showMinimap,
      showLayers: state.showLayers
    });
  }
  showCollabToast(`Копия «${copy.name}» сохранена в ваши доски`);
  return true;
}

function broadcastBoardFullSync(targetPeerId = null) {
  const board = getActiveBoard();
  if (!board) return;
  for (const it of board.items) {
    if (!Number.isInteger(it.version)) CollabCore.bumpItemVersion(it);
  }
  const payload = {
    type: 'full_sync',
    ownerId: collabManager.ownerId,
    roomCode: collabManager.roomCode,
    roles: getAuthoritativeRolesObject(),
    ownerCamera: { ...state.camera },
    board: JSON.parse(JSON.stringify(board))
  };
  if (targetPeerId) {
    collabManager.sendTo(targetPeerId, payload);
  } else {
    collabManager.broadcast(payload);
  }
}

function getLocalBusyItemIds() {
  const busy = new Set();
  if (editingItemId) busy.add(editingItemId);
  if (isDraggingSelection || isRotatingSelection || resizeHandle) {
    for (const id of state.selectedIds) busy.add(id);
  }
  return busy;
}

function startCollabDigestLoop() {
  if (collabState.digestTimer) clearInterval(collabState.digestTimer);
  collabState.digestTimer = setInterval(() => {
    if (!isCollabActive() || !isCollabOwner() || collabState.peers.size === 0) return;
    if (performance.now() - collabState.lastLocalEditAt < 1000) return;
    const board = getActiveBoard();
    if (!board) return;
    collabManager.broadcast({
      type: 'state_digest',
      boardId: board.id,
      digest: CollabCore.computeBoardDigest(board)
    });
  }, 5000);
}

const collabManager = new CollabRTC.CollabRTCManager({
  onPeerJoin(peerId) {
    if (!collabState.peers.has(peerId)) {
      collabState.peers.set(peerId, {
        peerId,
        name: 'Гость',
        color: CollabCore.PARTICIPANT_COLORS[1],
        role: isCollabOwner() ? (collabState.roles.get(peerId) || 'editor') : 'owner',
        cursor: null,
        selectedIds: [],
        editingId: null,
        camera: null
      });
    }
    if (isCollabOwner()) {
      if (!collabState.roles.has(peerId)) collabState.roles.set(peerId, 'editor');
      collabState.syncedPeerIds.add(peerId);
      broadcastBoardFullSync(peerId);
      startCollabDigestLoop();
    }
    collabManager.sendTo(peerId, { type: 'hello', profile: collabProfile });
    updateCollabUI();
    scheduleRender();
  },
  onPeerLeave(peerId) {
    const peer = collabState.peers.get(peerId);
    collabState.peers.delete(peerId);
    collabState.syncedPeerIds.delete(peerId);
    collabState.remoteActiveStrokes.delete(peerId);
    if (collabState.followingPeerId === peerId) {
      collabState.followingPeerId = null;
    }
    if (peer) {
      showCollabToast(`${peer.name} вышел из комнаты`);
    }
    updateCollabUI();
    scheduleRender();
  },
  onStatus() {
    updateCollabUI();
  },
  onMessage(senderPeerId, msg) {
    if (!msg || typeof msg !== 'object') return;
    const board = getActiveBoard();
    let peer = collabState.peers.get(senderPeerId);
    if (!peer) {
      peer = {
        peerId: senderPeerId,
        name: 'Участник',
        color: CollabCore.PARTICIPANT_COLORS[1],
        role: getEffectivePeerRole(senderPeerId),
        cursor: null,
        selectedIds: [],
        editingId: null,
        camera: null
      };
      collabState.peers.set(senderPeerId, peer);
    }

    if (msg.type === 'hello' || msg.type === 'profile_update') {
      if (msg.profile) {
        if (msg.profile.name) peer.name = String(msg.profile.name).slice(0, 24);
        if (msg.profile.color) peer.color = msg.profile.color;
      }
      if (msg.type === 'hello' && isCollabOwner() && !collabState.syncedPeerIds.has(senderPeerId)) {
        collabState.syncedPeerIds.add(senderPeerId);
        broadcastBoardFullSync(senderPeerId);
      }
      updateCollabUI();
      scheduleRender();
      return;
    }

    if (msg.type === 'request_full_sync') {
      if (isCollabOwner()) {
        collabState.syncedPeerIds.add(senderPeerId);
        broadcastBoardFullSync(senderPeerId);
      }
      return;
    }

    if (msg.type === 'full_sync' && msg.board) {
      if (isCollabOwner()) return;
      collabState.isApplyingRemote = true;
      try {
        collabManager.ownerId = msg.ownerId || senderPeerId;
        if (msg.roomCode) collabManager.roomCode = msg.roomCode;
        if (msg.roles && typeof msg.roles === 'object') {
          collabState.roles.clear();
          for (const [pid, r] of Object.entries(msg.roles)) {
            collabState.roles.set(pid, r);
          }
          if (msg.roles[collabManager.myPeerId]) {
            collabManager.role = msg.roles[collabManager.myPeerId];
          }
        }
        captureLocalSessionForGuest();
        const syncedBoard = Core.ensureBoardLayers(JSON.parse(JSON.stringify(msg.board)));
        state.boards = [syncedBoard];
        state.activeBoardId = syncedBoard.id;
        boardTitleInput.value = syncedBoard.name || 'Совместная доска';
        state.selectedIds.clear();
        eraseCache.clear();
        collabState.tombstones.clear();
        if (!collabState.hadInitialFullSync && msg.ownerCamera && Number.isFinite(msg.ownerCamera.zoom)) {
          state.camera = {
            x: Number(msg.ownerCamera.x) || 0,
            y: Number(msg.ownerCamera.y) || 0,
            zoom: Number(msg.ownerCamera.zoom) || 1
          };
        }
        collabState.hadInitialFullSync = true;
        collabState.lastCommittedItems = JSON.parse(JSON.stringify(syncedBoard.items));
        collabState.lastCommittedLayersJson = JSON.stringify(syncedBoard.layers.map(l => ({ id: l.id, name: l.name, kind: l.kind, visible: l.visible, locked: l.locked, opacity: l.opacity })));
        collabState.collabUndoStack = [];
        collabState.collabRedoStack = [];
        if (collabState.openPinId) renderPinPopover();
        updateUIState();
        updateCollabUI();
        render();
      } finally {
        collabState.isApplyingRemote = false;
      }
      return;
    }

    if (msg.type === 'role_update') {
      if (msg.peerId && msg.role) {
        collabState.roles.set(msg.peerId, msg.role);
        const p = collabState.peers.get(msg.peerId);
        if (p) p.role = msg.role;
        if (msg.peerId === collabManager.myPeerId) {
          collabManager.role = msg.role;
          showCollabToast(msg.role === 'viewer' ? 'Ваша роль изменена: Только просмотр' : 'Ваша роль изменена: Редактор');
          if (isCollabViewer() && editingItemId) finishInlineEdit();
        }
        updateUIState();
        updateCollabUI();
      }
      return;
    }

    if (msg.type === 'kicked') {
      leaveCollabRoom();
      showCollabToast('Владелец отключил вас от комнаты');
      return;
    }

    if (msg.type === 'cursor_state') {
      peer.cursor = msg.cursor ? { ...msg.cursor } : null;
      peer.selectedIds = Array.isArray(msg.selectedIds) ? msg.selectedIds : [];
      peer.editingId = msg.editingId || null;
      peer.camera = msg.camera ? { ...msg.camera } : null;
      if (collabState.followingPeerId === senderPeerId && peer.camera) {
        state.camera.x = peer.camera.x;
        state.camera.y = peer.camera.y;
        state.camera.zoom = peer.camera.zoom;
      }
      scheduleRender();
      return;
    }

    if (msg.type === 'summon' && msg.camera) {
      state.camera.x = msg.camera.x;
      state.camera.y = msg.camera.y;
      state.camera.zoom = msg.camera.zoom;
      showCollabToast(`${peer.name} позвал(а) всех к своему экрану`);
      render();
      return;
    }

    if (msg.type === 'laser_point') {
      let ls = collabState.remoteLaserByStrokeId.get(msg.strokeId);
      const pts = Array.isArray(msg.pts) ? msg.pts : (msg.point ? [msg.point] : []);
      if (!msg.finish && pts.length > 0) {
        if (!ls) {
          ls = {
            id: msg.strokeId,
            peerId: senderPeerId,
            name: msg.name || peer.name,
            color: msg.color || peer.color || '#ec4899',
            points: [],
            createdAt: performance.now()
          };
          collabState.remoteLaserByStrokeId.set(msg.strokeId, ls);
          laserStrokes.push(ls);
        }
        ls.color = msg.color || peer.color || ls.color;
        ls.name = msg.name || peer.name;
        for (const p of pts) ls.points.push({ x: p.x, y: p.y });
        ls.createdAt = performance.now();
        startLaserLoop();
      } else if (msg.finish && ls) {
        collabState.remoteLaserByStrokeId.delete(msg.strokeId);
      }
      return;
    }

    if (msg.type === 'paint_preview') {
      if (getEffectivePeerRole(senderPeerId) === 'viewer') return;
      if (msg.finish || msg.stroke === null) {
        collabState.remoteActiveStrokes.delete(senderPeerId);
      } else if (Array.isArray(msg.pts) && msg.strokeId) {
        let rs = collabState.remoteActiveStrokes.get(senderPeerId);
        if (!rs || rs.id !== msg.strokeId) {
          rs = {
            id: msg.strokeId,
            layerId: msg.layerId,
            type: 'stroke',
            points: [],
            color: msg.color || '#1e293b',
            width: msg.width || 4,
            alpha: msg.alpha ?? 1
          };
          collabState.remoteActiveStrokes.set(senderPeerId, rs);
        }
        for (const pt of msg.pts) rs.points.push({ x: pt.x, y: pt.y });
        strokePathCache.delete(rs);
      } else if (msg.stroke) {
        collabState.remoteActiveStrokes.set(senderPeerId, msg.stroke);
      }
      scheduleRender();
      return;
    }

    if (msg.type === 'state_digest' && !isCollabOwner() && board && Array.isArray(msg.digest)) {
      if (msg.boardId && msg.boardId !== board.id) return;
      if (performance.now() - collabState.lastLocalEditAt < 1800) return;
      const busy = getLocalBusyItemIds();
      const localMap = new Map(board.items.map(i => [i.id, i]));
      const digestMap = new Map(msg.digest.map(([id, v, n]) => [id, { version: v, versionNonce: n }]));
      const requestIds = [];
      for (const [id, dv] of digestMap.entries()) {
        if (busy.has(id)) continue;
        const loc = localMap.get(id);
        if (!loc || CollabCore.compareItemVersions(dv, loc) > 0) {
          requestIds.push(id);
        }
      }
      // Clean orphaned items already deleted on Owner
      const prevLen = board.items.length;
      board.items = board.items.filter(it => digestMap.has(it.id) || busy.has(it.id) || !Number.isInteger(it.version));
      let didHeal = board.items.length !== prevLen;

      // Sync z-order with Owner's authoritative item order
      const digestIds = msg.digest.map(d => d[0]);
      const digestSet = new Set(digestIds);
      const localCommon = board.items.map(i => i.id).filter(id => digestSet.has(id));
      const localSet = new Set(localCommon);
      const ownerCommon = digestIds.filter(id => localSet.has(id));
      if (localCommon.length === ownerCommon.length && localCommon.some((id, idx) => id !== ownerCommon[idx])) {
        board.items = CollabCore.applyOpsToItems(board.items, [{ kind: 'reorder', afterOrder: digestIds }], 'forward');
        didHeal = true;
      }

      if (didHeal) {
        collabState.lastCommittedItems = JSON.parse(JSON.stringify(board.items));
        eraseCache.clear();
        scheduleRender();
      }
      if (requestIds.length > 0) {
        collabManager.sendTo(senderPeerId, { type: 'request_items', ids: requestIds });
      }
      return;
    }

    if (msg.type === 'request_items' && isCollabOwner() && board && Array.isArray(msg.ids)) {
      const idSet = new Set(msg.ids);
      const ops = [];
      for (const it of board.items) {
        if (idSet.has(it.id)) {
          ops.push({ kind: 'upsert', id: it.id, after: JSON.parse(JSON.stringify(it)) });
        }
      }
      if (ops.length > 0) {
        collabManager.sendTo(senderPeerId, { type: 'board_patch', patch: { kind: 'items_ops', ops } });
      }
      return;
    }

    if (msg.type === 'board_patch' && msg.patch && board) {
      const senderRole = getEffectivePeerRole(senderPeerId);
      const isReactionOrPin = msg.patch.kind === 'reaction' || msg.patch.kind === 'pin_comment';
      if (senderRole === 'viewer' && !isReactionOrPin) return;

      collabState.isApplyingRemote = true;
      try {
        const effectiveRole = isReactionOrPin && senderRole === 'viewer' ? 'editor' : senderRole;
        const rejectedIds = [];
        const applied = CollabCore.applyRemoteBoardPatch(
          board,
          msg.patch,
          senderPeerId,
          effectiveRole,
          collabManager.ownerId,
          {
            tombstones: collabState.tombstones,
            busyItemIds: isCollabOwner() ? null : getLocalBusyItemIds(),
            rejectedIds
          }
        );
        if (applied) {
          if (msg.patch.kind === 'clear_board') {
            const remainingIds = new Set(board.items.map(i => i.id));
            for (const sid of [...state.selectedIds]) {
              if (!remainingIds.has(sid)) state.selectedIds.delete(sid);
            }
            if (editingItemId && !remainingIds.has(editingItemId)) {
              editingItemId = null;
              inlineEditor.classList.add('hidden');
            }
          } else if (msg.patch.kind === 'layers_sync') {
            Core.ensureBoardLayers(board);
            collabState.lastCommittedLayersJson = JSON.stringify(board.layers.map(l => ({ id: l.id, name: l.name, kind: l.kind, visible: l.visible, locked: l.locked, opacity: l.opacity })));
            if (state.showLayers) renderLayersPanel();
          }
          eraseCache.clear();
          collabState.lastCommittedItems = JSON.parse(JSON.stringify(board.items));
          if (isCollabOwner()) {
            collabManager.broadcast(msg, senderPeerId);
          }
          if (collabState.openPinId) renderPinPopover();
          refreshSearchIfOpen();
          updateUIState();
          render();
        }
        if (isCollabOwner() && rejectedIds.length > 0) {
          const rejSet = new Set(rejectedIds);
          const fixOps = board.items
            .filter(i => rejSet.has(i.id))
            .map(i => ({ kind: 'upsert', id: i.id, after: JSON.parse(JSON.stringify(i)) }));
          if (fixOps.length > 0) {
            collabManager.sendTo(senderPeerId, { type: 'board_patch', patch: { kind: 'items_ops', ops: fixOps } });
          }
        }
      } finally {
        collabState.isApplyingRemote = false;
      }
    }
  }
});

function broadcastCursorNow(force = false) {
  if (!isCollabActive()) return;
  const now = performance.now();
  const minInterval = collabManager.getTransportSummary() === 'custom-relay' ? 150 : 45;
  if (!force && now - lastCursorBroadcastAt < minInterval) return;
  lastCursorBroadcastAt = now;
  collabManager.broadcast({
    type: 'cursor_state',
    cursor: pointerWorldPos ? { x: pointerWorldPos.x, y: pointerWorldPos.y } : null,
    selectedIds: [...state.selectedIds],
    editingId: editingItemId || null,
    camera: { ...state.camera }
  }, null, { ephemeral: true });
}

function updateCollabUI() {
  if (!btnCollab) return;
  const active = isCollabActive();
  const peersCount = collabState.peers.size;
  const mode = collabManager.getTransportSummary();
  const connected = [...collabManager.peers.values()].filter(p => p.joined || (p.dc && p.dc.readyState === 'open')).length;

  btnCollab.classList.toggle('active', active);
  if (collabStatusDot) {
    collabStatusDot.className = 'collab-dot ' + (active ? (connected > 0 ? 'online' : 'hosting') : 'offline');
  }
  if (collabLabel) {
    if (!active) {
      collabLabel.textContent = 'Совместно';
    } else if (isCollabViewer()) {
      collabLabel.textContent = `Просмотр (${peersCount + 1})`;
    } else {
      collabLabel.textContent = `${collabManager.roomCode || 'P2P'} (${peersCount + 1})`;
    }
    const modeHint = mode === 'webrtc-p2p' ? 'Прямой P2P (WebRTC)' : mode === 'custom-relay' ? 'Relay WSS (E2EE)' : 'Ожидание участников';
    btnCollab.title = active ? `${modeHint} • Код: ${collabManager.roomCode || 'DIRECT'}` : 'Совместная доска';
  }

  if (collabPeersBar) {
    collabPeersBar.classList.toggle('hidden', !active);
  }
  if (btnCollabSummon) {
    btnCollabSummon.classList.toggle('hidden', !active || !isCollabOwner());
  }
  if (collabAvatars) {
    collabAvatars.innerHTML = '';
    if (active) {
      const selfChip = document.createElement('span');
      selfChip.className = 'collab-avatar self';
      selfChip.style.background = collabProfile.color;
      selfChip.title = `${collabProfile.name} (Вы • ${isCollabOwner() ? 'Владелец' : isCollabViewer() ? 'Зритель' : 'Редактор'})`;
      selfChip.textContent = (collabProfile.name || 'Я').slice(0, 1).toUpperCase();
      collabAvatars.appendChild(selfChip);

      for (const peer of collabState.peers.values()) {
        const btn = document.createElement('button');
        btn.className = 'collab-avatar' + (collabState.followingPeerId === peer.peerId ? ' following' : '');
        btn.style.background = peer.color || CollabCore.PARTICIPANT_COLORS[1];
        btn.title = `${peer.name} — нажмите, чтобы следовать за камерой`;
        btn.textContent = (peer.name || 'П').slice(0, 1).toUpperCase();
        btn.addEventListener('click', () => {
          collabState.followingPeerId = collabState.followingPeerId === peer.peerId ? null : peer.peerId;
          if (collabState.followingPeerId && peer.camera) {
            state.camera = { ...peer.camera };
            showCollabToast(`Следование за ${peer.name}`);
          } else {
            showCollabToast('Следование выключено');
          }
          updateCollabUI();
          render();
        });
        collabAvatars.appendChild(btn);
      }
    }
  }

  if (collabSessionStatus) {
    if (!active) {
      collabSessionStatus.textContent = 'Не подключено — создайте комнату или войдите по коду.';
    } else {
      const roleText = isCollabOwner() ? 'Владелец комнаты' : (isCollabViewer() ? 'Зритель (только просмотр)' : 'Редактор');
      const modeText = mode === 'webrtc-p2p' ? 'Прямой P2P' : mode === 'custom-relay' ? 'Relay WSS E2EE' : 'Ожидание';
      collabSessionStatus.textContent = `Активно (${modeText}) • ${roleText} • Код: ${collabManager.roomCode || 'DIRECT'} • Участников: ${connected + 1}`;
    }
  }

  if (collabRoomBadge && collabRoomCodeText) {
    collabRoomBadge.classList.toggle('hidden', !active || !isCollabOwner() || !collabManager.roomCode);
    if (collabManager.roomCode) collabRoomCodeText.textContent = collabManager.roomCode;
  }
  if (btnCopyRoomLink) {
    const canShareLink = active && isCollabOwner() && Boolean(collabManager.roomCode) && window.location.protocol.startsWith('http');
    btnCopyRoomLink.classList.toggle('hidden', !canShareLink);
  }
  if (btnCollabResync) {
    btnCollabResync.classList.toggle('hidden', !active);
    if (active) {
      btnCollabResync.textContent = isCollabOwner() ? 'Разослать доску всем' : 'Синхронизировать доску';
    }
  }
  if (btnCollabSaveCopy) {
    btnCollabSaveCopy.classList.toggle('hidden', !active || isCollabOwner());
  }
  if (btnCollabLeave) {
    btnCollabLeave.classList.toggle('hidden', !active);
  }
  if (collabParticipantsWrap && collabParticipantsList) {
    collabParticipantsWrap.classList.toggle('hidden', !active);
    if (active) {
      collabParticipantsList.innerHTML = '';
      const selfRow = document.createElement('div');
      selfRow.className = 'collab-participant-row';
      selfRow.innerHTML = `<span class="collab-p-dot" style="background:${collabProfile.color}"></span><span class="collab-p-name"></span><span class="collab-p-role">${isCollabOwner() ? 'Владелец (Вы)' : isCollabViewer() ? 'Зритель (Вы)' : 'Редактор (Вы)'}</span>`;
      selfRow.querySelector('.collab-p-name').textContent = collabProfile.name;
      collabParticipantsList.appendChild(selfRow);

      for (const peer of collabState.peers.values()) {
        const row = document.createElement('div');
        row.className = 'collab-participant-row';
        const dot = document.createElement('span');
        dot.className = 'collab-p-dot';
        dot.style.background = peer.color || CollabCore.PARTICIPANT_COLORS[1];
        const nameEl = document.createElement('span');
        nameEl.className = 'collab-p-name';
        nameEl.textContent = peer.name || 'Участник';
        row.append(dot, nameEl);

        if (isCollabOwner()) {
          const sel = document.createElement('select');
          sel.className = 'collab-role-select';
          const optE = new Option('Редактор', 'editor');
          const optV = new Option('Зритель', 'viewer');
          sel.append(optE, optV);
          sel.value = getEffectivePeerRole(peer.peerId) === 'viewer' ? 'viewer' : 'editor';
          sel.addEventListener('change', () => {
            collabState.roles.set(peer.peerId, sel.value);
            peer.role = sel.value;
            collabManager.broadcast({ type: 'role_update', peerId: peer.peerId, role: sel.value });
            updateCollabUI();
          });
          const kickBtn = document.createElement('button');
          kickBtn.className = 'chip-btn';
          kickBtn.textContent = '×';
          kickBtn.title = 'Отключить участника';
          kickBtn.addEventListener('click', () => {
            collabManager.sendTo(peer.peerId, { type: 'kicked' });
            collabManager.disconnectPeer(peer.peerId);
            collabState.peers.delete(peer.peerId);
            updateCollabUI();
            render();
          });
          row.append(sel, kickBtn);
        } else {
          const roleEl = document.createElement('span');
          roleEl.className = 'collab-p-role';
          roleEl.textContent = peer.peerId === collabManager.ownerId ? 'Владелец' : (getEffectivePeerRole(peer.peerId) === 'viewer' ? 'Зритель' : 'Редактор');
          row.appendChild(roleEl);
        }
        collabParticipantsList.appendChild(row);
      }
    }
  }
}

function leaveCollabRoom() {
  if (collabState.digestTimer) {
    clearInterval(collabState.digestTimer);
    collabState.digestTimer = null;
  }
  collabManager.leave();
  collabState.peers.clear();
  collabState.roles.clear();
  collabState.syncedPeerIds.clear();
  collabState.tombstones.clear();
  collabState.remoteActiveStrokes.clear();
  collabState.remoteLaserByStrokeId.clear();
  collabState.followingPeerId = null;
  collabState.hadInitialFullSync = false;
  collabState.collabUndoStack = [];
  collabState.collabRedoStack = [];
  restoreLocalSessionAfterGuest();
  updateUIState();
  updateCollabUI();
  render();
}

window.addEventListener('beforeunload', () => {
  if (isCollabActive()) collabManager.leave();
});

window.__sboardCollab = {
  manager: collabManager,
  collabState,
  getProfile: () => ({ ...collabProfile }),
  setProfile: setCollabProfile,
  getNetSettings: () => ({ ...collabNetSettings }),
  setNetSettings: saveCollabNetworkSettings,
  saveCopy: saveCollabCopyLocally,
  leave: leaveCollabRoom
};
function captureSnapshot() {
  const b = getActiveBoard();
  if (!b) return null;
  const itemsJson = JSON.stringify(b.items);
  const layersMeta = b.layers.map(l => ({
    id: l.id,
    name: l.name,
    kind: l.kind || 'vector',
    visible: l.visible,
    locked: l.locked,
    opacity: l.opacity
  }));
  return {
    itemsJson,
    metaJson: JSON.stringify({ layers: layersMeta, activeLayerId: b.activeLayerId })
  };
}

function snapshotsEqual(a, b) {
  if (!a || !b) return false;
  return a.itemsJson === b.itemsJson && a.metaJson === b.metaJson;
}

function restoreSnapshot(snap) {
  const b = getActiveBoard();
  if (!b || !snap) return;
  b.items = JSON.parse(snap.itemsJson);
  const meta = JSON.parse(snap.metaJson);
  b.layers = meta.layers.map(l => ({ ...l }));
  b.activeLayerId = meta.activeLayerId;
  Core.ensureBoardLayers(b);
  eraseCache.clear();
}

function pushHistory() {
  const b = getActiveBoard();
  const curLayersJson = b
    ? JSON.stringify(b.layers.map(l => ({ id: l.id, name: l.name, kind: l.kind, visible: l.visible, locked: l.locked, opacity: l.opacity })))
    : '';
  if (b && !collabState.isApplyingRemote && isCollabActive() && !isCollabViewer()) {
    collabState.lastLocalEditAt = performance.now();
    const ops = CollabCore.diffItemsSnapshot(collabState.lastCommittedItems, b.items, true);
    if (ops.length > 0) {
      collabState.collabUndoStack.push(ops);
      if (collabState.collabUndoStack.length > 80) collabState.collabUndoStack.shift();
      collabState.collabRedoStack = [];
      const netOps = CollabCore.stripOpsForNetwork(ops, collabState.tombstones);
      collabManager.broadcast({
        type: 'board_patch',
        patch: { kind: 'items_ops', ops: netOps }
      });
    }
    if (isCollabOwner() && curLayersJson !== collabState.lastCommittedLayersJson) {
      collabManager.broadcast({
        type: 'board_patch',
        patch: { kind: 'layers_sync', layers: JSON.parse(JSON.stringify(b.layers)) }
      });
    }
    collabState.lastCommittedItems = JSON.parse(JSON.stringify(b.items));
    collabState.lastCommittedLayersJson = curLayersJson;
  } else if (b) {
    collabState.lastCommittedItems = JSON.parse(JSON.stringify(b.items));
    collabState.lastCommittedLayersJson = curLayersJson;
  }

  const snapshot = captureSnapshot();
  if (state.historyIndex >= 0 && snapshotsEqual(state.history[state.historyIndex], snapshot)) {
    return;
  }
  if (state.historyIndex < state.history.length - 1) {
    state.history = state.history.slice(0, state.historyIndex + 1);
  }
  state.history.push(snapshot);
  if (state.history.length > 80) state.history.shift();
  state.historyIndex = state.history.length - 1;
  updateUIState();
  scheduleAutosave();
}

function resetHistory() {
  const b = getActiveBoard();
  collabState.lastCommittedItems = b ? JSON.parse(JSON.stringify(b.items)) : [];
  collabState.lastCommittedLayersJson = b
    ? JSON.stringify(b.layers.map(l => ({ id: l.id, name: l.name, kind: l.kind, visible: l.visible, locked: l.locked, opacity: l.opacity })))
    : '';
  collabState.collabUndoStack = [];
  collabState.collabRedoStack = [];
  state.history = [captureSnapshot()];
  state.historyIndex = 0;
  updateUIState();
}

function undo() {
  if (isCollabActive()) {
    if (isCollabViewer() || collabState.collabUndoStack.length === 0) return;
    const b = getActiveBoard();
    if (!b) return;
    const ops = collabState.collabUndoStack.pop();
    const safeOps = ops.filter(op => {
      const existing = b.items.find(i => i.id === op.id);
      if (existing && CollabCore.isOwnerLockedItem(existing) && !isCollabOwner()) return false;
      return true;
    });
    const prevSnapshot = JSON.parse(JSON.stringify(b.items));
    b.items = CollabCore.applyOpsToItems(b.items, safeOps, 'backward');
    const opsDiff = CollabCore.diffItemsSnapshot(prevSnapshot, b.items, true);
    collabState.collabRedoStack.push(ops);
    if (opsDiff.length > 0) {
      collabState.lastLocalEditAt = performance.now();
      const netOps = CollabCore.stripOpsForNetwork(opsDiff, collabState.tombstones);
      collabManager.broadcast({ type: 'board_patch', patch: { kind: 'items_ops', ops: netOps } });
    }
    collabState.lastCommittedItems = JSON.parse(JSON.stringify(b.items));
    eraseCache.clear();
    state.selectedIds.clear();
    refreshSearchIfOpen();
    updateUIState();
    scheduleAutosave();
    render();
    return;
  }
  if (state.historyIndex <= 0) return;
  state.historyIndex--;
  restoreSnapshot(state.history[state.historyIndex]);
  state.selectedIds.clear();
  refreshSearchIfOpen();
  updateUIState();
  scheduleAutosave();
  render();
}

function redo() {
  if (isCollabActive()) {
    if (isCollabViewer() || collabState.collabRedoStack.length === 0) return;
    const b = getActiveBoard();
    if (!b) return;
    const ops = collabState.collabRedoStack.pop();
    const safeOps = ops.filter(op => {
      const existing = b.items.find(i => i.id === op.id);
      if (existing && CollabCore.isOwnerLockedItem(existing) && !isCollabOwner()) return false;
      return true;
    });
    const prevSnapshot = JSON.parse(JSON.stringify(b.items));
    b.items = CollabCore.applyOpsToItems(b.items, safeOps, 'forward');
    const opsDiff = CollabCore.diffItemsSnapshot(prevSnapshot, b.items, true);
    collabState.collabUndoStack.push(ops);
    if (opsDiff.length > 0) {
      collabState.lastLocalEditAt = performance.now();
      const netOps = CollabCore.stripOpsForNetwork(opsDiff, collabState.tombstones);
      collabManager.broadcast({ type: 'board_patch', patch: { kind: 'items_ops', ops: netOps } });
    }
    collabState.lastCommittedItems = JSON.parse(JSON.stringify(b.items));
    eraseCache.clear();
    state.selectedIds.clear();
    refreshSearchIfOpen();
    updateUIState();
    scheduleAutosave();
    render();
    return;
  }
  if (state.historyIndex >= state.history.length - 1) return;
  state.historyIndex++;
  restoreSnapshot(state.history[state.historyIndex]);
  state.selectedIds.clear();
  refreshSearchIfOpen();
  updateUIState();
  scheduleAutosave();
  render();
}

function isTextSelectionOnly() {
  if (state.tool !== 'select' || state.selectedIds.size === 0) return false;
  const selected = getItems().filter(i => state.selectedIds.has(i.id));
  return selected.length > 0 && selected.every(i => i.type === 'text');
}

function isTextOrNoteSelectionOnly() {
  if (state.tool !== 'select' || state.selectedIds.size === 0) return false;
  const selected = getItems().filter(i => state.selectedIds.has(i.id));
  return selected.length > 0 && selected.every(i => i.type === 'text' || i.type === 'note');
}

function getSelectedEditableTextItems() {
  const board = getActiveBoard();
  return getItems().filter(i => state.selectedIds.has(i.id) && Core.isItemEditable(i, board) && (i.type === 'text' || i.type === 'note'));
}

function hasEditableSelection() {
  if (isCollabViewer()) return false;
  const board = getActiveBoard();
  return getItems().some(i => state.selectedIds.has(i.id) && Core.isItemEditable(i, board));
}

function getLockedSelectionBadgeRect(sb) {
  if (!sb) return null;
  const br = worldToScreen(sb.x + sb.w, sb.y);
  return { x: br.x - 14, y: br.y - 14, size: 22 };
}

function hitTestLockBadge(sx, sy) {
  if (hasEditableSelection() || !isCollabOwner()) return false;
  const sb = getSelectionBounds();
  const rect = getLockedSelectionBadgeRect(sb);
  if (!rect) return false;
  return Math.hypot(sx - rect.x, sy - rect.y) <= rect.size / 2 + 4;
}

function toggleLockSelected() {
  if (isCollabViewer()) {
    showCollabToast('Режим просмотра: изменение объектов отключено');
    return;
  }
  if (!isCollabOwner()) {
    showCollabToast('Блокировать и разблокировать объекты может только владелец комнаты');
    return;
  }
  const board = getActiveBoard();
  if (!board || state.selectedIds.size === 0) return;
  const selected = board.items.filter(i => state.selectedIds.has(i.id));
  if (selected.length === 0) return;
  const allLocked = selected.every(i => i.locked === true);
  const nextLocked = !allLocked;
  if (nextLocked) {
    if (editingItemId && state.selectedIds.has(editingItemId)) {
      finishInlineEdit();
    }
    const ownerFlag = isCollabOwner();
    for (const item of selected) {
      item.locked = true;
      item.lockedByOwner = ownerFlag;
    }
  } else {
    const unlockable = selected.filter(i => canLocalUnlockItem(i));
    if (unlockable.length === 0) {
      showCollabToast('Только владелец комнаты может разблокировать этот объект');
      return;
    }
    for (const item of unlockable) {
      item.locked = false;
      delete item.lockedByOwner;
    }
  }
  pushHistory();
  updateUIState();
  render();
}

function syncSizeControls() {
  let current = state.strokeWidth;
  if (state.tool === 'eraser') {
    sizeSlider.min = 6;
    sizeSlider.max = 80;
    current = state.eraserSize;
  } else {
    sizeSlider.min = 1;
    sizeSlider.max = 60;
    current = state.strokeWidth;
  }
  sizeSlider.value = current;
  sizeValueEl.textContent = `${Math.round(current)} px`;

  document.querySelectorAll('.width-btn').forEach(btn => {
    btn.classList.toggle('active', Number(btn.dataset.width) === current);
  });
}

function syncTextFormatBar(selectedItems) {
  const itemsList = selectedItems || getItems().filter(i => state.selectedIds.has(i.id));
  const textNotes = itemsList.filter(i => i.type === 'text' || i.type === 'note');
  const editingItem = editingItemId ? getItems().find(i => i.id === editingItemId) : null;
  const isEditingTextNote = Boolean(editingItem && (editingItem.type === 'text' || editingItem.type === 'note'));
  const showBar = state.tool === 'text' || state.tool === 'note' || textNotes.length > 0 || isEditingTextNote;

  textFormatBar.classList.toggle('hidden', !showBar);
  if (!showBar) {
    textColorPopover.classList.add('hidden');
    return;
  }

  const ref = editingItem && (editingItem.type === 'text' || editingItem.type === 'note')
    ? editingItem
    : (textNotes.length > 0 ? textNotes[0] : null);

  const curFamily = ref?.fontFamily || state.fontFamily;
  const curWeight = ref ? (ref.fontWeight === 'bold') : state.boldEnabled;
  const curItalic = ref ? (ref.fontStyle === 'italic') : state.italicEnabled;
  const curAlign = ref?.textAlign || state.textAlign || 'center';
  const curAuto = ref
    ? (ref.autoFontSize !== undefined ? Boolean(ref.autoFontSize) : (ref.type === 'note' && !ref.fontSize))
    : state.autoFontEnabled;

  let curFs = ref?.fontSize || state.fontSize;
  if (ref && curAuto) {
    const rw = Math.max(40, Math.abs(ref.w || 200));
    const rh = Math.max(36, Math.abs(ref.h || 60));
    const padX = ref.type === 'note' ? 12 : 6;
    const padY = ref.type === 'note' ? 12 : 4;
    const rawTxt = editingItem && editingItem.id === ref.id ? inlineEditor.value : (ref.text || '');
    curFs = resolveBoxTypography(ctx, { ...ref, text: rawTxt, autoFontSize: true }, rw, rh, padX, padY).fontSize;
  }

  fontFamilySelect.value = [...fontFamilySelect.options].some(o => o.value === curFamily) ? curFamily : fontFamilySelect.options[0].value;
  if (document.activeElement !== fontSizeInput) {
    fontSizeInput.value = Math.round(curFs);
  }
  btnFontAuto.classList.toggle('active', curAuto);
  btnFmtBold.classList.toggle('active', curWeight);
  btnBoldToggle.classList.toggle('active', curWeight);
  btnItalicToggle.classList.toggle('active', curItalic);

  document.querySelectorAll('#text-format-bar .align-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.align === curAlign);
  });

  const displayColor = ref
    ? getEffectiveTextColor(ref)
    : (state.textColor || state.color);
  textColorBar.style.background = displayColor;
  if (/^#[0-9a-f]{6}$/i.test(displayColor)) {
    textColorInput.value = displayColor;
  }
}

function updateUIState() {
  const viewerMode = isCollabViewer();
  if (isCollabActive()) {
    btnUndo.disabled = viewerMode || collabState.collabUndoStack.length === 0;
    btnRedo.disabled = viewerMode || collabState.collabRedoStack.length === 0;
  } else {
    btnUndo.disabled = state.historyIndex <= 0;
    btnRedo.disabled = state.historyIndex >= state.history.length - 1;
  }
  selectionActions.classList.toggle('hidden', state.selectedIds.size === 0);

  const selectedItems = getItems().filter(i => state.selectedIds.has(i.id));
  const hasGroup = selectedItems.some(i => Boolean(i.groupId));
  const anyEditable = hasEditableSelection();
  const allLocked = selectedItems.length > 0 && selectedItems.every(i => i.locked === true);
  const ownerLockedBlocked = !isCollabOwner() || (allLocked && selectedItems.every(i => !canLocalUnlockItem(i)));
  btnGroup.disabled = viewerMode || state.selectedIds.size < 2 || !anyEditable;
  btnUngroup.disabled = viewerMode || !hasGroup || !anyEditable;
  if (btnLockToggle) {
    btnLockToggle.disabled = viewerMode || !isCollabOwner() || state.selectedIds.size === 0 || ownerLockedBlocked;
    btnLockToggle.classList.toggle('active', allLocked);
    btnLockToggle.title = !isCollabOwner()
      ? 'Блокировать и разблокировать может только владелец комнаты'
      : (ownerLockedBlocked
        ? 'Заблокировано владельцем комнаты (только владелец может разблокировать)'
        : (allLocked ? 'Разблокировать (Ctrl+L)' : 'Заблокировать (Ctrl+L)'));
    btnLockToggle.innerHTML = allLocked
      ? '<svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><circle cx="12" cy="16" r="1.2"/></svg>'
      : '<svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/></svg>';
  }
  const btnDelSel = document.getElementById('btn-delete-sel');
  const btnDupSel = document.getElementById('btn-duplicate');
  const btnLayerUp = document.getElementById('btn-layer-up');
  const btnLayerDown = document.getElementById('btn-layer-down');
  if (btnDelSel) btnDelSel.disabled = viewerMode || !anyEditable;
  if (btnDupSel) btnDupSel.disabled = viewerMode || selectedItems.length === 0;
  if (btnLayerUp) btnLayerUp.disabled = viewerMode || !anyEditable;
  if (btnLayerDown) btnLayerDown.disabled = viewerMode || !anyEditable;
  const btnClearEl = document.getElementById('btn-clear');
  if (btnClearEl) btnClearEl.disabled = viewerMode;

  btnFillToggle.classList.toggle('active', state.fillEnabled);
  syncFillButtonVisual(selectedItems);
  btnDashToggle.classList.toggle('active', state.dashedEnabled);
  btnBoldToggle.classList.toggle('active', state.boldEnabled);
  btnSnap.classList.toggle('active', state.snapToGrid);
  btnMinimap.classList.toggle('active', state.showMinimap);
  btnLayers.classList.toggle('active', state.showLayers);
  syncSizeControls();
  syncTextFormatBar(selectedItems);
  if (state.showLayers) renderLayersPanel();
}

function scheduleAutosave() {
  if (isCollabActive() && !isCollabOwner()) return;
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    if (isCollabActive() && !isCollabOwner()) return;
    window.sboardAPI.saveAutosave({
      boards: state.boards,
      activeBoardId: state.activeBoardId,
      theme: state.theme,
      gridMode: state.gridMode,
      snapToGrid: state.snapToGrid,
      showMinimap: state.showMinimap,
      showLayers: state.showLayers
    });
  }, 350);
}

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  render();
}

window.addEventListener('resize', resizeCanvas);

function hexToRgb(hex) {
  if (!hex || typeof hex !== 'string' || !hex.startsWith('#') || hex.length < 7) return null;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  if ([r, g, b].some(Number.isNaN)) return null;
  return { r, g, b };
}

function syncFillButtonVisual(selectedItems) {
  const itemsList = selectedItems || getItems().filter(i => state.selectedIds.has(i.id));
  const selectedFilled = itemsList.filter(i => i.type === 'shape' && i.fill && i.color);
  const effectiveColor = selectedFilled.length > 0
    ? selectedFilled[selectedFilled.length - 1].color
    : state.color;

  if (!state.fillEnabled) {
    btnFillToggle.style.removeProperty('--fill-btn-bg');
    btnFillToggle.style.removeProperty('--fill-btn-stroke');
    btnFillToggle.style.removeProperty('--fill-btn-svg-fill');
    return;
  }

  const rgb = hexToRgb(effectiveColor);
  const lum = rgb ? (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) : 128;
  const isLightTheme = state.theme !== 'dark';
  const strokeColor = (isLightTheme && lum > 225)
    ? '#64748b'
    : (!isLightTheme && lum < 45)
      ? '#94a3b8'
      : effectiveColor;
  const bgColor = !rgb
    ? 'var(--accent-soft)'
    : (isLightTheme && lum > 225)
      ? 'rgba(100, 116, 139, 0.14)'
      : (!isLightTheme && lum < 45)
        ? 'rgba(148, 163, 184, 0.18)'
        : `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.16)`;

  btnFillToggle.style.setProperty('--fill-btn-bg', bgColor);
  btnFillToggle.style.setProperty('--fill-btn-stroke', strokeColor);
  btnFillToggle.style.setProperty('--fill-btn-svg-fill', effectiveColor);
}

function setDefaultSwatchColor(color) {
  state.color = color;
  document.querySelectorAll('.swatch').forEach(s => {
    s.classList.toggle('active', s.dataset.color.toLowerCase() === color.toLowerCase());
  });
  const customInput = document.getElementById('custom-color');
  if (customInput && /^#[0-9a-f]{6}$/i.test(color)) {
    customInput.value = color;
  }
  syncFillButtonVisual();
}

function applyTheme(theme) {
  state.theme = theme;
  document.body.classList.toggle('theme-dark', theme === 'dark');
  document.body.classList.toggle('theme-light', theme === 'light');
  document.getElementById('icon-theme-moon').classList.toggle('hidden', theme === 'dark');
  document.getElementById('icon-theme-sun').classList.toggle('hidden', theme === 'light');
  if (theme === 'dark' && state.color === '#1e293b') {
    setDefaultSwatchColor('#ffffff');
  } else if (theme === 'light' && state.color === '#ffffff') {
    setDefaultSwatchColor('#1e293b');
  } else {
    syncFillButtonVisual();
  }
  eraseCache.clear();
  scheduleAutosave();
  render();
}

function isColorDark(hex) {
  if (!hex || typeof hex !== 'string' || !hex.startsWith('#') || hex.length < 7) return false;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) < 145;
}

// 2-pass Layer-aware Hit Testing (only vector layers contain selectable items)
function findTopItemAt(wx, wy, filterFn = null, options = null) {
  const board = getActiveBoard();
  if (!board) return null;
  const items = board.items;
  const layers = board.layers;

  const searchLayer = (layerId, outlineOnly) => {
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (it.layerId !== layerId || it.type === 'frame' || isHighlighterItem(it)) continue;
      if (filterFn && !filterFn(it)) continue;
      if (Core.hitTestItem(it, wx, wy, state.camera.zoom, items, { outlineOnlyUnfilled: outlineOnly })) return it;
    }
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (it.layerId !== layerId || !isHighlighterItem(it)) continue;
      if (filterFn && !filterFn(it)) continue;
      if (Core.hitTestItem(it, wx, wy, state.camera.zoom, items, { outlineOnlyUnfilled: outlineOnly })) return it;
    }
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (it.layerId !== layerId || it.type !== 'frame') continue;
      if (filterFn && !filterFn(it)) continue;
      if (Core.hitTestItem(it, wx, wy, state.camera.zoom, items, { outlineOnlyUnfilled: outlineOnly })) return it;
    }
    return null;
  };

  const preferOutline = options && options.preferOutline;

  for (let li = layers.length - 1; li >= 0; li--) {
    const layer = layers[li];
    if (!layer.visible || layer.locked) continue;
    const hit = searchLayer(layer.id, Boolean(preferOutline));
    if (hit) return hit;
  }

  if (preferOutline) {
    for (let li = layers.length - 1; li >= 0; li--) {
      const layer = layers[li];
      if (!layer.visible || layer.locked) continue;
      const hit = searchLayer(layer.id, false);
      if (hit) return hit;
    }
  }
  return null;
}

function getSelectionBounds() {
  return Core.getSelectionBounds(getVisibleItems(), state.selectedIds);
}

function getSingleRotatableItem() {
  if (state.selectedIds.size !== 1) return null;
  const board = getActiveBoard();
  if (!board) return null;
  const id = [...state.selectedIds][0];
  const item = board.items.find(i => i.id === id);
  if (!item || !Core.isItemEditable(item, board)) return null;
  if (item.type === 'stroke' || item.type === 'connector') return null;
  return item;
}

function getRotateHandleScreenPos() {
  const item = getSingleRotatableItem();
  if (item && item.rotation && Math.abs(item.rotation) > 1e-6) {
    const ub = Core.getUnrotatedBounds(item);
    const cx = ub.x + ub.w / 2;
    const cy = ub.y + ub.h / 2;
    const topMid = Core.rotatePoint(cx, ub.y - 24 / state.camera.zoom, cx, cy, item.rotation);
    return worldToScreen(topMid.x, topMid.y);
  }
  const sb = getSelectionBounds();
  if (!sb || !item) return null;
  const tl = worldToScreen(sb.x, sb.y);
  const br = worldToScreen(sb.x + sb.w, sb.y + sb.h);
  return { x: (tl.x + br.x) / 2, y: tl.y - 24 };
}

function hitTestRotateHandle(sx, sy) {
  const pos = getRotateHandleScreenPos();
  if (!pos) return false;
  return Math.hypot(sx - pos.x, sy - pos.y) <= 9;
}

function getResizeHandles(sb) {
  const tl = worldToScreen(sb.x, sb.y);
  const br = worldToScreen(sb.x + sb.w, sb.y + sb.h);
  const mx = (tl.x + br.x) / 2;
  const my = (tl.y + br.y) / 2;
  return {
    nw: { x: tl.x, y: tl.y, cursor: 'nwse-resize' },
    n: { x: mx, y: tl.y, cursor: 'ns-resize' },
    ne: { x: br.x, y: tl.y, cursor: 'nesw-resize' },
    e: { x: br.x, y: my, cursor: 'ew-resize' },
    se: { x: br.x, y: br.y, cursor: 'nwse-resize' },
    s: { x: mx, y: br.y, cursor: 'ns-resize' },
    sw: { x: tl.x, y: br.y, cursor: 'nesw-resize' },
    w: { x: tl.x, y: my, cursor: 'ew-resize' }
  };
}

function hitTestResizeHandle(sx, sy) {
  if (!hasEditableSelection()) return null;
  const sb = getSelectionBounds();
  if (!sb) return null;
  const handles = getResizeHandles(sb);
  for (const [name, pt] of Object.entries(handles)) {
    if (Math.hypot(sx - pt.x, sy - pt.y) <= 8) return name;
  }
  return null;
}

// Drawing helpers
function drawGrid(targetCtx, width, height) {
  if (state.gridMode === 'none') return;
  const zoom = state.camera.zoom;
  let step = GRID_STEP;
  while (step * zoom < 20) step *= 2;
  while (step * zoom > 80) step /= 2;

  const startWorld = screenToWorld(0, 0);
  const endWorld = screenToWorld(width, height);
  const firstX = Math.floor(startWorld.x / step) * step;
  const firstY = Math.floor(startWorld.y / step) * step;

  const isDark = state.theme === 'dark';
  targetCtx.save();

  if (state.gridMode === 'grid') {
    targetCtx.strokeStyle = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)';
    targetCtx.lineWidth = 1;
    targetCtx.beginPath();
    for (let wx = firstX; wx <= endWorld.x; wx += step) {
      const sx = Math.round(wx * zoom + state.camera.x) + 0.5;
      targetCtx.moveTo(sx, 0);
      targetCtx.lineTo(sx, height);
    }
    for (let wy = firstY; wy <= endWorld.y; wy += step) {
      const sy = Math.round(wy * zoom + state.camera.y) + 0.5;
      targetCtx.moveTo(0, sy);
      targetCtx.lineTo(width, sy);
    }
    targetCtx.stroke();
  } else if (state.gridMode === 'dots') {
    targetCtx.fillStyle = isDark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.18)';
    for (let wx = firstX; wx <= endWorld.x; wx += step) {
      for (let wy = firstY; wy <= endWorld.y; wy += step) {
        const sx = wx * zoom + state.camera.x;
        const sy = wy * zoom + state.camera.y;
        targetCtx.fillRect(sx - 1, sy - 1, 2, 2);
      }
    }
  }
  targetCtx.restore();
}

function drawArrowHead(targetCtx, fromX, fromY, toX, toY, size) {
  const angle = Math.atan2(toY - fromY, toX - fromX);
  targetCtx.moveTo(toX, toY);
  targetCtx.lineTo(toX - size * Math.cos(angle - Math.PI / 6), toY - size * Math.sin(angle - Math.PI / 6));
  targetCtx.moveTo(toX, toY);
  targetCtx.lineTo(toX - size * Math.cos(angle + Math.PI / 6), toY - size * Math.sin(angle + Math.PI / 6));
}

function drawPolygon(targetCtx, points) {
  if (!points.length) return;
  targetCtx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    targetCtx.lineTo(points[i][0], points[i][1]);
  }
  targetCtx.closePath();
}

function getFreehandPath(item) {
  const pts = item.points;
  const last = pts[pts.length - 1];
  const mid = pts[Math.floor(pts.length / 2)];
  const key = `${pts.length}:${item.width}:${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}:${mid.x.toFixed(1)},${mid.y.toFixed(1)}:${last.x.toFixed(1)},${last.y.toFixed(1)}`;
  const cached = strokePathCache.get(item);
  if (cached && cached.key === key) return cached.path;

  const outline = window.PerfectFreehand.getStroke(pts, {
    size: Math.max(2, (item.width || 4) * 1.45),
    thinning: 0.42,
    smoothing: 0.5,
    streamline: 0.45,
    simulatePressure: true,
    last: item !== activeStroke
  });

  const path = new Path2D();
  if (outline.length > 0) {
    path.moveTo(outline[0][0], outline[0][1]);
    for (let i = 0; i < outline.length; i++) {
      const p0 = outline[i];
      const p1 = outline[(i + 1) % outline.length];
      path.quadraticCurveTo(p0[0], p0[1], (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2);
    }
    path.closePath();
  }
  strokePathCache.set(item, { key, path });
  return path;
}

function drawItemRaw(targetCtx, item, allItems, skipRotation = false) {
  targetCtx.save();

  if (!skipRotation && item.rotation && Math.abs(item.rotation) > 1e-6 && item.type !== 'stroke' && item.type !== 'connector') {
    const ub = Core.getUnrotatedBounds(item, allItems);
    const cx = ub.x + ub.w / 2;
    const cy = ub.y + ub.h / 2;
    targetCtx.translate(cx, cy);
    targetCtx.rotate(item.rotation);
    targetCtx.translate(-cx, -cy);
  }

  if (item.type === 'frame') {
    const hs = item.headerScale || 1;
    const isDark = state.theme === 'dark';
    const borderCol = item.color || '#64748b';
    targetCtx.fillStyle = isDark ? 'rgba(30, 41, 59, 0.35)' : 'rgba(241, 245, 249, 0.55)';
    targetCtx.strokeStyle = borderCol;
    targetCtx.lineWidth = 2 * hs;
    targetCtx.beginPath();
    targetCtx.roundRect(item.x, item.y, item.w, item.h, 12 * hs);
    targetCtx.fill();
    targetCtx.stroke();

    const title = item.title || 'Фрейм';
    targetCtx.font = `600 ${Math.round(14 * hs)}px "Segoe UI", sans-serif`;
    const textW = targetCtx.measureText(title).width;
    targetCtx.fillStyle = borderCol;
    targetCtx.beginPath();
    targetCtx.roundRect(item.x, item.y - 28 * hs, Math.max(80 * hs, textW + 20 * hs), 24 * hs, 6 * hs);
    targetCtx.fill();

    if (item.id !== editingItemId) {
      targetCtx.fillStyle = '#ffffff';
      targetCtx.textBaseline = 'middle';
      targetCtx.fillText(title, item.x + 10 * hs, item.y - 16 * hs);
    }
  } else if (item.type === 'stroke') {
    const pts = item.points;
    if (!pts || pts.length === 0) {
      targetCtx.restore();
      return;
    }
    targetCtx.globalAlpha *= (item.alpha ?? 1);
    targetCtx.strokeStyle = item.color;
    targetCtx.fillStyle = item.color;
    targetCtx.lineWidth = item.width * (item.alpha < 1 ? 3 : 1);
    targetCtx.lineCap = 'round';
    targetCtx.lineJoin = 'round';

    if (pts.length === 1) {
      targetCtx.beginPath();
      targetCtx.arc(pts[0].x, pts[0].y, targetCtx.lineWidth / 2, 0, Math.PI * 2);
      targetCtx.fill();
    } else if ((item.alpha ?? 1) === 1 && window.PerfectFreehand) {
      const path = getFreehandPath(item);
      targetCtx.fill(path);
    } else {
      targetCtx.beginPath();
      targetCtx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const midX = (pts[i].x + pts[i + 1].x) / 2;
        const midY = (pts[i].y + pts[i + 1].y) / 2;
        targetCtx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      const last = pts[pts.length - 1];
      targetCtx.lineTo(last.x, last.y);
      targetCtx.stroke();
    }
  } else if (item.type === 'shape') {
    targetCtx.strokeStyle = item.color;
    targetCtx.lineWidth = item.width || 3;
    targetCtx.lineCap = 'round';
    targetCtx.lineJoin = 'round';
    if (item.dashed) targetCtx.setLineDash([10, 7]);

    const { x, y, w, h, shape } = item;
    const left = Math.min(x, x + w);
    const right = Math.max(x, x + w);
    const top = Math.min(y, y + h);
    const bottom = Math.max(y, y + h);
    const absW = Math.abs(w);
    const absH = Math.abs(h);
    const cx = (left + right) / 2;
    const cy = (top + bottom) / 2;
    const isLineLike = shape === 'line' || shape === 'arrow' || shape === 'doubleArrow';

    targetCtx.beginPath();
    if (shape === 'rect') {
      targetCtx.rect(left, top, absW, absH);
    } else if (shape === 'roundRect') {
      targetCtx.roundRect(left, top, absW, absH, Math.min(20, absW * 0.2, absH * 0.2));
    } else if (shape === 'ellipse') {
      targetCtx.ellipse(cx, cy, absW / 2, absH / 2, 0, 0, Math.PI * 2);
    } else if (shape === 'triangle') {
      drawPolygon(targetCtx, [[cx, top], [right, bottom], [left, bottom]]);
    } else if (shape === 'diamond') {
      drawPolygon(targetCtx, [[cx, top], [right, cy], [cx, bottom], [left, cy]]);
    } else if (shape === 'hexagon') {
      const rx = absW / 2;
      const ry = absH / 2;
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
      }
      drawPolygon(targetCtx, pts);
    } else if (shape === 'star') {
      const rx = absW / 2;
      const ry = absH / 2;
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI / 5) * i - Math.PI / 2;
        const rMul = i % 2 === 0 ? 1 : 0.42;
        pts.push([cx + rx * rMul * Math.cos(a), cy + ry * rMul * Math.sin(a)]);
      }
      drawPolygon(targetCtx, pts);
    } else if (shape === 'line') {
      targetCtx.moveTo(x, y);
      targetCtx.lineTo(x + w, y + h);
    } else if (shape === 'arrow') {
      targetCtx.moveTo(x, y);
      targetCtx.lineTo(x + w, y + h);
      drawArrowHead(targetCtx, x, y, x + w, y + h, Math.max(12, (item.width || 3) * 3.5));
    } else if (shape === 'doubleArrow') {
      targetCtx.moveTo(x, y);
      targetCtx.lineTo(x + w, y + h);
      const sz = Math.max(12, (item.width || 3) * 3.5);
      drawArrowHead(targetCtx, x, y, x + w, y + h, sz);
      drawArrowHead(targetCtx, x + w, y + h, x, y, sz);
    }

    if (!isLineLike && item.fill) {
      targetCtx.save();
      targetCtx.globalAlpha *= 0.18;
      targetCtx.fillStyle = item.color;
      targetCtx.fill();
      targetCtx.restore();
    }
    targetCtx.stroke();
  } else if (item.type === 'connector') {
    const { x1, y1, x2, y2 } = Core.resolveConnectorEndpoints(item, allItems || []);
    targetCtx.strokeStyle = item.color || '#ec4899';
    targetCtx.lineWidth = item.width || 3;
    targetCtx.lineCap = 'round';
    targetCtx.lineJoin = 'round';
    if (item.dashed) targetCtx.setLineDash([8, 6]);

    const dx = x2 - x1;
    const cx1 = x1 + dx * 0.5;
    const cy1 = y1;
    const cx2 = x1 + dx * 0.5;
    const cy2 = y2;

    targetCtx.beginPath();
    targetCtx.moveTo(x1, y1);
    targetCtx.bezierCurveTo(cx1, cy1, cx2, cy2, x2, y2);
    targetCtx.stroke();

    targetCtx.setLineDash([]);
    targetCtx.beginPath();
    drawArrowHead(targetCtx, Math.abs(dx) > 10 ? cx2 : x1, Math.abs(dx) > 10 ? cy2 : y1, x2, y2, Math.max(11, (item.width || 3) * 3.2));
    targetCtx.stroke();

    targetCtx.fillStyle = item.color || '#ec4899';
    targetCtx.beginPath();
    targetCtx.arc(x1, y1, Math.max(3, (item.width || 3) * 1.3), 0, Math.PI * 2);
    targetCtx.fill();
  } else if (item.type === 'note') {
    const rx = Math.min(item.x, item.x + item.w);
    const ry = Math.min(item.y, item.y + item.h);
    const rw = Math.abs(item.w);
    const rh = Math.abs(item.h);
    if (rw < 1 || rh < 1) {
      targetCtx.restore();
      return;
    }
    const bg = item.bgColor || '#fef08a';
    const radius = Math.min(24, Math.max(4, Math.min(rw, rh) * 0.045));
    targetCtx.shadowColor = 'rgba(0,0,0,0.14)';
    targetCtx.shadowBlur = 12;
    targetCtx.shadowOffsetY = 4;
    targetCtx.fillStyle = bg;
    targetCtx.beginPath();
    targetCtx.roundRect(rx, ry, rw, rh, radius);
    targetCtx.fill();
    targetCtx.shadowColor = 'transparent';

    if (item.id !== editingItemId) {
      const isEmpty = !item.text;
      if (!isEmpty || rw >= 20) {
        targetCtx.save();
        targetCtx.beginPath();
        targetCtx.roundRect(rx, ry, rw, rh, radius);
        targetCtx.clip();
        const padX = 12;
        const padY = 12;
        const placeholderFs = Math.max(12, Math.round(Math.min(rw, rh) * 0.085));
        const layout = resolveBoxTypography(
          targetCtx,
          isEmpty ? { ...item, text: 'Двойной клик — текст', autoFontSize: false, fontSize: placeholderFs } : item,
          rw,
          rh,
          padX,
          padY
        );
        targetCtx.fillStyle = getEffectiveTextColor(item);
        if (isEmpty) targetCtx.globalAlpha *= 0.42;
        targetCtx.font = buildItemFont(item, layout.fontSize);
        const align = item.textAlign || 'center';
        targetCtx.textAlign = align;
        targetCtx.textBaseline = 'top';
        const textX = align === 'left' ? rx + padX : align === 'right' ? rx + rw - padX : rx + rw / 2;
        const startY = ry + Math.max(padY, (rh - layout.totalH) / 2);
        for (let idx = 0; idx < layout.lines.length; idx++) {
          targetCtx.fillText(layout.lines[idx], textX, startY + idx * layout.lineHeight);
        }
        targetCtx.restore();
      }
    }
  } else if (item.type === 'text') {
    if (item === activeShape) {
      const rx = Math.min(item.x, item.x + item.w);
      const ry = Math.min(item.y, item.y + item.h);
      const rw = Math.abs(item.w);
      const rh = Math.abs(item.h);
      if (rw > 2 && rh > 2) {
        targetCtx.strokeStyle = '#ec4899';
        targetCtx.lineWidth = 1.5 / Math.max(0.15, state.camera.zoom || 1);
        targetCtx.setLineDash([5 / Math.max(0.15, state.camera.zoom || 1), 4 / Math.max(0.15, state.camera.zoom || 1)]);
        targetCtx.strokeRect(rx, ry, rw, rh);
        targetCtx.setLineDash([]);
      }
    } else if (item.id !== editingItemId) {
      const isEmpty = !item.text;
      if (!isEmpty || item.hasCustomBox) {
        const bw = Math.max(40, item.w || 240);
        const bh = Math.max(32, item.h || 60);
        const padX = 6;
        const padY = 4;
        const layout = resolveBoxTypography(
          targetCtx,
          isEmpty ? { ...item, text: 'Текст...', autoFontSize: false, fontSize: item.fontSize || 20 } : item,
          bw,
          bh,
          padX,
          padY
        );
        targetCtx.fillStyle = getEffectiveTextColor(item);
        if (isEmpty) targetCtx.globalAlpha *= 0.42;
        targetCtx.font = buildItemFont(item, layout.fontSize);
        const align = item.textAlign || 'center';
        targetCtx.textAlign = align;
        targetCtx.textBaseline = 'top';
        const textX = align === 'left' ? item.x + padX : align === 'right' ? item.x + bw - padX : item.x + bw / 2;
        const startY = item.y + Math.max(padY, (bh - layout.totalH) / 2);
        for (let idx = 0; idx < layout.lines.length; idx++) {
          targetCtx.fillText(layout.lines[idx], textX, startY + idx * layout.lineHeight);
        }
      }
    }
  } else if (item.type === 'image') {
    let img = imageCache.get(item.src);
    if (!img) {
      img = new Image();
      img.src = item.src;
      img.onload = () => scheduleRender();
      imageCache.set(item.src, img);
    }
    if (img.complete && img.naturalWidth > 0) {
      targetCtx.drawImage(img, item.x, item.y, item.w, item.h);
    } else {
      targetCtx.fillStyle = 'rgba(148,163,184,0.2)';
      targetCtx.fillRect(item.x, item.y, item.w, item.h);
    }
  } else if (item.type === 'pin') {
    const px = item.x;
    const py = item.y;
    const w = item.w || 34;
    const h = item.h || 34;
    const unit = w / 34;
    const cx = px + w / 2;
    const cy = py + h / 2;
    const r = Math.min(w, h) / 2;
    const pinColor = item.color || '#ec4899';
    targetCtx.fillStyle = pinColor;
    targetCtx.shadowColor = 'rgba(15, 23, 42, 0.25)';
    targetCtx.shadowBlur = 6 * unit;
    targetCtx.beginPath();
    targetCtx.arc(cx, cy - 2 * unit, r - 2 * unit, Math.PI * 0.8, Math.PI * 2.2);
    targetCtx.lineTo(cx, py + h);
    targetCtx.closePath();
    targetCtx.fill();
    targetCtx.shadowBlur = 0;

    targetCtx.strokeStyle = '#ffffff';
    targetCtx.lineWidth = 2 * unit;
    targetCtx.stroke();

    const count = Array.isArray(item.comments) ? item.comments.length : 0;
    targetCtx.fillStyle = '#ffffff';
    targetCtx.font = `700 ${Math.round(12 * unit)}px "Segoe UI", sans-serif`;
    targetCtx.textAlign = 'center';
    targetCtx.textBaseline = 'middle';
    targetCtx.fillText(count > 0 ? String(count) : '💬', cx, cy - 2 * unit);
  }

  targetCtx.restore();
}

function getEraseCacheKey(item, ub, scale) {
  return `${ub.w.toFixed(1)}:${ub.h.toFixed(1)}:${item.color || ''}:${item.bgColor || ''}:${item.textColor || ''}:${item.text || ''}:${item.title || ''}:${item.width || ''}:${item.fontSize || ''}:${item.autoFontSize ? 1 : 0}:${item.fontFamily || ''}:${item.fontWeight || ''}:${item.fontStyle || ''}:${item.textAlign || ''}:${item.fill ? 1 : 0}:${item.dashed ? 1 : 0}:${state.theme}:${scale.toFixed(2)}`;
}

function applyEraseStrokeSegment(targetCtx, b, ep, startPtIdx) {
  const pts = ep.points;
  if (!pts || pts.length === 0) return;
  const radius = ep.r || 12;
  targetCtx.save();
  targetCtx.globalCompositeOperation = 'destination-out';
  targetCtx.lineCap = 'round';
  targetCtx.lineJoin = 'round';
  targetCtx.strokeStyle = '#000000';
  targetCtx.fillStyle = '#000000';
  targetCtx.lineWidth = radius * 2;

  if (pts.length === 1) {
    targetCtx.beginPath();
    targetCtx.arc(b.x + pts[0].nx * b.w, b.y + pts[0].ny * b.h, radius, 0, Math.PI * 2);
    targetCtx.fill();
  } else {
    const idx = Math.max(1, startPtIdx);
    if (idx < pts.length) {
      targetCtx.beginPath();
      targetCtx.moveTo(b.x + pts[idx - 1].nx * b.w, b.y + pts[idx - 1].ny * b.h);
      for (let i = idx; i < pts.length; i++) {
        targetCtx.lineTo(b.x + pts[i].nx * b.w, b.y + pts[i].ny * b.h);
      }
      targetCtx.stroke();
    }
  }
  targetCtx.restore();
}

function stampWithRotation(targetCtx, srcCanvas, item, ub, pad, ow, oh) {
  targetCtx.save();
  if (item.rotation && Math.abs(item.rotation) > 1e-6) {
    const cx = ub.x + ub.w / 2;
    const cy = ub.y + ub.h / 2;
    targetCtx.translate(cx, cy);
    targetCtx.rotate(item.rotation);
    targetCtx.translate(-cx, -cy);
  }
  targetCtx.drawImage(srcCanvas, ub.x - pad, ub.y - pad, ow, oh);
  targetCtx.restore();
}

function drawItem(targetCtx, item, allItems) {
  if (!item.erasePaths || item.erasePaths.length === 0 || item.id === editingItemId) {
    drawItemRaw(targetCtx, item, allItems);
    return;
  }

  const ub = Core.getUnrotatedBounds(item, allItems);
  const pad = Math.max(24, (item.width || 4) + 12);
  const ow = Math.max(16, Math.ceil(ub.w + pad * 2));
  const oh = Math.max(16, Math.ceil(ub.h + pad * 2));

  const zoomBucket = Math.min(2, Math.max(1, Math.round(state.camera.zoom * 2) / 2));
  const maxDimScale = Math.min(2048 / ow, 2048 / oh);
  const scale = Math.max(0.25, Math.min(zoomBucket, maxDimScale));

  if (targetCtx !== ctx) {
    scratchCanvas.width = Math.ceil(ow * scale);
    scratchCanvas.height = Math.ceil(oh * scale);
    scratchCtx.setTransform(scale, 0, 0, scale, 0, 0);
    scratchCtx.clearRect(0, 0, ow, oh);
    scratchCtx.save();
    scratchCtx.translate(pad - ub.x, pad - ub.y);
    drawItemRaw(scratchCtx, item, allItems, true);
    for (const ep of item.erasePaths) {
      applyEraseStrokeSegment(scratchCtx, ub, ep, 1);
    }
    scratchCtx.restore();
    stampWithRotation(targetCtx, scratchCanvas, item, ub, pad, ow, oh);
    return;
  }

  const key = getEraseCacheKey(item, ub, scale);
  let cached = eraseCache.get(item.id);
  const pathCount = item.erasePaths.length;

  const canIncremental =
    cached &&
    cached.key === key &&
    cached.epCount <= pathCount &&
    (cached.epCount < pathCount ||
      (pathCount > 0 && item.erasePaths[pathCount - 1].points.length >= cached.lastEpPtCount));

  if (!canIncremental) {
    if (!cached) {
      const c = document.createElement('canvas');
      cached = { canvas: c, ctx: c.getContext('2d') };
      eraseCache.set(item.id, cached);
    }
    cached.canvas.width = Math.ceil(ow * scale);
    cached.canvas.height = Math.ceil(oh * scale);
    cached.ctx.setTransform(scale, 0, 0, scale, 0, 0);
    cached.ctx.clearRect(0, 0, ow, oh);
    cached.ctx.save();
    cached.ctx.translate(pad - ub.x, pad - ub.y);
    drawItemRaw(cached.ctx, item, allItems, true);
    for (const ep of item.erasePaths) {
      applyEraseStrokeSegment(cached.ctx, ub, ep, 1);
    }
    cached.ctx.restore();
    cached.key = key;
    cached.ow = ow;
    cached.oh = oh;
    cached.pad = pad;
    cached.epCount = pathCount;
    cached.lastEpPtCount = pathCount > 0 ? item.erasePaths[pathCount - 1].points.length : 0;
  } else {
    const lastCachedEpIdx = Math.max(0, cached.epCount - 1);
    for (let eIdx = lastCachedEpIdx; eIdx < pathCount; eIdx++) {
      const ep = item.erasePaths[eIdx];
      const startPt = eIdx === lastCachedEpIdx ? Math.max(1, cached.lastEpPtCount) : 1;
      const needsStroke =
        (ep.points.length === 1 && (eIdx > lastCachedEpIdx || cached.lastEpPtCount === 0)) ||
        startPt < ep.points.length;
      if (needsStroke) {
        cached.ctx.save();
        cached.ctx.translate(pad - ub.x, pad - ub.y);
        applyEraseStrokeSegment(cached.ctx, ub, ep, startPt);
        cached.ctx.restore();
      }
    }
    cached.epCount = pathCount;
    cached.lastEpPtCount = pathCount > 0 ? item.erasePaths[pathCount - 1].points.length : 0;
  }

  stampWithRotation(targetCtx, cached.canvas, item, ub, cached.pad, cached.ow, cached.oh);
}

function buildItemFont(item, fontSize) {
  const style = item.fontStyle === 'italic' ? 'italic ' : '';
  const weight = item.fontWeight === 'bold' ? '700' : '500';
  const family = item.fontFamily || '"Segoe UI", sans-serif';
  return `${style}${weight} ${fontSize}px ${family}`;
}

function getEffectiveTextColor(item) {
  if (item.type === 'note') {
    if (item.textColor) return item.textColor;
    const bg = item.bgColor || '#fef08a';
    return isColorDark(bg) ? '#f8fafc' : '#1e293b';
  }
  return item.color || '#1e293b';
}

function wrapTextLines(targetCtx, text, maxWidth) {
  const paragraphs = String(text || '').split('\n');
  const lines = [];
  for (const para of paragraphs) {
    const tokens = para.split(/(\s+)/);
    let line = '';
    for (const token of tokens) {
      if (!token) continue;
      const test = line + token;
      if (targetCtx.measureText(test).width > maxWidth) {
        if (line.trim().length > 0) {
          lines.push(line);
          line = '';
          if (/^\s+$/.test(token)) continue;
        }
        if (targetCtx.measureText(token).width > maxWidth && !/^\s+$/.test(token)) {
          let chunk = '';
          for (const ch of token) {
            if (targetCtx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          line = chunk;
        } else {
          line = token;
        }
      } else {
        line = test;
      }
    }
    lines.push(line);
  }
  return lines;
}

function resolveBoxTypography(targetCtx, item, boxW, boxH, padX, padY) {
  const text = item.text || '';
  const availW = Math.max(16, boxW - padX * 2 - 4);
  const availH = Math.max(16, boxH - padY * 2 - 4);
  const isAuto = item.autoFontSize !== undefined
    ? Boolean(item.autoFontSize)
    : (item.type === 'note' && !item.fontSize);

  const isNote = item.type === 'note';
  const maxAuto = isNote
    ? Math.min(400, Math.max(22, Math.floor(Math.min(boxW, boxH) * 0.25)))
    : Math.min(400, Math.max(20, Math.floor(Math.min(boxW * 0.24, boxH * 0.6))));
  const minAuto = isNote ? Math.max(9, Math.round(boxH * 0.05)) : Math.max(10, Math.min(13, Math.round(boxH * 0.12)));

  let chosenFs;
  let chosenLines;

  if (isAuto) {
    if (!text) {
      chosenFs = maxAuto;
      targetCtx.save();
      targetCtx.font = buildItemFont(item, chosenFs);
      chosenLines = [''];
      targetCtx.restore();
    } else {
      targetCtx.save();
      let lo = minAuto;
      let hi = maxAuto;
      let best = minAuto;
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        targetCtx.font = buildItemFont(item, mid);
        const testLines = wrapTextLines(targetCtx, text, availW);
        const lh = mid * 1.28;
        const totalH = testLines.length * lh;
        let maxLineW = 0;
        for (const l of testLines) {
          const w = targetCtx.measureText(l).width;
          if (w > maxLineW) maxLineW = w;
        }
        if (totalH <= availH && maxLineW <= availW + 0.5) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      chosenFs = best;
      targetCtx.font = buildItemFont(item, chosenFs);
      chosenLines = wrapTextLines(targetCtx, text, availW);
      targetCtx.restore();
    }
  } else {
    chosenFs = item.fontSize || (isNote ? 16 : 20);
    targetCtx.save();
    targetCtx.font = buildItemFont(item, chosenFs);
    chosenLines = wrapTextLines(targetCtx, text, availW);
    targetCtx.restore();
  }

  const lineHeight = chosenFs * 1.28;
  return {
    fontSize: chosenFs,
    lineHeight,
    lines: chosenLines,
    availW,
    availH,
    totalH: chosenLines.length * lineHeight
  };
}

function drawWrappedText(targetCtx, text, x, y, maxWidth, lineHeight) {
  const lines = wrapTextLines(targetCtx, text, maxWidth);
  let curY = y;
  for (const line of lines) {
    targetCtx.fillText(line, x, curY);
    curY += lineHeight;
  }
}

function drawLaserStrokes(targetCtx) {
  const now = performance.now();
  laserStrokes = laserStrokes.filter(ls => now - ls.createdAt < 1400);
  for (const ls of laserStrokes) {
    const age = (now - ls.createdAt) / 1400;
    const alpha = Math.max(0, 1 - age);
    const pts = ls.points;
    const laserColor = ls.color || '#ec4899';
    if (pts.length === 0) continue;
    targetCtx.save();
    targetCtx.globalAlpha = alpha;
    targetCtx.strokeStyle = laserColor;
    targetCtx.fillStyle = laserColor;
    targetCtx.shadowColor = laserColor;
    targetCtx.shadowBlur = 12;
    if (pts.length >= 2) {
      targetCtx.lineWidth = (5 / Math.max(0.15, state.camera.zoom || 1)) * (1 - age * 0.5);
      targetCtx.lineCap = 'round';
      targetCtx.lineJoin = 'round';
      targetCtx.beginPath();
      targetCtx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) targetCtx.lineTo(pts[i].x, pts[i].y);
      targetCtx.stroke();
    }
    const tip = pts[pts.length - 1];
    targetCtx.beginPath();
    targetCtx.arc(tip.x, tip.y, 4.5 / Math.max(0.3, state.camera.zoom), 0, Math.PI * 2);
    targetCtx.fill();

    if (ls.name && isCollabActive()) {
      targetCtx.shadowBlur = 0;
      const labelScale = 1 / Math.max(0.2, state.camera.zoom);
      targetCtx.translate(tip.x + 8 * labelScale, tip.y - 8 * labelScale);
      targetCtx.scale(labelScale, labelScale);
      targetCtx.font = '600 11px "Segoe UI", sans-serif';
      const tw = targetCtx.measureText(ls.name).width;
      targetCtx.fillStyle = laserColor;
      targetCtx.beginPath();
      targetCtx.roundRect(0, -14, tw + 10, 18, 6);
      targetCtx.fill();
      targetCtx.fillStyle = '#ffffff';
      targetCtx.textAlign = 'left';
      targetCtx.textBaseline = 'middle';
      targetCtx.fillText(ls.name, 5, -5);
    }
    targetCtx.restore();
  }
}

function drawRemoteActiveStrokes(targetCtx) {
  for (const stroke of collabState.remoteActiveStrokes.values()) {
    if (!stroke) continue;
    if (isHighlighterItem(stroke)) {
      drawHighlighterStroke(targetCtx, stroke, getItems());
    } else {
      drawItem(targetCtx, stroke, getItems());
    }
  }
}

function drawReactionPillsAndCollabPresence(targetCtx, visibleItems, allItems) {
  collabState.reactionHitboxes = [];
  for (const item of visibleItems) {
    if (!item.reactions || typeof item.reactions !== 'object') continue;
    const entries = Object.entries(item.reactions).filter(([, list]) => Array.isArray(list) && list.length > 0);
    if (entries.length === 0) continue;
    const b = Core.getItemBounds(item, allItems);
    const bl = worldToScreen(b.x, b.y + b.h);
    let ox = bl.x;
    const oy = bl.y + 8;
    targetCtx.save();
    targetCtx.font = '600 11px "Segoe UI", sans-serif';
    for (const [emoji, list] of entries) {
      const label = `${emoji} ${list.length}`;
      const w = Math.max(38, targetCtx.measureText(label).width + 14);
      const h = 22;
      const reactedByMe = list.includes(collabManager.myPeerId);
      targetCtx.fillStyle = reactedByMe
        ? (state.theme === 'dark' ? '#3f1d32' : '#fdf2f8')
        : (state.theme === 'dark' ? '#1e293b' : '#ffffff');
      targetCtx.strokeStyle = reactedByMe ? '#ec4899' : (state.theme === 'dark' ? '#334155' : '#cbd5e1');
      targetCtx.lineWidth = 1.25;
      targetCtx.beginPath();
      targetCtx.roundRect(ox, oy, w, h, 11);
      targetCtx.fill();
      targetCtx.stroke();
      targetCtx.fillStyle = state.theme === 'dark' ? '#f1f5f9' : '#0f172a';
      targetCtx.textAlign = 'center';
      targetCtx.textBaseline = 'middle';
      targetCtx.fillText(label, ox + w / 2, oy + h / 2);
      collabState.reactionHitboxes.push({ itemId: item.id, emoji, x: ox, y: oy, w, h });
      ox += w + 5;
    }
    targetCtx.restore();
  }

  if (!isCollabActive()) return;

  for (const peer of collabState.peers.values()) {
    const color = peer.color || '#16a34a';
    if (Array.isArray(peer.selectedIds) && peer.selectedIds.length > 0) {
      targetCtx.save();
      targetCtx.strokeStyle = color;
      targetCtx.lineWidth = 2;
      targetCtx.setLineDash([6, 4]);
      for (const sid of peer.selectedIds) {
        const it = allItems.find(i => i.id === sid);
        if (!it) continue;
        const ib = Core.getItemBounds(it, allItems);
        const itl = worldToScreen(ib.x, ib.y);
        const ibr = worldToScreen(ib.x + ib.w, ib.y + ib.h);
        targetCtx.strokeRect(itl.x - 2, itl.y - 2, ibr.x - itl.x + 4, ibr.y - itl.y + 4);
      }
      targetCtx.setLineDash([]);
      const firstIt = allItems.find(i => peer.selectedIds.includes(i.id));
      if (firstIt) {
        const ib = Core.getItemBounds(firstIt, allItems);
        const itl = worldToScreen(ib.x, ib.y);
        const badgeText = peer.editingId === firstIt.id ? `${peer.name} пишет…` : peer.name;
        targetCtx.font = '600 11px "Segoe UI", sans-serif';
        const bw = targetCtx.measureText(badgeText).width + 12;
        targetCtx.fillStyle = color;
        targetCtx.beginPath();
        targetCtx.roundRect(itl.x - 2, itl.y - 22, bw, 18, 6);
        targetCtx.fill();
        targetCtx.fillStyle = '#ffffff';
        targetCtx.textAlign = 'left';
        targetCtx.textBaseline = 'middle';
        targetCtx.fillText(badgeText, itl.x + 4, itl.y - 13);
      }
      targetCtx.restore();
    }

    if (peer.cursor && typeof peer.cursor.x === 'number' && typeof peer.cursor.y === 'number') {
      const sp = worldToScreen(peer.cursor.x, peer.cursor.y);
      targetCtx.save();
      targetCtx.translate(sp.x, sp.y);
      targetCtx.fillStyle = color;
      targetCtx.strokeStyle = '#ffffff';
      targetCtx.lineWidth = 1.5;
      targetCtx.beginPath();
      targetCtx.moveTo(0, 0);
      targetCtx.lineTo(0, 16);
      targetCtx.lineTo(4.5, 12);
      targetCtx.lineTo(11, 12);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.stroke();

      targetCtx.font = '600 11px "Segoe UI", sans-serif';
      const nw = targetCtx.measureText(peer.name || 'Участник').width + 12;
      targetCtx.fillStyle = color;
      targetCtx.beginPath();
      targetCtx.roundRect(10, 12, nw, 20, 8);
      targetCtx.fill();
      targetCtx.fillStyle = '#ffffff';
      targetCtx.textAlign = 'left';
      targetCtx.textBaseline = 'middle';
      targetCtx.fillText(peer.name || 'Участник', 16, 22);
      targetCtx.restore();
    }
  }
}

function renderMinimap() {
  if (!state.showMinimap) return;
  const mw = minimapCanvas.width;
  const mh = minimapCanvas.height;
  minimapCtx.clearRect(0, 0, mw, mh);

  const isDark = state.theme === 'dark';
  minimapCtx.fillStyle = isDark ? '#0f172a' : '#f1f5f9';
  minimapCtx.fillRect(0, 0, mw, mh);

  const board = getActiveBoard();
  const items = getVisibleItems();
  const content = Core.computeBoardContentBounds(board);
  const viewTL = screenToWorld(0, 0);
  const viewBR = screenToWorld(window.innerWidth, window.innerHeight);

  let minX = viewTL.x, minY = viewTL.y, maxX = viewBR.x, maxY = viewBR.y;
  if (content) {
    minX = Math.min(minX, content.x);
    minY = Math.min(minY, content.y);
    maxX = Math.max(maxX, content.x + content.w);
    maxY = Math.max(maxY, content.y + content.h);
  }
  const pad = 100;
  minX -= pad; minY -= pad; maxX += pad; maxY += pad;
  const worldW = Math.max(1, maxX - minX);
  const worldH = Math.max(1, maxY - minY);
  const scale = Math.min(mw / worldW, mh / worldH);
  const offX = (mw - worldW * scale) / 2 - minX * scale;
  const offY = (mh - worldH * scale) / 2 - minY * scale;
  minimapTransform = { scale, offX, offY };

  for (const item of items) {
    const b = Core.getItemBounds(item, items);
    minimapCtx.fillStyle = item.bgColor || item.color || '#64748b';
    minimapCtx.globalAlpha = item.type === 'frame' ? 0.3 : 0.75;
    minimapCtx.fillRect(b.x * scale + offX, b.y * scale + offY, Math.max(2, b.w * scale), Math.max(2, b.h * scale));
  }

  minimapCtx.globalAlpha = 1;
  minimapCtx.strokeStyle = '#ec4899';
  minimapCtx.lineWidth = 1.5;
  minimapCtx.fillStyle = 'rgba(236, 72, 153, 0.12)';
  const vx = viewTL.x * scale + offX;
  const vy = viewTL.y * scale + offY;
  const vw = (viewBR.x - viewTL.x) * scale;
  const vh = (viewBR.y - viewTL.y) * scale;
  minimapCtx.fillRect(vx, vy, vw, vh);
  minimapCtx.strokeRect(vx, vy, vw, vh);
}

function isHighlighterItem(item) {
  return Boolean(item && item.type === 'stroke' && (item.alpha ?? 1) < 1);
}

function isOpaqueCoverItem(item) {
  return Boolean(item && (item.type === 'note' || item.type === 'image' || (item.type === 'shape' && item.fill)));
}

function isCrispForegroundItem(item) {
  return Boolean(item && item.type !== 'frame' && !isHighlighterItem(item) && !isOpaqueCoverItem(item));
}

function drawHighlighterStroke(targetCtx, item, allItems) {
  targetCtx.save();
  if (state.theme !== 'dark') {
    targetCtx.globalCompositeOperation = 'multiply';
  }
  drawItem(targetCtx, item, allItems);
  targetCtx.restore();
}

function renderBoardContentToCtx(targetCtx, board, viewportWorldBounds = null, previewStroke = null) {
  const items = board.items;
  for (const layer of board.layers) {
    if (!layer.visible) continue;
    targetCtx.save();
    targetCtx.globalAlpha = layer.opacity ?? 1;

    const layerItems = items.filter(it => it.layerId === layer.id);
    const hasPreviewHighlighter = Boolean(previewStroke && previewStroke.layerId === layer.id && isHighlighterItem(previewStroke));

    // Pass 1: frames always stay as containers underneath layer content
    for (const item of layerItems) {
      if (item.type === 'frame') drawItem(targetCtx, item, items);
    }

    // Pass 2: draw all non-frame objects in exact array z-order, applying highlighter blend mode
    for (const item of layerItems) {
      if (item.type === 'frame') continue;
      if (isHighlighterItem(item)) {
        drawHighlighterStroke(targetCtx, item, items);
      } else {
        drawItem(targetCtx, item, items);
      }
    }

    if (previewStroke && previewStroke.layerId === layer.id) {
      if (isHighlighterItem(previewStroke)) {
        drawHighlighterStroke(targetCtx, previewStroke, items);
      } else {
        drawItem(targetCtx, previewStroke, items);
      }
    }

    // Pass 3: keep crisp text, pen ink, connectors, pins & unfilled shapes above highlighters
    // unless covered later in z-order by an overlapping opaque note/image/filled shape
    let seenHighlighter = hasPreviewHighlighter;
    const laterCovers = [];
    const crispAboveHighlighters = [];
    for (let i = layerItems.length - 1; i >= 0; i--) {
      const item = layerItems[i];
      if (item.type === 'frame') continue;
      if (isHighlighterItem(item)) {
        seenHighlighter = true;
      } else if (isOpaqueCoverItem(item)) {
        laterCovers.push(Core.getItemBounds(item, items));
      } else if (seenHighlighter && isCrispForegroundItem(item)) {
        const ib = Core.getItemBounds(item, items);
        const blockedByCover = laterCovers.some(cb =>
          ib.x < cb.x + cb.w && ib.x + ib.w > cb.x && ib.y < cb.y + cb.h && ib.y + ib.h > cb.y
        );
        if (!blockedByCover) crispAboveHighlighters.push(item);
      }
    }
    for (let i = crispAboveHighlighters.length - 1; i >= 0; i--) {
      drawItem(targetCtx, crispAboveHighlighters[i], items);
    }

    targetCtx.restore();
  }
}

function render() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  ctx.clearRect(0, 0, width, height);

  ctx.fillStyle = state.theme === 'dark' ? '#0b0f17' : '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  drawGrid(ctx, width, height);

  const board = getActiveBoard();
  const items = board ? board.items : [];
  const tlWorld = screenToWorld(0, 0);
  const brWorld = screenToWorld(width, height);
  const viewportWorldBounds = { minX: tlWorld.x, minY: tlWorld.y, maxX: brWorld.x, maxY: brWorld.y };

  ctx.save();
  ctx.translate(state.camera.x, state.camera.y);
  ctx.scale(state.camera.zoom, state.camera.zoom);

  if (board) renderBoardContentToCtx(ctx, board, viewportWorldBounds, activeStroke);
  drawRemoteActiveStrokes(ctx);
  if (activeShape) drawItem(ctx, activeShape, items);
  if (activeConnector) drawItem(ctx, activeConnector, items);
  drawLaserStrokes(ctx);

  if (activeSnapGuides.length > 0) {
    ctx.save();
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 1 / state.camera.zoom;
    ctx.setLineDash([5 / state.camera.zoom, 4 / state.camera.zoom]);
    for (const g of activeSnapGuides) {
      ctx.beginPath();
      if (g.axis === 'x') {
        ctx.moveTo(g.pos, g.from);
        ctx.lineTo(g.pos, g.to);
      } else {
        ctx.moveTo(g.from, g.pos);
        ctx.lineTo(g.to, g.pos);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  if (hoverTargetId) {
    const target = items.find(i => i.id === hoverTargetId);
    if (target) {
      const b = Core.getItemBounds(target, items);
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 2 / state.camera.zoom;
      ctx.strokeRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8);
    }
  }

  ctx.restore();

  if (searchMatches.length > 0 && searchIdx >= 0 && searchMatches[searchIdx]) {
    const match = searchMatches[searchIdx];
    const b = Core.getItemBounds(match, items);
    const tl = worldToScreen(b.x, b.y);
    const br = worldToScreen(b.x + b.w, b.y + b.h);
    ctx.save();
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 3;
    ctx.strokeRect(tl.x - 4, tl.y - 4, br.x - tl.x + 8, br.y - tl.y + 8);
    ctx.restore();
  }

  const visibleItems = getVisibleItems();
  drawReactionPillsAndCollabPresence(ctx, visibleItems, items);
  if (state.selectedIds.size > 1 && !editingItemId) {
    ctx.save();
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.7)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    for (const item of visibleItems) {
      if (!state.selectedIds.has(item.id)) continue;
      const ib = Core.getItemBounds(item, items);
      const itl = worldToScreen(ib.x, ib.y);
      const ibr = worldToScreen(ib.x + ib.w, ib.y + ib.h);
      ctx.strokeRect(itl.x, itl.y, ibr.x - itl.x, ibr.y - itl.y);
    }
    ctx.restore();
  }

  const sb = getSelectionBounds();
  if (sb && !editingItemId) {
    const tl = worldToScreen(sb.x, sb.y);
    const br = worldToScreen(sb.x + sb.w, sb.y + sb.h);
    const editableSel = hasEditableSelection();
    ctx.save();
    if (!editableSel) {
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
      ctx.setLineDash([]);

      const badge = getLockedSelectionBadgeRect(sb);
      if (badge) {
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(badge.x, badge.y, badge.size / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(badge.x - 4.5, badge.y - 1, 9, 6.5);
        ctx.beginPath();
        ctx.arc(badge.x, badge.y - 1, 3, Math.PI, 0);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);

      const handles = getResizeHandles(sb);
      for (const pt of Object.values(handles)) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = 2;
        ctx.fillRect(pt.x - 4, pt.y - 4, 8, 8);
        ctx.strokeRect(pt.x - 4, pt.y - 4, 8, 8);
      }

      const rotPos = getRotateHandleScreenPos();
      if (rotPos) {
        const topMidX = (tl.x + br.x) / 2;
        const topMidY = tl.y;
        ctx.beginPath();
        ctx.moveTo(topMidX, topMidY);
        ctx.lineTo(rotPos.x, rotPos.y);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rotPos.x, rotPos.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (isRotatingSelection) {
          const rotItem = items.find(i => i.id === rotateItemId);
          const deg = Math.round(((rotItem?.rotation || 0) * 180) / Math.PI);
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.roundRect(rotPos.x + 12, rotPos.y - 12, 42, 22, 6);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = '600 11px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${deg}°`, rotPos.x + 33, rotPos.y - 1);
        }
      }
      ctx.restore();
    }
  }

  if (marqueeBox) {
    const tl = worldToScreen(Math.min(marqueeBox.x1, marqueeBox.x2), Math.min(marqueeBox.y1, marqueeBox.y2));
    const br = worldToScreen(Math.max(marqueeBox.x1, marqueeBox.x2), Math.max(marqueeBox.y1, marqueeBox.y2));
    ctx.save();
    ctx.fillStyle = 'rgba(236, 72, 153, 0.1)';
    ctx.strokeStyle = '#ec4899';
    ctx.lineWidth = 1;
    ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    ctx.restore();
  }

  if (pointerWorldPos && (state.tool === 'eraser' || state.tool === 'pen' || state.tool === 'highlighter')) {
    const sp = worldToScreen(pointerWorldPos.x, pointerWorldPos.y);
    let rScreen = state.strokeWidth / 2;
    if (state.tool === 'eraser') rScreen = state.eraserSize / 2;
    else if (state.tool === 'highlighter') rScreen = (state.strokeWidth * 3) / 2;
    rScreen = Math.max(2, rScreen);
    ctx.save();
    ctx.strokeStyle = state.tool === 'eraser' ? '#ef4444' : state.color;
    ctx.lineWidth = 1.25;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, rScreen, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (editingItemId) {
    const edItem = items.find(i => i.id === editingItemId);
    if (edItem) {
      if (edItem.type === 'frame') {
        const zoom = state.camera.zoom;
        const hs = edItem.headerScale || 1;
        const pos = worldToScreen(edItem.x, edItem.y - 28 * hs);
        inlineEditor.style.left = `${pos.x}px`;
        inlineEditor.style.top = `${pos.y}px`;
        inlineEditor.style.width = `${220 * hs}px`;
        inlineEditor.style.height = `${30 * hs}px`;
        inlineEditor.style.transformOrigin = '0 0';
        inlineEditor.style.transform = `scale(${zoom})`;
        inlineEditor.style.fontSize = `${Math.round(14 * hs)}px`;
        inlineEditor.style.padding = `${3 * hs}px ${8 * hs}px`;
        inlineEditor.style.borderWidth = `${Math.max(0.5, Math.min(4, 2 / zoom))}px`;
      } else if (edItem.type === 'note' || edItem.type === 'text') {
        syncInlineEditorLayout(edItem);
      }
    }
  }

  zoomLabel.textContent = `${Math.round(state.camera.zoom * 100)}%`;
  renderMinimap();
}

function startLaserLoop() {
  if (laserRafId) return;
  const tick = () => {
    render();
    if (laserStrokes.length > 0 || activeLaser) {
      laserRafId = requestAnimationFrame(tick);
    } else {
      laserRafId = null;
    }
  };
  laserRafId = requestAnimationFrame(tick);
}

// Inline Editor
function syncInlineEditorLayout(item) {
  if (!item || item.type === 'frame') return;
  const zoom = state.camera.zoom;
  const padX = item.type === 'note' ? 12 : 6;
  const padY = item.type === 'note' ? 12 : 4;
  const bw = Math.max(20, item.w || 220);
  const bh = Math.max(20, item.h || 60);

  const probe = { ...item, text: inlineEditor.value || '' };
  let layout = resolveBoxTypography(ctx, probe, bw, bh, padX, padY);

  if (item.type === 'text' && !item.hasCustomBox) {
    const neededH = Math.ceil(Math.max(layout.lineHeight, layout.totalH) + padY * 2 + 4);
    const baseMinH = item.minH || Math.min(bh, 58);
    item.h = Math.max(32, baseMinH, neededH);
  }

  const effectiveH = Math.max(20, item.h || bh);
  const pos = worldToScreen(item.x, item.y);
  inlineEditor.style.left = `${pos.x}px`;
  inlineEditor.style.top = `${pos.y}px`;
  inlineEditor.style.width = `${bw}px`;
  inlineEditor.style.height = `${effectiveH}px`;
  inlineEditor.style.transformOrigin = '0 0';
  inlineEditor.style.transform = `scale(${zoom})`;
  inlineEditor.style.borderWidth = `${Math.max(0.5, Math.min(4, 2 / zoom))}px`;
  inlineEditor.style.borderRadius = item.type === 'note' ? `${Math.min(24, Math.max(4, Math.min(bw, effectiveH) * 0.045))}px` : '6px';

  if (item.type === 'note') {
    const bg = item.bgColor || '#fef08a';
    inlineEditor.style.background = bg;
  } else {
    inlineEditor.style.background = 'transparent';
  }
  inlineEditor.style.color = getEffectiveTextColor(item);
  inlineEditor.style.fontSize = `${layout.fontSize}px`;
  inlineEditor.style.lineHeight = '1.28';
  inlineEditor.style.fontWeight = item.fontWeight === 'bold' ? '700' : '500';
  inlineEditor.style.fontStyle = item.fontStyle === 'italic' ? 'italic' : 'normal';
  inlineEditor.style.fontFamily = item.fontFamily || '"Segoe UI", sans-serif';
  inlineEditor.style.textAlign = item.textAlign || 'center';
  inlineEditor.style.overflow = (item.autoFontSize || (item.type === 'text' && !item.hasCustomBox)) ? 'hidden' : 'auto';

  const contentWorldH = Math.max(layout.lineHeight, layout.totalH);
  const padTop = Math.max(padY, (effectiveH - contentWorldH) / 2);
  inlineEditor.style.padding = `${padTop}px ${padX}px ${padY}px ${padX}px`;

  const roundedFs = Math.round(layout.fontSize);
  if (item.autoFontSize) item.fontSize = roundedFs;
  if (document.activeElement !== fontSizeInput) fontSizeInput.value = roundedFs;
}

function startInlineEdit(item, isNew = false) {
  if (isCollabViewer()) {
    showCollabToast('Режим просмотра: редактирование текста отключено');
    return;
  }
  editingItemId = item.id;
  editingIsNew = isNew;
  editingInitialText = item.type === 'frame' ? (item.title || 'Фрейм') : (item.text || '');
  state.selectedIds = new Set([item.id]);
  updateUIState();
  broadcastCursorNow(true);

  const zoom = state.camera.zoom;
  inlineEditor.classList.remove('hidden');

  if (item.type === 'frame') {
    const hs = item.headerScale || 1;
    const pos = worldToScreen(item.x, item.y - 28 * hs);
    inlineEditor.value = editingInitialText;
    inlineEditor.placeholder = 'Название фрейма';
    inlineEditor.style.left = `${pos.x}px`;
    inlineEditor.style.top = `${pos.y}px`;
    inlineEditor.style.width = `${220 * hs}px`;
    inlineEditor.style.height = `${30 * hs}px`;
    inlineEditor.style.transformOrigin = '0 0';
    inlineEditor.style.transform = `scale(${zoom})`;
    inlineEditor.style.borderWidth = `${Math.max(0.5, Math.min(4, 2 / zoom))}px`;
    inlineEditor.style.borderRadius = `${6 * hs}px`;
    inlineEditor.style.background = item.color || '#64748b';
    inlineEditor.style.color = '#ffffff';
    inlineEditor.style.fontSize = `${Math.round(14 * hs)}px`;
    inlineEditor.style.lineHeight = '1.25';
    inlineEditor.style.fontWeight = '600';
    inlineEditor.style.fontStyle = 'normal';
    inlineEditor.style.fontFamily = '"Segoe UI", sans-serif';
    inlineEditor.style.textAlign = 'left';
    inlineEditor.style.overflow = 'hidden';
    inlineEditor.style.padding = `${3 * hs}px ${8 * hs}px`;
  } else {
    inlineEditor.value = editingInitialText;
    inlineEditor.placeholder = item.type === 'note' ? 'Текст стикера...' : 'Введите текст...';
    syncInlineEditorLayout(item);
  }

  inlineEditor.focus();
  if (item.type === 'frame') {
    inlineEditor.select();
  } else {
    const len = inlineEditor.value.length;
    inlineEditor.setSelectionRange(len, len);
  }
  render();
}

function finishInlineEdit() {
  if (!editingItemId) return;
  const item = getItems().find(i => i.id === editingItemId);
  const val = inlineEditor.value.trimEnd();
  let shouldPushHistory = false;

  if (item) {
    if (item.type === 'frame') {
      const nextTitle = val.trim() || 'Фрейм';
      if (nextTitle !== editingInitialText || editingIsNew) {
        item.title = nextTitle;
        shouldPushHistory = true;
      }
    } else if (item.type === 'text' && !val && !item.hasCustomBox) {
      setItems(getItems().filter(i => i.id !== item.id));
      state.selectedIds.delete(item.id);
      if (!editingIsNew) shouldPushHistory = true;
    } else {
      if (val !== editingInitialText || editingIsNew) {
        item.text = val;
        shouldPushHistory = true;
      }
      const padX = item.type === 'note' ? 12 : 6;
      const padY = item.type === 'note' ? 12 : 4;
      const bw = Math.max(40, item.w || 240);
      const bh = Math.max(32, item.h || 58);
      const layout = resolveBoxTypography(ctx, item, bw, bh, padX, padY);
      item.fontSize = Math.round(layout.fontSize);

      if (item.type === 'text') {
        const neededH = Math.ceil(Math.max(layout.lineHeight, layout.totalH) + padY * 2 + 4);
        item.w = bw;
        if (!item.hasCustomBox) {
          item.h = Math.max(32, item.minH || 58, neededH);
        } else {
          item.h = Math.max(32, item.h || 44, neededH);
        }
      } else if (item.type === 'note' && val) {
        const neededH = Math.ceil(layout.totalH + padY * 2 + 4);
        if (neededH > (item.h || 0)) item.h = neededH;
      }
    }
    eraseCache.delete(item.id);
  }

  editingItemId = null;
  editingIsNew = false;
  editingInitialText = '';
  inlineEditor.classList.add('hidden');
  updateUIState();

  if (shouldPushHistory) {
    pushHistory();
    refreshSearchIfOpen();
  }
  render();
}

inlineEditor.addEventListener('input', () => {
  if (!editingItemId) return;
  const item = getItems().find(i => i.id === editingItemId);
  if (item && (item.type === 'note' || item.type === 'text')) {
    syncInlineEditorLayout(item);
  }
});

inlineEditor.addEventListener('blur', (e) => {
  if (e.relatedTarget && (textFormatBar.contains(e.relatedTarget) || document.getElementById('style-bar').contains(e.relatedTarget))) {
    return;
  }
  finishInlineEdit();
});

inlineEditor.addEventListener('pointerdown', (e) => {
  if (e.button === 1) {
    e.preventDefault();
    isPanning = true;
    panPointerButton = 1;
    panMovedDistance = 0;
    panStart = { x: e.clientX, y: e.clientY, camX: state.camera.x, camY: state.camera.y };
    canvas.style.cursor = 'grabbing';
  }
});

inlineEditor.addEventListener('wheel', (e) => {
  if (!editingItemId) return;
  const edItem = getItems().find(i => i.id === editingItemId);
  if (e.ctrlKey || !edItem || edItem.type === 'frame' || edItem.autoFontSize || inlineEditor.scrollHeight <= inlineEditor.clientHeight + 2) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    zoomAt(e.clientX, e.clientY, state.camera.zoom * factor);
  }
}, { passive: false });

inlineEditor.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') {
    e.preventDefault();
    const start = inlineEditor.selectionStart;
    const end = inlineEditor.selectionEnd;
    inlineEditor.value = inlineEditor.value.slice(0, start) + '  ' + inlineEditor.value.slice(end);
    inlineEditor.selectionStart = inlineEditor.selectionEnd = start + 2;
    if (editingItemId) {
      const item = getItems().find(i => i.id === editingItemId);
      if (item) syncInlineEditorLayout(item);
    }
  } else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyB') {
    e.preventDefault();
    toggleBold();
  } else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyI') {
    e.preventDefault();
    toggleItalic();
  } else if (e.key === 'Escape' || (e.key === 'Enter' && e.ctrlKey)) {
    finishInlineEdit();
  }
});

// Vector Partial & Whole-Object Eraser
function eraseSegment(x0, y0, x1, y1, wholeObjectMode) {
  const board = getActiveBoard();
  if (!board) return;
  const invZoom = 1 / Math.max(0.15, state.camera.zoom || 1);
  const radius = (state.eraserSize / 2) * invZoom;
  const pad = radius + 12 * invZoom;
  const segMinX = Math.min(x0, x1) - pad;
  const segMinY = Math.min(y0, y1) - pad;
  const segMaxX = Math.max(x0, x1) + pad;
  const segMaxY = Math.max(y0, y1) + pad;

  let modified = false;

  // Vector layers erasing (partial masks / stroke splitting / Shift whole-object delete)
  const items = board.items;
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const step = Math.max(4, state.eraserSize * 0.45);
  const count = Math.max(1, Math.ceil(dist / step));

  const candidateIds = new Set();
  for (const item of items) {
    if (!Core.isItemEditable(item, board)) continue;
    const b = Core.getItemBounds(item, items);
    if (b.x <= segMaxX && b.x + b.w >= segMinX && b.y <= segMaxY && b.y + b.h >= segMinY) {
      candidateIds.add(item.id);
    } else {
      activeErasePaths.delete(item.id);
    }
  }

  if (candidateIds.size > 0) {
    if (wholeObjectMode) {
      const removedIds = new Set();
      for (let s = 1; s <= count; s++) {
        const t = s / count;
        const wx = x0 + (x1 - x0) * t;
        const wy = y0 + (y1 - y0) * t;
        for (const item of items) {
          if (!candidateIds.has(item.id) || removedIds.has(item.id)) continue;
          if (Core.hitTestItem(item, wx, wy, state.camera.zoom, items)) {
            removedIds.add(item.id);
          }
        }
      }
      if (removedIds.size > 0) {
        Core.detachConnectorLinksForRemoved(items, removedIds);
        board.items = items.filter(it => !removedIds.has(it.id));
        for (const id of removedIds) {
          state.selectedIds.delete(id);
          eraseCache.delete(id);
        }
        modified = true;
      }
    } else {
      const nextItems = [];
      const removedIds = new Set();

      for (const item of items) {
        if (!candidateIds.has(item.id)) {
          nextItems.push(item);
          continue;
        }

        if (item.type === 'stroke') {
          let fragments = [item];
          let strokeChanged = false;
          for (let s = 1; s <= count; s++) {
            const t = s / count;
            const wx = x0 + (x1 - x0) * t;
            const wy = y0 + (y1 - y0) * t;
            const nextFrags = [];
            for (const frag of fragments) {
              const res = Core.eraseStrokeByCircle(frag, wx, wy, radius);
              if (res.length !== 1 || res[0] !== frag) strokeChanged = true;
              nextFrags.push(...res);
            }
            fragments = nextFrags;
            if (fragments.length === 0) break;
          }
          if (strokeChanged) {
            modified = true;
            if (fragments.length === 0) {
              removedIds.add(item.id);
              state.selectedIds.delete(item.id);
            } else {
              nextItems.push(...fragments);
            }
          } else {
            nextItems.push(item);
          }
        } else if (item.type === 'connector') {
          let hitConn = false;
          for (let s = 1; s <= count; s++) {
            const t = s / count;
            const wx = x0 + (x1 - x0) * t;
            const wy = y0 + (y1 - y0) * t;
            if (Core.hitTestItem(item, wx, wy, state.camera.zoom, items)) {
              hitConn = true;
              break;
            }
          }
          if (hitConn) {
            removedIds.add(item.id);
            state.selectedIds.delete(item.id);
            modified = true;
          } else {
            nextItems.push(item);
          }
        } else if (item.type !== 'frame') {
          const ub = Core.getUnrotatedBounds(item, items);
          const cx = ub.x + ub.w / 2;
          const cy = ub.y + ub.h / 2;
          const p0 = item.rotation ? Core.rotatePoint(x0, y0, cx, cy, -item.rotation) : { x: x0, y: y0 };
          const p1 = item.rotation ? Core.rotatePoint(x1, y1, cx, cy, -item.rotation) : { x: x1, y: y1 };

          const touchesItem = Core.segmentIntersectsRect(
            p0.x, p0.y, p1.x, p1.y,
            ub.x - radius, ub.y - radius, ub.x + ub.w + radius, ub.y + ub.h + radius
          );
          if (touchesItem) {
            if (!Array.isArray(item.erasePaths)) item.erasePaths = [];
            let ep = activeErasePaths.get(item.id);
            if (!ep) {
              ep = { r: radius, points: [] };
              item.erasePaths.push(ep);
              activeErasePaths.set(item.id, ep);
            }
            if (ep.points.length === 0) {
              ep.points.push({
                nx: (p0.x - ub.x) / Math.max(1, ub.w),
                ny: (p0.y - ub.y) / Math.max(1, ub.h)
              });
              modified = true;
            }
            const nx = (p1.x - ub.x) / Math.max(1, ub.w);
            const ny = (p1.y - ub.y) / Math.max(1, ub.h);
            const last = ep.points[ep.points.length - 1];
            if (!last || Math.hypot((nx - last.nx) * ub.w, (ny - last.ny) * ub.h) >= 1.5) {
              ep.points.push({ nx, ny });
              modified = true;
            }
          } else {
            activeErasePaths.delete(item.id);
          }
          nextItems.push(item);
        } else {
          nextItems.push(item);
        }
      }
      if (removedIds.size > 0) Core.detachConnectorLinksForRemoved(nextItems, removedIds);
      board.items = nextItems;
    }
  }

  if (modified) {
    eraserDidModify = true;
    scheduleRender();
  }
}

// Context Menu
function hideContextMenu() {
  contextMenu.classList.add('hidden');
}

function getPasteTargetLayerId(board) {
  const vl = Core.getTargetVectorLayer(board);
  if (vl && vl.visible && !vl.locked) return vl.id;
  return null;
}

function copySelectionToClipboard() {
  if (state.selectedIds.size > 0) {
    const items = getItems();
    const selected = items.filter(i => state.selectedIds.has(i.id));
    internalClipboard = Core.cloneItemsWithNewIds(selected, 0, 0, items);
    preferInternalPaste = true;
  }
}

function pasteClipboardAuto() {
  if (isCollabViewer()) {
    showCollabToast('Режим просмотра: вставка отключена');
    return;
  }
  pasteInternalClipboard();
}

function pasteInternalClipboard() {
  if (internalClipboard.length === 0) return;
  const board = getActiveBoard();
  const targetLayerId = getPasteTargetLayerId(board);
  if (!targetLayerId) return;
  const clones = Core.cloneItemsWithNewIds(internalClipboard, 28, 28, internalClipboard);
  for (const c of clones) c.layerId = targetLayerId;
  board.items.push(...clones);
  state.selectedIds.clear();
  for (const c of clones) state.selectedIds.add(c.id);
  pushHistory();
  render();
}

function openContextMenu(sx, sy) {
  const viewerMode = isCollabViewer();
  const board = getActiveBoard();
  const hasSelection = state.selectedIds.size > 0;
  const canPaste = !viewerMode && internalClipboard.length > 0 && Boolean(getPasteTargetLayerId(board));
  const selectedItems = getItems().filter(i => state.selectedIds.has(i.id));
  const hasGroup = selectedItems.some(i => Boolean(i.groupId));
  const anyEditable = hasEditableSelection();
  const allLocked = selectedItems.length > 0 && selectedItems.every(i => i.locked === true);
  const ownerLockedBlocked = !isCollabOwner() || (allLocked && selectedItems.every(i => !canLocalUnlockItem(i)));

  if (ctxLockBtn) {
    ctxLockBtn.innerHTML = !isCollabOwner()
      ? 'Только владелец'
      : (ownerLockedBlocked
        ? 'Заблокировано владельцем'
        : (allLocked ? 'Разблокировать <span>Ctrl+L</span>' : 'Заблокировать <span>Ctrl+L</span>'));
  }

  contextMenu.querySelectorAll('.ctx-item').forEach(btn => {
    const act = btn.dataset.action;
    if (act === 'paste') btn.disabled = !canPaste;
    else if (act === 'lock') btn.disabled = viewerMode || !isCollabOwner() || state.selectedIds.size === 0 || ownerLockedBlocked;
    else if (act === 'duplicate') btn.disabled = viewerMode || !hasSelection;
    else if (act === 'group') btn.disabled = viewerMode || state.selectedIds.size < 2 || !anyEditable;
    else if (act === 'ungroup') btn.disabled = viewerMode || !hasGroup || !anyEditable;
    else if (act === 'front' || act === 'back' || act === 'delete') btn.disabled = viewerMode || !anyEditable;
    else btn.disabled = !hasSelection;
  });

  ctxLayersTarget.innerHTML = '';
  const targetLayers = board ? board.layers : [];
  if (board && state.selectedIds.size > 0 && targetLayers.length > 0) {
    for (const layer of targetLayers) {
      const chip = document.createElement('button');
      chip.className = 'ctx-layer-chip';
      chip.textContent = layer.name;
      chip.addEventListener('click', () => {
        for (const item of board.items) {
          if (state.selectedIds.has(item.id)) {
            item.layerId = layer.id;
            if (layer.locked || !layer.visible) {
              state.selectedIds.delete(item.id);
            }
          }
        }
        pushHistory();
        updateUIState();
        hideContextMenu();
        render();
      });
      ctxLayersTarget.appendChild(chip);
    }
    document.getElementById('ctx-move-layer-wrap').classList.remove('hidden');
  } else {
    document.getElementById('ctx-move-layer-wrap').classList.add('hidden');
  }

  contextMenu.classList.remove('hidden');
  const cw = 225;
  const ch = contextMenu.offsetHeight || 260;
  contextMenu.style.left = `${Math.min(sx, window.innerWidth - cw - 8)}px`;
  contextMenu.style.top = `${Math.min(sy, window.innerHeight - ch - 8)}px`;
}

contextMenu.addEventListener('click', (e) => {
  const btn = e.target.closest('.ctx-item');
  if (!btn || btn.disabled) return;
  const action = btn.dataset.action;
  if (action === 'copy') {
    copySelectionToClipboard();
  } else if (action === 'paste') {
    pasteClipboardAuto();
  } else if (action === 'duplicate') {
    duplicateSelected();
  } else if (action === 'group') {
    groupSelected();
  } else if (action === 'ungroup') {
    ungroupSelected();
  } else if (action === 'lock') {
    toggleLockSelected();
  } else if (action === 'front') {
    reorderSelected('front');
  } else if (action === 'back') {
    reorderSelected('back');
  } else if (action === 'delete') {
    deleteSelected();
  }
  hideContextMenu();
});

// Pointer Events
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  hideContextMenu();

  const wantsPan = e.button === 1 || e.button === 2 || spacePressed || state.tool === 'hand';
  if (editingItemId && !wantsPan) finishInlineEdit();
  shapePopover.classList.add('hidden');

  if (isDrawing || isPanning || isDraggingSelection || isRotatingSelection || resizeHandle || marqueeBox) {
    return;
  }

  const sx = e.clientX;
  const sy = e.clientY;
  const world = screenToWorld(sx, sy);
  pointerWorldPos = world;

  try {
    canvas.setPointerCapture(e.pointerId);
    activePointerId = e.pointerId;
  } catch {
    activePointerId = null;
  }

  if (e.button === 1 || e.button === 2 || spacePressed || state.tool === 'hand') {
    isPanning = true;
    panPointerButton = e.button;
    panMovedDistance = 0;
    panStart = { x: sx, y: sy, camX: state.camera.x, camY: state.camera.y };
    canvas.style.cursor = 'grabbing';
    return;
  }

  if (e.button !== 0) return;

  const board = getActiveBoard();
  const activeLayer = getActiveLayer(board);
  const activeLayerLocked = activeLayer && (activeLayer.locked || !activeLayer.visible);
  const invZoom = 1 / Math.max(0.15, state.camera.zoom || 1);

  if (state.tool === 'pen' || state.tool === 'highlighter') {
    if (isCollabViewer()) {
      showCollabToast('Режим просмотра: рисование отключено');
      return;
    }
    if (activeLayerLocked) return;
    isDrawing = true;
    activeStroke = {
      id: Core.uid(),
      layerId: activeLayer.id,
      type: 'stroke',
      points: [{ x: world.x, y: world.y }],
      color: state.color,
      width: Math.max(0.5, Number((state.strokeWidth * invZoom).toFixed(2))),
      alpha: state.tool === 'highlighter' ? 0.35 : 1
    };
    collabState.lastSentStrokeIdx = 0;
    render();
    return;
  }

  if (state.tool === 'laser') {
    isDrawing = true;
    const laserColor = collabProfile.color || '#ec4899';
    activeLaser = {
      id: Core.uid(),
      peerId: collabManager.myPeerId,
      name: collabProfile.name,
      color: laserColor,
      points: [{ x: world.x, y: world.y }],
      createdAt: performance.now()
    };
    laserStrokes.push(activeLaser);
    collabState.lastSentLaserIdx = 1;
    if (isCollabActive()) {
      collabManager.broadcast({
        type: 'laser_point',
        strokeId: activeLaser.id,
        pts: [{ x: world.x, y: world.y }],
        color: laserColor,
        name: collabProfile.name,
        finish: false
      }, null, { ephemeral: true });
    }
    startLaserLoop();
    return;
  }

  if (state.tool === 'eraser') {
    if (isCollabViewer()) {
      showCollabToast('Режим просмотра: стирание отключено');
      return;
    }
    isDrawing = true;
    eraserDidModify = false;
    activeErasePaths.clear();
    lastEraserWorld = world;
    eraseSegment(world.x, world.y, world.x, world.y, e.shiftKey);
    return;
  }

  const vectorLayer = Core.getTargetVectorLayer(board);
  const vectorBlocked = !vectorLayer || vectorLayer.locked || !vectorLayer.visible;

  if (state.tool === 'pin') {
    const existingPin = findTopItemAt(world.x, world.y, it => it.type === 'pin');
    if (existingPin) {
      state.selectedIds = new Set([existingPin.id]);
      openPinPopover(existingPin.id);
      updateUIState();
      render();
      return;
    }
    if (isCollabViewer()) {
      showCollabToast('Режим просмотра: добавление булавок отключено');
      return;
    }
    if (vectorBlocked) return;
    const pinSize = Math.round(34 * invZoom);
    const newPin = {
      id: Core.uid(),
      layerId: vectorLayer.id,
      type: 'pin',
      x: world.x - pinSize / 2,
      y: world.y - pinSize,
      w: pinSize,
      h: pinSize,
      color: collabProfile.color || '#ec4899',
      comments: []
    };
    board.items.push(newPin);
    state.selectedIds = new Set([newPin.id]);
    pushHistory();
    openPinPopover(newPin.id);
    updateUIState();
    render();
    return;
  }

  if (state.tool === 'shape') {
    if (isCollabViewer()) return;
    if (vectorBlocked) return;
    isDrawing = true;
    activeShape = {
      id: Core.uid(),
      layerId: vectorLayer.id,
      type: 'shape',
      shape: state.shapeType,
      x: maybeSnap(world.x),
      y: maybeSnap(world.y),
      w: 0,
      h: 0,
      color: state.color,
      width: Math.max(0.5, Number((state.strokeWidth * invZoom).toFixed(2))),
      fill: state.fillEnabled,
      dashed: state.dashedEnabled
    };
    render();
    return;
  }

  if (state.tool === 'frame') {
    if (isCollabViewer()) return;
    if (vectorBlocked) return;
    isDrawing = true;
    activeShape = {
      id: Core.uid(),
      layerId: vectorLayer.id,
      type: 'frame',
      title: 'Фрейм',
      headerScale: Number(invZoom.toFixed(3)),
      x: maybeSnap(world.x),
      y: maybeSnap(world.y),
      w: 0,
      h: 0,
      color: state.color === '#ffffff' ? '#64748b' : state.color
    };
    render();
    return;
  }

  if (state.tool === 'connector') {
    if (isCollabViewer()) return;
    if (vectorBlocked) return;
    isDrawing = true;
    const hit = findTopItemAt(world.x, world.y, it => it.type !== 'connector' && it.type !== 'stroke');
    const center = hit ? Core.getItemCenter(hit, getItems()) : world;
    activeConnector = {
      id: Core.uid(),
      layerId: vectorLayer.id,
      type: 'connector',
      startId: hit ? hit.id : null,
      endId: null,
      x1: center.x,
      y1: center.y,
      x2: world.x,
      y2: world.y,
      color: state.color,
      width: Math.max(0.5, Number((Math.max(2, state.strokeWidth) * invZoom).toFixed(2))),
      dashed: state.dashedEnabled
    };
    render();
    return;
  }

  if (state.tool === 'text') {
    if (isCollabViewer()) return;
    if (vectorBlocked) return;
    isDrawing = true;
    activeShape = {
      id: Core.uid(),
      layerId: vectorLayer.id,
      type: 'text',
      x: maybeSnap(world.x),
      y: maybeSnap(world.y),
      w: 0,
      h: 0,
      text: '',
      color: state.textColor || state.color,
      fontSize: Math.max(8, Math.round((state.fontSize || 22) * invZoom)),
      autoFontSize: state.autoFontEnabled,
      fontFamily: state.fontFamily,
      fontWeight: state.boldEnabled ? 'bold' : 'normal',
      fontStyle: state.italicEnabled ? 'italic' : 'normal',
      textAlign: state.textAlign || 'center'
    };
    render();
    return;
  }

  if (state.tool === 'note') {
    if (isCollabViewer()) return;
    if (vectorBlocked) return;
    const noteColors = ['#fef08a', '#dcfce7', '#bbf7d0', '#bfdbfe', '#fbcfe8'];
    const bgColor = noteColors[Math.floor(Math.random() * noteColors.length)];
    isDrawing = true;
    activeShape = {
      id: Core.uid(),
      layerId: vectorLayer.id,
      type: 'note',
      x: maybeSnap(world.x),
      y: maybeSnap(world.y),
      w: 0,
      h: 0,
      text: '',
      bgColor,
      textColor: state.textColor,
      fontSize: Math.max(8, Math.round((state.fontSize || 22) * invZoom)),
      autoFontSize: state.autoFontEnabled,
      fontFamily: state.fontFamily,
      fontWeight: state.boldEnabled ? 'bold' : 'normal',
      fontStyle: state.italicEnabled ? 'italic' : 'normal',
      textAlign: state.textAlign || 'center'
    };
    render();
    return;
  }

  if (state.tool === 'select') {
    for (const hb of collabState.reactionHitboxes) {
      if (sx >= hb.x && sx <= hb.x + hb.w && sy >= hb.y && sy <= hb.y + hb.h) {
        const target = board.items.find(i => i.id === hb.itemId);
        if (target) {
          toggleItemReaction(target, hb.emoji);
        }
        return;
      }
    }

    if (hitTestLockBadge(sx, sy)) {
      toggleLockSelected();
      return;
    }

    if (!isCollabViewer() && hitTestRotateHandle(sx, sy)) {
      const rotItem = getSingleRotatableItem();
      if (rotItem) {
        const ub = Core.getUnrotatedBounds(rotItem);
        rotateItemId = rotItem.id;
        rotateCenter = { x: ub.x + ub.w / 2, y: ub.y + ub.h / 2 };
        rotateStartAngle = Math.atan2(world.y - rotateCenter.y, world.x - rotateCenter.x);
        rotateInitialAngle = rotItem.rotation || 0;
        isRotatingSelection = true;
        didTransformSelection = false;
        canvas.style.cursor = 'grabbing';
        return;
      }
    }

    const handle = !isCollabViewer() ? hitTestResizeHandle(sx, sy) : null;
    if (handle) {
      resizeHandle = handle;
      resizeInitialBounds = getSelectionBounds();
      didTransformSelection = false;
      dragStartWorld = world;
      dragInitialItems.clear();
      for (const item of getItems()) {
        if (state.selectedIds.has(item.id) && Core.isItemEditable(item, board)) {
          dragInitialItems.set(item.id, JSON.parse(JSON.stringify(item)));
        }
      }
      return;
    }

    const hit = findTopItemAt(world.x, world.y, null, { preferOutline: true });
    if (hit) {
      if (!e.shiftKey && !state.selectedIds.has(hit.id)) {
        state.selectedIds.clear();
      }
      state.selectedIds.add(hit.id);
      state.selectedIds = Core.expandSelectionWithGroups(board.items, state.selectedIds, board);

      if (hit.type === 'pin' && isCollabViewer()) {
        openPinPopover(hit.id);
      }

      if (!isCollabViewer()) {
        isDraggingSelection = true;
        didTransformSelection = false;
        activeSnapGuides = [];
        dragStartWorld = world;
        dragStartScreen = { x: sx, y: sy };
        dragInitialItems.clear();
        for (const item of getItems()) {
          if (state.selectedIds.has(item.id) && Core.isItemEditable(item, board)) {
            dragInitialItems.set(item.id, JSON.parse(JSON.stringify(item)));
          }
        }
      }
      updateUIState();
      broadcastCursorNow(true);
      render();
    } else {
      if (!e.shiftKey) state.selectedIds.clear();
      marqueeBox = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
      updateUIState();
      render();
    }
  }
});

canvas.addEventListener('pointermove', (e) => {
  const sx = e.clientX;
  const sy = e.clientY;
  const world = screenToWorld(sx, sy);
  pointerWorldPos = world;
  broadcastCursorNow();

  if (isPanning) return;

  if (isDrawing && activeStroke) {
    const pts = activeStroke.points;
    const last = pts[pts.length - 1];
    if (Math.hypot(world.x - last.x, world.y - last.y) >= 1.5 / state.camera.zoom) {
      pts.push({ x: world.x, y: world.y });
      if (isCollabActive()) {
        const now = performance.now();
        const strokeInterval = collabManager.getTransportSummary() === 'custom-relay' ? 70 : 35;
        if (now - lastPaintPreviewAt >= strokeInterval && collabState.lastSentStrokeIdx < pts.length) {
          lastPaintPreviewAt = now;
          const deltaPts = pts.slice(collabState.lastSentStrokeIdx);
          collabState.lastSentStrokeIdx = pts.length;
          collabManager.broadcast({
            type: 'paint_preview',
            strokeId: activeStroke.id,
            layerId: activeStroke.layerId,
            color: activeStroke.color,
            width: activeStroke.width,
            alpha: activeStroke.alpha,
            pts: deltaPts
          }, null, { ephemeral: true });
        }
      }
      scheduleRender();
    }
    return;
  }

  if (isDrawing && activeLaser) {
    activeLaser.points.push({ x: world.x, y: world.y });
    activeLaser.createdAt = performance.now();
    if (isCollabActive()) {
      const now = performance.now();
      const laserInterval = collabManager.getTransportSummary() === 'custom-relay' ? 55 : 28;
      if (now - lastLaserBroadcastAt >= laserInterval && collabState.lastSentLaserIdx < activeLaser.points.length) {
        lastLaserBroadcastAt = now;
        const deltaPts = activeLaser.points.slice(collabState.lastSentLaserIdx);
        collabState.lastSentLaserIdx = activeLaser.points.length;
        collabManager.broadcast({
          type: 'laser_point',
          strokeId: activeLaser.id,
          pts: deltaPts,
          color: activeLaser.color,
          name: activeLaser.name,
          finish: false
        }, null, { ephemeral: true });
      }
    }
    return;
  }

  if (isDrawing && state.tool === 'eraser') {
    if (lastEraserWorld) {
      eraseSegment(lastEraserWorld.x, lastEraserWorld.y, world.x, world.y, e.shiftKey);
    } else {
      eraseSegment(world.x, world.y, world.x, world.y, e.shiftKey);
    }
    lastEraserWorld = world;
    scheduleRender();
    return;
  }

  if (isDrawing && activeShape) {
    const tx = maybeSnap(world.x);
    const ty = maybeSnap(world.y);
    let dw = tx - activeShape.x;
    let dh = ty - activeShape.y;
    if (e.shiftKey) {
      const m = Math.max(Math.abs(dw), Math.abs(dh));
      dw = Math.sign(dw || 1) * m;
      dh = Math.sign(dh || 1) * m;
    }
    activeShape.w = dw;
    activeShape.h = dh;
    scheduleRender();
    return;
  }

  if (isDrawing && activeConnector) {
    const hit = findTopItemAt(world.x, world.y, it => it.type !== 'connector' && it.type !== 'stroke' && it.id !== activeConnector.startId);
    hoverTargetId = hit ? hit.id : null;
    activeConnector.endId = hoverTargetId;
    activeConnector.x2 = world.x;
    activeConnector.y2 = world.y;
    scheduleRender();
    return;
  }

  if (state.tool === 'connector' && !isDrawing) {
    const hit = findTopItemAt(world.x, world.y, it => it.type !== 'connector' && it.type !== 'stroke');
    const nextHover = hit ? hit.id : null;
    if (nextHover !== hoverTargetId) {
      hoverTargetId = nextHover;
      scheduleRender();
    }
  }

  if (isRotatingSelection && rotateItemId) {
    const rotItem = getItems().find(i => i.id === rotateItemId);
    if (rotItem) {
      const curAngle = Math.atan2(world.y - rotateCenter.y, world.x - rotateCenter.x);
      let nextRot = rotateInitialAngle + (curAngle - rotateStartAngle);
      if (e.shiftKey) {
        const snapRad = (15 * Math.PI) / 180;
        nextRot = Math.round(nextRot / snapRad) * snapRad;
      }
      if (Math.abs(nextRot - (rotItem.rotation || 0)) > 1e-4) {
        rotItem.rotation = nextRot;
        didTransformSelection = true;
      }
      scheduleRender();
    }
    return;
  }

  if (resizeHandle && resizeInitialBounds) {
    const b = resizeInitialBounds;
    let nx = b.x, ny = b.y, nw = b.w, nh = b.h;
    const dx = maybeSnap(world.x) - maybeSnap(dragStartWorld.x);
    const dy = maybeSnap(world.y) - maybeSnap(dragStartWorld.y);

    if (resizeHandle.includes('e')) nw = Math.max(20, b.w + dx);
    if (resizeHandle.includes('s')) nh = Math.max(20, b.h + dy);
    if (resizeHandle.includes('w')) {
      nw = Math.max(20, b.w - dx);
      nx = b.x + (b.w - nw);
    }
    if (resizeHandle.includes('n')) {
      nh = Math.max(20, b.h - dy);
      ny = b.y + (b.h - nh);
    }

    if (e.shiftKey && resizeHandle.length === 2) {
      const aspect = b.w / Math.max(1, b.h);
      if (nw / nh > aspect) nw = nh * aspect;
      else nh = nw / aspect;
      if (resizeHandle.includes('w')) nx = b.x + (b.w - nw);
      if (resizeHandle.includes('n')) ny = b.y + (b.h - nh);
    }

    if (nw !== b.w || nh !== b.h || nx !== b.x || ny !== b.y) {
      didTransformSelection = true;
    }

    const scaleX = nw / Math.max(1, b.w);
    const scaleY = nh / Math.max(1, b.h);

    for (const item of getItems()) {
      const orig = dragInitialItems.get(item.id);
      if (!orig) continue;
      if (item.type === 'stroke') {
        item.points = orig.points.map(p => ({
          x: nx + (p.x - b.x) * scaleX,
          y: ny + (p.y - b.y) * scaleY
        }));
        strokePathCache.delete(item);
      } else if (item.type === 'connector') {
        item.x1 = nx + (orig.x1 - b.x) * scaleX;
        item.y1 = ny + (orig.y1 - b.y) * scaleY;
        item.x2 = nx + (orig.x2 - b.x) * scaleX;
        item.y2 = ny + (orig.y2 - b.y) * scaleY;
      } else {
        item.x = nx + (orig.x - b.x) * scaleX;
        item.y = ny + (orig.y - b.y) * scaleY;
        item.w = orig.w * scaleX;
        item.h = orig.h * scaleY;
        if (item.type === 'text' && resizeHandle.length === 2) {
          item.fontSize = Math.max(6, Math.min(600, Math.round((orig.fontSize || 20) * scaleY)));
          item.autoFontSize = false;
        }
      }
    }
    scheduleRender();
    return;
  }

  if (isDraggingSelection) {
    const screenDragDist = dragStartScreen ? Math.hypot(sx - dragStartScreen.x, sy - dragStartScreen.y) : 99;
    if (!didTransformSelection && screenDragDist < 3) {
      return;
    }
    const rawDx = world.x - dragStartWorld.x;
    const rawDy = world.y - dragStartWorld.y;
    let dx = state.snapToGrid ? maybeSnap(rawDx) : rawDx;
    let dy = state.snapToGrid ? maybeSnap(rawDy) : rawDy;

    activeSnapGuides = [];
    if (!e.altKey && !state.snapToGrid && dragInitialItems.size > 0) {
      const origArr = [...dragInitialItems.values()];
      const origBounds = Core.computeContentBounds(origArr);
      if (origBounds) {
        const candidateBounds = {
          x: origBounds.x + dx,
          y: origBounds.y + dy,
          w: origBounds.w,
          h: origBounds.h
        };
        const others = getVisibleItems().filter(it => !state.selectedIds.has(it.id));
        const snap = Core.computeSnapGuides(candidateBounds, others, state.camera.zoom);
        dx += snap.dx;
        dy += snap.dy;
        activeSnapGuides = snap.guides;
      }
    }

    if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) {
      didTransformSelection = true;
    }

    for (const item of getItems()) {
      const orig = dragInitialItems.get(item.id);
      if (!orig) continue;
      if (item.type === 'stroke') {
        item.points = orig.points.map(p => ({ x: p.x + dx, y: p.y + dy }));
      } else if (item.type === 'connector') {
        item.x1 = orig.x1 + dx;
        item.y1 = orig.y1 + dy;
        item.x2 = orig.x2 + dx;
        item.y2 = orig.y2 + dy;
      } else {
        item.x = orig.x + dx;
        item.y = orig.y + dy;
      }
    }
    scheduleRender();
    return;
  }

  if (marqueeBox) {
    marqueeBox.x2 = world.x;
    marqueeBox.y2 = world.y;
    scheduleRender();
    return;
  }

  if (state.tool === 'select' && !spacePressed) {
    if (hitTestLockBadge(sx, sy)) {
      canvas.style.cursor = 'pointer';
      return;
    }

    if (hitTestRotateHandle(sx, sy)) {
      canvas.style.cursor = 'grab';
      return;
    }
    const sb = getSelectionBounds();
    if (sb && hasEditableSelection()) {
      const handles = getResizeHandles(sb);
      let matched = null;
      for (const pt of Object.values(handles)) {
        if (Math.hypot(sx - pt.x, sy - pt.y) <= 8) {
          matched = pt.cursor;
          break;
        }
      }
      if (matched) {
        canvas.style.cursor = matched;
      } else {
        const hit = findTopItemAt(world.x, world.y, null, { preferOutline: true });
        canvas.style.cursor = hit ? (Core.isItemEditable(hit, getActiveBoard()) ? 'move' : 'default') : 'default';
      }
    } else {
      const hit = findTopItemAt(world.x, world.y, null, { preferOutline: true });
      canvas.style.cursor = hit ? (Core.isItemEditable(hit, getActiveBoard()) ? 'move' : 'default') : 'default';
    }
  } else if (state.tool === 'eraser' || state.tool === 'pen' || state.tool === 'highlighter') {
    scheduleRender();
  }
});

function finishPointerInteraction(e) {
  if (activePointerId !== null) {
    try {
      if (canvas.hasPointerCapture(activePointerId)) {
        canvas.releasePointerCapture(activePointerId);
      }
    } catch {
      // ignore
    }
    activePointerId = null;
  }

  if (isPanning) {
    const wasRightClickTap = panPointerButton === 2 && panMovedDistance < 5;
    isPanning = false;
    panPointerButton = -1;
    updateCursor();
    if (wasRightClickTap && e && typeof e.clientX === 'number') {
      const world = screenToWorld(e.clientX, e.clientY);
      const hit = findTopItemAt(world.x, world.y, null, { preferOutline: true });
      if (hit && !state.selectedIds.has(hit.id)) {
        state.selectedIds.clear();
        state.selectedIds.add(hit.id);
        state.selectedIds = Core.expandSelectionWithGroups(getItems(), state.selectedIds, getActiveBoard());
        updateUIState();
        render();
      }
      openContextMenu(e.clientX, e.clientY);
    }
    return;
  }

  if (isDrawing && activeStroke) {
    const committed = activeStroke;
    activeStroke = null;
    isDrawing = false;
    const board = getActiveBoard();
    if (isCollabActive()) {
      collabManager.broadcast({ type: 'paint_preview', strokeId: committed.id, finish: true });
    }
    board.items.push(committed);
    strokePathCache.delete(committed);
    pushHistory();
    render();
  }
  if (isDrawing && activeLaser) {
    if (isCollabActive()) {
      if (collabState.lastSentLaserIdx < activeLaser.points.length) {
        collabManager.broadcast({
          type: 'laser_point',
          strokeId: activeLaser.id,
          pts: activeLaser.points.slice(collabState.lastSentLaserIdx),
          color: activeLaser.color,
          name: activeLaser.name,
          finish: false
        }, null, { ephemeral: true });
      }
      collabManager.broadcast({
        type: 'laser_point',
        strokeId: activeLaser.id,
        finish: true
      });
    }
    activeLaser = null;
    isDrawing = false;
  }
  if (isDrawing && state.tool === 'eraser') {
    isDrawing = false;
    lastEraserWorld = null;
    activeErasePaths.clear();

    if (eraserDidModify) {
      eraserDidModify = false;
      refreshSearchIfOpen();
      pushHistory();
    }
    render();
  }
  if (isDrawing && activeShape) {
    const created = activeShape;
    activeShape = null;
    isDrawing = false;
    const invZoom = 1 / Math.max(0.15, state.camera.zoom || 1);

    if (created.type === 'frame') {
      if (Math.hypot(created.w, created.h) < 12 * invZoom) {
        created.w = Math.round(440 * invZoom);
        created.h = Math.round(300 * invZoom);
      } else {
        const x = Math.min(created.x, created.x + created.w);
        const y = Math.min(created.y, created.y + created.h);
        created.w = Math.abs(created.w);
        created.h = Math.abs(created.h);
        created.x = x;
        created.y = y;
      }
      getItems().push(created);
      state.selectedIds = new Set([created.id]);
      pushHistory();
      updateUIState();
      render();
    } else if (created.type === 'note') {
      const wasDragged = Math.hypot(created.w, created.h) >= 12 * invZoom;
      if (!wasDragged) {
        const noteSize = Math.round(180 * invZoom);
        created.x = maybeSnap(created.x - noteSize / 2);
        created.y = maybeSnap(created.y - noteSize / 2);
        created.w = noteSize;
        created.h = noteSize;
      } else {
        const x = Math.min(created.x, created.x + created.w);
        const y = Math.min(created.y, created.y + created.h);
        created.w = Math.max(Math.round(80 * invZoom), Math.abs(created.w));
        created.h = Math.max(Math.round(60 * invZoom), Math.abs(created.h));
        created.x = x;
        created.y = y;
      }
      getItems().push(created);
      state.selectedIds = new Set([created.id]);
      setTool('select');
      if (wasDragged) {
        pushHistory();
        updateUIState();
        render();
      } else {
        startInlineEdit(created, true);
      }
    } else if (created.type === 'text') {
      const wasDragged = Math.hypot(created.w, created.h) >= 12 * invZoom;
      if (!wasDragged) {
        created.w = Math.round(240 * invZoom);
        created.h = Math.max(Math.round(58 * invZoom), Math.round((created.fontSize || 22) * 2.2));
        created.minH = created.h;
        created.autoFontSize = false;
      } else {
        const x = Math.min(created.x, created.x + created.w);
        const y = Math.min(created.y, created.y + created.h);
        created.w = Math.max(Math.round(100 * invZoom), Math.abs(created.w));
        created.h = Math.max(Math.round(44 * invZoom), Math.abs(created.h));
        created.x = x;
        created.y = y;
        created.hasCustomBox = true;
      }
      getItems().push(created);
      state.selectedIds = new Set([created.id]);
      setTool('select');
      startInlineEdit(created, true);
    } else if (Math.hypot(created.w, created.h) > 4 * invZoom) {
      getItems().push(created);
      pushHistory();
      render();
    } else {
      render();
    }
  }
  if (isDrawing && activeConnector) {
    const invZoom = 1 / Math.max(0.15, state.camera.zoom || 1);
    if (Math.hypot(activeConnector.x2 - activeConnector.x1, activeConnector.y2 - activeConnector.y1) > 10 * invZoom || activeConnector.endId) {
      getItems().push(activeConnector);
      pushHistory();
    }
    activeConnector = null;
    hoverTargetId = null;
    isDrawing = false;
    render();
  }
  if (isRotatingSelection) {
    isRotatingSelection = false;
    rotateItemId = null;
    updateCursor();
    if (didTransformSelection) pushHistory();
    didTransformSelection = false;
    render();
  }
  if (resizeHandle) {
    resizeHandle = null;
    resizeInitialBounds = null;
    if (didTransformSelection) pushHistory();
    didTransformSelection = false;
    updateUIState();
    render();
  }
  if (isDraggingSelection) {
    isDraggingSelection = false;
    dragStartScreen = null;
    activeSnapGuides = [];
    if (didTransformSelection) pushHistory();
    didTransformSelection = false;
    render();
  }
  if (marqueeBox) {
    const x1 = Math.min(marqueeBox.x1, marqueeBox.x2);
    const y1 = Math.min(marqueeBox.y1, marqueeBox.y2);
    const x2 = Math.max(marqueeBox.x1, marqueeBox.x2);
    const y2 = Math.max(marqueeBox.y1, marqueeBox.y2);
    const dragDist = Math.hypot(marqueeBox.x2 - marqueeBox.x1, marqueeBox.y2 - marqueeBox.y1);
    if (dragDist >= 3 / state.camera.zoom) {
      const board = getActiveBoard();
      const items = board ? board.items : [];
      for (const item of items) {
        if (!Core.isItemEditable(item, board)) continue;
        if (Core.itemIntersectsRect(item, x1, y1, x2, y2, items)) {
          state.selectedIds.add(item.id);
        }
      }
      state.selectedIds = Core.expandSelectionWithGroups(items, state.selectedIds, board);
    }
    marqueeBox = null;
    updateUIState();
    render();
  }
}

window.addEventListener('pointermove', (e) => {
  if (!isPanning) return;
  if (collabState.followingPeerId) {
    collabState.followingPeerId = null;
    updateCollabUI();
  }
  const dx = e.clientX - panStart.x;
  const dy = e.clientY - panStart.y;
  panMovedDistance = Math.max(panMovedDistance, Math.hypot(dx, dy));
  state.camera.x = panStart.camX + dx;
  state.camera.y = panStart.camY + dy;
  scheduleRender();
});
window.addEventListener('pointerup', finishPointerInteraction);
window.addEventListener('pointercancel', finishPointerInteraction);
canvas.addEventListener('pointerleave', () => {
  if (pointerWorldPos) {
    pointerWorldPos = null;
    scheduleRender();
  }
});

canvas.addEventListener('dblclick', (e) => {
  const world = screenToWorld(e.clientX, e.clientY);
  const hit = findTopItemAt(world.x, world.y, null, { preferOutline: true });
  if (hit && hit.type === 'pin') {
    state.selectedIds = new Set([hit.id]);
    openPinPopover(hit.id);
    updateUIState();
    render();
    return;
  }
  if (hit && Core.isItemEditable(hit, getActiveBoard()) && (hit.type === 'text' || hit.type === 'note' || hit.type === 'frame')) {
    startInlineEdit(hit, false);
  }
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Minimap Click/Drag
function jumpCameraFromMinimap(e) {
  if (!minimapTransform) return;
  const rect = minimapCanvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  const wx = (mx - minimapTransform.offX) / minimapTransform.scale;
  const wy = (my - minimapTransform.offY) / minimapTransform.scale;
  state.camera.x = window.innerWidth / 2 - wx * state.camera.zoom;
  state.camera.y = window.innerHeight / 2 - wy * state.camera.zoom;
  render();
}

minimapCanvas.addEventListener('pointerdown', (e) => {
  isDraggingMinimap = true;
  jumpCameraFromMinimap(e);
});
window.addEventListener('pointermove', (e) => {
  if (isDraggingMinimap) jumpCameraFromMinimap(e);
});
window.addEventListener('pointerup', () => {
  isDraggingMinimap = false;
});

// Wheel Zoom
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (collabState.followingPeerId) {
    collabState.followingPeerId = null;
    updateCollabUI();
  }
  const factor = e.deltaY < 0 ? 1.1 : 0.9;
  zoomAt(e.clientX, e.clientY, state.camera.zoom * factor);
}, { passive: false });

function zoomAt(sx, sy, newZoom) {
  newZoom = Math.max(0.15, Math.min(5, newZoom));
  const worldBefore = screenToWorld(sx, sy);
  state.camera.zoom = newZoom;
  state.camera.x = sx - worldBefore.x * newZoom;
  state.camera.y = sy - worldBefore.y * newZoom;
  render();
}

function resetView() {
  state.camera = { x: 0, y: 0, zoom: 1 };
  render();
}

function fitToContent() {
  const b = Core.computeBoardContentBounds(getActiveBoard());
  if (!b) {
    resetView();
    return;
  }
  const pad = 90;
  const availW = Math.max(200, window.innerWidth - pad * 2);
  const availH = Math.max(200, window.innerHeight - pad * 2);
  const zoom = Math.max(0.2, Math.min(2, Math.min(availW / b.w, availH / b.h)));
  state.camera.zoom = zoom;
  state.camera.x = window.innerWidth / 2 - (b.x + b.w / 2) * zoom;
  state.camera.y = window.innerHeight / 2 - (b.y + b.h / 2) * zoom;
  render();
}

// Selection Operations
function groupSelected() {
  if (isCollabViewer()) return;
  if (state.selectedIds.size < 2) return;
  const gid = Core.groupSelectedItems(getItems(), state.selectedIds);
  if (gid) {
    pushHistory();
    render();
  }
}

function ungroupSelected() {
  if (isCollabViewer()) return;
  if (state.selectedIds.size === 0) return;
  if (Core.ungroupSelectedItems(getItems(), state.selectedIds)) {
    pushHistory();
    render();
  }
}

function duplicateSelected() {
  if (isCollabViewer()) return;
  if (state.selectedIds.size === 0) return;
  const items = getItems();
  const selected = items.filter(i => state.selectedIds.has(i.id));
  const clones = Core.cloneItemsWithNewIds(selected, 28, 28, items);
  items.push(...clones);
  state.selectedIds.clear();
  for (const c of clones) state.selectedIds.add(c.id);
  pushHistory();
  render();
}

function deleteSelected() {
  if (isCollabViewer()) {
    showCollabToast('Режим просмотра: удаление отключено');
    return;
  }
  if (state.selectedIds.size === 0) return;
  const board = getActiveBoard();
  const items = board.items;
  const deletable = new Set([...state.selectedIds].filter(id => {
    const it = items.find(i => i.id === id);
    return it && Core.isItemEditable(it, board);
  }));
  if (deletable.size === 0) return;
  Core.detachConnectorLinksForRemoved(items, deletable);
  board.items = items.filter(i => !deletable.has(i.id));
  for (const id of deletable) {
    state.selectedIds.delete(id);
    eraseCache.delete(id);
  }
  refreshSearchIfOpen();
  pushHistory();
  render();
}

function reorderSelected(direction) {
  if (isCollabViewer()) return;
  if (state.selectedIds.size === 0 || !hasEditableSelection()) return;
  const board = getActiveBoard();
  const editableIds = new Set(getItems().filter(i => state.selectedIds.has(i.id) && Core.isItemEditable(i, board)).map(i => i.id));
  if (editableIds.size === 0) return;
  setItems(Core.reorderItems(getItems(), editableIds, direction));
  pushHistory();
  render();
}

// Layers Panel
function renderLayersPanel() {
  const board = getActiveBoard();
  if (!board) return;
  layersListEl.innerHTML = '';

  const activeLayer = getActiveLayer(board);
  const pct = Math.round((activeLayer.opacity ?? 1) * 100);
  layerOpacitySlider.value = pct;
  layerOpacityValue.textContent = `${pct}%`;

  for (let idx = board.layers.length - 1; idx >= 0; idx--) {
    const layer = board.layers[idx];
    const row = document.createElement('div');
    row.className = 'layer-item' + (layer.id === board.activeLayerId ? ' active' : '');
    row.dataset.layerId = layer.id;

    const eyeBtn = document.createElement('button');
    eyeBtn.className = 'layer-mini-btn' + (layer.visible ? '' : ' off');
    eyeBtn.title = layer.visible ? 'Скрыть слой' : 'Показать слой';
    eyeBtn.innerHTML = layer.visible
      ? '<svg viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M1 1l22 22"/></svg>';
    eyeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      layer.visible = !layer.visible;
      if (!layer.visible) {
        for (const it of board.items) {
          if (it.layerId === layer.id) state.selectedIds.delete(it.id);
        }
      }
      pushHistory();
      render();
    });

    const lockBtn = document.createElement('button');
    lockBtn.className = 'layer-mini-btn' + (layer.locked ? ' locked' : '');
    lockBtn.title = layer.locked ? 'Разблокировать слой' : 'Заблокировать слой';
    lockBtn.innerHTML = layer.locked
      ? '<svg viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>'
      : '<svg viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>';
    lockBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      layer.locked = !layer.locked;
      if (layer.locked) {
        for (const it of board.items) {
          if (it.layerId === layer.id) state.selectedIds.delete(it.id);
        }
      }
      pushHistory();
      render();
    });

    const badge = document.createElement('span');
    badge.className = 'layer-kind-badge';
    badge.textContent = 'Вектор';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'layer-name';
    nameSpan.textContent = layer.name;
    nameSpan.title = 'Двойной клик — переименовать';
    nameSpan.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const input = document.createElement('input');
      input.type = 'text';
      input.value = layer.name;
      input.style.cssText = 'flex:1;min-width:0;font-size:12px;padding:1px 4px;border:1px solid var(--accent);border-radius:4px;background:var(--bg-ui);color:var(--text-main);outline:none;user-select:text;';
      row.replaceChild(input, nameSpan);
      input.focus();
      input.select();
      let committed = false;
      const commit = () => {
        if (committed) return;
        committed = true;
        layer.name = input.value.trim() || layer.name;
        pushHistory();
        renderLayersPanel();
      };
      input.addEventListener('blur', commit);
      input.addEventListener('keydown', (ke) => {
        if (ke.key === 'Enter') input.blur();
        if (ke.key === 'Escape') {
          input.value = layer.name;
          input.blur();
        }
      });
    });

    const countSpan = document.createElement('span');
    countSpan.className = 'layer-count';
    countSpan.textContent = String(board.items.filter(it => it.layerId === layer.id).length);

    const upBtn = document.createElement('button');
    upBtn.className = 'layer-mini-btn';
    upBtn.title = 'Выше';
    upBtn.textContent = '↑';
    upBtn.disabled = idx === board.layers.length - 1;
    upBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (idx < board.layers.length - 1) {
        [board.layers[idx], board.layers[idx + 1]] = [board.layers[idx + 1], board.layers[idx]];
        pushHistory();
        render();
      }
    });

    const downBtn = document.createElement('button');
    downBtn.className = 'layer-mini-btn';
    downBtn.title = 'Ниже';
    downBtn.textContent = '↓';
    downBtn.disabled = idx === 0;
    downBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (idx > 0) {
        [board.layers[idx], board.layers[idx - 1]] = [board.layers[idx - 1], board.layers[idx]];
        pushHistory();
        render();
      }
    });

    row.append(eyeBtn, lockBtn, badge, nameSpan, countSpan, upBtn, downBtn);

    if (board.layers.length > 1) {
      const delBtn = document.createElement('button');
      delBtn.className = 'layer-mini-btn';
      delBtn.title = 'Удалить слой';
      delBtn.innerHTML = '&times;';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const removed = new Set(board.items.filter(it => it.layerId === layer.id).map(it => it.id));
        Core.detachConnectorLinksForRemoved(board.items, removed);
        board.items = board.items.filter(it => it.layerId !== layer.id);
        for (const rid of removed) {
          state.selectedIds.delete(rid);
          eraseCache.delete(rid);
        }
        board.layers = board.layers.filter(l => l.id !== layer.id);
        if (board.activeLayerId === layer.id) {
          board.activeLayerId = board.layers[board.layers.length - 1].id;
        }
        pushHistory();
        render();
      });
      row.appendChild(delBtn);
    }

    row.addEventListener('click', () => {
      if (board.activeLayerId === layer.id) return;
      board.activeLayerId = layer.id;
      layersListEl.querySelectorAll('.layer-item').forEach(el => {
        el.classList.toggle('active', el.dataset.layerId === layer.id);
      });
      const pctNow = Math.round((layer.opacity ?? 1) * 100);
      layerOpacitySlider.value = pctNow;
      layerOpacityValue.textContent = `${pctNow}%`;
      scheduleAutosave();
    });

    layersListEl.appendChild(row);
  }
}

btnLayers.addEventListener('click', () => {
  state.showLayers = !state.showLayers;
  layersPanel.classList.toggle('hidden', !state.showLayers);
  updateUIState();
  scheduleAutosave();
});

document.getElementById('btn-close-layers').addEventListener('click', () => {
  state.showLayers = false;
  layersPanel.classList.add('hidden');
  updateUIState();
  scheduleAutosave();
});

document.getElementById('btn-add-layer').addEventListener('click', () => {
  if (!isCollabOwner()) {
    showCollabToast('Управлять слоями может только владелец комнаты');
    return;
  }
  const board = getActiveBoard();
  const newLayer = {
    id: Core.uid(),
    name: `Слой ${board.layers.length + 1}`,
    kind: 'vector',
    visible: true,
    locked: false,
    opacity: 1
  };
  board.layers.push(newLayer);
  board.activeLayerId = newLayer.id;
  pushHistory();
  render();
});

layerOpacitySlider.addEventListener('input', () => {
  const board = getActiveBoard();
  const activeLayer = getActiveLayer(board);
  if (!activeLayer) return;
  const val = Number(layerOpacitySlider.value);
  activeLayer.opacity = val / 100;
  layerOpacityValue.textContent = `${val}%`;
  scheduleRender();
});

layerOpacitySlider.addEventListener('change', () => {
  pushHistory();
});

// Tool & Style Controls
function setTool(tool) {
  state.tool = tool;
  hoverTargetId = null;
  document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tool === tool);
  });
  syncSizeControls();
  syncTextFormatBar();
  updateCursor();
  render();
}

function updateCursor() {
  if (spacePressed || state.tool === 'hand') {
    canvas.style.cursor = 'grab';
  } else if (['pen', 'highlighter', 'laser', 'shape', 'frame', 'connector', 'eraser'].includes(state.tool)) {
    canvas.style.cursor = 'crosshair';
  } else if (state.tool === 'text') {
    canvas.style.cursor = 'text';
  } else {
    canvas.style.cursor = 'default';
  }
}

function setColor(color) {
  setDefaultSwatchColor(color);
  if (state.selectedIds.size > 0) {
    const board = getActiveBoard();
    let changed = false;
    for (const item of getItems()) {
      if (state.selectedIds.has(item.id) && Core.isItemEditable(item, board)) {
        if (item.type === 'note' && item.bgColor !== color) {
          item.bgColor = color;
          changed = true;
        } else if ('color' in item && item.color !== color) {
          item.color = color;
          changed = true;
        }
      }
    }
    if (changed) {
      pushHistory();
      render();
    }
    if (editingItemId) {
      const edItem = getItems().find(i => i.id === editingItemId);
      if (edItem && (edItem.type === 'note' || edItem.type === 'text')) {
        syncInlineEditorLayout(edItem);
      }
    }
    syncFillButtonVisual();
    syncTextFormatBar();
  }
}

function applyExplicitFontSize(nextFont, pushToHistory = true) {
  const clamped = Math.max(6, Math.min(600, Math.round(Number(nextFont) || 20)));
  state.fontSize = clamped;
  const board = getActiveBoard();
  const targets = getSelectedEditableTextItems();
  if (targets.length === 0 && !editingItemId) {
    state.autoFontEnabled = false;
  }
  if (state.selectedIds.size > 0) {
    let changed = false;
    for (const item of getItems()) {
      if (state.selectedIds.has(item.id) && Core.isItemEditable(item, board) && (item.type === 'text' || item.type === 'note')) {
        item.fontSize = clamped;
        item.autoFontSize = false;
        eraseCache.delete(item.id);
        changed = true;
      }
    }
    if (changed && pushToHistory) pushHistory();
  }
  if (editingItemId) {
    const edItem = getItems().find(i => i.id === editingItemId);
    if (edItem && (edItem.type === 'text' || edItem.type === 'note')) {
      edItem.fontSize = clamped;
      edItem.autoFontSize = false;
      syncInlineEditorLayout(edItem);
    }
  }
  updateUIState();
  render();
}

function applySizeValue(val, pushToHistory) {
  const num = Number(val);
  if (state.tool === 'eraser') {
    state.eraserSize = num;
  } else {
    state.strokeWidth = num;
    if (state.selectedIds.size > 0) {
      const board = getActiveBoard();
      let changed = false;
      for (const item of getItems()) {
        if (state.selectedIds.has(item.id) && Core.isItemEditable(item, board) && item.type !== 'text' && item.type !== 'note' && 'width' in item && item.width !== num) {
          item.width = num;
          changed = true;
        }
      }
      if (changed && pushToHistory) pushHistory();
    }
  }
  syncSizeControls();
  scheduleRender();
}

sizeSlider.addEventListener('input', () => applySizeValue(sizeSlider.value, false));
sizeSlider.addEventListener('change', () => applySizeValue(sizeSlider.value, true));

document.querySelectorAll('.width-btn').forEach(btn => {
  btn.addEventListener('click', () => applySizeValue(btn.dataset.width, true));
});

document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
  btn.addEventListener('click', () => {
    const t = btn.dataset.tool;
    if (t === 'image') {
      insertImageFromDialog();
      return;
    }
    if (t === 'shape') {
      shapePopover.classList.toggle('hidden');
    } else {
      shapePopover.classList.add('hidden');
    }
    setTool(t);
  });
});

document.querySelectorAll('.shape-option').forEach(opt => {
  opt.addEventListener('click', (e) => {
    e.stopPropagation();
    state.shapeType = opt.dataset.shape;
    document.querySelectorAll('.shape-option').forEach(o => o.classList.remove('active'));
    opt.classList.add('active');
    shapePopover.classList.add('hidden');
    setTool('shape');
  });
});

document.getElementById('style-bar').addEventListener('mousedown', (e) => {
  if (editingItemId && !e.target.matches('input')) {
    e.preventDefault();
  }
});

document.querySelectorAll('.swatch').forEach(s => {
  s.addEventListener('click', () => setColor(s.dataset.color));
});

document.getElementById('custom-color').addEventListener('input', (e) => {
  setColor(e.target.value);
});

btnFillToggle.addEventListener('click', () => {
  state.fillEnabled = !state.fillEnabled;
  if (state.selectedIds.size > 0) {
    const board = getActiveBoard();
    let changed = false;
    for (const item of getItems()) {
      if (state.selectedIds.has(item.id) && Core.isItemEditable(item, board) && item.type === 'shape') {
        item.fill = state.fillEnabled;
        changed = true;
      }
    }
    if (changed) pushHistory();
  }
  updateUIState();
  render();
});

btnDashToggle.addEventListener('click', () => {
  state.dashedEnabled = !state.dashedEnabled;
  if (state.selectedIds.size > 0) {
    const board = getActiveBoard();
    let changed = false;
    for (const item of getItems()) {
      if (state.selectedIds.has(item.id) && Core.isItemEditable(item, board) && (item.type === 'shape' || item.type === 'connector')) {
        item.dashed = state.dashedEnabled;
        changed = true;
      }
    }
    if (changed) pushHistory();
  }
  updateUIState();
  render();
});

function toggleBold() {
  const targets = getSelectedEditableTextItems();
  const curBold = targets.length > 0 ? targets.every(i => i.fontWeight === 'bold') : state.boldEnabled;
  const nextBold = !curBold;
  state.boldEnabled = nextBold;
  if (targets.length > 0) {
    for (const item of targets) {
      item.fontWeight = nextBold ? 'bold' : 'normal';
      eraseCache.delete(item.id);
    }
    pushHistory();
  }
  if (editingItemId) {
    const edItem = getItems().find(i => i.id === editingItemId);
    if (edItem && (edItem.type === 'text' || edItem.type === 'note')) {
      syncInlineEditorLayout(edItem);
    }
  }
  updateUIState();
  render();
}

function toggleItalic() {
  const targets = getSelectedEditableTextItems();
  const curItalic = targets.length > 0 ? targets.every(i => i.fontStyle === 'italic') : state.italicEnabled;
  const nextItalic = !curItalic;
  state.italicEnabled = nextItalic;
  if (targets.length > 0) {
    for (const item of targets) {
      item.fontStyle = nextItalic ? 'italic' : 'normal';
      eraseCache.delete(item.id);
    }
    pushHistory();
  }
  if (editingItemId) {
    const edItem = getItems().find(i => i.id === editingItemId);
    if (edItem && (edItem.type === 'text' || edItem.type === 'note')) {
      syncInlineEditorLayout(edItem);
    }
  }
  updateUIState();
  render();
}

function setTextAlignMode(align) {
  state.textAlign = align;
  if (state.selectedIds.size > 0) {
    const board = getActiveBoard();
    let changed = false;
    for (const item of getItems()) {
      if (state.selectedIds.has(item.id) && Core.isItemEditable(item, board) && (item.type === 'text' || item.type === 'note') && item.textAlign !== align) {
        item.textAlign = align;
        eraseCache.delete(item.id);
        changed = true;
      }
    }
    if (changed) pushHistory();
  }
  if (editingItemId) {
    const edItem = getItems().find(i => i.id === editingItemId);
    if (edItem && (edItem.type === 'text' || edItem.type === 'note')) {
      syncInlineEditorLayout(edItem);
    }
  }
  updateUIState();
  render();
}

function setTextColorValue(val) {
  const explicit = val === 'auto' ? null : val;
  state.textColor = explicit;
  if (state.selectedIds.size > 0) {
    const board = getActiveBoard();
    let changed = false;
    for (const item of getItems()) {
      if (state.selectedIds.has(item.id) && Core.isItemEditable(item, board)) {
        if (item.type === 'note' && item.textColor !== explicit) {
          item.textColor = explicit;
          eraseCache.delete(item.id);
          changed = true;
        } else if (item.type === 'text') {
          const targetCol = explicit || (state.theme === 'dark' ? '#ffffff' : '#1e293b');
          if (item.color !== targetCol) {
            item.color = targetCol;
            eraseCache.delete(item.id);
            changed = true;
          }
        }
      }
    }
    if (changed) pushHistory();
  }
  if (editingItemId) {
    const edItem = getItems().find(i => i.id === editingItemId);
    if (edItem && (edItem.type === 'text' || edItem.type === 'note')) {
      syncInlineEditorLayout(edItem);
    }
  }
  updateUIState();
  render();
}

textFormatBar.addEventListener('mousedown', (e) => {
  if (editingItemId && !e.target.matches('input, select')) {
    e.preventDefault();
  }
});

fontFamilySelect.addEventListener('change', () => {
  const family = fontFamilySelect.value;
  state.fontFamily = family;
  if (state.selectedIds.size > 0) {
    const board = getActiveBoard();
    let changed = false;
    for (const item of getItems()) {
      if (state.selectedIds.has(item.id) && Core.isItemEditable(item, board) && (item.type === 'text' || item.type === 'note') && item.fontFamily !== family) {
        item.fontFamily = family;
        eraseCache.delete(item.id);
        changed = true;
      }
    }
    if (changed) pushHistory();
  }
  if (editingItemId) {
    const edItem = getItems().find(i => i.id === editingItemId);
    if (edItem && (edItem.type === 'text' || edItem.type === 'note')) {
      syncInlineEditorLayout(edItem);
      inlineEditor.focus();
    }
  }
  updateUIState();
  render();
});

btnFontDec.addEventListener('click', () => {
  const cur = Number(fontSizeInput.value) || state.fontSize;
  const step = Math.max(1, Math.round(2 / Math.max(0.15, state.camera.zoom || 1)));
  applyExplicitFontSize(cur - step, true);
});

btnFontInc.addEventListener('click', () => {
  const cur = Number(fontSizeInput.value) || state.fontSize;
  const step = Math.max(1, Math.round(2 / Math.max(0.15, state.camera.zoom || 1)));
  applyExplicitFontSize(cur + step, true);
});

fontSizeInput.addEventListener('change', () => {
  applyExplicitFontSize(fontSizeInput.value, true);
  if (editingItemId) inlineEditor.focus();
});

btnFontAuto.addEventListener('click', () => {
  const selected = getSelectedEditableTextItems();
  const curAuto = selected.length > 0
    ? (selected[0].autoFontSize !== undefined ? Boolean(selected[0].autoFontSize) : true)
    : state.autoFontEnabled;
  const nextAuto = !curAuto;
  state.autoFontEnabled = nextAuto;
  if (selected.length > 0) {
    for (const item of selected) {
      item.autoFontSize = nextAuto;
      eraseCache.delete(item.id);
    }
    pushHistory();
  }
  if (editingItemId) {
    const edItem = getItems().find(i => i.id === editingItemId);
    if (edItem && (edItem.type === 'text' || edItem.type === 'note')) syncInlineEditorLayout(edItem);
  }
  updateUIState();
  render();
});

btnFmtBold.addEventListener('click', toggleBold);
btnItalicToggle.addEventListener('click', toggleItalic);

document.querySelectorAll('#text-format-bar .align-btn').forEach(btn => {
  btn.addEventListener('click', () => setTextAlignMode(btn.dataset.align));
});

btnTextColor.addEventListener('click', (e) => {
  e.stopPropagation();
  textColorPopover.classList.toggle('hidden');
});

document.querySelectorAll('#text-color-popover .text-swatch-dot').forEach(btn => {
  btn.addEventListener('click', () => {
    setTextColorValue(btn.dataset.color);
    textColorPopover.classList.add('hidden');
  });
});

textColorInput.addEventListener('input', (e) => {
  setTextColorValue(e.target.value);
});

function toggleItemReaction(item, emoji) {
  if (!item || !emoji) return;
  if (CollabCore.toggleReactionOnItem(item, emoji, collabManager.myPeerId)) {
    if (isCollabActive()) {
      collabManager.broadcast({
        type: 'board_patch',
        patch: { kind: 'reaction', itemId: item.id, emoji }
      });
      collabState.lastCommittedItems = JSON.parse(JSON.stringify(getItems()));
      scheduleAutosave();
    } else {
      pushHistory();
    }
    render();
  }
}

document.getElementById('btn-react-thumb').addEventListener('click', () => {
  const firstId = [...state.selectedIds][0];
  const item = getItems().find(i => i.id === firstId);
  if (item) toggleItemReaction(item, '👍');
});
document.getElementById('btn-react-heart').addEventListener('click', () => {
  const firstId = [...state.selectedIds][0];
  const item = getItems().find(i => i.id === firstId);
  if (item) toggleItemReaction(item, '❤️');
});
document.getElementById('btn-react-fire').addEventListener('click', () => {
  const firstId = [...state.selectedIds][0];
  const item = getItems().find(i => i.id === firstId);
  if (item) toggleItemReaction(item, '🔥');
});

btnBoldToggle.addEventListener('click', toggleBold);
btnGroup.addEventListener('click', groupSelected);
btnUngroup.addEventListener('click', ungroupSelected);
document.getElementById('btn-duplicate').addEventListener('click', duplicateSelected);
document.getElementById('btn-layer-up').addEventListener('click', () => reorderSelected('front'));
document.getElementById('btn-layer-down').addEventListener('click', () => reorderSelected('back'));
if (btnLockToggle) btnLockToggle.addEventListener('click', toggleLockSelected);
document.getElementById('btn-delete-sel').addEventListener('click', deleteSelected);

btnUndo.addEventListener('click', undo);
btnRedo.addEventListener('click', redo);

document.getElementById('btn-theme').addEventListener('click', () => {
  applyTheme(state.theme === 'light' ? 'dark' : 'light');
});

document.getElementById('btn-grid').addEventListener('click', () => {
  const modes = ['grid', 'dots', 'none'];
  state.gridMode = modes[(modes.indexOf(state.gridMode) + 1) % modes.length];
  scheduleAutosave();
  render();
});

btnSnap.addEventListener('click', () => {
  state.snapToGrid = !state.snapToGrid;
  updateUIState();
  scheduleAutosave();
});

btnMinimap.addEventListener('click', () => {
  state.showMinimap = !state.showMinimap;
  minimapPanel.classList.toggle('hidden', !state.showMinimap);
  updateUIState();
  scheduleAutosave();
  render();
});

document.getElementById('btn-clear').addEventListener('click', () => {
  if (isCollabViewer()) {
    showCollabToast('Режим просмотра: очистка отключена');
    return;
  }
  const board = getActiveBoard();
  if (!board) return;
  const removableItems = board.items.filter(it => !it.locked);
  if (removableItems.length === 0) return;
  if (confirm('Очистить всю текущую доску?')) {
    const removedIds = new Set(removableItems.map(i => i.id));
    Core.detachConnectorLinksForRemoved(board.items, removedIds);
    board.items = board.items.filter(it => it.locked === true);
    for (const id of removedIds) {
      state.selectedIds.delete(id);
      eraseCache.delete(id);
    }
    refreshSearchIfOpen();
    pushHistory();
    if (isCollabActive()) {
      if (isCollabOwner()) {
        broadcastBoardFullSync();
      } else {
        collabManager.broadcast({
          type: 'board_patch',
          patch: { kind: 'clear_board' }
        });
      }
    }
    updateUIState();
    render();
  }
});

document.getElementById('btn-zoom-in').addEventListener('click', () => {
  zoomAt(window.innerWidth / 2, window.innerHeight / 2, state.camera.zoom * 1.2);
});
document.getElementById('btn-zoom-out').addEventListener('click', () => {
  zoomAt(window.innerWidth / 2, window.innerHeight / 2, state.camera.zoom / 1.2);
});
zoomLabel.addEventListener('click', resetView);
document.getElementById('btn-fit').addEventListener('click', fitToContent);

// Search
function openSearch() {
  searchBar.classList.remove('hidden');
  searchInput.focus();
  searchInput.select();
}

function closeSearch() {
  searchBar.classList.add('hidden');
  searchMatches = [];
  searchIdx = -1;
  searchCountEl.textContent = '0/0';
  render();
}

function refreshSearchIfOpen() {
  if (searchBar.classList.contains('hidden')) {
    searchMatches = [];
    searchIdx = -1;
    return;
  }
  searchMatches = Core.searchItems(getVisibleItems(), searchInput.value);
  if (searchMatches.length === 0) searchIdx = -1;
  else if (searchIdx >= searchMatches.length || searchIdx < 0) searchIdx = 0;
  updateSearchUI();
}

function runSearch() {
  searchMatches = Core.searchItems(getVisibleItems(), searchInput.value);
  searchIdx = searchMatches.length > 0 ? 0 : -1;
  updateSearchUI();
  jumpToCurrentMatch();
}

function updateSearchUI() {
  searchCountEl.textContent = searchMatches.length > 0 ? `${searchIdx + 1}/${searchMatches.length}` : '0/0';
}

function jumpToCurrentMatch() {
  if (searchIdx < 0 || !searchMatches[searchIdx]) {
    render();
    return;
  }
  const c = Core.getItemCenter(searchMatches[searchIdx], getItems());
  state.camera.x = window.innerWidth / 2 - c.x * state.camera.zoom;
  state.camera.y = window.innerHeight / 2 - c.y * state.camera.zoom;
  render();
}

document.getElementById('btn-search').addEventListener('click', openSearch);
document.getElementById('btn-search-close').addEventListener('click', closeSearch);
searchInput.addEventListener('input', runSearch);
document.getElementById('btn-search-next').addEventListener('click', () => {
  if (!searchMatches.length) return;
  searchIdx = (searchIdx + 1) % searchMatches.length;
  updateSearchUI();
  jumpToCurrentMatch();
});
document.getElementById('btn-search-prev').addEventListener('click', () => {
  if (!searchMatches.length) return;
  searchIdx = (searchIdx - 1 + searchMatches.length) % searchMatches.length;
  updateSearchUI();
  jumpToCurrentMatch();
});

// Export PNG
document.getElementById('btn-export').addEventListener('click', async () => {
  const board = getActiveBoard();
  const content = Core.computeBoardContentBounds(board);
  let minX = 0, minY = 0, maxX = window.innerWidth, maxY = window.innerHeight;
  if (content) {
    minX = content.x - 40;
    minY = content.y - 40;
    maxX = content.x + content.w + 40;
    maxY = content.y + content.h + 40;
  }

  const expCanvas = document.createElement('canvas');
  expCanvas.width = Math.max(400, Math.ceil(maxX - minX));
  expCanvas.height = Math.max(300, Math.ceil(maxY - minY));
  const eCtx = expCanvas.getContext('2d');
  eCtx.fillStyle = state.theme === 'dark' ? '#0b0f17' : '#f8fafc';
  eCtx.fillRect(0, 0, expCanvas.width, expCanvas.height);
  eCtx.translate(-minX, -minY);
  if (board) renderBoardContentToCtx(eCtx, board, null);

  const dataUrl = expCanvas.toDataURL('image/png');
  await window.sboardAPI.exportPng({ boardName: board?.name, dataUrl });
});

// Insert Image
async function insertImageFromDialog() {
  const res = await window.sboardAPI.openImageFile();
  if (!res.canceled && res.dataUrl) addImageToCenter(res.dataUrl);
}

function addImageToCenter(dataUrl) {
  const board = getActiveBoard();
  const vectorLayer = Core.getTargetVectorLayer(board);
  if (!vectorLayer || vectorLayer.locked || !vectorLayer.visible) return;
  const img = new Image();
  img.onload = () => {
    const invZoom = 1 / Math.max(0.15, state.camera.zoom || 1);
    let w = img.naturalWidth * invZoom;
    let h = img.naturalHeight * invZoom;
    const maxDim = 520 * invZoom;
    if (w > maxDim || h > maxDim) {
      const ratio = Math.min(maxDim / w, maxDim / h);
      w *= ratio;
      h *= ratio;
    }
    const center = screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
    const item = {
      id: Core.uid(),
      layerId: vectorLayer.id,
      type: 'image',
      x: center.x - w / 2,
      y: center.y - h / 2,
      w,
      h,
      src: dataUrl
    };
    imageCache.set(dataUrl, img);
    board.items.push(item);
    state.selectedIds.clear();
    state.selectedIds.add(item.id);
    setTool('select');
    pushHistory();
    render();
  };
  img.src = dataUrl;
}

window.addEventListener('focus', () => {
  preferInternalPaste = false;
});

window.addEventListener('paste', (e) => {
  if (document.activeElement === inlineEditor || document.activeElement === boardTitleInput || document.activeElement === searchInput) return;
  if (preferInternalPaste && internalClipboard.length > 0) {
    e.preventDefault();
    pasteClipboardAuto();
    return;
  }
  const clipItems = e.clipboardData?.items;
  let pastedImg = false;
  if (clipItems) {
    for (const clipItem of clipItems) {
      if (clipItem.type.startsWith('image/')) {
        const file = clipItem.getAsFile();
        const reader = new FileReader();
        reader.onload = (ev) => addImageToCenter(ev.target.result);
        reader.readAsDataURL(file);
        pastedImg = true;
        break;
      }
    }
  }
  if (!pastedImg && internalClipboard.length > 0) {
    pasteClipboardAuto();
  }
});

canvas.addEventListener('dragover', (e) => e.preventDefault());
canvas.addEventListener('drop', (e) => {
  e.preventDefault();
  const file = e.dataTransfer?.files?.[0];
  if (file && file.type.startsWith('image/')) {
    const reader = new FileReader();
    reader.onload = (ev) => addImageToCenter(ev.target.result);
    reader.readAsDataURL(file);
  }
});

// Boards Drawer & File Operations
function openDrawer() {
  renderBoardsList();
  boardsDrawer.classList.remove('hidden');
  drawerBackdrop.classList.remove('hidden');
}

function closeDrawer() {
  boardsDrawer.classList.add('hidden');
  drawerBackdrop.classList.add('hidden');
}

document.getElementById('btn-menu').addEventListener('click', openDrawer);
document.getElementById('btn-close-drawer').addEventListener('click', closeDrawer);
drawerBackdrop.addEventListener('click', closeDrawer);

function renderBoardsList() {
  boardsListEl.innerHTML = '';
  for (const b of state.boards) {
    const div = document.createElement('div');
    div.className = 'board-item' + (b.id === state.activeBoardId ? ' active' : '');
    const titleSpan = document.createElement('span');
    titleSpan.textContent = b.name;
    div.appendChild(titleSpan);

    if (state.boards.length > 1) {
      const delBtn = document.createElement('button');
      delBtn.className = 'board-item-del';
      delBtn.innerHTML = '&times;';
      delBtn.title = 'Удалить доску';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.boards = state.boards.filter(x => x.id !== b.id);
        if (state.activeBoardId === b.id) switchBoard(state.boards[0].id);
        renderBoardsList();
        scheduleAutosave();
      });
      div.appendChild(delBtn);
    }

    div.addEventListener('click', () => {
      switchBoard(b.id);
      closeDrawer();
    });
    boardsListEl.appendChild(div);
  }
}

function switchBoard(id) {
  if (isCollabActive() && !isCollabOwner()) {
    showCollabToast('В гостевом режиме открыта доска владельца — сначала выйдите из комнаты');
    return;
  }
  state.activeBoardId = id;
  const b = getActiveBoard();
  boardTitleInput.value = b ? b.name : 'Доска';
  state.selectedIds.clear();
  eraseCache.clear();
  searchMatches = [];
  searchIdx = -1;
  if (!searchBar.classList.contains('hidden')) closeSearch();
  resetView();
  resetHistory();
  scheduleAutosave();
  if (isCollabActive() && isCollabOwner()) {
    broadcastBoardFullSync();
  }
  render();
}

document.getElementById('btn-new-board').addEventListener('click', () => {
  if (isCollabActive() && !isCollabOwner()) {
    showCollabToast('В гостевом режиме нельзя создавать локальные доски');
    return;
  }
  const newBoard = Core.ensureBoardLayers({ id: Core.uid(), name: `Доска ${state.boards.length + 1}`, items: [] });
  state.boards.push(newBoard);
  switchBoard(newBoard.id);
  renderBoardsList();
});

document.getElementById('btn-save-file').addEventListener('click', async () => {
  const b = getActiveBoard();
  await window.sboardAPI.saveBoardFile({ boardName: b.name, data: b });
});

document.getElementById('btn-open-file').addEventListener('click', async () => {
  if (isCollabActive() && !isCollabOwner()) {
    showCollabToast('Сначала выйдите из совместной комнаты');
    return;
  }
  const res = await window.sboardAPI.openBoardFile();
  if (!res.canceled && res.data) {
    const imported = Core.ensureBoardLayers({
      id: Core.uid(),
      name: res.data.name || 'Импортированная доска',
      layers: Array.isArray(res.data.layers) ? res.data.layers : undefined,
      activeLayerId: res.data.activeLayerId,
      items: Array.isArray(res.data.items) ? res.data.items : []
    });
    state.boards.push(imported);
    switchBoard(imported.id);
    closeDrawer();
  }
});

boardTitleInput.addEventListener('input', () => {
  if (isCollabActive() && !isCollabOwner()) {
    const b = getActiveBoard();
    if (b) boardTitleInput.value = b.name || 'Совместная доска';
    return;
  }
  const b = getActiveBoard();
  if (b) {
    b.name = boardTitleInput.value;
    scheduleAutosave();
  }
});

// Pin Comments Popover
function closePinPopover() {
  collabState.openPinId = null;
  if (pinPopover) pinPopover.classList.add('hidden');
}

function renderPinPopover() {
  if (!pinPopover || !collabState.openPinId) return;
  const board = getActiveBoard();
  const pin = board ? board.items.find(i => i.id === collabState.openPinId && i.type === 'pin') : null;
  if (!pin) {
    closePinPopover();
    return;
  }
  const sp = worldToScreen(pin.x + (pin.w || 34) + 8, pin.y);
  const pw = 260;
  const ph = 240;
  pinPopover.style.left = `${Math.max(12, Math.min(window.innerWidth - pw - 12, sp.x))}px`;
  pinPopover.style.top = `${Math.max(60, Math.min(window.innerHeight - ph - 12, sp.y))}px`;

  pinCommentsList.innerHTML = '';
  const comments = Array.isArray(pin.comments) ? pin.comments : [];
  if (comments.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'pin-empty';
    empty.textContent = 'Пока нет комментариев';
    pinCommentsList.appendChild(empty);
  } else {
    for (const c of comments) {
      const row = document.createElement('div');
      row.className = 'pin-comment-item';
      const head = document.createElement('div');
      head.className = 'pin-comment-head';
      const dot = document.createElement('span');
      dot.className = 'pin-comment-dot';
      dot.style.background = c.color || '#ec4899';
      const author = document.createElement('strong');
      author.textContent = c.author || 'Участник';
      head.append(dot, author);
      const body = document.createElement('div');
      body.className = 'pin-comment-body';
      body.textContent = c.text || '';
      row.append(head, body);
      pinCommentsList.appendChild(row);
    }
  }

  const lockedOrViewer = isCollabViewer() || !Core.isItemEditable(pin, board);
  if (btnPinDelete) btnPinDelete.disabled = lockedOrViewer;
  if (pinCommentInput) pinCommentInput.disabled = isCollabViewer();
  pinPopover.classList.remove('hidden');
}

function openPinPopover(pinId) {
  collabState.openPinId = pinId;
  renderPinPopover();
  if (pinCommentInput && !isCollabViewer()) {
    setTimeout(() => pinCommentInput.focus(), 20);
  }
}

function sendPinComment() {
  if (!collabState.openPinId || isCollabViewer()) return;
  const text = (pinCommentInput.value || '').trim();
  if (!text) return;
  const pin = getItems().find(i => i.id === collabState.openPinId && i.type === 'pin');
  if (!pin) return;
  const comment = {
    id: Core.uid(),
    author: collabProfile.name,
    color: collabProfile.color,
    text,
    ts: Date.now()
  };
  if (CollabCore.addCommentToPin(pin, comment)) {
    pinCommentInput.value = '';
    if (isCollabActive()) {
      collabManager.broadcast({
        type: 'board_patch',
        patch: { kind: 'pin_comment', itemId: pin.id, comment }
      });
      collabState.lastCommittedItems = JSON.parse(JSON.stringify(getItems()));
      scheduleAutosave();
    } else {
      pushHistory();
    }
    renderPinPopover();
    refreshSearchIfOpen();
    render();
  }
}

if (document.getElementById('btn-pin-close')) {
  document.getElementById('btn-pin-close').addEventListener('click', closePinPopover);
}
if (btnPinDelete) {
  btnPinDelete.addEventListener('click', () => {
    if (!collabState.openPinId || isCollabViewer()) return;
    const board = getActiveBoard();
    const pin = board ? board.items.find(i => i.id === collabState.openPinId) : null;
    if (!pin || !Core.isItemEditable(pin, board)) return;
    board.items = board.items.filter(i => i.id !== pin.id);
    state.selectedIds.delete(pin.id);
    closePinPopover();
    pushHistory();
    updateUIState();
    render();
  });
}
if (document.getElementById('btn-pin-send')) {
  document.getElementById('btn-pin-send').addEventListener('click', sendPinComment);
}
if (pinCommentInput) {
  pinCommentInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      sendPinComment();
    } else if (e.key === 'Escape') {
      closePinPopover();
    }
  });
}

// Collaboration Modal Events
if (btnCollab) {
  btnCollab.addEventListener('click', () => {
    if (collabNameInput) collabNameInput.value = collabProfile.name;
    syncCollabNetInputs();
    updateCollabUI();
    collabModal.classList.remove('hidden');
  });
}
if (document.getElementById('btn-close-collab')) {
  document.getElementById('btn-close-collab').addEventListener('click', () => collabModal.classList.add('hidden'));
}
if (collabModal) {
  collabModal.addEventListener('click', (e) => {
    if (e.target === collabModal) collabModal.classList.add('hidden');
  });
}
if (collabNameInput) {
  collabNameInput.addEventListener('input', () => {
    setCollabProfile(collabNameInput.value, null);
  });
}
[collabRelayUrlInput, collabTurnUrlInput, collabTurnUserInput, collabTurnPassInput].forEach(inp => {
  if (!inp) return;
  inp.addEventListener('input', () => {
    applyCollabNetFromInputs();
  });
});
if (collabColorDots) {
  collabColorDots.querySelectorAll('.collab-color-dot').forEach(btn => {
    btn.addEventListener('click', () => {
      setCollabProfile(null, btn.dataset.color);
    });
  });
}
if (btnCollabSummon) {
  btnCollabSummon.addEventListener('click', () => {
    if (!isCollabActive() || !isCollabOwner()) return;
    collabManager.broadcast({
      type: 'summon',
      camera: { ...state.camera }
    });
    showCollabToast('Все участники перемещены к вашему экрану');
  });
}
if (btnCollabResync) {
  btnCollabResync.addEventListener('click', () => {
    if (!isCollabActive()) return;
    if (isCollabOwner()) {
      broadcastBoardFullSync(null);
      showCollabToast('Доска синхронизирована со всеми участниками');
    } else if (collabManager.ownerId) {
      collabState.hadInitialFullSync = false;
      collabManager.sendTo(collabManager.ownerId, { type: 'request_full_sync' });
      showCollabToast('Запрос актуальной доски…');
    }
  });
}
if (btnCollabSaveCopy) {
  btnCollabSaveCopy.addEventListener('click', () => {
    saveCollabCopyLocally();
  });
}
if (btnCollabLeave) {
  btnCollabLeave.addEventListener('click', () => {
    leaveCollabRoom();
    showCollabToast('Вы вышли из комнаты — возвращена ваша доска');
  });
}
let collabConnectBusy = false;
function setCollabConnectBusy(busy) {
  collabConnectBusy = Boolean(busy);
  const hostBtn = document.getElementById('btn-collab-host-online');
  const joinBtn = document.getElementById('btn-collab-join-online');
  if (hostBtn) hostBtn.disabled = collabConnectBusy;
  if (joinBtn) joinBtn.disabled = collabConnectBusy;
}
if (document.getElementById('btn-collab-host-online')) {
  document.getElementById('btn-collab-host-online').addEventListener('click', async () => {
    if (collabConnectBusy) return;
    if (!ensureValidCollabName()) return;
    applyCollabNetFromInputs();
    if (isCollabActive()) leaveCollabRoom();
    collabState.hadInitialFullSync = false;
    setCollabConnectBusy(true);
    try {
      collabSessionStatus.textContent = collabNetSettings.relayUrl
        ? 'Подключение к Relay-серверу…'
        : 'Подключение к P2P-сигналингу…';
      const code = await collabManager.hostRoomOnline();
      collabState.peers.clear();
      collabState.roles.clear();
      collabState.syncedPeerIds.clear();
      updateCollabUI();
      showCollabToast(`Комната ${code} создана`);
    } catch (err) {
      collabSessionStatus.textContent = err.message || 'Ошибка создания комнаты';
      showCollabToast(err.message || 'Не удалось создать онлайн-комнату');
    } finally {
      setCollabConnectBusy(false);
    }
  });
}
if (document.getElementById('btn-copy-room-code')) {
  document.getElementById('btn-copy-room-code').addEventListener('click', async () => {
    if (!collabManager.roomCode) return;
    try {
      await navigator.clipboard.writeText(collabManager.roomCode);
      showCollabToast(`Код ${collabManager.roomCode} скопирован`);
    } catch {}
  });
}
if (btnCopyRoomLink) {
  btnCopyRoomLink.addEventListener('click', async () => {
    if (!collabManager.roomCode || !window.location.protocol.startsWith('http')) return;
    const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(collabManager.roomCode)}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      showCollabToast('Ссылка-приглашение скопирована');
    } catch {
      window.prompt('Скопируйте ссылку-приглашение:', inviteUrl);
    }
  });
}
if (document.getElementById('btn-collab-join-online')) {
  document.getElementById('btn-collab-join-online').addEventListener('click', async () => {
    if (collabConnectBusy) return;
    if (!ensureValidCollabName()) return;
    applyCollabNetFromInputs();
    if (isCollabActive()) leaveCollabRoom();
    collabState.hadInitialFullSync = false;
    const code = collabJoinCodeInput ? collabJoinCodeInput.value : '';
    setCollabConnectBusy(true);
    try {
      collabSessionStatus.textContent = `Подключение к комнате ${CollabCore.normalizeRoomCode(code)}…`;
      await collabManager.joinRoomOnline(code);
      collabState.peers.clear();
      collabState.roles.clear();
      collabState.syncedPeerIds.clear();
      updateCollabUI();
      showCollabToast(`Подключение к комнате ${CollabCore.normalizeRoomCode(code)}…`);
    } catch (err) {
      collabSessionStatus.textContent = err.message || 'Ошибка подключения';
      showCollabToast(err.message || 'Ошибка подключения к комнате');
    } finally {
      setCollabConnectBusy(false);
    }
  });
}
if (document.getElementById('btn-collab-gen-offer')) {
  document.getElementById('btn-collab-gen-offer').addEventListener('click', async () => {
    if (!ensureValidCollabName()) return;
    applyCollabNetFromInputs();
    try {
      const token = await collabManager.createManualOffer();
      if (collabDirectToken) {
        collabDirectToken.value = token;
        collabDirectToken.select();
      }
      updateCollabUI();
      showCollabToast('Offer-код создан — отправьте его другу');
    } catch (err) {
      collabSessionStatus.textContent = err.message || 'Ошибка генерации Offer';
    }
  });
}
if (document.getElementById('btn-collab-accept-offer')) {
  document.getElementById('btn-collab-accept-offer').addEventListener('click', async () => {
    if (!ensureValidCollabName()) return;
    applyCollabNetFromInputs();
    if (isCollabActive()) leaveCollabRoom();
    collabState.hadInitialFullSync = false;
    try {
      const answerToken = await collabManager.acceptManualOffer(collabDirectToken ? collabDirectToken.value : '');
      if (collabDirectToken) {
        collabDirectToken.value = answerToken;
        collabDirectToken.select();
      }
      updateCollabUI();
      showCollabToast('Answer-код создан — отправьте его владельцу комнаты');
    } catch (err) {
      collabSessionStatus.textContent = err.message || 'Неверный Offer-код';
    }
  });
}
if (document.getElementById('btn-collab-apply-answer')) {
  document.getElementById('btn-collab-apply-answer').addEventListener('click', async () => {
    if (!ensureValidCollabName()) return;
    applyCollabNetFromInputs();
    try {
      await collabManager.completeManualAnswer(collabDirectToken ? collabDirectToken.value : '');
      if (collabDirectToken) collabDirectToken.value = '';
      updateCollabUI();
      showCollabToast('Участник подключается по P2P…');
    } catch (err) {
      collabSessionStatus.textContent = err.message || 'Неверный Answer-код';
    }
  });
}

// Help Modal
document.getElementById('btn-help').addEventListener('click', () => helpModal.classList.remove('hidden'));
document.getElementById('btn-close-help').addEventListener('click', () => helpModal.classList.add('hidden'));
helpModal.addEventListener('click', (e) => {
  if (e.target === helpModal) helpModal.classList.add('hidden');
});

// Global Escape & Shortcuts
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (collabModal && !collabModal.classList.contains('hidden')) {
      collabModal.classList.add('hidden');
      return;
    }
    if (pinPopover && !pinPopover.classList.contains('hidden')) {
      closePinPopover();
      return;
    }
    if (!contextMenu.classList.contains('hidden')) {
      hideContextMenu();
      return;
    }
    if (!helpModal.classList.contains('hidden')) {
      helpModal.classList.add('hidden');
      return;
    }
    if (!boardsDrawer.classList.contains('hidden')) {
      closeDrawer();
      return;
    }
    if (!searchBar.classList.contains('hidden')) {
      closeSearch();
      return;
    }
    if (!shapePopover.classList.contains('hidden')) {
      shapePopover.classList.add('hidden');
      return;
    }
  }

  if ((helpModal && !helpModal.classList.contains('hidden')) || (boardsDrawer && !boardsDrawer.classList.contains('hidden')) || (collabModal && !collabModal.classList.contains('hidden'))) {
    return;
  }

  if (document.activeElement === inlineEditor || document.activeElement === boardTitleInput || document.activeElement === searchInput || document.activeElement === pinCommentInput) return;
  if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'SELECT' || document.activeElement.tagName === 'TEXTAREA')) return;

  if (e.code === 'Space') {
    spacePressed = true;
    updateCursor();
    return;
  }

  if (e.ctrlKey || e.metaKey) {
    if (e.code === 'KeyL' && e.shiftKey) {
      e.preventDefault();
      btnLayers.click();
    } else if (e.code === 'KeyL') {
      e.preventDefault();
      toggleLockSelected();
    } else if (e.code === 'KeyG') {
      e.preventDefault();
      if (e.shiftKey) ungroupSelected(); else groupSelected();
    } else if (e.code === 'KeyB') {
      e.preventDefault();
      toggleBold();
    } else if (e.code === 'KeyI') {
      e.preventDefault();
      toggleItalic();
    } else if (e.code === 'KeyZ') {
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
    } else if (e.code === 'KeyY') {
      e.preventDefault();
      redo();
    } else if (e.code === 'KeyS') {
      e.preventDefault();
      const b = getActiveBoard();
      window.sboardAPI.saveBoardFile({ boardName: b.name, data: b });
    } else if (e.code === 'KeyF') {
      e.preventDefault();
      openSearch();
    } else if (e.code === 'KeyC') {
      copySelectionToClipboard();
    } else if (e.code === 'KeyD') {
      e.preventDefault();
      duplicateSelected();
    } else if (e.code === 'KeyM') {
      e.preventDefault();
      btnMinimap.click();
    } else if (e.code === 'KeyA') {
      e.preventDefault();
      const board = getActiveBoard();
      state.selectedIds.clear();
      for (const it of board.items) {
        if (Core.isItemEditable(it, board)) state.selectedIds.add(it.id);
      }
      updateUIState();
      render();
    }
    return;
  }

  if (e.shiftKey && (e.code === 'Digit1' || e.key === '!')) {
    fitToContent();
    return;
  }

  switch (e.code) {
    case 'KeyV': setTool('select'); break;
    case 'KeyH': setTool('hand'); break;
    case 'KeyP': setTool('pen'); break;
    case 'KeyM': setTool('highlighter'); break;
    case 'KeyL': setTool('laser'); break;
    case 'KeyE': setTool('eraser'); break;
    case 'KeyS': setTool('shape'); break;
    case 'KeyC': setTool('connector'); break;
    case 'KeyT': setTool('text'); break;
    case 'KeyN': setTool('note'); break;
    case 'KeyF': setTool('frame'); break;
    case 'KeyQ': setTool('pin'); break;
    case 'KeyI': insertImageFromDialog(); break;
    case 'KeyG': btnSnap.click(); break;
    case 'Digit0': resetView(); break;
    case 'Equal':
    case 'NumpadAdd':
      zoomAt(window.innerWidth / 2, window.innerHeight / 2, state.camera.zoom * 1.2);
      break;
    case 'Minus':
    case 'NumpadSubtract':
      zoomAt(window.innerWidth / 2, window.innerHeight / 2, state.camera.zoom / 1.2);
      break;
    case 'BracketLeft': reorderSelected('back'); break;
    case 'BracketRight': reorderSelected('front'); break;
    case 'Enter':
      if (state.selectedIds.size === 1) {
        const board = getActiveBoard();
        const onlyId = [...state.selectedIds][0];
        const sel = board && board.items.find(i => i.id === onlyId);
        if (sel && Core.isItemEditable(sel, board) && (sel.type === 'note' || sel.type === 'text' || sel.type === 'frame')) {
          e.preventDefault();
          startInlineEdit(sel, false);
        }
      }
      break;
    case 'Delete':
    case 'Backspace':
      deleteSelected();
      break;
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    spacePressed = false;
    updateCursor();
  }
});

window.addEventListener('pointerdown', (e) => {
  if (!contextMenu.contains(e.target) && e.button !== 2) {
    hideContextMenu();
  }
  if (!textColorPopover.contains(e.target) && !btnTextColor.contains(e.target)) {
    textColorPopover.classList.add('hidden');
  }
});

// Initialization
async function init() {
  const saved = await window.sboardAPI.loadAutosave();
  if (saved && Array.isArray(saved.boards) && saved.boards.length > 0) {
    state.boards = saved.boards.map(b => Core.ensureBoardLayers(b));
    const hasMatch = state.boards.some(b => b.id === saved.activeBoardId);
    state.activeBoardId = hasMatch ? saved.activeBoardId : state.boards[0].id;
    state.gridMode = saved.gridMode || 'grid';
    state.snapToGrid = Boolean(saved.snapToGrid);
    state.showMinimap = Boolean(saved.showMinimap);
    state.showLayers = Boolean(saved.showLayers);
    minimapPanel.classList.toggle('hidden', !state.showMinimap);
    layersPanel.classList.toggle('hidden', !state.showLayers);
    applyTheme(saved.theme || 'light');
  } else {
    state.boards = [Core.ensureBoardLayers({ id: Core.uid(), name: 'Ваша первая доска', items: [] })];
    state.activeBoardId = state.boards[0].id;
    applyTheme('light');
  }

  const b = getActiveBoard();
  boardTitleInput.value = b.name;
  saveCollabNetworkSettings(collabNetSettings);
  syncCollabNetInputs();
  setCollabProfile(collabProfile.name, collabProfile.color);
  updateCollabUI();
  resetHistory();
  resizeCanvas();

  try {
    const urlParams = new URLSearchParams(window.location.search);
    const rawRoom = urlParams.get('room');
    const roomFromUrl = rawRoom ? CollabCore.normalizeRoomCode(rawRoom) : '';
    if (roomFromUrl.length >= 3 && collabJoinCodeInput && collabModal) {
      collabJoinCodeInput.value = roomFromUrl;
      collabModal.classList.remove('hidden');
      updateCollabUI();
      if (collabSessionStatus) {
        collabSessionStatus.textContent = `Введите ваше имя и нажмите «Войти по коду» для подключения к ${roomFromUrl}`;
      }
      const joinBtn = document.getElementById('btn-collab-join-online');
      if (collabProfile.name && collabProfile.name !== 'Участник' && joinBtn) {
        joinBtn.focus();
      } else if (collabNameInput) {
        collabNameInput.focus();
        collabNameInput.select();
      }
    }
  } catch {}
}

init();
