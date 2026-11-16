export const ABILITIES = {
    ICE: {
        /** Número de cristales siempre activos en cancha (reducido a 3 según pedido) */
        CRYSTAL_COUNT: 3,
        /** Radio de colisión del cristal (px) - aumentado para facilitar el impacto */
        CRYSTAL_RADIUS: 18,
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
};
