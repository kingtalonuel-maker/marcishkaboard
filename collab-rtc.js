(function (root) {
  'use strict';

  const CollabCore = root.SBoardCollabCore;
  const BASE_ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ];
  const DEFAULT_MQTT_BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/mqtt'
  ];

  const utf8Enc = new TextEncoder();
  const utf8Dec = new TextDecoder();

  function toBase64(uint8) {
    let bin = '';
    for (let i = 0; i < uint8.length; i++) bin += String.fromCharCode(uint8[i]);
    return btoa(bin);
  }

  function fromBase64(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  async function deriveRoomSecurity(roomSecret) {
    const subtle = typeof crypto !== 'undefined' && crypto.subtle ? crypto.subtle : null;
    const clean = String(roomSecret || '').toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (!subtle) {
      return { topicSuffix: clean.replace(/-/g, '').toLowerCase(), cryptoKey: null };
    }
    const tDigest = await subtle.digest('SHA-256', utf8Enc.encode('marcishka-topic-v3:' + clean));
    const tArr = Array.from(new Uint8Array(tDigest)).slice(0, 12);
    const topicSuffix = tArr.map(b => b.toString(16).padStart(2, '0')).join('');

    const kDigest = await subtle.digest('SHA-256', utf8Enc.encode('marcishka-e2ee-key-v3:' + clean));
    const cryptoKey = await subtle.importKey('raw', kDigest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
    return { topicSuffix, cryptoKey };
  }

  async function encryptEnvelope(cryptoKey, obj) {
    if (!cryptoKey) return obj;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plain = utf8Enc.encode(JSON.stringify(obj));
    const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, plain);
    return {
      __enc: 2,
      iv: toBase64(iv),
      ct: toBase64(new Uint8Array(cipherBuf))
    };
  }

  async function decryptEnvelope(cryptoKey, msg) {
    if (!msg || typeof msg !== 'object') return null;
    if (msg.__enc === 2 && cryptoKey && msg.iv && msg.ct) {
      const iv = fromBase64(msg.iv);
      const ct = fromBase64(msg.ct);
      const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, cryptoKey, ct);
      return JSON.parse(utf8Dec.decode(plainBuf));
    }
    return msg;
  }

  function mqttVarInt(len) {
    const bytes = [];
    let n = len;
    do {
      let d = n % 128;
      n = Math.floor(n / 128);
      if (n > 0) d |= 128;
      bytes.push(d);
    } while (n > 0);
    return bytes;
  }

  function mqttStr(str) {
    const b = utf8Enc.encode(str);
    return [(b.length >> 8) & 0xff, b.length & 0xff, ...b];
  }

  function mqttConcat(a, b) {
    const out = new Uint8Array(a.length + b.length);
    out.set(a, 0);
    out.set(b, a.length);
    return out;
  }

  // Lightweight MQTT-over-WSS client used strictly for compact 2-4 packet WebRTC SDP handshake
  class MqttSignalingClient {
    constructor(urls, cryptoKey, onJsonMessage, onClose) {
      this.urls = Array.isArray(urls) && urls.length ? urls : DEFAULT_MQTT_BROKERS;
      this.cryptoKey = cryptoKey || null;
      this.onJsonMessage = onJsonMessage || (() => {});
      this.onClose = onClose || (() => {});
      this.ws = null;
      this.pingTimer = null;
      this.rxBuf = new Uint8Array(0);
      this.packetId = 1;
      this.topic = '';
      this.brokerIndex = 0;
      this._closed = false;
      this._txQueue = [];
      this._txRunning = false;
      this._assembler = new CollabCore.ChunkAssembler();
      this._rxChain = Promise.resolve();
    }

    async connectAndSubscribe(topic, preferredIndex = null) {
      this.topic = topic;
      const order = [];
      if (typeof preferredIndex === 'number' && preferredIndex >= 0 && preferredIndex < this.urls.length) {
        order.push(preferredIndex);
      } else {
        for (let i = 0; i < this.urls.length; i++) order.push(i);
      }

      const errors = [];
      for (const idx of order) {
        if (this._closed) break;
        try {
          await this._trySingleBroker(this.urls[idx], topic);
          this.brokerIndex = idx;
          return idx;
        } catch (err) {
          errors.push(err?.message || String(err));
          this._closeWsOnly();
        }
      }
      if (this._closed) {
        throw new Error('Подключение отменено');
      }
      if (errors.length <= 1) {
        throw new Error(errors[0] || 'Сервер сигналинга не ответил. Попробуйте прямой Offer/Answer код.');
      }
      throw new Error(`Серверы сигналинга недоступны (${errors.join('; ')}). Если сеть режет WebSocket-порты, используйте Offer/Answer или Relay (порт 443).`);
    }

    _trySingleBroker(url, topic) {
      return new Promise((resolve, reject) => {
        const ws = new WebSocket(url, 'mqtt');
        ws.binaryType = 'arraybuffer';
        this.ws = ws;
        this.rxBuf = new Uint8Array(0);
        let stage = 'connecting';
        const timer = setTimeout(() => {
          if (stage !== 'ready') reject(new Error(`Таймаут сигналинга (${url})`));
        }, 3200);

        const fail = (err) => {
          clearTimeout(timer);
          if (stage !== 'ready') reject(err);
        };

        ws.onopen = () => {
          const cid = 'mb_' + Math.random().toString(36).slice(2, 11);
          const vh = [0, 4, 77, 81, 84, 84, 4, 2, 0, 60];
          const pl = mqttStr(cid);
          const rem = mqttVarInt(vh.length + pl.length);
          ws.send(Uint8Array.from([0x10, ...rem, ...vh, ...pl]));
          stage = 'connack';
        };

        ws.onmessage = (ev) => {
          const chunk = ev.data instanceof ArrayBuffer ? new Uint8Array(ev.data) : utf8Enc.encode(String(ev.data));
          this.rxBuf = mqttConcat(this.rxBuf, chunk);

          while (this.rxBuf.length >= 2) {
            const header0 = this.rxBuf[0];
            let mult = 1;
            let remLen = 0;
            let pos = 1;
            let completeVarInt = false;
            while (pos < this.rxBuf.length && pos <= 4) {
              const encByte = this.rxBuf[pos++];
              remLen += (encByte & 127) * mult;
              mult *= 128;
              if ((encByte & 128) === 0) {
                completeVarInt = true;
                break;
              }
            }
            if (!completeVarInt || this.rxBuf.length < pos + remLen) break;

            const pkt = this.rxBuf.subarray(pos, pos + remLen);
            this.rxBuf = this.rxBuf.subarray(pos + remLen);
            const pktType = header0 >> 4;

            if (pktType === 2 && stage === 'connack') {
              if (pkt[1] !== 0) {
                fail(new Error(`MQTT CONNACK rc=${pkt[1]}`));
                return;
              }
              stage = 'suback';
              const pid = (this.packetId++) & 0xffff;
              const body = [(pid >> 8) & 0xff, pid & 0xff, ...mqttStr(topic), 0];
              ws.send(Uint8Array.from([0x82, ...mqttVarInt(body.length), ...body]));
            } else if (pktType === 9 && stage === 'suback') {
              stage = 'ready';
              clearTimeout(timer);
              this.pingTimer = setInterval(() => {
                if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                  this.ws.send(Uint8Array.from([0xc0, 0x00]));
                }
              }, 24000);
              resolve();
            } else if (pktType === 3) {
              if (pkt.length < 2) continue;
              const tLen = (pkt[0] << 8) | pkt[1];
              let payStart = 2 + tLen;
              const qos = (header0 >> 1) & 3;
              if (qos > 0) payStart += 2;
              if (payStart <= pkt.length) {
                const rawJson = utf8Dec.decode(pkt.subarray(payStart));
                this._rxChain = this._rxChain.then(async () => {
                  try {
                    const parsed = JSON.parse(rawJson);
                    const decrypted = await decryptEnvelope(this.cryptoKey, parsed);
                    if (!decrypted || this._closed) return;
                    if (decrypted.type === '__chunk__') {
                      const full = this._assembler.push(decrypted);
                      if (!full) return;
                      this.onJsonMessage(JSON.parse(full));
                    } else {
                      this.onJsonMessage(decrypted);
                    }
                  } catch {}
                });
              }
            }
          }
        };

        ws.onerror = () => fail(new Error(`Ошибка WebSocket (${url})`));
        ws.onclose = () => {
          if (this.pingTimer) {
            clearInterval(this.pingTimer);
            this.pingTimer = null;
          }
          if (stage !== 'ready') fail(new Error('Соединение закрыто'));
          else if (!this._closed) this.onClose();
        };
      });
    }

    publish(obj) {
      if (this._closed || !this.ws || this.ws.readyState !== WebSocket.OPEN || !this.topic) return;
      const raw = JSON.stringify(obj);
      // Keep every encrypted MQTT publish strictly below 2.5KB (well under broker 4KB limit)
      if (raw.length > 1300) {
        const msgId = `s${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const parts = CollabCore.chunkString(raw, 1300);
        for (let i = 0; i < parts.length; i++) {
          this._txQueue.push({ type: '__chunk__', msgId, idx: i, total: parts.length, data: parts[i] });
        }
      } else {
        this._txQueue.push(obj);
      }
      if (!this._txRunning) this._drain();
    }

    async _drain() {
      if (this._txRunning) return;
      this._txRunning = true;
      try {
        while (!this._closed && this._txQueue.length > 0 && this.ws && this.ws.readyState === WebSocket.OPEN && this.topic) {
          const obj = this._txQueue.shift();
          const env = await encryptEnvelope(this.cryptoKey, obj);
          if (this._closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) break;
          const tBytes = mqttStr(this.topic);
          const pBytes = utf8Enc.encode(JSON.stringify(env));
          const rem = mqttVarInt(tBytes.length + pBytes.length);
          const out = new Uint8Array(1 + rem.length + tBytes.length + pBytes.length);
          let off = 0;
          out[off++] = 0x30;
          out.set(rem, off); off += rem.length;
          out.set(tBytes, off); off += tBytes.length;
          out.set(pBytes, off);
          this.ws.send(out);
          if (this._txQueue.length > 0) await new Promise(r => setTimeout(r, 40));
        }
      } finally {
        this._txRunning = false;
      }
    }

    _closeWsOnly() {
      this._txQueue = [];
      if (this.pingTimer) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (this.ws) {
        try { this.ws.close(); } catch {}
        this.ws = null;
      }
    }

    close() {
      this._closed = true;
      this._closeWsOnly();
    }
  }

  // Dedicated high-speed WebSocket Relay client (e.g. user's free Cloudflare Worker)
  class DirectRelayWsClient {
    constructor(baseUrl, roomId, cryptoKey, onJsonMessage, onClose) {
      const sep = baseUrl.includes('?') ? '&' : '?';
      this.url = `${baseUrl}${sep}room=${encodeURIComponent(roomId)}`;
      this.cryptoKey = cryptoKey || null;
      this.onJsonMessage = onJsonMessage || (() => {});
      this.onClose = onClose || (() => {});
      this.ws = null;
      this._closed = false;
      this._txChain = Promise.resolve();
      this._rxChain = Promise.resolve();
    }

    bufferedAmount() {
      return this.ws ? (this.ws.bufferedAmount || 0) : 0;
    }

    connect() {
      return new Promise((resolve, reject) => {
        let opened = false;
        const ws = new WebSocket(this.url);
        this.ws = ws;
        const timer = setTimeout(() => {
          if (!opened) {
            try { ws.close(); } catch {}
            reject(new Error('Relay-сервер не ответил вовремя'));
          }
        }, 6000);

        ws.onopen = () => {
          opened = true;
          clearTimeout(timer);
          resolve();
        };
        ws.onmessage = (ev) => {
          this._rxChain = this._rxChain.then(async () => {
            try {
              const parsed = JSON.parse(ev.data);
              const dec = await decryptEnvelope(this.cryptoKey, parsed);
              if (dec && !this._closed) this.onJsonMessage(dec);
            } catch {}
          });
        };
        ws.onerror = () => {
          if (!opened) {
            clearTimeout(timer);
            reject(new Error('Не удалось подключиться к указанному Relay URL'));
          }
        };
        ws.onclose = () => {
          if (!opened) {
            clearTimeout(timer);
            reject(new Error('Соединение с Relay закрыто'));
          } else if (!this._closed) {
            this.onClose();
          }
        };
      });
    }

    send(obj) {
      if (this._closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      this._txChain = this._txChain.then(async () => {
        if (this._closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
        const env = await encryptEnvelope(this.cryptoKey, obj);
        this.ws.send(JSON.stringify(env));
      }).catch(() => {});
    }

    close() {
      this._closed = true;
      if (this.ws) {
        try { this.ws.close(); } catch {}
        this.ws = null;
      }
    }
  }

  function encodeToken(obj) {
    const json = JSON.stringify(obj);
    const bytes = utf8Enc.encode(json);
    return 'MB1:' + toBase64(bytes);
  }

  function decodeToken(token) {
    const clean = String(token || '').trim();
    if (!clean.startsWith('MB1:')) throw new Error('Неверный формат кода приглашения');
    const bytes = fromBase64(clean.slice(4));
    return JSON.parse(utf8Dec.decode(bytes));
  }

  function waitIceGathering(pc, timeoutMs = 2400) {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', onChange);
        resolve();
      };
      const onChange = () => {
        if (pc.iceGatheringState === 'complete') finish();
      };
      const timer = setTimeout(finish, timeoutMs);
      pc.addEventListener('icegatheringstatechange', onChange);
    });
  }

  function parseRoomCodeAndBroker(input) {
    const normalized = CollabCore.normalizeRoomCode(input);
    const m = normalized.match(/^(.*?)-B(\d)$/);
    if (m) {
      return { baseCode: m[1], displayCode: normalized, brokerIndex: Number(m[2]) };
    }
    return { baseCode: normalized, displayCode: normalized, brokerIndex: null };
  }

  class CollabRTCManager {
    constructor(options = {}) {
      this.onMessage = options.onMessage || (() => {});
      this.onPeerJoin = options.onPeerJoin || (() => {});
      this.onPeerLeave = options.onPeerLeave || (() => {});
      this.onStatus = options.onStatus || (() => {});

      this.active = false;
      this.role = null; // 'owner' | 'editor' | 'viewer'
      this.roomCode = '';
      this.myPeerId = 'peer-' + Math.random().toString(36).slice(2, 10);
      this.ownerId = null;

      this.peers = new Map();
      this.pendingManualOffers = new Map();
      this.mqtt = null;
      this.relay = null;
      this.signalingUrls = options.signalingUrls || DEFAULT_MQTT_BROKERS;
      this.netSettings = { relayUrl: '', turnUrl: '', turnUser: '', turnPass: '' };
      this._opSeq = 0;
    }

    setNetworkSettings(settings = {}) {
      this.netSettings = {
        relayUrl: String(settings.relayUrl || '').trim(),
        turnUrl: String(settings.turnUrl || '').trim(),
        turnUser: String(settings.turnUser || '').trim(),
        turnPass: String(settings.turnPass || '').trim()
      };
    }

    _getRtcConfig() {
      const iceServers = [...BASE_ICE_SERVERS];
      if (this.netSettings.turnUrl) {
        const entry = { urls: this.netSettings.turnUrl };
        if (this.netSettings.turnUser) entry.username = this.netSettings.turnUser;
        if (this.netSettings.turnPass) entry.credential = this.netSettings.turnPass;
        iceServers.push(entry);
      }
      return { iceServers, iceCandidatePoolSize: 4 };
    }

    getTransportSummary() {
      if (!this.active) return 'offline';
      for (const entry of this.peers.values()) {
        if (entry.transportMode === 'webrtc-p2p' && entry.dc && entry.dc.readyState === 'open') {
          return 'webrtc-p2p';
        }
      }
      if (this.relay) return 'custom-relay';
      return this.peers.size > 0 ? 'webrtc-p2p' : 'hosting';
    }

    _sendOverDC(dc, msgObj) {
      if (!dc || dc.readyState !== 'open') return;
      const raw = JSON.stringify(msgObj);
      if (raw.length <= 12000) {
        dc.send(raw);
        return;
      }
      const msgId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const parts = CollabCore.chunkString(raw, 12000);
      for (let i = 0; i < parts.length; i++) {
        dc.send(JSON.stringify({
          type: '__chunk__',
          msgId,
          idx: i,
          total: parts.length,
          data: parts[i]
        }));
      }
    }

    _sendOverRelay(dstPeerId, msgObj, options = {}) {
      if (!this.relay) return;
      if (options.ephemeral && this.relay.bufferedAmount() > 32768) return;
      const raw = JSON.stringify(msgObj);
      if (raw.length <= 24000) {
        this.relay.send({ type: 'APP', src: this.myPeerId, dst: dstPeerId, payload: msgObj });
        return;
      }
      const msgId = `r${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const parts = CollabCore.chunkString(raw, 24000);
      for (let i = 0; i < parts.length; i++) {
        this.relay.send({
          type: 'APP',
          src: this.myPeerId,
          dst: dstPeerId,
          payload: { type: '__chunk__', msgId, idx: i, total: parts.length, data: parts[i] }
        });
      }
    }

    _dispatchToPeer(entry, msgObj, options = {}) {
      const isEphemeral = Boolean(options.ephemeral);
      if (entry.transportMode === 'webrtc-p2p' && entry.dc && entry.dc.readyState === 'open') {
        const ch = (isEphemeral && entry.ephemeralDc && entry.ephemeralDc.readyState === 'open')
          ? entry.ephemeralDc
          : entry.dc;
        if (isEphemeral && (ch.bufferedAmount || 0) > 24576) return;
        this._sendOverDC(ch, msgObj);
        return;
      }
      if (this.relay) {
        this._sendOverRelay(entry.peerId, msgObj, options);
      }
    }

    sendTo(remotePeerId, msgObj, options = {}) {
      const entry = this.peers.get(remotePeerId);
      if (entry) this._dispatchToPeer(entry, msgObj, options);
    }

    broadcast(msgObj, exceptPeerId = null, options = {}) {
      const relayTargets = [];
      for (const [id, entry] of this.peers.entries()) {
        if (exceptPeerId && id === exceptPeerId) continue;
        if (entry.transportMode === 'webrtc-p2p' && entry.dc && entry.dc.readyState === 'open') {
          this._dispatchToPeer(entry, msgObj, options);
        } else if (this.relay) {
          relayTargets.push(entry);
        }
      }
      if (relayTargets.length === 0 || !this.relay) return;
      if (relayTargets.length > 1 && relayTargets.length === this.peers.size && !exceptPeerId) {
        this._sendOverRelay('*', msgObj, options);
      } else {
        for (const entry of relayTargets) {
          this._sendOverRelay(entry.peerId, msgObj, options);
        }
      }
    }

    _ensureEntry(remoteId) {
      let entry = this.peers.get(remoteId);
      if (!entry) {
        entry = {
          peerId: remoteId,
          pc: null,
          dc: null,
          ephemeralDc: null,
          assembler: new CollabCore.ChunkAssembler(),
          transportMode: this.relay ? 'custom-relay' : 'webrtc-p2p',
          joined: false,
          meta: { peerId: remoteId }
        };
        this.peers.set(remoteId, entry);
      }
      return entry;
    }

    _markPeerJoined(entry) {
      if (!entry.joined) {
        entry.joined = true;
        this.onPeerJoin(entry.peerId, entry);
      }
      this.onStatus(this.getTransportSummary());
    }

    _handleIncomingAppPayload(senderId, payload) {
      const entry = this.peers.get(senderId);
      if (!entry || !payload) return;
      let msg = payload;
      if (msg.type === '__chunk__') {
        const full = entry.assembler.push(msg);
        if (!full) return;
        try { msg = JSON.parse(full); } catch { return; }
      }
      this.onMessage(entry.peerId, msg);
    }

    _attachChannel(remoteId, pc, dc, isEphemeral = false) {
      const entry = this._ensureEntry(remoteId);
      entry.pc = pc;
      if (isEphemeral) {
        entry.ephemeralDc = dc;
      } else {
        entry.dc = dc;
      }

      const handleOpen = () => {
        if (!isEphemeral) {
          entry.transportMode = 'webrtc-p2p';
          this._markPeerJoined(entry);
        }
      };

      dc.onopen = handleOpen;
      if (dc.readyState === 'open') handleOpen();

      dc.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data);
          this._handleIncomingAppPayload(entry.peerId, parsed);
        } catch (err) {
          console.error('Collab DC parse error:', err);
        }
      };

      const handleClose = () => {
        if (isEphemeral) return;
        if (this.peers.get(entry.peerId) !== entry) return;
        if (this.relay && entry.joined) {
          entry.dc = null;
          entry.ephemeralDc = null;
          try { pc.close(); } catch {}
          entry.pc = null;
          entry.transportMode = 'custom-relay';
          this.onStatus(this.getTransportSummary());
        } else {
          this.peers.delete(entry.peerId);
          try { pc.close(); } catch {}
          this.onPeerLeave(entry.peerId);
          this.onStatus(this.getTransportSummary());
        }
      };

      dc.onclose = handleClose;
      if (!isEphemeral) {
        pc.onconnectionstatechange = () => {
          if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) {
            handleClose();
          }
        };
      }
      return entry;
    }

    disconnectPeer(remoteId) {
      const entry = this.peers.get(remoteId);
      if (!entry) return;
      this.peers.delete(remoteId);
      try { entry.dc?.close(); } catch {}
      try { entry.ephemeralDc?.close(); } catch {}
      try { entry.pc?.close(); } catch {}
      this.onPeerLeave(remoteId);
      this.onStatus(this.getTransportSummary());
    }

    leave() {
      this._opSeq += 1;
      if (this.active && this.relay) {
        try { this.relay.send({ type: 'PEER_LEAVE', src: this.myPeerId, dst: '*' }); } catch {}
      } else if (this.active && this.mqtt) {
        try { this.mqtt.publish({ type: 'PEER_LEAVE', src: this.myPeerId, dst: '*' }); } catch {}
      }
      this.active = false;
      this.role = null;
      this.roomCode = '';
      this.ownerId = null;

      if (this.mqtt) {
        this.mqtt.close();
        this.mqtt = null;
      }
      if (this.relay) {
        this.relay.close();
        this.relay = null;
      }
      for (const [, entry] of this.peers.entries()) {
        try { entry.dc?.close(); } catch {}
        try { entry.ephemeralDc?.close(); } catch {}
        try { entry.pc?.close(); } catch {}
      }
      this.peers.clear();
      for (const [, pending] of this.pendingManualOffers.entries()) {
        try { pending.dc?.close(); } catch {}
        try { pending.ephemeralDc?.close(); } catch {}
        try { pending.pc?.close(); } catch {}
      }
      this.pendingManualOffers.clear();
      this.onStatus('offline');
    }

    async _handleControlMessage(msg, sendFn) {
      if (!msg || typeof msg !== 'object') return;
      const fromId = msg.src;
      if (!fromId || fromId === this.myPeerId) return;

      const isForMe =
        !msg.dst ||
        msg.dst === '*' ||
        msg.dst === this.myPeerId ||
        (msg.dst === 'host' && this.role === 'owner');
      if (!isForMe) return;

      if (msg.type === 'JOIN_REQ' && this.role === 'owner' && this.relay) {
        const entry = this._ensureEntry(fromId);
        entry.transportMode = entry.dc?.readyState === 'open' ? 'webrtc-p2p' : 'custom-relay';
        this.relay.send({ type: 'HOST_ACK', src: this.myPeerId, dst: fromId });
        this._markPeerJoined(entry);
        return;
      }

      if (msg.type === 'HOST_ACK' && this.role !== 'owner' && this.relay) {
        this.ownerId = fromId;
        const entry = this._ensureEntry(fromId);
        entry.transportMode = entry.dc?.readyState === 'open' ? 'webrtc-p2p' : 'custom-relay';
        this._markPeerJoined(entry);
        if (this._pendingHostAckResolve) {
          const r = this._pendingHostAckResolve;
          this._pendingHostAckResolve = null;
          r();
        }
        return;
      }

      if (msg.type === 'PEER_LEAVE') {
        this.disconnectPeer(fromId);
        return;
      }

      if (msg.type === 'APP' && msg.payload) {
        this._handleIncomingAppPayload(fromId, msg.payload);
        return;
      }

      // Single-SDP Offer -> Single-SDP Answer (2 messages total for WebRTC!)
      if (msg.type === 'OFFER' && msg.sdp && this.role === 'owner') {
        const existing = this.peers.get(fromId);
        if (existing && existing.pc) {
          try { existing.dc?.close(); } catch {}
          try { existing.ephemeralDc?.close(); } catch {}
          try { existing.pc?.close(); } catch {}
          if (!this.relay) this.peers.delete(fromId);
        }
        const pc = new RTCPeerConnection(this._getRtcConfig());
        pc.ondatachannel = (ev) => {
          const isEph = ev.channel && ev.channel.label === 'marcishka-ephemeral';
          this._attachChannel(fromId, pc, ev.channel, isEph);
        };
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await waitIceGathering(pc, 2200);
        if (!this.active) {
          try { pc.close(); } catch {}
          return;
        }
        sendFn({
          type: 'ANSWER',
          src: this.myPeerId,
          dst: fromId,
          sdp: pc.localDescription
        });
      } else if (msg.type === 'ANSWER' && msg.sdp) {
        if (this.ownerId === 'host') {
          const pending = this.peers.get('host');
          if (pending) {
            this.peers.delete('host');
            pending.peerId = fromId;
            if (pending.meta) pending.meta.peerId = fromId;
            this.peers.set(fromId, pending);
            this.ownerId = fromId;
          }
        }
        const entry = this.peers.get(fromId) || this.peers.get('host');
        if (entry && entry.pc && !entry.pc.currentRemoteDescription) {
          await entry.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        }
      }
    }

    async hostRoomOnline(roomCode) {
      this.leave();
      const opSeq = ++this._opSeq;
      this.active = true;
      this.role = 'owner';
      this.ownerId = this.myPeerId;
      const baseCode = CollabCore.normalizeRoomCode(roomCode) || CollabCore.generateRoomCode();
      const sec = await deriveRoomSecurity(baseCode);
      if (this._opSeq !== opSeq) throw new Error('Подключение отменено');

      if (this.netSettings.relayUrl) {
        this.onStatus('hosting');
        try {
          const relay = new DirectRelayWsClient(
            this.netSettings.relayUrl,
            sec.topicSuffix,
            sec.cryptoKey,
            (m) => this._handleControlMessage(m, (out) => relay.send(out)),
            () => { if (this.active) this.onStatus('disconnected'); }
          );
          this.relay = relay;
          await relay.connect();
          if (this._opSeq !== opSeq) throw new Error('Подключение отменено');
          this.roomCode = baseCode;
        } catch (err) {
          if (this._opSeq === opSeq) this.leave();
          throw err;
        }
        this.onStatus(this.getTransportSummary());
        return this.roomCode;
      }

      // Default Mode: Compact 2-message WebRTC SDP handshake over public WSS signaling (no board flood over MQTT!)
      this.onStatus('hosting');
      try {
        const topic = `marcishka-board/sig/v3/${sec.topicSuffix}`;
        const sig = new MqttSignalingClient(
          this.signalingUrls,
          sec.cryptoKey,
          (m) => this._handleControlMessage(m, (out) => sig.publish(out)),
          () => { if (this.active) this.onStatus('offline'); }
        );
        this.mqtt = sig;
        const usedIdx = await sig.connectAndSubscribe(topic, null);
        if (this._opSeq !== opSeq) throw new Error('Подключение отменено');
        this.roomCode = usedIdx > 0 ? `${baseCode}-B${usedIdx}` : baseCode;
      } catch (err) {
        if (this._opSeq === opSeq) this.leave();
        throw err;
      }
      this.onStatus('hosting');
      return this.roomCode;
    }

    async joinRoomOnline(roomCode) {
      this.leave();
      const opSeq = ++this._opSeq;
      this.active = true;
      this.role = 'editor';
      const parsed = parseRoomCodeAndBroker(roomCode);
      if (!parsed.baseCode || parsed.baseCode.replace(/-/g, '').length < 4) {
        this.leave();
        throw new Error('Введите корректный код комнаты (напр. MB-AB1234)');
      }
      this.roomCode = parsed.displayCode;
      this.ownerId = 'host';
      this.onStatus('connecting');
      const sec = await deriveRoomSecurity(parsed.baseCode);
      if (this._opSeq !== opSeq) throw new Error('Подключение отменено');

      if (this.netSettings.relayUrl) {
        try {
          const relay = new DirectRelayWsClient(
            this.netSettings.relayUrl,
            sec.topicSuffix,
            sec.cryptoKey,
            (m) => this._handleControlMessage(m, (out) => relay.send(out)),
            () => { if (this.active) this.onStatus('disconnected'); }
          );
          this.relay = relay;
          await relay.connect();
          if (this._opSeq !== opSeq) throw new Error('Подключение отменено');

          await new Promise((resolve, reject) => {
            let settled = false;
            this._pendingHostAckResolve = () => {
              if (settled) return;
              settled = true;
              clearInterval(retryTimer);
              clearTimeout(timeoutTimer);
              resolve();
            };
            const sendJoin = () => {
              if (!settled && this._opSeq === opSeq && this.relay) {
                this.relay.send({ type: 'JOIN_REQ', src: this.myPeerId, dst: 'host' });
              }
            };
            sendJoin();
            const retryTimer = setInterval(() => {
              if (this._opSeq !== opSeq) {
                settled = true;
                clearInterval(retryTimer);
                clearTimeout(timeoutTimer);
                return;
              }
              sendJoin();
            }, 800);
            const timeoutTimer = setTimeout(() => {
              if (settled) return;
              settled = true;
              clearInterval(retryTimer);
              this._pendingHostAckResolve = null;
              if (this._opSeq !== opSeq) {
                reject(new Error('Подключение отменено'));
                return;
              }
              reject(new Error('Комната с таким кодом не найдена на Relay-сервере.'));
            }, 5000);
          });
          return;
        } catch (err) {
          if (this._opSeq === opSeq) this.leave();
          throw err;
        }
      }

      // Default Mode: Gather ICE inside single OFFER -> send once over MQTT -> wait for WebRTC dc!
      try {
        const topic = `marcishka-board/sig/v3/${sec.topicSuffix}`;
        const sig = new MqttSignalingClient(
          this.signalingUrls,
          sec.cryptoKey,
          (m) => this._handleControlMessage(m, (out) => sig.publish(out))
        );
        this.mqtt = sig;
        await sig.connectAndSubscribe(topic, parsed.brokerIndex);
        if (this._opSeq !== opSeq) throw new Error('Подключение отменено');

        const pc = new RTCPeerConnection(this._getRtcConfig());
        const dc = pc.createDataChannel('marcishka-collab', { ordered: true });
        const ephDc = pc.createDataChannel('marcishka-ephemeral', { ordered: false, maxRetransmits: 0 });
        this._attachChannel('host', pc, dc, false);
        this._attachChannel('host', pc, ephDc, true);

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await waitIceGathering(pc, 2200);
        if (!this.active || this._opSeq !== opSeq) {
          try { pc.close(); } catch {}
          return;
        }

        const sendOffer = () => {
          if (this.mqtt && this.active) {
            this.mqtt.publish({
              type: 'OFFER',
              src: this.myPeerId,
              dst: 'host',
              sdp: pc.localDescription
            });
          }
        };
        sendOffer();

        // Wait for direct WebRTC DataChannel open
        await new Promise((resolve, reject) => {
          if (dc.readyState === 'open') {
            resolve();
            return;
          }
          let done = false;
          const finish = (ok, err) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            clearTimeout(retryTimer);
            dc.removeEventListener('open', onOpen);
            if (ok) resolve();
            else reject(err);
          };
          const onOpen = () => finish(true);
          dc.addEventListener('open', onOpen);
          const retryTimer = setTimeout(() => {
            if (!done && dc.readyState !== 'open' && !pc.currentRemoteDescription) sendOffer();
          }, 3000);
          const timer = setTimeout(() => {
            if (this._opSeq === opSeq) this.leave();
            finish(false, new Error('Не удалось установить прямой P2P канал (строгий NAT провайдера). Используйте прямой Offer/Answer код, свой бесплатный TURN или Cloudflare Worker Relay.'));
          }, 9500);
        });
      } catch (err) {
        if (this._opSeq === opSeq) this.leave();
        throw err;
      }
    }

    // --- Mode B: Serverless Direct Offer / Answer Invite Codes ---
    async createManualOffer() {
      if (!this.active) {
        this.active = true;
        this.role = 'owner';
        this.ownerId = this.myPeerId;
        this.roomCode = this.roomCode || CollabCore.generateRoomCode();
      }
      const tempId = 'guest-' + Math.random().toString(36).slice(2, 9);
      const pc = new RTCPeerConnection(this._getRtcConfig());
      const dc = pc.createDataChannel('marcishka-collab', { ordered: true });
      const ephDc = pc.createDataChannel('marcishka-ephemeral', { ordered: false, maxRetransmits: 0 });
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitIceGathering(pc, 2400);

      this.pendingManualOffers.set(tempId, { pc, dc, ephDc, tempId });
      this.onStatus('hosting');
      return encodeToken({
        v: 1,
        kind: 'offer',
        hostId: this.myPeerId,
        guestSlotId: tempId,
        roomCode: this.roomCode,
        sdp: pc.localDescription
      });
    }

    async acceptManualOffer(offerToken) {
      const payload = decodeToken(offerToken);
      if (payload.kind !== 'offer' || !payload.sdp) {
        throw new Error('Это не Offer-код комнаты');
      }
      this.leave();
      this.active = true;
      this.role = 'editor';
      this.roomCode = payload.roomCode || 'DIRECT';
      this.ownerId = payload.hostId;
      this.onStatus('connecting');

      const pc = new RTCPeerConnection(this._getRtcConfig());
      pc.ondatachannel = (ev) => {
        const isEph = ev.channel && ev.channel.label === 'marcishka-ephemeral';
        this._attachChannel(payload.hostId, pc, ev.channel, isEph);
      };
      await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitIceGathering(pc, 2400);

      return encodeToken({
        v: 1,
        kind: 'answer',
        guestId: this.myPeerId,
        guestSlotId: payload.guestSlotId,
        sdp: pc.localDescription
      });
    }

    async completeManualAnswer(answerToken) {
      const payload = decodeToken(answerToken);
      if (payload.kind !== 'answer' || !payload.sdp) {
        throw new Error('Это не Answer-код гостя');
      }
      const pending = this.pendingManualOffers.get(payload.guestSlotId)
        || [...this.pendingManualOffers.values()][0];
      if (!pending) {
        throw new Error('Нет активного Offer для этого ответа');
      }
      this.pendingManualOffers.delete(pending.tempId);
      const remoteId = payload.guestId || pending.tempId;
      this._attachChannel(remoteId, pending.pc, pending.dc, false);
      if (pending.ephDc) {
        this._attachChannel(remoteId, pending.pc, pending.ephDc, true);
      }
      await pending.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
      return remoteId;
    }
  }

  root.SBoardCollabRTC = {
    CollabRTCManager,
    encodeToken,
    decodeToken
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
