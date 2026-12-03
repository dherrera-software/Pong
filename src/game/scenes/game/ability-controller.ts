import { getCyanIcePlayer } from './ice-ownership';
import type { GameScene } from './scene-api';
import type { WhitePaddleAbility } from '../../logic/random-white-paddle';

/** Habilidades de la paleta blanca y atajos secretos del modo 1 Player. */
export class AbilityController
{
    constructor (private readonly scene: GameScene)
    {
    }

    public toggleEasterEggTezuka (): void
    {
        const s = this.scene;
        if (s.mode !== 'cpu' || s.isGameOver) return;
        const current = s.tezukaZone.isEnabled(1);
        const next = !current;
        s.tezukaZone.setEnabled(1, next);
        s.tezukaPlayer = next ? 1 : null;
        if (next) {
            this.deactivateYellowPaddle();
            this.disableWhiteRandom();
            s.paddleSkinP1 = 'green';
            s.paddleKiAuraP1.setSkin('green');
            // Si Tezuka se activa, desactivamos hielo para evitar conflicto de paleta
            s.iceAbilities.setEnabled(false);
            s.icePlayer = null;
            s.worldOfIce.clear();
        } else {
            s.paddleSkinP1 = 'white';
            s.paddleKiAuraP1.setSkin('white');
            s.tezukaCyclone.clearZone();
        }
    }

    public toggleEasterEggIce (): void
    {
        const s = this.scene;
        if (s.mode !== 'cpu' || s.isGameOver) return;
        const current = s.iceAbilities.isEnabled();
        const next = !current;
        s.iceAbilities.setEnabled(next);
        s.icePlayer = next ? 1 : null;
        if (next) {
            this.deactivateYellowPaddle();
            this.disableWhiteRandom();
            s.paddleSkinP1 = 'cyan';
            s.paddleKiAuraP1.setSkin('cyan');
            s.iceAbilities.ensureCrystals(
                s.ball.x,
                s.ball.y,
                s.leftPaddle.x,
                s.leftPaddle.y,
                s.rightPaddle.x,
                s.rightPaddle.y
            );
            // Si Hielo se activa, desactivamos Tezuka para P1
            s.tezukaZone.setEnabled(1, false);
            s.tezukaPlayer = null;
            s.tezukaCyclone.clearZone();
        } else {
            s.paddleSkinP1 = 'white';
            s.paddleKiAuraP1.setSkin('white');
            s.worldOfIce.clear();
        }
    }

    /** Desactiva la paleta amarilla si estaba activa (atajos T/K en 1P). */
    private deactivateYellowPaddle (): void
    {
        const s = this.scene;
        if (!s.yellowAbilities.isEnabled()) return;

        s.yellow.setEnabled(false, 1);
    }

    /**
     * Atajo O en 1 Jugador: alterna la paleta amarilla para P1 igual que T y K.
     * Es mutuamente excluyente con Tezuka Zone y World of Ice.
     */
    public toggleEasterEggYellow (): void
    {
        const s = this.scene;
        if (s.mode !== 'cpu' || s.isGameOver) return;

        const next = !s.yellowAbilities.isEnabled();
        s.yellow.setEnabled(next, 1);

        if (next) {
            s.paddleSkinP1 = 'yellow';
            s.paddleKiAuraP1.setSkin('yellow');

            // La amarilla sustituye las habilidades de Tezuka/Hielo/Blanca de P1.
            s.tezukaZone.setEnabled(1, false);
            s.tezukaPlayer = null;
            s.tezukaCyclone.clearZone();
            s.iceAbilities.setEnabled(false);
            s.icePlayer = null;
            s.worldOfIce.clear();
            this.disableWhiteRandom();
        } else {
            s.paddleSkinP1 = 'white';
            s.paddleKiAuraP1.setSkin('white');
        }
    }

    /** Atajo R en 1 Jugador: alterna habilidades aleatorias de la paleta blanca para P1. */
    public toggleEasterEggWhite (): void
    {
        const s = this.scene;
        if (s.mode !== 'cpu' || s.isGameOver) return;

        const next = !s.randomWhiteManager?.isEnabled();
        if (next)
        {
            this.disableWhiteRandom();
            s.randomWhiteManager?.setEnabled(true, 1);
            s.paddleSkinP1 = 'white';
            s.paddleKiAuraP1.setSkin('white');
            s.whiteHasHit = false;
            s.whitePendingAbility = null;

            // Mutuamente excluyente con N/K/O/M.
            s.tezukaZone.setEnabled(1, false);
            s.tezukaPlayer = null;
            s.tezukaCyclone.clearZone();
            s.iceAbilities.setEnabled(false);
            s.icePlayer = null;
            s.worldOfIce.clear();
            s.yellow.setEnabled(false, 1);

            // Preparar habilidad para el punto actual.
            const firstHitter: 1 | 2 = s.nextServeDirection === 1 ? 2 : 1;
            const initial = s.randomWhiteManager?.prepareForServe(firstHitter) ?? 'none';
            this.applyWhitePaddleAbility(initial);
        }
        else
        {
            this.disableWhiteRandom();
            s.paddleSkinP1 = 'white';
            s.paddleKiAuraP1.setSkin('white');
        }
    }

    /** Atajo M en 1 Jugador: alterna la paleta rosa para P1 con sus 3 habilidades. */
    public toggleEasterEggPink (): void
    {
        const s = this.scene;
        if (s.mode !== 'cpu' || s.isGameOver) return;

        const isPink = s.paddleSkinP1 === 'pink';
        if (!isPink) {
            this.disableWhiteRandom();
            s.yellow.setEnabled(false, 1);
            s.tezukaZone.setEnabled(1, false);
            s.tezukaPlayer = null;
            s.tezukaCyclone.clearZone();
            s.iceAbilities.setEnabled(false);
            s.icePlayer = null;
            s.worldOfIce.clear();

            s.paddleSkinP1 = 'pink';
            s.paddleKiAuraP1.setSkin('pink');
            s.setPinkWonderCastleActive(true);
            s.setPinkTightropeWalkingActive(true);
            s.setPinkTemporalDifferenceHellActive(true);
        }
        else {
            s.paddleSkinP1 = 'white';
            s.paddleKiAuraP1.setSkin('white');
            s.setPinkWonderCastleActive(false);
            s.setPinkTightropeWalkingActive(false);
            s.setPinkTemporalDifferenceHellActive(false);
        }
    }

    private disableWhiteRandom (): void
    {
        const s = this.scene;
        if (!s.randomWhiteManager?.isEnabled()) return;

        const before = s.randomWhiteManager.getCurrentAbility();
        if (before === 'world_of_ice') {
            this.deactivateWhiteIce();
        }
        s.yellow.endSpin();
        s.yellow.endMoonVolley();
        s.tezukaZone.setEnabled(1, false);
        s.tezukaCyclone?.clearZone();
        s.tezukaPlayer = null;
        s.whiteHasHit = false;
        s.whitePendingAbility = null;
        s.randomWhiteManager.setEnabled(false, 1);
    }

    /** La habilidad oculta World of Ice termina cuando la paleta blanca recibe
     * una nueva habilidad. Sin rival celeste, los cristales estallan sin
     * congelar y sin reaparición; con rival celeste, el hielo vuelve a él.
     */
    private deactivateWhiteIce (): void
    {
        const s = this.scene;
        const cyanPlayer = getCyanIcePlayer(s);

        if (cyanPlayer !== null) {
            s.icePlayer = cyanPlayer;
            s.iceAbilities.setEnabled(true);
            return;
        }

        const broken = s.iceAbilities.shatterAllWithoutRespawn();
        s.worldOfIce.clear();
        for (const crystal of broken) {
            s.worldOfIce.playShatter(crystal.x, crystal.y);
        }
        s.icePlayer = null;
        s.iceAbilities.setEnabled(false);
    }

    public applyWhitePaddleAbility (ability: WhitePaddleAbility, previousAbility?: WhitePaddleAbility): void
    {
        const s = this.scene;
        const whitePlayer = s.randomWhiteManager?.getWhitePlayer();
        if (!whitePlayer) return;

        const before = previousAbility ?? s.randomWhiteManager?.getCurrentAbility() ?? 'none';

        // El rival acaba de devolver la bola y la habilidad oculta cambia:
        // World of Ice termina antes de aplicar la nueva habilidad.
        if (before === 'world_of_ice' && ability !== 'world_of_ice') {
            this.deactivateWhiteIce();
        }

        const rivalPlayer: 1 | 2 = whitePlayer === 1 ? 2 : 1;
        const rivalSkin = whitePlayer === 1 ? s.paddleSkinP2 : s.paddleSkinP1;

        // La paleta blanca conserva siempre su color y aura originales.
        // La habilidad activa es secreta: no se anuncia en el HUD ni tiñe la paleta.

        // Limpiar la habilidad temporal de Tezuka del jugador blanco antes de
        // aplicar la nueva. El estado del rival nunca se toca.
        s.tezukaZone.setEnabled(whitePlayer, false);
        s.tezukaCyclone?.clearZone();
        s.tezukaPlayer = rivalSkin === 'green' ? rivalPlayer : null;

        // Tezuka Zone/Phantom solo pueden activarse después de que la paleta
        // blanca haya golpeado la pelota al menos una vez en el punto actual.
        const isTezukaAbility = ability === 'tezuka_zone' || ability === 'tezuka_phantom';
        s.whitePendingAbility = isTezukaAbility && !s.whiteHasHit ? ability : null;
        if (s.whitePendingAbility) {
            return;
        }

        switch (ability) {
            case 'tannhauser_serve':
            case 'spin_serve':
            case 'moon_volley':
                // Habilidades de golpe/saque: BallPhysics las aplica al golpear.
                break;

            case 'tezuka_zone':
                s.tezukaPlayer = whitePlayer;
                // La blanca está recibiendo: no pisar el golpe anterior de la verde.
                s.tezukaZone.setZoneActive(whitePlayer, true, false);
                break;

            case 'tezuka_phantom':
                s.tezukaPlayer = whitePlayer;
                s.tezukaZone.setPhantomActive(whitePlayer, true, false);
                break;

            case 'world_of_ice':
                s.icePlayer = whitePlayer;
                s.iceAbilities.setEnabled(true);
                s.iceAbilities.ensureCrystals(
                    s.ball.x,
                    s.ball.y,
                    s.leftPaddle.x,
                    s.leftPaddle.y,
                    s.rightPaddle.x,
                    s.rightPaddle.y
                );
                break;

            default:
                break;
        }

        // Si la nueva habilidad no es World of Ice, el hielo sigue perteneciendo
        // a la paleta celeste. La habilidad blanca nunca le quita el hielo: solo
        // lo presta mientras su propia habilidad oculta está activa.
        if (ability !== 'world_of_ice' && before !== 'world_of_ice') {
            const cyanPlayer = getCyanIcePlayer(s);
            if (cyanPlayer !== null) {
                s.icePlayer = cyanPlayer;
                s.iceAbilities.setEnabled(true);
            }
            else {
                s.icePlayer = null;
                s.iceAbilities.setEnabled(false);
                s.worldOfIce.clear();
            }
        }
    }

    /** Bloque de la paleta blanca dentro de `handlePaddleHit`. */
    public onWhitePaddleHit (
        player: 1 | 2,
        paddle: Phaser.Physics.Arcade.Image,
        whiteAbility: WhitePaddleAbility | 'none'
    ): void
    {
        const s = this.scene;
        // La paleta blanca ya golpeó la pelota en este punto.
        s.whiteHasHit = true;

        // Efecto visual de la Phantom en cada devolución de la paleta blanca.
        if (whiteAbility === 'tezuka_phantom') {
            s.tezukaCyclone.triggerPhantomBurst(paddle.x, paddle.y);
            s.tezukaZone.setPhantomActive(player, true);
        }

        // Si Tezuka se eligió antes del primer golpe, se activa aquí.
        if (s.whitePendingAbility) {
            if (s.whitePendingAbility === 'tezuka_zone') {
                s.tezukaPlayer = player;
                s.tezukaZone.setZoneActive(player, true);
            }
            else if (s.whitePendingAbility === 'tezuka_phantom') {
                s.tezukaZone.setPhantomActive(player, true);
            }

            s.whitePendingAbility = null;
        }
    }

    /** Cambio aleatorio de habilidad cuando golpea el rival de la paleta blanca. */
    public onRivalPaddleHit (): void
    {
        const s = this.scene;
        if (s.randomWhiteManager?.isEnabled()) {
            const previousAbility = s.randomWhiteManager.getCurrentAbility();
            const nextAbility = s.randomWhiteManager.onRivalHit();
            this.applyWhitePaddleAbility(nextAbility, previousAbility);
        }
    }
}