import type {
    GameFxEvent,
    GameSnapshotPayload,
    GuestInputPayload,
    OnlineRole,
    PauseStatePayload,
    RtcSignalPayload,
} from '../../../shared/online-protocol';

const ICE_SERVERS: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
];
const MAX_STATE_BUFFER_BYTES = 32_768;
const PING_INTERVAL_MS = 2_000;

export type P2pDataMessage =
    | { type: 'game_snapshot'; snapshot: GameSnapshotPayload }
    | { type: 'game_fx'; events: GameFxEvent[] }
    | { type: 'player_input'; input: GuestInputPayload }
    | { type: 'pause_toggle'; paused: boolean }
    | { type: 'pause_rematch' }
    | { type: 'pause_state'; state: PauseStatePayload }
    | { type: 'ping'; t: number }
    | { type: 'pong'; t: number };

export interface P2pTransportCallbacks {
    sendSignal(signal: RtcSignalPayload): void;
    onReadyChange(ready: boolean): void;
    onMessage(msg: P2pDataMessage): void;
    onDrop(): void;
}

/**
 * Transporte WebRTC P2P directo con doble DataChannel:
 * - `pong-state`: UDP no ordenado (`maxRetransmits: 0`) para snapshots `60 Hz` e inputs.
 * - `pong-events`: fiable/ordenado para FX, pausa y medición de RTT.
 */
export class P2pTransport {
    private pc: RTCPeerConnection | null = null;
    private stateCh: RTCDataChannel | null = null;
    private eventsCh: RTCDataChannel | null = null;
    private readonly pendingIce: RTCIceCandidateInit[] = [];
    private readonly pendingSignals: RtcSignalPayload[] = [];
    private role: OnlineRole | null = null;
    private ready = false;
    private closed = false;
    private rttMs = 0;
    private hasRtt = false;
    private pingTimer: number | null = null;
    private remoteDescSet = false;

    constructor(private readonly cb: P2pTransportCallbacks) {}

    public isReady(): boolean {
        return this.ready && this.stateCh?.readyState === 'open' && this.eventsCh?.readyState === 'open';
    }

    public getRttMs(): number {
        return this.rttMs;
    }

    public getRole(): OnlineRole | null {
        return this.role;
    }

    public async start(role: OnlineRole): Promise<void> {
        this.close(false);
        if (typeof RTCPeerConnection === 'undefined') {
            return;
        }
        this.closed = false;
        this.role = role;
        this.remoteDescSet = false;
        this.pendingIce.length = 0;

        let pc: RTCPeerConnection;
        try {
            pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        } catch {
            return;
        }
        this.pc = pc;

        pc.onicecandidate = (ev) => {
            if (this.closed || !ev.candidate) return;
            this.cb.sendSignal({
                kind: 'ice',
                candidate: ev.candidate.candidate,
                sdpMid: ev.candidate.sdpMid,
                sdpMLineIndex: ev.candidate.sdpMLineIndex,
            });
        };

        pc.oniceconnectionstatechange = () => {
            if (this.closed) return;
            const st = pc.iceConnectionState;
            if (st === 'failed' || st === 'closed') {
                this.handleDrop();
            }
        };

        pc.onconnectionstatechange = () => {
            if (this.closed) return;
            const st = pc.connectionState;
            if (st === 'failed' || st === 'closed') {
                this.handleDrop();
            }
        };

        if (role === 'host') {
            this.attachStateChannel(pc.createDataChannel('pong-state', { ordered: false, maxRetransmits: 0 }));
            this.attachEventsChannel(pc.createDataChannel('pong-events', { ordered: true }));
            try {
                const offer = await pc.createOffer();
                if (this.closed || this.pc !== pc) return;
                await pc.setLocalDescription(offer);
                if (offer.sdp) {
                    this.cb.sendSignal({ kind: 'offer', sdp: offer.sdp });
                }
            } catch {
                this.handleDrop();
            }
        } else {
            pc.ondatachannel = (ev) => {
                if (this.closed) return;
                if (ev.channel.label === 'pong-state') this.attachStateChannel(ev.channel);
                else if (ev.channel.label === 'pong-events') this.attachEventsChannel(ev.channel);
            };
        }

        const buffered = this.pendingSignals.splice(0, this.pendingSignals.length);
        for (const sig of buffered) {
            void this.handleSignal(sig);
        }
    }

    public async handleSignal(signal: RtcSignalPayload): Promise<void> {
        const pc = this.pc;
        if (this.closed) return;
        if (!pc) {
            if (this.pendingSignals.length < 64) this.pendingSignals.push(signal);
            return;
        }
        try {
            if (signal.kind === 'offer' && this.role === 'guest') {
                await pc.setRemoteDescription({ type: 'offer', sdp: signal.sdp });
                this.remoteDescSet = true;
                await this.flushPendingIce();
                const answer = await pc.createAnswer();
                if (this.closed || this.pc !== pc) return;
                await pc.setLocalDescription(answer);
                if (answer.sdp) {
                    this.cb.sendSignal({ kind: 'answer', sdp: answer.sdp });
                }
            } else if (signal.kind === 'answer' && this.role === 'host') {
                await pc.setRemoteDescription({ type: 'answer', sdp: signal.sdp });
                this.remoteDescSet = true;
                await this.flushPendingIce();
            } else if (signal.kind === 'ice') {
                const init: RTCIceCandidateInit = {
                    candidate: signal.candidate,
                    sdpMid: signal.sdpMid ?? undefined,
                    sdpMLineIndex: signal.sdpMLineIndex ?? undefined,
                };
                if (this.remoteDescSet) {
                    await pc.addIceCandidate(init);
                } else if (this.pendingIce.length < 64) {
                    this.pendingIce.push(init);
                }
            }
        } catch {
            // Ignorar candidatos tardíos o errores no fatales durante negociación.
        }
    }

    public sendState(msg: P2pDataMessage): boolean {
        const ch = this.stateCh;
        if (!ch || ch.readyState !== 'open') return false;
        if (ch.bufferedAmount > MAX_STATE_BUFFER_BYTES) return false;
        try {
            ch.send(JSON.stringify(msg));
            return true;
        } catch {
            return false;
        }
    }

    public sendEvent(msg: P2pDataMessage): boolean {
        const ch = this.eventsCh;
        if (!ch || ch.readyState !== 'open') return false;
        try {
            ch.send(JSON.stringify(msg));
            return true;
        } catch {
            return false;
        }
    }

    public close(notify = true): void {
        const wasReady = this.ready;
        this.closed = true;
        this.ready = false;
        this.role = null;
        this.remoteDescSet = false;
        this.pendingIce.length = 0;
        this.pendingSignals.length = 0;
        this.stopPing();

        if (this.stateCh) {
            try { this.stateCh.close(); } catch { /* noop */ }
            this.stateCh = null;
        }
        if (this.eventsCh) {
            try { this.eventsCh.close(); } catch { /* noop */ }
            this.eventsCh = null;
        }
        if (this.pc) {
            try { this.pc.close(); } catch { /* noop */ }
            this.pc = null;
        }
        this.rttMs = 0;
        this.hasRtt = false;
        if (notify && wasReady) this.cb.onReadyChange(false);
    }

    private attachStateChannel(ch: RTCDataChannel): void {
        this.stateCh = ch;
        ch.onopen = () => this.checkReady();
        ch.onclose = () => this.handleDrop();
        ch.onmessage = (ev) => this.handleIncoming(ev.data);
    }

    private attachEventsChannel(ch: RTCDataChannel): void {
        this.eventsCh = ch;
        ch.onopen = () => this.checkReady();
        ch.onclose = () => this.handleDrop();
        ch.onmessage = (ev) => this.handleIncoming(ev.data);
    }

    private handleIncoming(raw: unknown): void {
        if (typeof raw !== 'string') return;
        let msg: P2pDataMessage;
        try {
            msg = JSON.parse(raw) as P2pDataMessage;
        } catch {
            return;
        }
        if (msg.type === 'ping') {
            this.sendEvent({ type: 'pong', t: msg.t });
            return;
        }
        if (msg.type === 'pong') {
            const sample = Math.max(0, Math.min(400, performance.now() - msg.t));
            this.rttMs = this.hasRtt ? (this.rttMs * 0.7 + sample * 0.3) : sample;
            this.hasRtt = true;
            return;
        }
        this.cb.onMessage(msg);
    }

    private async flushPendingIce(): Promise<void> {
        const pc = this.pc;
        if (!pc) return;
        const batch = this.pendingIce.splice(0, this.pendingIce.length);
        for (const cand of batch) {
            try {
                await pc.addIceCandidate(cand);
            } catch {
                // Ignorar candidatos inválidos o redundantes.
            }
        }
    }

    private checkReady(): void {
        if (this.closed || this.ready) return;
        if (this.stateCh?.readyState === 'open' && this.eventsCh?.readyState === 'open') {
            this.ready = true;
            this.startPing();
            this.cb.onReadyChange(true);
        }
    }

    private handleDrop(): void {
        if (this.closed) return;
        const wasReady = this.ready;
        this.close(false);
        if (wasReady) this.cb.onReadyChange(false);
        this.cb.onDrop();
    }

    private startPing(): void {
        this.stopPing();
        const send = () => {
            if (!this.isReady()) return;
            this.sendEvent({ type: 'ping', t: performance.now() });
        };
        send();
        this.pingTimer = window.setInterval(send, PING_INTERVAL_MS);
    }

    private stopPing(): void {
        if (this.pingTimer !== null) {
            window.clearInterval(this.pingTimer);
            this.pingTimer = null;
        }
    }
}
