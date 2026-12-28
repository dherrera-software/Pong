import {
    ROOM_CODE_REGEX,
    ROOM_NAME_MAX,
    ROOM_NAME_MIN,
    type OnlineMatchType,
    type RoomVisibility,
} from '../../../shared/online-protocol';
import { playSfx } from '../audio/sound';
import { hideNavigationControls } from '../ui/touch-controls';
import { onlineClient, type OnlineClientState } from './client';
import { isValidNickname, sanitizeNickname } from './settings';

export interface OnlineUiCallbacks {
    onClose: () => void;
    onEnterPaddleSelect: () => void;
}

const MATCH_TYPE_LABELS: Record<OnlineMatchType, string> = {
    classic: 'CLASSIC',
    best_of_3: 'BEST OF 3',
    tennis: 'TENNIS',
};

function getEl<T extends HTMLElement>(id: string): T | null {
    return document.getElementById(id) as T | null;
}

export class OnlineOverlayController {
    private overlay: HTMLElement | null;
    private visible = false;
    private visibility: RoomVisibility = 'public';
    private matchType: OnlineMatchType = 'classic';
    private unsubscribeState: (() => void) | null = null;
    private callbacks: OnlineUiCallbacks;
    private abortController: AbortController | null = null;

    constructor(private readonly scene: Phaser.Scene, callbacks: OnlineUiCallbacks) {
        this.callbacks = callbacks;
        this.overlay = getEl('online-overlay');
        this.bindEvents();
    }

    public show(): void {
        if (!this.overlay) return;
        this.visible = true;
        this.overlay.classList.remove('hidden');
        hideNavigationControls();

        const nickInput = getEl<HTMLInputElement>('online-nickname-input');
        const serverInput = getEl<HTMLInputElement>('online-server-input');
        const state = onlineClient.getState();
        if (nickInput) nickInput.value = state.nickname;
        if (serverInput) serverInput.value = state.serverUrl;

        this.unsubscribeState?.();
        this.unsubscribeState = onlineClient.subscribe((next) => this.render(next));

        if (!onlineClient.isConnected() && !state.connecting) {
            onlineClient.connect();
        } else {
            onlineClient.listRooms();
        }
    }

    public hide(): void {
        this.visible = false;
        this.overlay?.classList.add('hidden');
        if (document.activeElement instanceof HTMLElement && this.overlay?.contains(document.activeElement)) {
            document.activeElement.blur();
        }
        window.focus();
        this.unsubscribeState?.();
        this.unsubscribeState = null;
    }

    public isVisible(): boolean {
        return this.visible;
    }

    public destroy(): void {
        this.hide();
        this.abortController?.abort();
        this.abortController = null;
    }

    private bindEvents(): void {
        if (!this.overlay) return;
        this.abortController?.abort();
        const ac = new AbortController();
        this.abortController = ac;
        const opt = { signal: ac.signal };

        const stopKeys = (e: Event) => e.stopPropagation();
        for (const id of ['online-nickname-input', 'online-server-input', 'online-room-name-input', 'online-code-input']) {
            const input = getEl<HTMLInputElement>(id);
            input?.addEventListener('keydown', stopKeys, opt);
            input?.addEventListener('keyup', stopKeys, opt);
        }

        getEl<HTMLInputElement>('online-nickname-input')?.addEventListener('input', (e) => {
            onlineClient.setNickname((e.target as HTMLInputElement).value);
        }, opt);

        getEl<HTMLInputElement>('online-code-input')?.addEventListener('input', (e) => {
            const input = e.target as HTMLInputElement;
            input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        }, opt);

        getEl('online-btn-close')?.addEventListener('click', () => {
            playSfx(this.scene, 'button_click');
            const st = onlineClient.getState();
            if (st.pendingJoin) onlineClient.cancelJoin();
            else if (st.room) onlineClient.leaveRoom();
            this.callbacks.onClose();
        }, opt);

        getEl('online-btn-toggle-server')?.addEventListener('click', () => {
            playSfx(this.scene, 'button_hover');
            getEl('online-server-row')?.classList.toggle('hidden');
        }, opt);

        getEl('online-btn-connect')?.addEventListener('click', () => {
            playSfx(this.scene, 'button_click');
            const url = getEl<HTMLInputElement>('online-server-input')?.value ?? '';
            onlineClient.connect(url);
        }, opt);

        getEl('online-tab-create')?.addEventListener('click', () => this.switchTab('create'), opt);
        getEl('online-tab-join')?.addEventListener('click', () => {
            this.switchTab('join');
            onlineClient.listRooms();
        }, opt);

        getEl('online-vis-public')?.addEventListener('click', () => this.setVisibility('public'), opt);
        getEl('online-vis-private')?.addEventListener('click', () => this.setVisibility('private'), opt);

        getEl('online-mode-classic')?.addEventListener('click', () => this.setMatchType('classic'), opt);
        getEl('online-mode-bo3')?.addEventListener('click', () => this.setMatchType('best_of_3'), opt);
        getEl('online-mode-tennis')?.addEventListener('click', () => this.setMatchType('tennis'), opt);

        getEl('online-btn-create')?.addEventListener('click', () => {
            if (!this.ensureNickname()) return;
            const nameInput = getEl<HTMLInputElement>('online-room-name-input');
            const roomName = (nameInput?.value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
            if (roomName.length < ROOM_NAME_MIN || roomName.length > ROOM_NAME_MAX) {
                this.showLocalFeedback(`Room name must be ${ROOM_NAME_MIN}-${ROOM_NAME_MAX} characters`, true);
                return;
            }
            if (!onlineClient.isConnected()) {
                this.showLocalFeedback('Not connected to server', true);
                return;
            }
            playSfx(this.scene, 'button_click');
            onlineClient.createRoom(roomName, this.visibility, this.matchType);
        }, opt);

        getEl('online-btn-join-code')?.addEventListener('click', () => {
            if (!this.ensureNickname()) return;
            const code = (getEl<HTMLInputElement>('online-code-input')?.value ?? '').trim().toUpperCase();
            if (!ROOM_CODE_REGEX.test(code)) {
                this.showLocalFeedback('Enter a valid 6-character code', true);
                return;
            }
            if (!onlineClient.isConnected()) {
                this.showLocalFeedback('Not connected to server', true);
                return;
            }
            playSfx(this.scene, 'button_click');
            onlineClient.joinRoom(code);
        }, opt);

        getEl('online-btn-refresh')?.addEventListener('click', () => {
            playSfx(this.scene, 'button_hover');
            onlineClient.listRooms();
        }, opt);

        getEl('online-btn-copy-code')?.addEventListener('click', () => {
            const code = onlineClient.getState().room?.code;
            if (!code) return;
            playSfx(this.scene, 'button_click');
            navigator.clipboard?.writeText(code).catch(() => {});
            const btn = getEl('online-btn-copy-code');
            if (btn) {
                btn.textContent = 'COPIED';
                window.setTimeout(() => { btn.textContent = 'COPY'; }, 1200);
            }
        }, opt);

        getEl('online-btn-accept')?.addEventListener('click', () => {
            playSfx(this.scene, 'button_click');
            onlineClient.approveGuest(true);
        }, opt);

        getEl('online-btn-reject')?.addEventListener('click', () => {
            playSfx(this.scene, 'button_click');
            onlineClient.approveGuest(false);
        }, opt);

        getEl('online-btn-close-room')?.addEventListener('click', () => {
            playSfx(this.scene, 'button_click');
            onlineClient.leaveRoom();
        }, opt);

        getEl('online-btn-cancel-join')?.addEventListener('click', () => {
            playSfx(this.scene, 'button_click');
            onlineClient.cancelJoin();
        }, opt);
    }

    private ensureNickname(): boolean {
        const input = getEl<HTMLInputElement>('online-nickname-input');
        const clean = sanitizeNickname(input?.value ?? '');
        if (!isValidNickname(clean)) {
            this.showLocalFeedback('Enter a nickname (2-16 characters)', true);
            input?.focus();
            return false;
        }
        onlineClient.setNickname(clean);
        return true;
    }

    private switchTab(tab: 'create' | 'join'): void {
        playSfx(this.scene, 'button_hover');
        const isCreate = tab === 'create';
        getEl('online-tab-create')?.classList.toggle('is-active', isCreate);
        getEl('online-tab-create')?.setAttribute('aria-selected', String(isCreate));
        getEl('online-tab-join')?.classList.toggle('is-active', !isCreate);
        getEl('online-tab-join')?.setAttribute('aria-selected', String(!isCreate));
        getEl('online-panel-create')?.classList.toggle('hidden', !isCreate);
        getEl('online-panel-join')?.classList.toggle('hidden', isCreate);
    }

    private setVisibility(vis: RoomVisibility): void {
        this.visibility = vis;
        playSfx(this.scene, 'button_hover');
        getEl('online-vis-public')?.classList.toggle('is-active', vis === 'public');
        getEl('online-vis-private')?.classList.toggle('is-active', vis === 'private');
    }

    private setMatchType(mode: OnlineMatchType): void {
        this.matchType = mode;
        playSfx(this.scene, 'button_hover');
        getEl('online-mode-classic')?.classList.toggle('is-active', mode === 'classic');
        getEl('online-mode-bo3')?.classList.toggle('is-active', mode === 'best_of_3');
        getEl('online-mode-tennis')?.classList.toggle('is-active', mode === 'tennis');
    }

    private showLocalFeedback(message: string, isError: boolean): void {
        const fb = getEl('online-feedback');
        if (!fb) return;
        fb.textContent = message;
        fb.classList.remove('hidden');
        fb.classList.toggle('is-error', isError);
    }

    private render(state: OnlineClientState): void {
        if (!this.visible) return;

        // Si la sala pasa a selección de paletas, avisar a MainMenu.
        if (state.room?.phase === 'paddle_select') {
            this.hide();
            this.callbacks.onEnterPaddleSelect();
            return;
        }

        this.overlay?.classList.toggle('is-offline', !state.connected);

        const badge = getEl('online-status-badge');
        if (badge) {
            badge.classList.toggle('is-online', state.connected);
            badge.classList.toggle('is-connecting', state.connecting);
            badge.textContent = state.connected ? 'ONLINE' : (state.connecting ? 'CONNECTING' : 'OFFLINE');
        }

        const fb = getEl('online-feedback');
        if (fb) {
            const msg = state.lastError ?? state.lastNotice;
            if (msg) {
                fb.textContent = msg;
                fb.classList.remove('hidden');
                fb.classList.toggle('is-error', Boolean(state.lastError));
            } else {
                fb.classList.add('hidden');
            }
        }

        const lobbyView = getEl('online-view-lobby');
        const hostView = getEl('online-view-host-wait');
        const guestView = getEl('online-view-guest-wait');

        const isHostWaiting = Boolean(state.room && state.role === 'host');
        const isGuestWaiting = Boolean(state.pendingJoin);

        lobbyView?.classList.toggle('hidden', isHostWaiting || isGuestWaiting);
        hostView?.classList.toggle('hidden', !isHostWaiting);
        guestView?.classList.toggle('hidden', !isGuestWaiting);

        if (isHostWaiting && state.room) {
            const meta = getEl('online-host-room-meta');
            const codeEl = getEl('online-host-room-code');
            const waitText = getEl('online-host-wait-text');
            const approvalCard = getEl('online-approval-card');
            const approvalText = getEl('online-approval-text');
            if (meta) {
                meta.textContent = `${state.room.name} · ${state.room.visibility.toUpperCase()} · ${MATCH_TYPE_LABELS[state.room.matchType]}`;
            }
            if (codeEl) codeEl.textContent = state.room.code;

            const hasPending = state.room.phase === 'pending_approval' && Boolean(state.room.pendingGuestNickname);
            waitText?.classList.toggle('hidden', hasPending);
            approvalCard?.classList.toggle('hidden', !hasPending);
            if (approvalText && state.room.pendingGuestNickname) {
                approvalText.textContent = `${state.room.pendingGuestNickname} WANTS TO PLAY`;
            }
        }

        if (isGuestWaiting && state.pendingJoin) {
            const meta = getEl('online-guest-wait-meta');
            if (meta) {
                meta.textContent = `${state.pendingJoin.roomName} · HOST: ${state.pendingJoin.hostNickname}`;
            }
        }

        this.renderPublicRooms(state);
    }

    private renderPublicRooms(state: OnlineClientState): void {
        const listEl = getEl('online-public-rooms');
        if (!listEl) return;
        listEl.textContent = '';

        if (state.publicRooms.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'online-rooms-empty';
            empty.textContent = state.connected ? 'NO PUBLIC ROOMS AVAILABLE' : 'CONNECT TO SEE PUBLIC ROOMS';
            listEl.appendChild(empty);
            return;
        }

        for (const room of state.publicRooms) {
            const item = document.createElement('div');
            item.className = 'online-room-item';

            const meta = document.createElement('div');
            meta.className = 'online-room-item__meta';

            const nameEl = document.createElement('span');
            nameEl.className = 'online-room-item__name';
            nameEl.textContent = room.name;

            const subEl = document.createElement('span');
            subEl.className = 'online-room-item__sub';
            subEl.textContent = `${room.hostNickname} · ${MATCH_TYPE_LABELS[room.matchType]} · ${room.status === 'open' ? 'OPEN' : 'BUSY'}`;

            meta.appendChild(nameEl);
            meta.appendChild(subEl);

            const joinBtn = document.createElement('button');
            joinBtn.type = 'button';
            joinBtn.className = room.status === 'open' ? 'online-btn online-btn--primary' : 'online-btn';
            joinBtn.textContent = room.status === 'open' ? 'JOIN' : 'BUSY';
            joinBtn.disabled = room.status !== 'open';
            joinBtn.addEventListener('click', () => {
                if (!this.ensureNickname()) return;
                playSfx(this.scene, 'button_click');
                onlineClient.joinRoom(room.code);
            });

            item.appendChild(meta);
            item.appendChild(joinBtn);
            listEl.appendChild(item);
        }
    }
}
