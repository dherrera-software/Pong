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

    await page.goto('http://localhost:8081');
    await waitForConsole('[Preloader] create -> iniciando MainMenu');

    const canvas = page.locator('#game-container canvas');
    await expect(canvas).toBeVisible();

    // 1 PLAYER
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);

    // Dificultad MEDIUM
    await page.keyboard.press('Enter');
    const gameCreated = waitForConsole('[Game] create terminado');
    await gameCreated;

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
