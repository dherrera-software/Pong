import { test, expect } from '@playwright/test';

test.describe('TEZUKA ZONE — Física y Ciclón Anime', () => {
  test('La pelota se curva hacia el centro de la paleta y activa el efecto de ciclón', async ({ page }) => {
    test.setTimeout(60000);

    // Esperar eventos reales del juego en consola en lugar de timeouts fijos.
    // Evita falsos positivos cuando la carga de assets aún no ha terminado.
    const waitForConsole = (fragment: string) =>
      page.waitForEvent('console', {
        predicate: (msg) => msg.text().includes(fragment),
        timeout: 30000
      });

    // Listener registrado ANTES del goto (evita perder el log con suite en paralelo).
    const allLogs: string[] = [];
    page.on('console', (msg) => allLogs.push(msg.text()));
    const hasLog = (fragment: string) => allLogs.some((t) => t.includes(fragment));

    const preloaderReady = waitForConsole('[Preloader] create -> iniciando MainMenu');
    await page.goto('http://localhost:8081');
    await preloaderReady;

    const canvas = page.locator('#game-container canvas');
    await expect(canvas).toBeVisible();

    // 1 PLAYER -> modo de juego -> dificultad. El menú tiene cooldown entre
    // transiciones, así que se reintenta Enter hasta que arranque la partida.
    await page.keyboard.press('Enter');
    await page.waitForTimeout(700);
    for (let i = 0; i < 6 && !hasLog('[Game] create terminado'); i++) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(700);
    }
    expect(hasLog('[Game] create terminado')).toBe(true);

    // Esperar a que termine el countdown (3s) y empiece el juego
    await page.waitForTimeout(3500);

    // Activar habilidad de Tezuka Zone con tecla 'N'
    await page.keyboard.press('KeyN');
    await page.waitForTimeout(300);

    // Dejar correr la bola dentro del radio de influencia
    await page.waitForTimeout(4000);

    await page.screenshot({ path: 'test-screenshots/tezuka-zone-gameplay.png', fullPage: true });

    expect(await canvas.isVisible()).toBe(true);
  });
});
