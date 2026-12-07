import { test, expect } from '@playwright/test';

/**
 * REGRESIÓN DE SEGURIDAD (CSP + fuente autoalojada):
 * - La CSP del <meta> no debe producir violaciones ni bloquear Phaser.
 * - No debe haber peticiones a orígenes externos (Google Fonts eliminado).
 * - "Press Start 2P" debe servirse desde el propio origen.
 * Se comprueba tanto en el menú como dentro de una partida (render WebGL).
 */
test.describe('SEGURIDAD — CSP, fuente local y cero orígenes externos', () => {
  test('Menú y partida sin violaciones de CSP ni peticiones externas', async ({ page }) => {
    test.setTimeout(90000);

    const requests: string[] = [];
    const cspErrors: string[] = [];
    const pageErrors: string[] = [];
    const allLogs: string[] = [];

    page.on('request', (r) => requests.push(r.url()));
    page.on('console', (msg) => {
      const text = msg.text();
      allLogs.push(text);
      if (msg.type() === 'error' && /content security policy|refused to/i.test(text)) {
        cspErrors.push(text);
      }
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('http://localhost:8081');
    const canvas = page.locator('#game-container canvas');
    await expect(canvas).toBeVisible({ timeout: 30000 });
    await page.waitForTimeout(2500);

    // La fuente se carga en el menú (lo usa el título/menús)
    await page.evaluate(() => document.fonts.ready);
    const fontOk = await page.evaluate(() => document.fonts.check('16px "Press Start 2P"'));
    expect(fontOk, 'Press Start 2P debe estar disponible').toBe(true);
    const fontRequests = requests.filter((u) => u.includes('/fonts/'));
    expect(fontRequests.length, 'la fuente debe servirse desde el propio origen').toBeGreaterThan(0);

    expect(cspErrors, `violaciones CSP: ${JSON.stringify(cspErrors)}`).toEqual([]);

    // Entrar a una partida 1P para ejercitar Phaser dentro de la CSP
    await page.keyboard.press('Enter');
    await page.waitForTimeout(700);
    for (let i = 0; i < 6 && !allLogs.some((t) => t.includes('[Game] create terminado')); i++) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(700);
    }
    await page.waitForTimeout(3800);

    // Ninguna petición debe ir a un origen externo
    const external = requests.filter((u) => {
      try {
        const { origin } = new URL(u);
        return origin !== 'http://localhost:8081' && origin !== 'null';
      } catch {
        return false;
      }
    });
    expect(external, `peticiones externas: ${JSON.stringify(external)}`).toEqual([]);

    expect(cspErrors, `violaciones CSP en partida: ${JSON.stringify(cspErrors)}`).toEqual([]);
    expect(pageErrors, `errores JS: ${JSON.stringify(pageErrors)}`).toEqual([]);
    expect(await canvas.isVisible()).toBe(true);
  });
});
