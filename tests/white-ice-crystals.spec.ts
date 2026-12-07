import { test, expect } from '@playwright/test';

/**
 * WORLD OF ICE DE LA PALETA BLANCA — capturas de sondeo.
 * La habilidad oculta rueda de forma aleatoria, así que se muestrea la cancha
 * cada 700 ms para capturar frames con cristales y comprobar visualmente que
 * la paleta blanca genera 4 cristales (la celeste mantiene 7).
 */
test.describe('WORLD OF ICE PALETA BLANCA — 4 cristales en cancha', () => {
  test('Sondeo de cancha con la paleta blanca activa', async ({ page }) => {
    test.setTimeout(120000);

    const allLogs: string[] = [];
    const iceLogs: string[] = [];
    page.on('console', (msg) => {
      const text = msg.text();
      allLogs.push(text);
      if (text.includes('[Ice]')) iceLogs.push(text);
    });
    const hasLog = (fragment: string) => allLogs.some((t) => t.includes(fragment));

    const waitForConsole = (fragment: string) =>
      page.waitForEvent('console', {
        predicate: (msg) => msg.text().includes(fragment),
        timeout: 30000
      });

    // Listener registrado ANTES del goto (evita perder el log con suite en paralelo).
    const preloaderReady = waitForConsole('[Preloader] create -> iniciando MainMenu');
    await page.goto('http://localhost:8081');
    await preloaderReady;

    const canvas = page.locator('#game-container canvas');
    await expect(canvas).toBeVisible();

    // 1 PLAYER -> dificultad (reintento por cooldown del menú)
    await page.keyboard.press('Enter');
    await page.waitForTimeout(700);
    for (let i = 0; i < 6 && !hasLog('[Game] create terminado'); i++) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(700);
    }
    expect(hasLog('[Game] create terminado')).toBe(true);

    // Atajo R: paleta blanca aleatoria para P1
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(3800); // fin del countdown

    // Sondeo: la habilidad rueda en cada punto y en cada golpe del rival
    for (let i = 0; i < 18; i++) {
      await page.screenshot({ path: `test-screenshots/white-ice-poll-${String(i).padStart(2, '0')}.png` });
      await page.waitForTimeout(700);
    }

    console.log('Ice logs:', JSON.stringify(iceLogs, null, 2));
    expect(await canvas.isVisible()).toBe(true);
  });
});
