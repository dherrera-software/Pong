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
        /** Hadoukyu: cambio de angulo aleatorio: +15 o -15 grados exactos. */
        HADOUKYU_ANGLE_BOOST: Math.PI / 12,
        /** Hadoukyu: reduccion de velocidad al rebotar en pared (20%). */
        HADOUKYU_WALL_SPEED_REDUCTION: 0.20,
        /** Hadoukyu: reduccion de velocidad pasiva del rival al devolver. */
        HADOUKYU_RIVAL_PADDLE_SLOWDOWN: 0.25,
        /** Hadoukyu: color celeste de la bola mientras el tiro esta activo. */
        HADOUKYU_TINT: 0x7dd3fc,
        /** Hadoukyu: color exterior del aura de velocidad. */
        HADOUKYU_GLOW: 0x38bdf8,
        /** Hadoukyu: color del nucleo del aura. */
        HADOUKYU_CORE: 0xffffff
    },
    BROWN: {
        /** Tsubame Gaeshi: buff de velocidad al cancelar el rebote en pared (+20%). */
        TSUBAME_SPEED_BOOST: 0.20
    },
    ICE: {
        /** N├â┬║mero de cristales siempre activos en cancha */
        CRYSTAL_COUNT: 6,
        /** World of Ice de la paleta blanca: cristales en cancha (la celeste mantiene 6). */
        CRYSTAL_COUNT_WHITE: 4,
        /** Radio de colisi¾n del cristal (px). */
        CRYSTAL_RADIUS: 10,
        /** Tiempo que el rival permanece congelado (ms) */
        FREEZE_DURATION_MS: 800,
        /** Tiempo de retraso para regenerar los cristales tras romperse todos (ms) */
        RESPAWN_DELAY_MS: 2000,
        /** Distancia m├â┬¡nima al generar un cristal respecto a la bola */
        CRYSTAL_MIN_DIST_BALL: 140,
        /** Distancia m├â┬¡nima respecto a las paletas */
        CRYSTAL_MIN_DIST_PADDLES: 100,
        /** Distancia m├â┬¡nima respecto a los bordes del campo */
        CRYSTAL_MIN_DIST_WALLS: 60,
        /** Distancia m├â┬¡nima entre cristales (centro a centro, en cualquier direcci├â┬│n) */
        CRYSTAL_MIN_DIST_BETWEEN: 110,
        /** Zona central del campo donde se generan los cristales (m├â┬¡n X) */
        CRYSTAL_ZONE_X_MIN: 260,
        /** Zona central del campo donde se generan los cristales (m├â┬íx X) */
        CRYSTAL_ZONE_X_MAX: 540,
        /** Zona central del campo donde se generan los cristales (m├â┬¡n Y) */
        CRYSTAL_ZONE_Y_MIN: 140,
        /** Zona central del campo donde se generan los cristales (m├â┬íx Y) */
        CRYSTAL_ZONE_Y_MAX: 460,
        /** Color base del hielo */
        COLOR: 0x00ffff,
        /** Color del resplandor (glow) */
        GLOW_COLOR: 0x88ffff,
    },
    TANNHAUSER: {
        /** Velocidad del saque en l├â┬¡nea recta (px/s) */
        SERVE_SPEED: 500,
        /** ├â┬üngulo m├â┬íximo de inclinaci├â┬│n del saque (rad) ├óÔÇ░╦å 8.6├é┬░ */
        MAX_ANGLE: 0.15,
        /** Color del carril visual */
        RAIL_COLOR: 0x00ffff,
    },
    YELLOW: {
        /** ├â┬üngulo absoluto m├â┬íximo de la bola respecto a la horizontal (rad) ├óÔÇ░╦å 60├é┬░ */
        SPIN_MAX_ABS_ANGLE: 1.05,
        /** Velocidad de curvatura del Spin Serve (rad/s) */
        SPIN_CURVE_RATE: 1.6,
        /** Curvatura total m├â┬íxima del Spin Serve (rad) ├óÔÇ░╦å 26├é┬░ */
        SPIN_CURVE_MAX: 0.45,
        /** Duraci├â┬│n m├â┬íxima de seguridad del Spin Serve (ms) */
        SPIN_MAX_DURATION_MS: 3000,
        /** Color del efecto de giro */
        SPIN_COLOR: 0xffe600,
        /** El clon se genera al inicio de la partida y permanece activo */
        /** Posici├â┬│n X del clon cuando pertenece a P1 */
        SYNCHRO_X_P1: 300,
        /** Posici├â┬│n X del clon cuando pertenece a P2 */
        SYNCHRO_X_P2: 500,
        /** Factor de velocidad del clon respecto a la paleta due├â┬▒a */
        SYNCHRO_SPEED_FACTOR: 1,
        /** Color del clon y de su aura */
        SYNCHRO_COLOR: 0xffe600,
        /** ├â┬üngulo m├â┬¡nimo del arco de la Moon Volley (rad) ├óÔÇ░╦å 44.7├é┬░ */
        MOON_VOLLEY_MIN_ANGLE: 0.78,
        /** ├â┬üngulo m├â┬íximo del arco de la Moon Volley (rad) ├óÔÇ░╦å 54.4├é┬░ */
        MOON_VOLLEY_MAX_ANGLE: 0.95,
        /** Velocidad de giro descendente del arco (rad/s) */
        MOON_VOLLEY_CURVE_RATE: 0.9,
        /** Duraci├â┬│n m├â┬íxima de seguridad de la Moon Volley (ms) */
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
        /** Duraci├│n (ms) de cada latigazo/barrido del Habu. */
        HABU_SWEEP_DURATION_MS: 220,
        /** Velocidad vertical pico (px/s) de cada barrido serpenteante. */
        HABU_SWEEP_SPEED: 780,
        /** Incremento de velocidad media al activar Habu. */
        HABU_SPEED_BOOST: 0.08,
        /** Velocidad media m├íxima hacia el rival mientras Habu est├í activo. */
        HABU_MAX_FORWARD_SPEED: 500,
        /** Velocidad m├íxima permitida mientras Habu est├í activo. */
        HABU_MAX_VELOCITY: 1600,
        /** Puntos m├íximos de la estela amarilla del Habu. */
        HABU_TRAIL_POINTS: 90,
        /** Color del halo luminoso del Habu. */
        HABU_TRAIL_COLOR: 0xffe033,
        /** Color del n├║cleo brillante de la estela. */
        HABU_TRAIL_CORE_COLOR: 0xffffdd,
        /** Duraci├│n (ms) del destello estelar en cada giro brusco. */
        HABU_FLASH_DURATION_MS: 420,
        SHUKUCHIHO_SPEED_BOOST: 0.30,
        BIG_BANG_RETURN_SLOW: 0.20,
        /** Boost de velocidad del Big Bang al rebotar en pared. */
        BIG_BANG_WALL_SPEED_BOOST: 0.30,
        /** Colores del efecto visual cosmico del Big Bang. */
        BIG_BANG_COLOR: 0x9333ea,
        BIG_BANG_GLOW: 0xc084fc,
        BIG_BANG_ACCENT: 0xf472b6,
        BIG_BANG_CORE: 0xffffff
    },
    GRAY: {
        /** Boost pasivo de velocidad de la paleta gris (+20%). */
        PADDLE_SPEED_BOOST: 0.20,
        /** Boost de velocidad en los tiros de la paleta gris (+20%, heredado también por las bolas fantasma). */
        SHOT_SPEED_BOOST: 0.20,
        /** N├â┬║mero m├â┬íximo de bolas fantasma simult├â┬íneas. */
        DUPLICATE_MAX: 5,
        /** Duraci├â┬│n de cada bola fantasma (ms). */
        DUPLICATE_LIFETIME_MS: 1200,
        /** Tramo final de desvanecido (ms). */
        DUPLICATE_FADE_MS: 400,
        /** Bolas fantasma invocadas por cada golpe de la paleta gris (4 + la real = 5 en pantalla). */
        DUPLICATE_SPAWN_PER_HIT: 4,
        /** Dispersi├â┬│n angular entre fantasmas (rad). */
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
        /** Radio (px) del bucle de Entaku Shot (misma geometr├¡a que Habu). */
        ENTAKU_LOOP_RADIUS: 62,
        /** Fuerza del bucle (>1 genera lazos; 2.0 da bucles amplios y redondos). */
        ENTAKU_LOOP_STRENGTH: 1.5,
        /** Incremento de velocidad media al activar Entaku Shot. */
        ENTAKU_SPEED_BOOST: 5.0,
        /** Velocidad media m├íxima hacia el rival mientras Entaku Shot est├í activo. */
        ENTAKU_MAX_FORWARD_SPEED: 600,
        /** Velocidad m├íxima permitida mientras Entaku Shot est├í activo. */
        ENTAKU_MAX_VELOCITY: 1600,
        /** Puntos m├íximos de la estela dorada/naranja. */
        ENTAKU_TRAIL_POINTS: 120,
        /** Color del halo de la estela del Entaku Shot. */
        ENTAKU_TRAIL_COLOR: 0xffa500,
        /** Color del n├║cleo brillante de la estela. */
        ENTAKU_TRAIL_CORE_COLOR: 0xffe699
    },
    BLACK: {
        /** Fu: boost de velocidad si la negra hace el primer golpe del saque (+30%). */
        FU_SERVE_SPEED_BOOST: 0.30,
        /** Fu: duracion del corte de viento al golpear el saque (ms). */
        FU_WIND_DURATION_MS: 520,
        /** Fu: color exterior de las estelas de viento. */
        FU_WIND_OUTER: 0x9ca3af,
        /** Fu: color interior de las estelas de viento. */
        FU_WIND_MID: 0xd1d5db,
        /** Fu: color del nucleo del corte. */
        FU_WIND_CORE: 0xffffff,
        /** Ka: boost de velocidad en tiros normales (no saque) (+20%). */
        KA_SHOT_SPEED_BOOST: 0.20,
        /** Ka: reducci├│n de potencia de efectos del oponente mientras est├í debilitado (15%). */
        KA_WEAKEN_POWER_REDUCTION: 0.15,
        /** Ka: duraci├│n del debilitamiento al rival (ms). */
        KA_WEAKEN_DURATION_MS: 3000,
        /** Ka: zona central de la paleta que activa Ka (0 = centro, 1 = borde). 0.40 = 40% central. */
        KA_CENTER_THRESHOLD: 0.40,
        /** Ka: desviacion angular aplicada al activar (grados). */
        KA_ANGLE_DEG: 15,
        /** Rai: ventana de doble toque (ms). */
        RAI_DOUBLE_TAP_WINDOW_MS: 400,
        /** Rai: duraci├│n del efecto visual de rayo (ms). */
        RAI_LIGHTNING_DURATION_MS: 500,
        /** Rai: color principal del rayo (cian ne├│n). */
        RAI_LIGHTNING_COLOR: 0x00ffff,
        /** Rai: color del n├║cleo brillante del rayo. */
        RAI_LIGHTNING_CORE: 0xffffff,
        /** Rai: ventana para ejecutar el tiro potenciado tras teletransportarse (ms). */
        RAI_SHOT_WINDOW_MS: 900,
        /** Rai: boost de velocidad del tiro potenciado tras teletransportarse (+300%). */
        RAI_SHOT_SPEED_BOOST: 3.0,
        /** Rai: base de reducci├│n al devolver (se mantiene aparte por ajuste temporal). */
        RAI_SHOT_RETURN_BOOST: 0.50,
        /** Rai: usos m├íximos por partido. */
        RAI_MAX_USES: 14
    },
    WHITE: {
        /** Rai (paleta blanca): usos m├íximos por partido. */
        RAI_MAX_USES: 4,
        /** Rai (paleta blanca): ventana de doble toque (ms). */
        RAI_DOUBLE_TAP_WINDOW_MS: 400
        // El rayo visual y el Rai Shot (+300%) reutilizan las constantes
        // BLACK.RAI_LIGHTNING_* y BLACK.RAI_SHOT_*: es el mismo Rai.
    },
    DARK_GREEN: {
        /** Teni Muh┼ì No Kiwami: +20% velocidad pasiva de la paleta (como Star Bible). */
        PADDLE_SPEED_BOOST: 0.20,
        /** Teni Muh┼ì No Kiwami: +30% velocidad en tiros normales (como Star Bible). */
        SHOT_SPEED_BOOST: 0.30,
        /** Clone Technique: m├íximo de clones simult├íneos. */
        CLONE_MAX: 4,
        /** Clone Technique: margen m├¡nimo desde bordes superior/inferior. */
        CLONE_MARGIN_Y: 70,
        /** Clone Technique: margen m├¡nimo desde la l├¡nea central. */
        CLONE_CENTER_MARGIN: 70,
        /** Clone Technique: a partir de este tiempo, cada golpe del rival crea 2 clones (ms). */
        DOUBLE_CLONE_AFTER_MS: 40000,
        /** Clone Technique: a partir de este tiempo, al devolver se crea un clon en nuestra posicion (ms). */
        ECHO_CLONE_AFTER_MS: 20000,
        /** Clone Technique: espacio libre minimo (px) entre bordes de clones y de la paleta original. */
        CLONE_MIN_GAP: 40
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
        /** Yips: milisegundos para apagar m·sica y SFX. */
        YIPS_SILENCE_AFTER_MS: 20000,
        /** Yips: duraci¾n del parpadeo tipo ojo (ms). */
        YIPS_BLINK_DURATION_MS: 700
    }
};
