import type { CpuPaddleChoice } from '../types';

export const CPU_PADDLE_CHOICES: readonly CpuPaddleChoice[] = [
    'null',
    'white',
    'brown',
    'yellow',
    'gray',
    'cyan',
    'pink',
    'green',
    'red',
    'black',
    'purple',
    'gold',
    'orange',
    'dark_green',
    'blue'
];

export const CPU_PADDLE_LABELS: Record<CpuPaddleChoice, string> = {
    null: 'NULL',
    white: 'WHITE',
    brown: 'BROWN',
    yellow: 'YELLOW',
    gray: 'GRAY',
    cyan: 'CYAN',
    pink: 'PINK',
    green: 'GREEN',
    red: 'RED',
    black: 'BLACK',
    purple: 'PURPLE',
    gold: 'GOLD',
    orange: 'ORANGE',
    dark_green: 'DARK GREEN',
    blue: 'BLUE'
};

export const ABILITIES = {
    ORANGE: {
        /** Hadoukyu: cambio de angulo aleatorio: +10 / -10 grados. */
        HADOUKYU_ANGLE_BOOST: Math.PI / 18,
        /** Hadoukyu: reduccion de velocidad pasiva del rival al devolver. */
        HADOUKYU_RIVAL_PADDLE_SLOWDOWN: 0.25
    },
    BROWN: {
        /** Tsubame Gaeshi: buff de velocidad al cancelar el rebote en pared (+20%). */
        TSUBAME_SPEED_BOOST: 0.20
    },
    ICE: {
        /** NÃºmero de cristales siempre activos en cancha */
        CRYSTAL_COUNT: 6,
        /** World of Ice de la paleta blanca: cristales en cancha (la celeste mantiene 6). */
        CRYSTAL_COUNT_WHITE: 4,
        /** Radio de colisi�n del cristal (px). */
        CRYSTAL_RADIUS: 10,
        /** Tiempo que el rival permanece congelado (ms) */
        FREEZE_DURATION_MS: 1000,
        /** Tiempo de retraso para regenerar los cristales tras romperse todos (ms) */
        RESPAWN_DELAY_MS: 2000,
        /** Distancia mÃ­nima al generar un cristal respecto a la bola */
        CRYSTAL_MIN_DIST_BALL: 140,
        /** Distancia mÃ­nima respecto a las paletas */
        CRYSTAL_MIN_DIST_PADDLES: 100,
        /** Distancia mÃ­nima respecto a los bordes del campo */
        CRYSTAL_MIN_DIST_WALLS: 60,
        /** Distancia mÃ­nima entre cristales (centro a centro, en cualquier direcciÃ³n) */
        CRYSTAL_MIN_DIST_BETWEEN: 110,
        /** Zona central del campo donde se generan los cristales (mÃ­n X) */
        CRYSTAL_ZONE_X_MIN: 260,
        /** Zona central del campo donde se generan los cristales (mÃ¡x X) */
        CRYSTAL_ZONE_X_MAX: 540,
        /** Zona central del campo donde se generan los cristales (mÃ­n Y) */
        CRYSTAL_ZONE_Y_MIN: 140,
        /** Zona central del campo donde se generan los cristales (mÃ¡x Y) */
        CRYSTAL_ZONE_Y_MAX: 460,
        /** Color base del hielo */
        COLOR: 0x00ffff,
        /** Color del resplandor (glow) */
        GLOW_COLOR: 0x88ffff,
    },
    TANNHAUSER: {
        /** Velocidad del saque en lÃ­nea recta (px/s) */
        SERVE_SPEED: 500,
        /** Ãngulo mÃ¡ximo de inclinaciÃ³n del saque (rad) â‰ˆ 8.6Â° */
        MAX_ANGLE: 0.15,
        /** Color del carril visual */
        RAIL_COLOR: 0x00ffff,
    },
    YELLOW: {
        /** Ãngulo absoluto mÃ¡ximo de la bola respecto a la horizontal (rad) â‰ˆ 60Â° */
        SPIN_MAX_ABS_ANGLE: 1.05,
        /** Velocidad de curvatura del Spin Serve (rad/s) */
        SPIN_CURVE_RATE: 1.6,
        /** Curvatura total mÃ¡xima del Spin Serve (rad) â‰ˆ 26Â° */
        SPIN_CURVE_MAX: 0.45,
        /** DuraciÃ³n mÃ¡xima de seguridad del Spin Serve (ms) */
        SPIN_MAX_DURATION_MS: 3000,
        /** Color del efecto de giro */
        SPIN_COLOR: 0xffe600,
        /** El clon se genera al inicio de la partida y permanece activo */
        /** PosiciÃ³n X del clon cuando pertenece a P1 */
        SYNCHRO_X_P1: 300,
        /** PosiciÃ³n X del clon cuando pertenece a P2 */
        SYNCHRO_X_P2: 500,
        /** Factor de velocidad del clon respecto a la paleta dueÃ±a */
        SYNCHRO_SPEED_FACTOR: 1,
        /** Color del clon y de su aura */
        SYNCHRO_COLOR: 0xffe600,
        /** Ãngulo mÃ­nimo del arco de la Moon Volley (rad) â‰ˆ 44.7Â° */
        MOON_VOLLEY_MIN_ANGLE: 0.78,
        /** Ãngulo mÃ¡ximo del arco de la Moon Volley (rad) â‰ˆ 54.4Â° */
        MOON_VOLLEY_MAX_ANGLE: 0.95,
        /** Velocidad de giro descendente del arco (rad/s) */
        MOON_VOLLEY_CURVE_RATE: 0.9,
        /** DuraciÃ³n mÃ¡xima de seguridad de la Moon Volley (ms) */
        MOON_VOLLEY_MAX_DURATION_MS: 1800,
        /** Color de la estela de la Moon Volley */
        MOON_VOLLEY_TRAIL_COLOR: 0xffe600,
    },
    RED: {
        SPLIT_STEP_SPEED_BOOST: 0.10,
        KNUCKLE_WALL_SPEED_BOOST: 0.30,
        BLOODSHOT_SLOW_PER_STACK: 0.1 / 3,
        BLOODSHOT_MAX_STACKS: 3,
        BLOODSHOT_STUN_MS: 1000,
        BLOODSHOT_PERM_SLOW_PER_STACK: 0.10,
        BLOODSHOT_PERM_MAX_STACKS: 3
    },
    PURPLE: {
        /** Duración (ms) de cada latigazo/barrido del Habu. */
        HABU_SWEEP_DURATION_MS: 220,
        /** Velocidad vertical pico (px/s) de cada barrido serpenteante. */
        HABU_SWEEP_SPEED: 780,
        /** Incremento de velocidad media al activar Habu. */
        HABU_SPEED_BOOST: 0.08,
        /** Velocidad media máxima hacia el rival mientras Habu está activo. */
        HABU_MAX_FORWARD_SPEED: 500,
        /** Velocidad máxima permitida mientras Habu está activo. */
        HABU_MAX_VELOCITY: 1600,
        /** Puntos máximos de la estela amarilla del Habu. */
        HABU_TRAIL_POINTS: 90,
        /** Color del halo luminoso del Habu. */
        HABU_TRAIL_COLOR: 0xffe033,
        /** Color del núcleo brillante de la estela. */
        HABU_TRAIL_CORE_COLOR: 0xffffdd,
        /** Duración (ms) del destello estelar en cada giro brusco. */
        HABU_FLASH_DURATION_MS: 420,
        SHUKUCHIHO_SPEED_BOOST: 0.30,
        BIG_BANG_RETURN_SLOW: 0.20,
        /** Boost de velocidad del Big Bang al rebotar en pared. */
        BIG_BANG_WALL_SPEED_BOOST: 0.30
    },
    GRAY: {
        /** Boost pasivo de velocidad de la paleta gris (+20%). */
        PADDLE_SPEED_BOOST: 0.20,
        /** NÃºmero mÃ¡ximo de bolas fantasma simultÃ¡neas. */
        DUPLICATE_MAX: 5,
        /** DuraciÃ³n de cada bola fantasma (ms). */
        DUPLICATE_LIFETIME_MS: 1200,
        /** Tramo final de desvanecido (ms). */
        DUPLICATE_FADE_MS: 400,
        /** Bolas fantasma invocadas por cada golpe de la paleta gris (4 + la real = 5 en pantalla). */
        DUPLICATE_SPAWN_PER_HIT: 4,
        /** DispersiÃ³n angular entre fantasmas (rad). */
        DUPLICATE_ANGLE_SPREAD: 0.22,
        /** Tinte de las bolas fantasma. */
        DUPLICATE_COLOR: 0x9aa3ad
    },
    GOLD: {
        /** Star Bible: +30% velocidad pasiva de la paleta dorada. */
        PADDLE_SPEED_BOOST_STAR_BIBLE: 0.30,
        /** Star Bible: +30% velocidad en tiros normales (sin Entaku Shot). */
        SHOT_SPEED_BOOST_STAR_BIBLE: 0.30,
        /** Entaku Shot: X de activacion anticipada; P1 avanza hacia la derecha. */
        ENTAKU_ACTIVATION_X_P1: 300,
        /** Entaku Shot: X de activacion anticipada; P2 avanza hacia la izquierda. */
        ENTAKU_ACTIVATION_X_P2: 500,
        /** Radio (px) del bucle de Entaku Shot (misma geometría que Habu). */
        ENTAKU_LOOP_RADIUS: 62,
        /** Fuerza del bucle (>1 genera lazos; 2.0 da bucles amplios y redondos). */
        ENTAKU_LOOP_STRENGTH: 1.5,
        /** Incremento de velocidad media al activar Entaku Shot. */
        ENTAKU_SPEED_BOOST: 5.0,
        /** Velocidad media máxima hacia el rival mientras Entaku Shot está activo. */
        ENTAKU_MAX_FORWARD_SPEED: 960,
        /** Velocidad máxima permitida mientras Entaku Shot está activo. */
        ENTAKU_MAX_VELOCITY: 1600,
        /** Puntos máximos de la estela dorada/naranja. */
        ENTAKU_TRAIL_POINTS: 120,
        /** Color del halo de la estela del Entaku Shot. */
        ENTAKU_TRAIL_COLOR: 0xffa500,
        /** Color del núcleo brillante de la estela. */
        ENTAKU_TRAIL_CORE_COLOR: 0xffe699
    },
    BLACK: {
        /** Fu: boost de velocidad en el saque (+30%). */
        FU_SERVE_SPEED_BOOST: 0.30,
        /** Ka: boost de velocidad en tiros normales (no saque) (+20%). */
        KA_SHOT_SPEED_BOOST: 0.20,
        /** Ka: reducción de potencia de efectos del oponente mientras está debilitado (15%). */
        KA_WEAKEN_POWER_REDUCTION: 0.15,
        /** Ka: duración del debilitamiento al rival (ms). */
        KA_WEAKEN_DURATION_MS: 3000,
        /** Rai: ventana de doble toque (ms). */
        RAI_DOUBLE_TAP_WINDOW_MS: 400,
        /** Rai: duración del efecto visual de rayo (ms). */
        RAI_LIGHTNING_DURATION_MS: 500,
        /** Rai: color principal del rayo (cian neón). */
        RAI_LIGHTNING_COLOR: 0x00ffff,
        /** Rai: color del núcleo brillante del rayo. */
        RAI_LIGHTNING_CORE: 0xffffff,
        /** Rai: ventana para ejecutar el tiro potenciado tras teletransportarse (ms). */
        RAI_SHOT_WINDOW_MS: 900,
        /** Rai: boost de velocidad del tiro potenciado tras teletransportarse (+300%). */
        RAI_SHOT_SPEED_BOOST: 3.0,
        /** Rai: base de reducción al devolver (se mantiene aparte por ajuste temporal). */
        RAI_SHOT_RETURN_BOOST: 0.50,
        /** Rai: usos máximos por partido. */
        RAI_MAX_USES: 14
    },
    WHITE: {
        /** Rai (paleta blanca): usos máximos por partido. */
        RAI_MAX_USES: 4,
        /** Rai (paleta blanca): ventana de doble toque (ms). */
        RAI_DOUBLE_TAP_WINDOW_MS: 400
        // El rayo visual y el Rai Shot (+300%) reutilizan las constantes
        // BLACK.RAI_LIGHTNING_* y BLACK.RAI_SHOT_*: es el mismo Rai.
    },
    DARK_GREEN: {
        /** Teni Muhō No Kiwami: +20% velocidad pasiva de la paleta (como Star Bible). */
        PADDLE_SPEED_BOOST: 0.20,
        /** Teni Muhō No Kiwami: +30% velocidad en tiros normales (como Star Bible). */
        SHOT_SPEED_BOOST: 0.30,
        /** Clone Technique: máximo de clones simultáneos. */
        CLONE_MAX: 4,
        /** Clone Technique: margen mínimo desde bordes superior/inferior. */
        CLONE_MARGIN_Y: 70,
        /** Clone Technique: margen mínimo desde la línea central. */
        CLONE_CENTER_MARGIN: 70,
        /** Clone Technique: intervalo para generar clones por tiempo (ms). */
        CLONE_SPAWN_INTERVAL_MS: 6000
    },
    BLUE: {
        /** Semigod: +20% velocidad pasiva de la paleta (como Star Bible). */
        PADDLE_SPEED_BOOST: 0.20,
        /** Semigod: +30% velocidad en tiros normales (como Star Bible). */
        SHOT_SPEED_BOOST: 0.30,
        /** Yips: milisegundos para invertir controles del rival. */
        YIPS_INVERT_AFTER_MS: 40000,
        /** Yips: milisegundos para activar parpadeo de pantalla al golpear. */
        YIPS_BLINK_AFTER_MS: 0,
        /** Yips: milisegundos para apagar m�sica y SFX. */
        YIPS_SILENCE_AFTER_MS: 20000,
        /** Yips: duraci�n del parpadeo tipo ojo (ms). */
        YIPS_BLINK_DURATION_MS: 700
    }
};
