export type RgbColor = [number, number, number];

export function parseCssColor(value: string): [number, number, number, number] | null {
  const match = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(value);
  if (!match) return null;
  const alphaText = match[4];
  const alpha = alphaText?.endsWith("%") ? Number.parseFloat(alphaText) / 100 : Number.parseFloat(alphaText ?? "1");
  return [Number(match[1]), Number(match[2]), Number(match[3]), Math.min(1, Math.max(0, alpha))];
}

export function hexToRgb(value: string): RgbColor {
  const match = /^#([0-9a-f]{6})$/i.exec(value);
  if (!match) return [82, 116, 95];
  const number = Number.parseInt(match[1], 16);
  return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
}

export function rgbToHex(color: RgbColor): string {
  return `#${color.map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("")}`;
}

function linearChannel(value: number): number {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance([red, green, blue]: RgbColor): number {
  return 0.2126 * linearChannel(red) + 0.7152 * linearChannel(green) + 0.0722 * linearChannel(blue);
}

export function contrastRatio(first: RgbColor, second: RgbColor): number {
  const firstLuminance = relativeLuminance(first);
  const secondLuminance = relativeLuminance(second);
  return (Math.max(firstLuminance, secondLuminance) + 0.05) / (Math.min(firstLuminance, secondLuminance) + 0.05);
}

// Translation output is inserted next to the target, so the target's parent is its backdrop.
export function backdropColor(element: Element): RgbColor {
  const layers: Array<[number, number, number, number]> = [];
  let node: Element | null = element;
  while (node) {
    const parsed = parseCssColor(getComputedStyle(node).backgroundColor);
    if (parsed && parsed[3] > 0) {
      layers.push(parsed);
      if (parsed[3] >= 0.999) break;
    }
    node = node.parentElement;
  }
  let color: RgbColor = [255, 255, 255];
  for (const [red, green, blue, alpha] of layers.reverse()) {
    color = [
      red * alpha + color[0] * (1 - alpha),
      green * alpha + color[1] * (1 - alpha),
      blue * alpha + color[2] * (1 - alpha),
    ];
  }
  return color;
}

const MIN_TRANSLATION_CONTRAST = 4.5;

export function readableTranslationColor(preferred: string, backdrop: RgbColor): string {
  const base = hexToRgb(preferred);
  if (contrastRatio(base, backdrop) >= MIN_TRANSLATION_CONTRAST) return preferred;
  const black: RgbColor = [0, 0, 0];
  const white: RgbColor = [255, 255, 255];
  const goal = contrastRatio(black, backdrop) >= contrastRatio(white, backdrop) ? black : white;
  let low = 0;
  let high = 1;
  for (let step = 0; step < 16; step++) {
    const mix = (low + high) / 2;
    const candidate: RgbColor = [
      base[0] + (goal[0] - base[0]) * mix,
      base[1] + (goal[1] - base[1]) * mix,
      base[2] + (goal[2] - base[2]) * mix,
    ];
    if (contrastRatio(candidate, backdrop) >= MIN_TRANSLATION_CONTRAST) high = mix;
    else low = mix;
  }
  return rgbToHex([
    base[0] + (goal[0] - base[0]) * high,
    base[1] + (goal[1] - base[1]) * high,
    base[2] + (goal[2] - base[2]) * high,
  ]);
}
