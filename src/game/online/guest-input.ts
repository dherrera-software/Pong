import { GAME_HEIGHT, PADDLE_HEIGHT, PLAYER_SPEED } from '../config/gameplay';
import type { GameKeys } from '../ui/player-controls';
import { onlineClient, type GameSnapshotPayload } from './client';

/**
 * Controlador de entrada nativa y predicción local para `OnlineGuestGame`.
 * - Escucha `window` `keydown`/`keyup` (W/S/ArrowUp/ArrowDown) en paralelo a
 *   Phaser `GameKeys` y controles táctiles, despachando `guest_input` al instante.
 * - Limpia estado en `blur` para evitar paletas pegadas.
 * - Predice el movimiento vertical local de la paleta derecha (P2) y reconcilia
 *   suavemente con `snap.p2.y` del Host autoritativo.
 */
export class GuestInputController {
    private nativeUpW = false;
    private nativeUpArrow = false;
    private nativeDownS = false;
    private nativeDownArrow = false;
    private touchUp = false;
    private touchDown = false;
    private lastSent = { up: false, down: false };
    private sendAccumMs = 0;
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
            this.lastSent = { up: false, down: false };
            onlineClient.sendGuestInput({ up: false, down: false });
        }
    };

    constructor(private readonly keys: GameKeys) {
        window.addEventListener('keydown', this.onKeyDown);
        window.addEventListener('keyup', this.onKeyUp);
        window.addEventListener('blur', this.onBlur);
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
            this.lastSent = { up: false, down: false };
            onlineClient.sendGuestInput({ up: false, down: false });
        }
    }

    public setTouchInput(up: boolean, down: boolean): void {
        this.touchUp = up;
        this.touchDown = down;
        if (!this.paused) this.flushIfChanged(true);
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
        const changed = next.up !== this.lastSent.up || next.down !== this.lastSent.down;
        if (changed || (force && (next.up || next.down))) {
            this.sendAccumMs = 0;
            this.lastSent = next;
            onlineClient.sendGuestInput(next);
        }
    }

    public update(delta: number): void {
        if (this.paused) return;
        this.sendAccumMs += delta;
        const next = this.getCombined();
        const changed = next.up !== this.lastSent.up || next.down !== this.lastSent.down;
        if (changed || ((next.up || next.down) && this.sendAccumMs >= 50)) {
            this.sendAccumMs = 0;
            this.lastSent = next;
            onlineClient.sendGuestInput(next);
        }
    }

    public predictRightPaddleY(currentY: number, delta: number, snap: GameSnapshotPayload | null): number {
        const halfH = PADDLE_HEIGHT / 2;
        const minY = halfH;
        const maxY = GAME_HEIGHT - halfH;
        const blocked = this.paused || Boolean(snap?.paused) || Boolean(snap?.countdown.active) || Boolean(snap?.p2.frozen);

        if (blocked) {
            return snap ? currentY + (snap.p2.y - currentY) * Math.min(1, delta / 18) : currentY;
        }

        const raw = this.getCombined();
        const invert = Boolean(snap?.flags.invertP2);
        const up = invert ? raw.down : raw.up;
        const down = invert ? raw.up : raw.down;
        const dir = Number(down) - Number(up);

        let predictedY = currentY + dir * PLAYER_SPEED * (delta / 1000);
        if (predictedY < minY) predictedY = minY;
        else if (predictedY > maxY) predictedY = maxY;

        if (!snap) return predictedY;

        // Reconciliación suave con el Host autoritativo (más firme si hay desfase grande).
        const diff = snap.p2.y - predictedY;
        if (Math.abs(diff) > 120) return snap.p2.y;
        const alpha = dir !== 0 ? Math.min(0.28, delta / 90) : Math.min(1, delta / 20);
        return predictedY + diff * alpha;
    }

    public destroy(): void {
        window.removeEventListener('keydown', this.onKeyDown);
        window.removeEventListener('keyup', this.onKeyUp);
        window.removeEventListener('blur', this.onBlur);
    }
}
