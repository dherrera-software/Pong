import { PLAYER_MAX_SPEED, PLAYER_SPEED } from '../config/gameplay';

export type GameKeys = Record<'W' | 'S' | 'UP' | 'DOWN', Phaser.Input.Keyboard.Key>;

export type TouchInput = {
    up: boolean;
    down: boolean;
};

export function createPlayerControls (scene: Phaser.Scene): GameKeys
{
    return scene.input.keyboard!.addKeys('W,S,UP,DOWN') as GameKeys;
}

export function updatePlayerPaddle (
    paddle: Phaser.Physics.Arcade.Image,
    up: boolean,
    down: boolean,
    speedMultiplier = 1
): void
{
    const body = paddle.body as Phaser.Physics.Arcade.Body;
    const direction = Number(down) - Number(up);

    const speed = Math.min(PLAYER_MAX_SPEED, PLAYER_SPEED * speedMultiplier);
    body.setVelocityY(direction * speed);
}

/**
 * Combina la entrada de teclado con la entrada táctil.
 * Devuelve { up, down } considerando ambas fuentes (OR lógico).
 */
export function combineInputs (
    keyboardUp: boolean,
    keyboardDown: boolean,
    touch: TouchInput
): { up: boolean; down: boolean }
{
    return {
        up: keyboardUp || touch.up,
        down: keyboardDown || touch.down,
    };
}
