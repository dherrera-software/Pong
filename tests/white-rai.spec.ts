import { test, expect } from '@playwright/test';

/**
 * RAI DE LA PALETA BLANCA:
 * - Doble toque W/S (ventana 400 ms) teletransporta en espejo vertical.
 * - Límite de 4 usos por partido: el 5.º intento debe quedar rechazado.
 * - Al usarlo se anula la habilidad aleatoria activa (Tezuka/World of Ice).
 * Se verifican los eventos por consola ([Rai] ...) y se guardan capturas
 * para inspección visual del rayo y de la posición de la paleta.
 */
test.describe('RAI PALETA BLANCA — teletransporte, límite de 4 usos y anulación', () => {
  test('Doble toque teletransporta exactamente 4 veces y anula la habilidad activa', async ({ page }) => {
    test.setTimeout(150000);

    const raiLogs: string[] = [];
    const allLogs: string[] = [];
    page.on('console', (msg) => {
      const text = msg.text();
      allLogs.push(text);
      if (text.includes('[Rai]')) raiLogs.push(text);
    });

    const hasLog = (fragment: string) => allLogs.some((t) => t.includes(fragment));

    const waitForConsole = (fragment: string) =>
      page.waitForEvent('console', {
        predicate: (msg) => msg.text().includes(fragment),
        timeout: 30000
      });

    const teleports = () => raiLogs.filter((l) => l.includes('teletransporte paleta blanca')).length;

    // Listener registrado ANTES del goto (evita perder el log con suite en paralelo).
    const preloaderReady = waitForConsole('[Preloader] create -> iniciando MainMenu');
    await page.goto('http://localhost:8081');
    await preloaderReady;

    const canvas = page.locator('#game-container canvas');
    await expect(canvas).toBeVisible();

    // 1 PLAYER -> dificultad. El menú tiene cooldown entre transiciones, así
    // que se reintenta Enter hasta que arranque la partida.
    await page.keyboard.press('Enter');
    await page.waitForTimeout(700);
    for (let i = 0; i < 6 && !hasLog('[Game] create terminado'); i++) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(700);
    }
    expect(hasLog('[Game] create terminado')).toBe(true);

    // Atajo R: paleta blanca aleatoria para P1 (durante el countdown)
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(3800); // fin del countdown

    await page.screenshot({ path: 'test-screenshots/white-rai-00-inicio.png' });

    // Doble toque: el primer keydown queda registrado y el segundo, dentro de
    // la ventana de 400 ms, dispara el teletransporte (la paleta además se
    // mueve durante la retención, haciendo visible el espejo vertical).
    const doubleTap = async () => {
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(180);
      await page.keyboard.up('KeyW');
      await page.waitForTimeout(80);
      await page.keyboard.press('KeyW');
    };

    // Consumir los 4 usos con reintentos (por si arranca un countdown entre intentos).
    // Se captura el estado previo de cada intento y, tras el evento, se captura de
    // inmediato para registrar el rayo (dura 500 ms) y el estallido de cristales.
    let attempts = 0;
    while (teleports() < 4 && attempts < 24) {
      const before = teleports();
      await page.screenshot({ path: `test-screenshots/white-rai-prev-${attempts}.png` });
      await doubleTap();
      for (let w = 0; w < 48 && teleports() === before; w++) {
        await page.waitForTimeout(25);
      }
      attempts++;
      if (teleports() > before) {
        await page.screenshot({ path: `test-screenshots/white-rai-0${teleports()}-teletransporte.png` });
      }
    }

    const tp = raiLogs.filter((l) => l.includes('teletransporte paleta blanca'));
    expect(tp, `teletransportes: ${JSON.stringify(raiLogs)}`).toHaveLength(4);

    const remaining = tp.map((l) => Number((l.match(/usos restantes: (\d+)/) ?? [])[1]));
    expect(remaining).toEqual([3, 2, 1, 0]);

    // Cada teletransporte anula la habilidad aleatoria activa
    const anula = raiLogs.filter((l) => l.includes('anula habilidad activa'));
    expect(anula).toHaveLength(4);
    console.log('Habilidades anuladas por Rai:', anula);

    // 5.º intento: debe quedar rechazado por el límite de 4 usos
    await doubleTap();
    await page.waitForTimeout(250);
    await doubleTap();
    await page.waitForTimeout(700);
    expect(teleports()).toBe(4);

    await page.screenshot({ path: 'test-screenshots/white-rai-05-limite.png' });
    expect(await canvas.isVisible()).toBe(true);
  });
});
