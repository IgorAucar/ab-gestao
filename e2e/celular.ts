import { expect, type Page } from "@playwright/test";

export async function conferirCelular(page: Page, tela: string) {
  const anterior = page.viewportSize()!;
  await page.setViewportSize({ width: 375, height: 667 });
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.screenshot({ path: `test-results/celular/${tela}.png`, fullPage: true, animations: "disabled" });
  const problemas = await page.evaluate(() => {
    const falhas = [];
    if (document.documentElement.scrollWidth > 375) falhas.push("Página mais larga que a tela");
    for (const e of document.querySelectorAll<HTMLElement>("body *")) {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height || !e.checkVisibility() || e.closest("svg, .so-leitor, .tabela thead")) continue;
      const nome = e.tagName + "." + e.className + " " + e.innerText?.slice(0, 24);
      if (e.clientWidth && e.scrollWidth > e.clientWidth + 1 && !["auto","scroll"].includes(getComputedStyle(e).overflowX))
        falhas.push("Corte " + nome + " " + e.scrollWidth + "/" + e.clientWidth);
      if (e.matches("button,summary,select,input:not([type=checkbox]):not([type=radio]),a[href]:not([aria-hidden=true])") &&
          !e.matches(".botao-pequeno") && (r.height < 44 || r.width < 44))
        falhas.push("Toque " + nome + " " + Math.round(r.width) + "x" + Math.round(r.height));
    }
    return falhas;
  });
  if (problemas.length) console.log(tela, problemas);
  expect.soft(problemas, tela).toEqual([]);
  await page.setViewportSize(anterior);
}
