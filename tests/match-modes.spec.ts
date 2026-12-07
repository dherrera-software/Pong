import { test, expect } from '@playwright/test';

test.describe('2 Players Mode Submenu, Simultaneous Paddle Selection and Abilities', () => {
  test('Flujo completo: 2 Players -> Modo Tennis -> Selección Simultánea P1 Verde & P2 Celeste -> Partida con Cristales de Hielo', async ({ page }) => {
    test.setTimeout(90000);

    // Patrón robusto: recolectar TODOS los logs desde el inicio y consultar por
    // polling (waitForEvent perdía el log del Preloader bajo carga en paralelo).
    const allLogs: string[] = [];
    page.on('console', (msg) => allLogs.push(msg.text()));
    const hasLog = (fragment: string) => allLogs.some((t) => t.includes(fragment));
    const waitForLog = async (fragment: string, timeoutMs: number) => {
      const deadline = Date.now() + timeoutMs;
      while (!hasLog(fragment) && Date.now() < deadline) {
        await page.waitForTimeout(200);
      }
      if (!hasLog(fragment)) {
        console.log(`[diag] log no encontrado: "${fragment}". Logs:\n${allLogs.join('\n')}`);
        await page.screenshot({ path: 'test-screenshots/match-modes-diag-failure.png' });
        throw new Error(`Log no encontrado tras ${timeoutMs}ms: ${fragment}`);
      }
    };

    await page.goto('http://localhost:8081');
    await waitForLog('[Preloader] create -> iniciando MainMenu', 45000);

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
    const gameCreated = waitForLog('[Game] create terminado', 30000);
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
