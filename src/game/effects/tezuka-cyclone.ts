import { PADDLE_WIDTH } from '../config/gameplay';

/**
 * Efecto visual "Tezuka Cyclone Vortex" inspirado en la Tezuka Zone de Prince of Tennis.
 * Representa un ciclón de viento arremolinado en perspectiva con brazos espirales,
 * anillos de presión orbitales y líneas de succión que atraen la pelota hacia el
 * centro de la paleta.
 */
export class TezukaCycloneEffect
{
    private container: Phaser.GameObjects.Container;
    private vortexGraphics: Phaser.GameObjects.Graphics;
    private ballVortexGraphics: Phaser.GameObjects.Graphics;
    private pulseGraphics: Phaser.GameObjects.Graphics;
    private vortexAngle: number = 0;
    private ballSpinAngle: number = 0;
    private pulseActive: boolean = false;
    private pulseRadius: number = 0;
    private pulseAlpha: number = 0;

    constructor (scene: Phaser.Scene)
    {
        this.vortexGraphics = scene.add.graphics();
        this.pulseGraphics = scene.add.graphics();
        this.ballVortexGraphics = scene.add.graphics();

        this.container = scene.add.container(0, 0, [
            this.pulseGraphics,
            this.vortexGraphics,
            this.ballVortexGraphics
        ]);

        // Profundidad por encima del fondo y paletas, debajo del HUD
        this.container.setDepth(2);
        this.container.setVisible(false);
    }

    /**
     * Dispara un pulso / onda de choque inicial cuando la pelota entra en el radio.
     */
    public triggerEntryPulse (startX: number, startY: number): void
    {
        this.pulseActive = true;
        this.pulseRadius = 20;
        this.pulseAlpha = 0.9;
        this.pulseGraphics.setPosition(startX, startY);
    }

    /**
     * Actualiza el efecto cada frame.
     * @param paddle Paleta que posee la Tezuka Zone
     * @param ball Pelota del juego
     * @param proximity Factor de proximidad (0 = fuera/borde, 1 = centro de la paleta)
     * @param delta Milisegundos transcurridos en el frame
     * @param influenceWidth Radio máximo de atracción
     */
    public update (
        paddle: Phaser.Physics.Arcade.Image,
        ball: Phaser.Physics.Arcade.Image,
        proximity: number,
        delta: number,
        influenceWidth: number = 280
    ): void
    {
        if (proximity <= 0)
        {
            if (this.container.visible)
            {
                this.clear();
                this.container.setVisible(false);
            }
            return;
        }

        this.container.setVisible(true);

        const dt = Math.min(Math.max(delta, 0), 50) / 1000;

        // El ciclón gira más rápido conforme la pelota está más cerca del centro
        // (De ~3.5 rad/s en el borde exterior hasta ~18 rad/s en el centro)
        const spinSpeed = 3.5 + (15.0 * Math.pow(proximity, 1.4));
        this.vortexAngle += spinSpeed * dt;
        this.ballSpinAngle += (spinSpeed * 1.5) * dt;

        const faceX = paddle.x + (PADDLE_WIDTH / 2);
        const centerY = paddle.y;

        // Dibujar el Ciclón alrededor de la paleta
        this.drawCyclone(faceX, centerY, proximity, influenceWidth);

        // Dibujar vórtice y corrientes de succión conectando la pelota al centro
        this.drawBallSuction(faceX, centerY, ball.x, ball.y, proximity);

        // Actualizar onda de choque expansiva
        this.updatePulse(dt, influenceWidth);
    }

    private drawCyclone (
        centerX: number,
        centerY: number,
        proximity: number,
        influenceWidth: number
    ): void
    {
        const g = this.vortexGraphics;
        g.clear();

        // Perspectiva elíptica (como el viento rasante en el suelo del anime)
        const aspectY = 0.68;
        const baseAlpha = 0.25 + (0.75 * proximity);

        // 1. Núcleo / Ojo de la Tormenta en el centro de la paleta
        const coreRadius = 18 + (10 * proximity);
        g.fillStyle(0x00ffff, 0.15 * baseAlpha);
        g.fillEllipse(centerX, centerY, coreRadius * 2.2, coreRadius * 2.2 * aspectY);
        g.fillStyle(0xffffff, 0.45 * baseAlpha);
        g.fillEllipse(centerX, centerY, coreRadius * 1.1, coreRadius * 1.1 * aspectY);

        // 2. Brazos Espirales del Ciclón (3 brazos grandes de viento, como en el anime)
        const armCount = 3;
        const maxRadius = influenceWidth * (0.65 + (0.35 * proximity));
        const minRadius = 16;
        const stepsPerArm = 24;

        for (let i = 0; i < armCount; i++)
        {
            const armStartAngle = this.vortexAngle + ((Math.PI * 2 / armCount) * i);

            // Trazar el brazo exterior (viento blanco/cian difuso)
            g.lineStyle(6 + (8 * proximity), 0x00ffff, 0.22 * baseAlpha);
            this.strokeSpiralArm(g, centerX, centerY, armStartAngle, minRadius, maxRadius, aspectY, stepsPerArm);

            // Trazar la cresta densa del brazo (filo blanco puro concentrado)
            g.lineStyle(2 + (3 * proximity), 0xffffff, 0.75 * baseAlpha);
            this.strokeSpiralArm(g, centerX, centerY, armStartAngle + 0.08, minRadius + 5, maxRadius * 0.95, aspectY, stepsPerArm);

            // Segundo filo sutil de energía
            g.lineStyle(1.5, 0x88ffff, 0.5 * baseAlpha);
            this.strokeSpiralArm(g, centerX, centerY, armStartAngle - 0.06, minRadius, maxRadius * 0.82, aspectY, stepsPerArm);
        }

        // 3. Anillos orbitales concéntricos de viento rápido (ráfagas cortadas)
        const ringRadii = [ 50, 110, 180, 240 ];
        for (let r = 0; r < ringRadii.length; r++)
        {
            const radius = ringRadii[r] * (0.8 + (0.2 * proximity));
            if (radius > influenceWidth * 1.05) continue;

            const ringAlpha = (0.28 - (r * 0.05)) * baseAlpha;
            g.lineStyle(1.5 + (1 * proximity), r % 2 === 0 ? 0xffffff : 0x00ffff, Math.max(0.08, ringAlpha));

            // Arcos orbitales rotatorios
            const arcOffset = this.vortexAngle * (1.2 + (r * 0.25)) + (r * 1.1);
            this.strokeEllipticalArc(g, centerX, centerY, radius, radius * aspectY, arcOffset, arcOffset + 1.4);
            this.strokeEllipticalArc(g, centerX, centerY, radius, radius * aspectY, arcOffset + Math.PI, arcOffset + Math.PI + 1.4);
        }
    }

    private strokeSpiralArm (
        g: Phaser.GameObjects.Graphics,
        cx: number,
        cy: number,
        startAngle: number,
        rMin: number,
        rMax: number,
        aspectY: number,
        steps: number
    ): void
    {
        g.beginPath();
        for (let s = 0; s <= steps; s++)
        {
            const t = s / steps;
            // Curvatura espiral logarítmica/arquimediana hacia afuera
            const curl = 2.1 * Math.pow(t, 0.9);
            const angle = startAngle + curl;
            const r = rMin + ((rMax - rMin) * Math.pow(t, 0.85));

            const px = cx + (Math.cos(angle) * r);
            const py = cy + (Math.sin(angle) * r * aspectY);

            if (s === 0)
            {
                g.moveTo(px, py);
            }
            else
            {
                g.lineTo(px, py);
            }
        }
        g.strokePath();
    }

    private strokeEllipticalArc (
        g: Phaser.GameObjects.Graphics,
        cx: number,
        cy: number,
        rx: number,
        ry: number,
        startAngle: number,
        endAngle: number
    ): void
    {
        const steps = 16;
        g.beginPath();
        for (let s = 0; s <= steps; s++)
        {
            const a = startAngle + ((endAngle - startAngle) * (s / steps));
            const px = cx + (Math.cos(a) * rx);
            const py = cy + (Math.sin(a) * ry);
            if (s === 0)
            {
                g.moveTo(px, py);
            }
            else
            {
                g.lineTo(px, py);
            }
        }
        g.strokePath();
    }

    private drawBallSuction (
        paddleX: number,
        paddleY: number,
        ballX: number,
        ballY: number,
        proximity: number
    ): void
    {
        const bg = this.ballVortexGraphics;
        bg.clear();

        const baseAlpha = 0.3 + (0.7 * proximity);

        // 1. Corrientes de aire curvadas que succionan desde la pelota hacia la paleta
        const midX = (ballX + paddleX) / 2;
        // Curvatura del flujo de aire hacia el centro
        const curveOffset = (paddleY - ballY) * 0.45;
        const midY = ((ballY + paddleY) / 2) + curveOffset;

        bg.lineStyle(3 + (3 * proximity), 0x00ffff, 0.4 * baseAlpha);
        bg.beginPath();
        bg.moveTo(ballX, ballY);
        // Curva cuadrática hacia el centro de la paleta
        this.strokeQuadraticCurve(bg, ballX, ballY, midX, midY, paddleX, paddleY);
        bg.strokePath();

        bg.lineStyle(1.5, 0xffffff, 0.8 * baseAlpha);
        bg.beginPath();
        bg.moveTo(ballX, ballY);
        this.strokeQuadraticCurve(bg, ballX, ballY, midX, midY - 6, paddleX, paddleY);
        bg.strokePath();

        // 2. Mini-ciclón / aura de efecto alrededor de la propia pelota
        const ballSpinRadius = 14 + (8 * proximity);
        bg.fillStyle(0x00ffff, 0.25 * baseAlpha);
        bg.fillCircle(ballX, ballY, ballSpinRadius);
        bg.fillStyle(0xffffff, 0.55 * baseAlpha);
        bg.fillCircle(ballX, ballY, 8 + (3 * proximity));

        // Rastro espiral de giro de la bola (2 remolinos girando alrededor de la bola)
        bg.lineStyle(2, 0xffffff, 0.8 * baseAlpha);
        for (let k = 0; k < 2; k++)
        {
            const offset = this.ballSpinAngle + (Math.PI * k);
            bg.beginPath();
            for (let s = 0; s <= 10; s++)
            {
                const t = s / 10;
                const a = offset + (t * 2.2);
                const r = 5 + ((ballSpinRadius - 5) * t);
                const px = ballX + (Math.cos(a) * r);
                const py = ballY + (Math.sin(a) * r);
                if (s === 0)
                {
                    bg.moveTo(px, py);
                }
                else
                {
                    bg.lineTo(px, py);
                }
            }
            bg.strokePath();
        }
    }

    private strokeQuadraticCurve (
        g: Phaser.GameObjects.Graphics,
        x0: number,
        y0: number,
        cx: number,
        cy: number,
        x1: number,
        y1: number
    ): void
    {
        const steps = 18;
        for (let i = 1; i <= steps; i++)
        {
            const t = i / steps;
            const oneMinusT = 1 - t;
            const x = (oneMinusT * oneMinusT * x0) + (2 * oneMinusT * t * cx) + (t * t * x1);
            const y = (oneMinusT * oneMinusT * y0) + (2 * oneMinusT * t * cy) + (t * t * y1);
            g.lineTo(x, y);
        }
    }

    private updatePulse (dt: number, maxRadius: number): void
    {
        if (!this.pulseActive)
        {
            return;
        }

        this.pulseRadius += (maxRadius * 2.8) * dt;
        this.pulseAlpha -= 1.8 * dt;

        this.pulseGraphics.clear();

        if (this.pulseAlpha <= 0 || this.pulseRadius >= maxRadius * 1.1)
        {
            this.pulseActive = false;
            this.pulseAlpha = 0;
            return;
        }

        this.pulseGraphics.lineStyle(3, 0x00ffff, this.pulseAlpha);
        this.pulseGraphics.strokeEllipse(0, 0, this.pulseRadius * 2, this.pulseRadius * 2 * 0.68);
        this.pulseGraphics.lineStyle(1.5, 0xffffff, this.pulseAlpha * 0.9);
        this.pulseGraphics.strokeEllipse(0, 0, this.pulseRadius * 1.8, this.pulseRadius * 1.8 * 0.68);
    }

    public clear (): void
    {
        this.vortexGraphics.clear();
        this.ballVortexGraphics.clear();
        this.pulseGraphics.clear();
        this.pulseActive = false;
        this.pulseAlpha = 0;
    }

    public destroy (): void
    {
        this.clear();
        this.container.destroy();
    }
}
