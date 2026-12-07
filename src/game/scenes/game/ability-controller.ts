import { ABILITIES, CPU_PADDLE_CHOICES } from '../../config/abilities';
import type { CpuPaddleChoice } from '../../types';
import { updateRightTouchPaddleLabel } from '../../ui/touch-controls';
import { getCyanIcePlayer } from './ice-ownership';
import type { GameScene } from './scene-api';
import type { WhitePaddleAbility } from '../../logic/random-white-paddle';

/** Habilidades de la paleta blanca y atajos secretos del modo 1 Player. */
export class AbilityController
{
    constructor (private readonly scene: GameScene)
    {
    }

    /** Devuelve la paleta activa actualmente para P1 en modo 1 Player. */
    public getCurrentCpuPaddle (): CpuPaddleChoice
    {
        const s = this.scene;
        if (s.randomWhiteManager?.isEnabled()) return 'white';
        if (s.tezukaZone.isEnabled(1) || s.paddleSkinP1 === 'green') return 'green';
        if (s.iceAbilities.isEnabled() || s.paddleSkinP1 === 'cyan') return 'cyan';
        if (s.yellowAbilities.isEnabled() || s.paddleSkinP1 === 'yellow') return 'yellow';
        if (s.paddleSkinP1 === 'pink') return 'pink';
        if (s.paddleSkinP1 === 'purple') return 'purple';
        if (s.paddleSkinP1 === 'red') return 'red';
        if (s.brownAbilities.isEnabled() || s.paddleSkinP1 === 'brown') return 'brown';
        if (s.grayAbilities.isEnabled() || s.paddleSkinP1 === 'gray') return 'gray';
        if (s.entakuAbilities.isEnabled() || s.paddleSkinP1 === 'gold') return 'gold';
        if (s.darkGreenAbilities.isEnabled() || s.paddleSkinP1 === 'dark_green') return 'dark_green';
        if (s.blueAbilities.isEnabled() || s.paddleSkinP1 === 'blue') return 'blue';
        const plainSkins: CpuPaddleChoice[] = ['orange'];
        if (plainSkins.includes(s.paddleSkinP1 as CpuPaddleChoice)) return s.paddleSkinP1 as CpuPaddleChoice;
        return 'null';
    }

    /** Cicla entre las paletas disponibles en modo 1 Player (móvil). */
    public cycleCpuPaddle (direction: -1 | 1): CpuPaddleChoice
    {
        const current = this.getCurrentCpuPaddle();
        const index = CPU_PADDLE_CHOICES.indexOf(current);
        const nextIndex = (index + direction + CPU_PADDLE_CHOICES.length) % CPU_PADDLE_CHOICES.length;
        const next = CPU_PADDLE_CHOICES[nextIndex];
        this.selectCpuPaddle(next);
        return next;
    }

    /** Activa una paleta específica para P1 en modo 1 Player, limpiando la anterior. */
    public selectCpuPaddle (choice: CpuPaddleChoice): void
    {
        const s = this.scene;
        if (s.mode !== 'cpu' || s.isGameOver) return;

        this.clearAllP1Abilities();

        switch (choice)
        {
            case 'white':
            {
                s.randomWhiteManager?.setEnabled(true, 1);
                s.paddleSkinP1 = 'white';
                s.paddleKiAuraP1.setSkin('white');
                s.whiteHasHit = false;
                s.whitePendingAbility = null;
                const firstHitter: 1 | 2 = s.nextServeDirection === 1 ? 2 : 1;
                const initial = s.randomWhiteManager?.prepareForServe(firstHitter) ?? 'none';
                this.applyWhitePaddleAbility(initial);
                break;
            }
            case 'green':
                s.tezukaZone.setEnabled(1, true);
                s.tezukaPlayer = 1;
                s.paddleSkinP1 = 'green';
                s.paddleKiAuraP1.setSkin('green');
                break;
            case 'cyan':
                s.iceAbilities.setEnabled(true);
                s.icePlayer = 1;
                s.paddleSkinP1 = 'cyan';
                s.paddleKiAuraP1.setSkin('cyan');
                console.log('[Ice] World of Ice activada por paleta celeste (jugador 1)');
                s.iceAbilities.ensureCrystals(
                    s.ball.x,
                    s.ball.y,
                    s.leftPaddle.x,
                    s.leftPaddle.y,
                    s.rightPaddle.x,
                    s.rightPaddle.y
                );
                break;
            case 'yellow':
                s.yellow.setEnabled(true, 1);
                s.paddleSkinP1 = 'yellow';
                s.paddleKiAuraP1.setSkin('yellow');
                break;
            case 'pink':
                s.paddleSkinP1 = 'pink';
                s.paddleKiAuraP1.setSkin('pink');
                s.setPinkWonderCastleActive(true);
                s.setPinkTightropeWalkingActive(true);
                s.setPinkTemporalDifferenceHellActive(true);
                break;
            case 'purple':
                s.paddleSkinP1 = 'purple';
                s.paddleKiAuraP1.setSkin('purple');
                s.purpleAbilities.setEnabled(true, 1);
                break;
            case 'brown':
                s.paddleSkinP1 = 'brown';
                s.paddleKiAuraP1.setSkin('brown');
                s.brownAbilities.setEnabled(true, 1);
                break;
            case 'gray':
                s.paddleSkinP1 = 'gray';
                s.paddleKiAuraP1.setSkin('gray');
                s.grayAbilities.setEnabled(true, 1);
                break;
            case 'black':
                s.paddleSkinP1 = 'black';
                s.paddleKiAuraP1.setSkin('black');
                s.blackAbilities.setEnabled(true, 1);
                break;
            case 'gold':
                s.paddleSkinP1 = 'gold';
                s.paddleKiAuraP1.setSkin('gold');
                s.entakuAbilities.setEnabled(true, 1);
                break;
            case 'dark_green':
                s.paddleSkinP1 = 'dark_green';
                s.paddleKiAuraP1.setSkin('dark_green');
                s.darkGreenAbilities.setEnabled(true, 1);
                break;
            case 'blue':
                s.paddleSkinP1 = 'blue';
                s.paddleKiAuraP1.setSkin('blue');
                s.blueAbilities.setEnabled(true, 1);
                break;
            case 'orange':
                s.paddleSkinP1 = choice;
                s.paddleKiAuraP1.setSkin(choice);
                break;
            case 'red':
                s.paddleSkinP1 = 'red';
                s.paddleKiAuraP1.setSkin('red');
                s.redAbilities.setEnabled(true, 1);
                break;
            case 'null':
            default:
                s.paddleSkinP1 = 'white';
                s.paddleKiAuraP1.setSkin('white');
                break;
        }

        updateRightTouchPaddleLabel(choice);
    }

    private toggleCpuPaddle (target: CpuPaddleChoice): void
    {
        if (this.scene.mode !== 'cpu' || this.scene.isGameOver) return;
        const current = this.getCurrentCpuPaddle();
        this.selectCpuPaddle(current === target ? 'null' : target);
    }

    private clearAllP1Abilities (): void
    {
        const s = this.scene;
        this.disableWhiteRandom();
        this.deactivateYellowPaddle();
        s.tezukaZone.setEnabled(1, false);
        s.tezukaPlayer = null;
        s.tezukaCyclone.clearZone();
        s.iceAbilities.setEnabled(false);
        s.icePlayer = null;
        s.worldOfIce.clear();
        s.tannhauserServe.clear();
        s.setPinkWonderCastleActive(false);
        s.setPinkTightropeWalkingActive(false);
        s.setPinkTemporalDifferenceHellActive(false);
        s.redAbilities.resetStates();
        s.red.clearBloodshotVisual();
        s.purpleAbilities.resetStates();
        s.brownAbilities.resetStates();
        s.grayAbilities.resetStates();
        s.gray.clearEffects();
        s.blackAbilities.resetStates();
        s.rai.clearEffects();
        s.darkGreenAbilities.resetStates();
        s.darkGreen.clearClones();
        s.blueAbilities.resetStates();
        s.blue.clearEffects();
        s.entakuAbilities.resetStates();
        s.entaku.clearEffects();
    }

    public toggleEasterEggTezuka (): void
    {
        this.toggleCpuPaddle('green');
    }

    public toggleEasterEggIce (): void
    {
        this.toggleCpuPaddle('cyan');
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
        this.toggleCpuPaddle('yellow');
    }

    /** Atajo R en 1 Jugador: alterna habilidades aleatorias de la paleta blanca para P1. */
    public toggleEasterEggWhite (): void
    {
        this.toggleCpuPaddle('white');
    }

    /** Atajo M en 1 Jugador: alterna la paleta rosa para P1 con sus 3 habilidades. */
    public toggleEasterEggPink (): void
    {
        this.toggleCpuPaddle('pink');
    }

    /** Atajo H en 1 Jugador: alterna la paleta morada para P1. */
    public toggleEasterEggPurple (): void
    {
        this.toggleCpuPaddle('purple');
    }

    /** Atajo I en 1 Jugador: alterna la paleta naranja para P1. */
    public toggleEasterEggOrange (): void
    {
        this.toggleCpuPaddle('orange');
    }

    /** Atajo B en 1 Jugador: alterna la paleta roja para P1. */
    public toggleEasterEggRed (): void
    {
        this.toggleCpuPaddle('red');
    }

    /** Atajo F en 1 Jugador: alterna la paleta marron para P1. */
    /** Atajo C en 1 Jugador: alterna la paleta marron para P1. */
    public toggleEasterEggBrown (): void
    {
        this.toggleCpuPaddle('brown');
    }

    /** Atajo U en 1 Jugador: alterna la paleta dorada (Entaku Shot) para P1. */
    public toggleEasterEggGold (): void
    {
        this.toggleCpuPaddle('gold');
    }

    /** Atajo G en 1 Jugador: alterna la paleta negra (Fu, Ka, Rai) para P1. */
    public toggleEasterEggBlack (): void
    {
        this.toggleCpuPaddle('black');
    }

    /** Atajo T en 1 Jugador: alterna la paleta verde oscuro para P1. */
    public toggleEasterEggDarkGreen (): void
    {
        this.toggleCpuPaddle('dark_green');
    }

    /** Atajo Y en 1 Jugador: alterna la paleta azul (Semigod + Yips) para P1. */
    public toggleEasterEggBlue (): void
    {
        this.toggleCpuPaddle('blue');
    }

    /** Atajo J en 1 Jugador: alterna la paleta gris para P1. */
    public toggleEasterEggGray (): void
    {
        this.toggleCpuPaddle('gray');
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

    /**
     * Rai (paleta blanca): al teletransportarse anula la habilidad aleatoria
     * activa (Tezuka Zone o World of Ice). La paleta blanca no vuelve a recibir
     * una habilidad hasta el siguiente rollo (o el siguiente punto).
     */
    public suppressWhiteAbilityForRai (): void
    {
        const s = this.scene;
        const whitePlayer = s.randomWhiteManager?.getWhitePlayer();
        if (!whitePlayer) return;

        const before = s.randomWhiteManager.getCurrentAbility();
        console.log(`[Rai] paleta blanca anula habilidad activa: ${before}`);

        if (before === 'world_of_ice') {
            this.deactivateWhiteIce();
        }

        if (before === 'tezuka_zone' || s.whitePendingAbility) {
            s.tezukaZone.setEnabled(whitePlayer, false);
            s.tezukaZone.setPhantomBounceEnabled(whitePlayer, true);
            s.tezukaCyclone?.clearZone();
            // Restaura el estado de Tezuka como lo deja applyWhitePaddleAbility:
            // solo un rival verde conserva su propia zona.
            const rivalPlayer: 1 | 2 = whitePlayer === 1 ? 2 : 1;
            const rivalSkin = whitePlayer === 1 ? s.paddleSkinP2 : s.paddleSkinP1;
            s.tezukaPlayer = rivalSkin === 'green' ? rivalPlayer : null;
        }

        s.whitePendingAbility = null;
        s.randomWhiteManager.suppressCurrentAbility();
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
        s.tezukaZone.setPhantomBounceEnabled(whitePlayer, true);
        s.tezukaCyclone?.clearZone();
        s.tezukaPlayer = rivalSkin === 'green' ? rivalPlayer : null;

        // Tezuka Zone solo puede activarse después de que la paleta blanca
        // haya golpeado la pelota al menos una vez en el punto actual.
        const isTezukaAbility = ability === 'tezuka_zone';
        s.whitePendingAbility = isTezukaAbility && !s.whiteHasHit ? ability : null;
        if (s.whitePendingAbility) {
            return;
        }

        switch (ability) {
            case 'tezuka_zone':
                s.tezukaPlayer = whitePlayer;
                s.tezukaZone.setPhantomBounceEnabled(whitePlayer, false);
                // La blanca está recibiendo: no pisar el golpe anterior de la verde.
                s.tezukaZone.setZoneActive(whitePlayer, true, false);
                break;

            case 'world_of_ice':
                s.icePlayer = whitePlayer;
                s.iceAbilities.setEnabled(true);
                console.log(`[Ice] World of Ice activada por paleta blanca (jugador ${whitePlayer})`);
                // La paleta blanca juega con menos cristales que la celeste.
                s.iceAbilities.ensureCrystals(
                    s.ball.x,
                    s.ball.y,
                    s.leftPaddle.x,
                    s.leftPaddle.y,
                    s.rightPaddle.x,
                    s.rightPaddle.y,
                    ABILITIES.ICE.CRYSTAL_COUNT_WHITE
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
        _paddle: Phaser.Physics.Arcade.Image,
        _whiteAbility: WhitePaddleAbility | 'none'
    ): void
    {
        const s = this.scene;
        // La paleta blanca ya golpeó la pelota en este punto.
        s.whiteHasHit = true;

        // Si Tezuka Zone se eligió antes del primer golpe, se activa aquí.
        if (s.whitePendingAbility) {
            if (s.whitePendingAbility === 'tezuka_zone') {
                s.tezukaPlayer = player;
                s.tezukaZone.setPhantomBounceEnabled(player, false);
                s.tezukaZone.setZoneActive(player, true);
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
