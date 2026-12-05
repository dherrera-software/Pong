import type { CpuPaddleChoice } from '../types';

export const CPU_PADDLE_CHOICES: readonly CpuPaddleChoice[] = [
    'null',
    'white',
    'green',
    'cyan',
    'yellow',
    'pink',
    'purple',
    'orange',
    'red'
];

export const CPU_PADDLE_LABELS: Record<CpuPaddleChoice, string> = {
    null: 'NULL',
    white: 'WHITE',
    green: 'GREEN',
    cyan: 'CYAN',
    yellow: 'YELLOW',
    pink: 'PINK',
    purple: 'PURPLE',
    orange: 'ORANGE',
    red: 'RED'
};

export const ABILITIES = {
    ICE: {
        /** Número de cristales siempre activos en cancha */
        CRYSTAL_COUNT: 7,
        /** Radio de colisión del cristal (px) - 15% más pequeño que el tamaño anterior */
        CRYSTAL_RADIUS: 20,
        /** Tiempo que el rival permanece congelado (ms) */
        FREEZE_DURATION_MS: 1000,
        /** Tiempo de retraso para regenerar los cristales tras romperse todos (ms) */
        RESPAWN_DELAY_MS: 2000,
        /** Distancia mínima al generar un cristal respecto a la bola */
        CRYSTAL_MIN_DIST_BALL: 140,
        /** Distancia mínima respecto a las paletas */
        CRYSTAL_MIN_DIST_PADDLES: 100,
        /** Distancia mínima respecto a los bordes del campo */
        CRYSTAL_MIN_DIST_WALLS: 60,
        /** Distancia mínima entre cristales (centro a centro, en cualquier dirección) */
        CRYSTAL_MIN_DIST_BETWEEN: 110,
        /** Zona central del campo donde se generan los cristales (mín X) */
        CRYSTAL_ZONE_X_MIN: 260,
        /** Zona central del campo donde se generan los cristales (máx X) */
        CRYSTAL_ZONE_X_MAX: 540,
        /** Zona central del campo donde se generan los cristales (mín Y) */
        CRYSTAL_ZONE_Y_MIN: 140,
        /** Zona central del campo donde se generan los cristales (máx Y) */
        CRYSTAL_ZONE_Y_MAX: 460,
        /** Color base del hielo */
        COLOR: 0x00ffff,
        /** Color del resplandor (glow) */
        GLOW_COLOR: 0x88ffff,
    },
    TANNHAUSER: {
        /** Velocidad del saque en línea recta (px/s) */
        SERVE_SPEED: 500,
        /** Ángulo máximo de inclinación del saque (rad) ≈ 8.6° */
        MAX_ANGLE: 0.15,
        /** Color del carril visual */
        RAIL_COLOR: 0x00ffff,
    },
    YELLOW: {
        /** Ángulo absoluto máximo de la bola respecto a la horizontal (rad) ≈ 60° */
        SPIN_MAX_ABS_ANGLE: 1.05,
        /** Velocidad de curvatura del Spin Serve (rad/s) */
        SPIN_CURVE_RATE: 1.6,
        /** Curvatura total máxima del Spin Serve (rad) ≈ 26° */
        SPIN_CURVE_MAX: 0.45,
        /** Duración máxima de seguridad del Spin Serve (ms) */
        SPIN_MAX_DURATION_MS: 3000,
        /** Color del efecto de giro */
        SPIN_COLOR: 0xffe600,
        /** El clon se genera al inicio de la partida y permanece activo */
        /** Posición X del clon cuando pertenece a P1 */
        SYNCHRO_X_P1: 300,
        /** Posición X del clon cuando pertenece a P2 */
        SYNCHRO_X_P2: 500,
        /** Factor de velocidad del clon respecto a la paleta dueña */
        SYNCHRO_SPEED_FACTOR: 1,
        /** Color del clon y de su aura */
        SYNCHRO_COLOR: 0xffe600,
        /** Ángulo mínimo del arco de la Moon Volley (rad) ≈ 44.7° */
        MOON_VOLLEY_MIN_ANGLE: 0.78,
        /** Ángulo máximo del arco de la Moon Volley (rad) ≈ 54.4° */
        MOON_VOLLEY_MAX_ANGLE: 0.95,
        /** Velocidad de giro descendente del arco (rad/s) */
        MOON_VOLLEY_CURVE_RATE: 0.9,
        /** Duración máxima de seguridad de la Moon Volley (ms) */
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
        /** Radio (px) del bucle que dibuja el Habu. */
        HABU_LOOP_RADIUS: 62,
        /** Fuerza del bucle (>1 genera lazos; 2.0 da bucles amplios y redondos). */
        HABU_LOOP_STRENGTH: 2.0,
        /** Incremento de velocidad media al activar Habu. */
        HABU_SPEED_BOOST: 0.20,
        /** Velocidad media máxima hacia el rival mientras Habu está activo. */
        HABU_MAX_FORWARD_SPEED: 480,
        /** Velocidad máxima permitida mientras Habu está activo. */
        HABU_MAX_VELOCITY: 1600,
        /** Puntos máximos de la estela dorada. */
        HABU_TRAIL_POINTS: 120,
        /** Color de la estela dorada del Habu. */
        HABU_TRAIL_COLOR: 0xffc23d,
        /** Color del núcleo brillante de la estela. */
        HABU_TRAIL_CORE_COLOR: 0xfff3b0,
        SHUKUCHIHO_SPEED_BOOST: 0.30,
        BIG_BANG_RETURN_SLOW: 0.20
    }
};