/**
 * pirates-sync.js — Communication bidirectionnelle index.html ↔ roue.html
 * BroadcastChannel (same-origin) + fallback WebSocket (server.js port 8765)
 */

const CHANNEL_NAME = 'pirates-sync';
const EVENT_TYPES = [
    'FILM_WATCHED', 'FILM_UNWATCHED', 'DECRET_ACTIVATED',
    'VOTE_CAST', 'SONDAGE_START', 'SONDAGE_RESULT',
    'WHEEL_SPIN', 'WHEEL_RESULT', 'LIBRARY_SYNC', 'CITATIONS_SYNC',
];

const ROOMS = {
    admin: 'stream-doga-admin',
    wheel: 'stream-doga-wheel',
};

class PiratesSync {
    constructor() {
        this._role = null;
        this._listeners = new Map();
        this._channel = null;
        this._ws = null;
        this._wsUrl = 'ws://localhost:8765';
        this._useWebSocket = false;
    }

    init(role = 'admin', wsUrl = null) {
        this._role = role;
        if (wsUrl) this._wsUrl = wsUrl;

        if (typeof BroadcastChannel !== 'undefined') {
            try {
                this._channel = new BroadcastChannel(CHANNEL_NAME);
                this._channel.onmessage = (e) => this._handleMessage(e.data);
            } catch {
                this._useWebSocket = true;
            }
        } else {
            this._useWebSocket = true;
        }

        if (this._useWebSocket || wsUrl) {
            this._connectWebSocket();
        }

        return this;
    }

    _connectWebSocket() {
        const room = this._role === 'wheel' ? ROOMS.wheel : ROOMS.admin;
        const url = `${this._wsUrl}?room=${room}`;

        try {
            this._ws = new WebSocket(url);
            this._ws.onmessage = (e) => {
                try {
                    this._handleMessage(JSON.parse(e.data));
                } catch { /* ignore */ }
            };
            this._ws.onclose = () => {
                setTimeout(() => this._connectWebSocket(), 3000);
            };
        } catch {
            /* server.js optional */
        }
    }

    _handleMessage(data) {
        if (!data || !data.type) return;
        const handlers = this._listeners.get(data.type) || [];
        handlers.forEach(fn => fn(data));
        const allHandlers = this._listeners.get('*') || [];
        allHandlers.forEach(fn => fn(data));
    }

    emit(type, payload = {}) {
        if (!EVENT_TYPES.includes(type) && type !== 'PING') {
            console.warn('[PiratesSync] Type inconnu:', type);
        }

        const message = {
            type,
            ...payload,
            room: this._role === 'wheel' ? ROOMS.wheel : ROOMS.admin,
            ts: Date.now(),
        };

        if (this._channel) {
            this._channel.postMessage(message);
        }

        if (this._ws && this._ws.readyState === WebSocket.OPEN) {
            this._ws.send(JSON.stringify(message));
        }

        return message;
    }

    on(type, callback) {
        if (!this._listeners.has(type)) this._listeners.set(type, []);
        this._listeners.get(type).push(callback);
        return () => {
            const arr = this._listeners.get(type);
            const idx = arr.indexOf(callback);
            if (idx >= 0) arr.splice(idx, 1);
        };
    }

    syncLibrary(library) {
        return this.emit('LIBRARY_SYNC', { library });
    }

    syncCitations(citations) {
        return this.emit('CITATIONS_SYNC', { citations });
    }
}

export const PiratesSyncInstance = new PiratesSync();
export default PiratesSyncInstance;
