import { GAME_HEIGHT, PADDLE_HEIGHT, PLAYER_SPEED } from '../config/gameplay';
import type { GameKeys } from '../ui/player-controls';
import { onlineClient, type GameSnapshotPayload } from './client';

const SEND_INTERVAL_MS = 28;
const IDLE_SETTLE_MS = 240;

/**
 * Controlador de entrada nativa y predicción sin rubber-band para `OnlineGuestGame`.
 * - Escucha `window` `keydown`/`keyup` (W/S/ArrowUp/ArrowDown) en paralelo a
 *   Phaser `GameKeys` y táctil, enviando `{ up, down, y }` al instante.
 * - No arrastra la paleta hacia snapshots viejos mientras el invitado se mueve
 *   ni justo al soltar la tecla; solo reconcilia en reset de ronda, freeze/stun,
 *   teletransporte Rai o tras `>= 240 ms` en reposo.
 */
export class GuestInputController {
    private nativeUpW = false;
    private nativeUpArrow = false;
    private nativeDownS = false;
    private nativeDownArrow = false;
    private touchUp = false;
    private touchDown = false;
    private lastSent = { up: false, down: false, y: GAME_HEIGHT / 2 };
    private sendAccumMs = 0;
    private idleMs = 0;
    private localY = GAME_HEIGHT / 2;
    private p2Speed = PLAYER_SPEED;
    private raiHeld = { up: false, down: false };
    private raiComboFired = false;
    private paused = false;

    private readonly isEditableFocused = (): boolean => {
        const tag = document.activeElement?.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA';
    };

    private readonly onKeyDown = (e: KeyboardEvent): void => {
        if (this.isEditableFocused()) return;
        const dir = this.classifyKey(e);
        if (!dir) return;

        if (dir === 'w') { this.nativeUpW = true; this.handleRai(-1, true); }
        else if (dir === 'up') { this.nativeUpArrow = true; this.handleRai(-1, true); }
        else if (dir === 's') { this.nativeDownS = true; this.handleRai(1, true); }
        else if (dir === 'down') { this.nativeDownArrow = true; this.handleRai(1, true); }

        if (!this.paused) this.flushIfChanged(true);
    };

    private readonly onKeyUp = (e: KeyboardEvent): void => {
        const dir = this.classifyKey(e);
        if (!dir) return;

        if (dir === 'w') { this.nativeUpW = false; this.handleRai(-1, false); }
        else if (dir === 'up') { this.nativeUpArrow = false; this.handleRai(-1, false); }
        else if (dir === 's') { this.nativeDownS = false; this.handleRai(1, false); }
        else if (dir === 'down') { this.nativeDownArrow = false; this.handleRai(1, false); }

        if (!this.paused) this.flushIfChanged(true);
    };

    private readonly onBlur = (): void => {
        this.nativeUpW = false;
        this.nativeUpArrow = false;
        this.nativeDownS = false;
        this.nativeDownArrow = false;
        this.touchUp = false;
        this.touchDown = false;
        this.raiHeld.up = false;
        this.raiHeld.down = false;
        this.raiComboFired = false;
        if (this.lastSent.up || this.lastSent.down) {
            this.lastSent = { up: false, down: false, y: this.roundY(this.localY) };
            onlineClient.sendGuestInput({ up: false, down: false, y: this.lastSent.y });
        }
    };

    constructor(private readonly keys: GameKeys) {
        window.addEventListener('keydown', this.onKeyDown);
        window.addEventListener('keyup', this.onKeyUp);
        window.addEventListener('blur', this.onBlur);
    }

    private roundY(y: number): number {
        return Math.round(y * 10) / 10;
    }

    private classifyKey(e: KeyboardEvent): 'w' | 's' | 'up' | 'down' | null {
        if (e.code === 'KeyW' || e.key === 'w' || e.key === 'W') return 'w';
        if (e.code === 'KeyS' || e.key === 's' || e.key === 'S') return 's';
        if (e.code === 'ArrowUp' || e.key === 'ArrowUp') return 'up';
        if (e.code === 'ArrowDown' || e.key === 'ArrowDown') return 'down';
        return null;
    }

    public setPaused(paused: boolean): void {
        this.paused = paused;
        if (paused && (this.lastSent.up || this.lastSent.down)) {
            this.lastSent = { up: false, down: false, y: this.roundY(this.localY) };
            onlineClient.sendGuestInput({ up: false, down: false, y: this.lastSent.y });
        }
    }

    public setTouchInput(up: boolean, down: boolean): void {
        this.touchUp = up;
        this.touchDown = down;
        if (!this.paused) this.flushIfChanged(true);
    }

    public notifyAuthoritativeTeleport(toY: number): void {
        const halfH = PADDLE_HEIGHT / 2;
        this.localY = Math.max(halfH, Math.min(GAME_HEIGHT - halfH, toY));
        this.idleMs = 0;
        this.lastSent.y = this.roundY(this.localY);
    }

    public sendRaiTap(): void {
        const state = this.getCombined();
        onlineClient.sendGuestInput({ up: state.up, down: state.down, rai: true });
    }

    public getCombined(): { up: boolean; down: boolean } {
        const up = this.nativeUpW || this.nativeUpArrow || this.keys.W.isDown || this.keys.UP.isDown || this.touchUp;
        const down = this.nativeDownS || this.nativeDownArrow || this.keys.S.isDown || this.keys.DOWN.isDown || this.touchDown;
        return { up, down };
    }

    private handleRai(dir: -1 | 1, isDown: boolean): void {
        if (dir === -1) this.raiHeld.up = isDown;
        else this.raiHeld.down = isDown;

        if (!isDown) {
            this.raiComboFired = false;
            return;
        }
        if (this.raiHeld.up && this.raiHeld.down && !this.raiComboFired && !this.paused) {
            this.raiComboFired = true;
            this.sendRaiTap();
        }
    }

    private flushIfChanged(force: boolean): void {
        const next = this.getCombined();
        const y = this.roundY(this.localY);
        const changed = next.up !== this.lastSent.up || next.down !== this.lastSent.down;
        if (changed || (force && (next.up || next.down))) {
            this.sendAccumMs = 0;
            this.lastSent = { up: next.up, down: next.down, y };
            onlineClient.sendGuestInput({ up: next.up, down: next.down, y });
        }
    }

    public update(delta: number): void {
        if (this.paused) return;
        this.sendAccumMs += delta;
        const next = this.getCombined();
        const y = this.roundY(this.localY);
        const changed = next.up !== this.lastSent.up || next.down !== this.lastSent.down;
        const moving = next.up || next.down;
        if (changed || (moving && this.sendAccumMs >= SEND_INTERVAL_MS)) {
            this.sendAccumMs = 0;
            this.lastSent = { up: next.up, down: next.down, y };
            onlineClient.sendGuestInput({ up: next.up, down: next.down, y });
        }
    }

    public predictRightPaddleY(currentY: number, delta: number, snap: GameSnapshotPayload | null): number {
        const halfH = PADDLE_HEIGHT / 2;
        const minY = halfH;
        const maxY = GAME_HEIGHT - halfH;

        if (snap && typeof snap.p2.speed === 'number' && snap.p2.speed > 0) {
            this.p2Speed = snap.p2.speed;
        }

        const authoritativeLock = Boolean(snap?.isServing || snap?.countdown.active || snap?.paused || snap?.p2.frozen || snap?.p2.stunned);
        if (this.paused || authoritativeLock) {
            this.idleMs = 0;
            if (snap) {
                this.localY = currentY + (snap.p2.y - currentY) * Math.min(1, delta / 18);
                return this.localY;
            }
            this.localY = currentY;
            return currentY;
        }

        const raw = this.getCombined();
        const invert = Boolean(snap?.flags.invertP2);
        const up = invert ? raw.down : raw.up;
        const down = invert ? raw.up : raw.down;
        const dir = Number(down) - Number(up);

        if (dir !== 0) {
            this.idleMs = 0;
            let nextY = currentY + dir * this.p2Speed * (delta / 1000);
            if (nextY < minY) nextY = minY;
            else if (nextY > maxY) nextY = maxY;
            this.localY = nextY;
            return nextY;
        }

        this.idleMs += delta;
        this.localY = currentY;

        if (snap && this.idleMs >= IDLE_SETTLE_MS) {
            const diff = snap.p2.y - this.localY;
            if (Math.abs(diff) > 1 && Math.abs(diff) <= 120) {
                this.localY += diff * Math.min(1, delta / 60);
            } else if (Math.abs(diff) > 120) {
                this.localY = snap.p2.y;
            }
        }
        return this.localY;
    }

    public destroy(): void {
        window.removeEventListener('keydown', this.onKeyDown);
        window.removeEventListener('keyup', this.onKeyUp);
        window.removeEventListener('blur', this.onBlur);
    }
}
