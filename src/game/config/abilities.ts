export const ABILITIES = {
    ICE: {
        /** Número de cristales siempre activos en cancha */
        CRYSTAL_COUNT: 5,
        /** Radio de colisión del cristal (px) - aumentado un 30% */
        CRYSTAL_RADIUS: 23.4,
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
        /** Distancia mínima entre cristales */
        CRYSTAL_MIN_DIST_BETWEEN: 90,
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
        /** Ángulo mínimo del saque oblicuo del Spin Serve (rad) ≈ 18.3° */
        SPIN_SERVE_MIN_ANGLE: 0.32,
        /** Ángulo máximo del saque oblicuo del Spin Serve (rad) ≈ 27.5° */
        SPIN_SERVE_MAX_ANGLE: 0.48,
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
    },
};
