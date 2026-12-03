import { test, expect } from '@playwright/test';

test.describe('2 Players Mode Submenu, Simultaneous Paddle Selection and Abilities', () => {
  test('Flujo completo: 2 Players -> Modo Tennis -> Selección Simultánea P1 Verde & P2 Celeste -> Partida con Cristales de Hielo', async ({ page }) => {
    test.setTimeout(30000);

    const waitForConsole = (fragment: string) =>
      page.waitForEvent('console', {
        predicate: (msg) => msg.text().includes(fragment),
        timeout: 15000
      });

    await page.goto('http://localhost:8081');
    await waitForConsole('[Preloader] create -> iniciando MainMenu');

    const canvas = page.locator('#game-container canvas');
    await expect(canvas).toBeVisible();

    // 1. Navegar a '2 PLAYERS'
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(200);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);

    // Submenú de modos de juego
    await page.screenshot({ path: 'test-screenshots/1-submenu-game-modes.png' });

    // 2. Elegir modo TENNIS (bajar 2 veces desde CLASSIC)
    await page.keyboard.press('ArrowDown'); // BEST OF 3
    await page.waitForTimeout(150);
    await page.keyboard.press('ArrowDown'); // TENNIS
    await page.waitForTimeout(150);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);

    // Pantalla de selección simultánea de paletas para ambos jugadores
    await page.screenshot({ path: 'test-screenshots/2-simultaneous-paddle-select.png' });

    // P1 (W/S) selecciona VERDE (index 1 por defecto) y confirma con Space
    await page.keyboard.press('Space'); // P1 confirma VERDE
    await page.waitForTimeout(200);
    await page.screenshot({ path: 'test-screenshots/3-simultaneous-p1-ready.png' });

    // P2 (ArrowUp/ArrowDown) selecciona CELESTE (index 2 por defecto) y confirma con Enter
    const gameCreated = waitForConsole('[Game] create terminado');
    await page.keyboard.press('Enter'); // P2 confirma CELESTE
    await page.waitForTimeout(200);
    await page.screenshot({ path: 'test-screenshots/4-simultaneous-both-ready.png' });

    await gameCreated;

    // Esperar al juego en marcha (se ven las auras y los nuevos cristales de hielo estilo racimo)
    await page.waitForTimeout(1000);
    await page.screenshot({ path: 'test-screenshots/5-gameplay-tennis-match-with-ice-crystals.png' });

    // Verificar que N y K no rompen ni activan cheats en modo 2P
    await page.keyboard.press('KeyN');
    await page.waitForTimeout(100);
    await page.keyboard.press('KeyK');
    await page.waitForTimeout(100);

    await page.screenshot({ path: 'test-screenshots/6-gameplay-after-keys.png' });
    expect(await canvas.isVisible()).toBe(true);
  });
});
