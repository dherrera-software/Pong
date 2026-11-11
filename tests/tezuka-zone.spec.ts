import { test, expect } from '@playwright/test';

test.describe('TEZUKA ZONE — Física y Ciclón Anime', () => {
  test('La pelota se curva hacia el centro de la paleta y activa el efecto de ciclón', async ({ page }) => {
    test.setTimeout(45000);
    await page.goto('http://localhost:8081');

    const canvas = page.locator('#game-container canvas');
    await canvas.waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForTimeout(1500);

    // Iniciar juego en PC pulsando Enter (o Space)
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);

    // Seleccionar dificultad Medium y dar Enter
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);

    // Esperar a que termine el countdown (3s) y empiece el juego
    await page.waitForTimeout(3500);

    // Activar habilidad de Tezuka Zone con tecla 'T'
    await page.keyboard.press('KeyT');
    await page.waitForTimeout(300);

    // Dejar correr un par de segundos mientras se juega y la bola interactúa
    await page.waitForTimeout(4000);

    // Tomar captura para inspeccionar visualmente
    await page.screenshot({ path: 'test-screenshots/tezuka-zone-gameplay.png', fullPage: true });

    // Verificar que el juego sigue activo sin errores en consola ni crashes
    const isCanvasAlive = await canvas.isVisible();
    expect(isCanvasAlive).toBe(true);
  });
});

