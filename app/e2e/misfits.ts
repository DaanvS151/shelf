import type { Page } from '@playwright/test';

/** Everything that is wrong with the screen as it is now, by day and by night, in words. Text on a picture is only looked at when asked for: it takes long. */
export async function misfits(page: Page, { pictures = false } = {}): Promise<string[]> {
  const found = new Set<string>();
  await page.addStyleTag({ content: '* { transition: none !important }' }); // colours change at once
  // What slides in has to be in its place; what never stops, such as a light that breathes, is left alone.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity));
  for (const colorScheme of ['dark', 'light'] as const) {
    await page.emulateMedia({ colorScheme });
    if (pictures) await page.waitForTimeout(600); // the other light has drawings of its own, and they have to come first
    const { faults, doubts } = await page.evaluate(measure);
    for (const fault of faults) found.add(fault);
    for (const doubt of doubts) if (pictures || !doubt.picture) for (const fault of await lookBehind(page, doubt)) found.add(fault);
  }
  for (const role of ['button', 'link', 'radio', 'checkbox', 'switch', 'tab', 'slider', 'combobox', 'textbox', 'searchbox'] as const) {
    const nameless = page.getByRole(role, { name: /^$/ });
    for (const html of await nameless.evaluateAll((all) => all.map((el) => el.outerHTML))) found.add(`No name: ${html.slice(0, 80)}`);
  }
  return [...found];
}

type Doubt = { n: number; name: string; ink: number[]; enough: number; picture: boolean };

/**
 * Where a text stands on a picture, or seems hard to read by the colours of the page: what is really behind it, dot by dot.
 * A few dots may be worse, such as a star or a line.
 */
async function lookBehind(page: Page, { n, name, ink, enough }: Doubt): Promise<string[]> {
  const box = await page.evaluate((n) => {
    const el = document.querySelector(`[data-doubt="${n}"]`);
    if (!el?.checkVisibility()) return null;
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    // The letters of its own, without the picture or the number beside them.
    const range = document.createRange();
    range.selectNodeContents([...el.childNodes].find((child) => child.nodeType === Node.TEXT_NODE && child.textContent!.trim())!);
    const { left, top, right, bottom } = range.getBoundingClientRect();
    const [x, y] = [Math.max(0, left), Math.max(0, top)];
    const [width, height] = [Math.min(innerWidth, right) - x, Math.min(innerHeight, bottom) - y];
    if (width < 2 || height < 2 || !el.contains(document.elementFromPoint(x + width / 2, y + height / 2))) return null; // something lies over it
    return { x, y, width, height };
  }, n);
  if (!box) return [];
  const bare = await page.addStyleTag({ content: `[data-doubt="${n}"], [data-doubt="${n}"] * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-decoration-color: transparent !important; fill: transparent !important; stroke: transparent !important }` });
  const shot = await page.screenshot({ clip: box, scale: 'css' });
  await bare.evaluate((el) => (el as Element).remove());
  const worst = await page.evaluate(
    async ({ shot, ink }) => {
      const light = (colour: number[]) => {
        const [red, green, blue] = colour.map((c) => (c <= 10 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue + 0.05;
      };
      const bytes = Uint8Array.from(atob(shot), (c) => c.charCodeAt(0));
      const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const pen = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      pen.drawImage(image, 0, 0);
      const { data } = pen.getImageData(0, 0, image.width, image.height);
      const all: number[] = [];
      for (let i = 0; i < data.length; i += 4) {
        const under = [data[i], data[i + 1], data[i + 2]];
        const [a, b] = [light(under.map((c, k) => ink[k] * ink[3] + c * (1 - ink[3]))), light(under)];
        all.push(Math.max(a, b) / Math.min(a, b));
      }
      return all.sort((a, b) => a - b)[Math.floor(all.length * 0.06)];
    },
    { shot: shot.toString('base64'), ink },
  );
  return worst < enough ? [`Hard to read, ${worst.toFixed(1)} to 1: ${name}`] : [];
}

/**
 * Runs in the page. Nothing may be pushed or cut off sideways; a finger has to hit every button, also
 * when it lands nearly 20 px beside the middle; and text needs enough contrast with what lies behind
 * it (4.5 to 1, or 3 to 1 for large letters).
 */
function measure(): { faults: string[]; doubts: Doubt[] } {
  /** Spines, boards and marks on a photo are as big as they are; the list of a genre's room is for a screen reader and keys. */
  const TO_SCALE = '.row__book, .stage__shelf, .boardline, .mark, .rainbow__book, .genreroom__list a';

  const found: string[] = [];
  const doubts: Doubt[] = [];
  for (const el of document.querySelectorAll('[data-doubt]')) el.removeAttribute('data-doubt');
  const called = (el: Element) => `“${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 50)}”`;
  const hasText = (el: Element) => [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim());

  // An open sheet makes the rest of the screen wait.
  const layer = document.querySelector('dialog[open]') ?? document.body;
  const seen = [...layer.querySelectorAll('*')].filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getBoundingClientRect().width > 1);
  const texts = seen.filter(hasText);
  const controls = seen.filter((el) => el.matches('a[href], button, input, select, textarea, [role=button]'));

  const wide = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > wide) found.push('The page can be pushed sideways');
  const scrolls = (el: Element | null): boolean => !!el && el !== document.body && (/auto|scroll/.test(getComputedStyle(el).overflowX) || scrolls(el.parentElement));
  for (const el of new Set([...controls, ...texts])) {
    const { left, right } = el.getBoundingClientRect();
    const { overflowX, textOverflow } = getComputedStyle(el);
    if ((left < -1 || right > wide + 1) && !scrolls(el.parentElement)) found.push(`Sticks out of the screen: ${called(el)}`);
    if (/hidden|clip/.test(overflowX) && textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 1) found.push(`Cut off: ${called(el)}`);
  }

  for (const image of document.images) if (image.complete && !image.naturalWidth) found.push(`Broken picture: ${image.alt || image.src.slice(0, 80)}`);

  for (const el of controls) {
    if (el.matches(TO_SCALE)) continue;
    if (getComputedStyle(el).display === 'inline' && hasText(el.parentElement!)) continue; // a link in a sentence
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const target = el.closest('label') ?? el;
    const { left, top, width, height } = target.getBoundingClientRect();
    const hit = (dx: number, dy: number) => target.contains(document.elementFromPoint(left + width / 2 + dx, top + height / 2 + dy));
    if (!(hit(0, 0) && hit(-19.5, 0) && hit(19.5, 0) && hit(0, -19.5) && hit(0, 19.5))) found.push(`Hard to hit, ${Math.round(Math.min(width, height))} px: ${called(el)}`);
  }

  const pen = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!;
  const rgba = (css: string) => {
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = css;
    pen.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = pen.getImageData(0, 0, 1, 1).data;
    return [red, green, blue, alpha / 255];
  };
  const over = (colour: number[], under: number[]) => [0, 1, 2].map((n) => colour[n] * colour[3] + under[n] * (1 - colour[3]));
  /** The colours that may lie behind an element; none if that is a picture. */
  const behind = (el: Element | null): number[][] => {
    if (!el) return [[255, 255, 255]];
    const { backgroundColor, backgroundImage } = getComputedStyle(el);
    if (backgroundImage.includes('url(')) return [];
    const colours = (backgroundImage.match(/\b(rgba?|color|okl\w+)\([^)]*\)/g) ?? [backgroundColor]).map(rgba);
    return colours.every((c) => c[3] === 1) ? colours : colours.flatMap((c) => behind(el.parentElement).map((under) => over(c, under)));
  };
  const light = (colour: number[]) => {
    const [red, green, blue] = colour.map((c) => (c <= 10 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue + 0.05;
  };
  for (const el of texts) {
    if (el instanceof SVGElement || el.closest(':disabled, .cover')) continue;
    const { color, fontSize, fontWeight } = getComputedStyle(el);
    const enough = parseFloat(fontSize) >= (Number(fontWeight) >= 700 ? 18.66 : 24) ? 3 : 4.5;
    const under = behind(el);
    const contrasts = under.map((under) => {
      const [a, b] = [light(over(rgba(color), under)), light(under)];
      return Math.max(a, b) / Math.min(a, b);
    });
    if (under.length && Math.min(...contrasts) >= enough) continue;
    el.setAttribute('data-doubt', String(doubts.length));
    doubts.push({ n: doubts.length, name: called(el), ink: rgba(color), enough, picture: !under.length });
  }
  return { faults: found, doubts };
}
