// Applies the workspace brand colour as CSS variables (space-separated RGB so Tailwind's alpha syntax works).
function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

export function applyBrand(hex: string) {
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex || '')) hex = '#2563eb';
  const base = hexToRgb(hex), white = [255, 255, 255], black = [0, 0, 0];
  const set = (k: string, rgb: number[]) => document.documentElement.style.setProperty(`--brand-${k}`, rgb.join(' '));
  set('50', mix(base, white, 0.93));
  set('100', mix(base, white, 0.85));
  set('200', mix(base, white, 0.7));
  set('500', mix(base, white, 0.1));
  set('600', base);
  set('700', mix(base, black, 0.18));
}
