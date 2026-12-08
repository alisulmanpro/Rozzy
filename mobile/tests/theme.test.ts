/**
 * Task 9/10: both palettes have the same keys, text is readable (WCAG AA contrast),
 * and no screen has a raw color (only shared/theme/colors.ts may).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { palettes, type ThemeColors } from '@/shared/theme/colors';
import { isRtlText } from '@/domain/text';

function luminance(hex: string): number {
  const v = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** [text, background]: every pair the screens use for normal-size text. */
const PAIRS: [keyof ThemeColors, keyof ThemeColors][] = [
  ['ink', 'background'],
  ['ink', 'surface'],
  ['textSecondary', 'background'],
  ['textSecondary', 'surface'],
  ['textCaption', 'surface'],
  ['textCaption', 'background'],
  ['textOnAccent', 'violet'],
  ['violetLink', 'surface'],
  ['violetDeep', 'violetTint'],
  ['successText', 'surface'],
  ['successText', 'successTint'],
  ['dangerText', 'dangerTint'],
  ['dangerText', 'surface'],
  ['orangeText', 'surface'],
  ['orangeText', 'warningTint'],
  ['textOnAccent', 'coralDestructive'],
];

describe.each(['light', 'dark'] as const)('%s palette', (scheme) => {
  const colors = palettes[scheme];

  it('has the same keys as the other palette', () => {
    expect(Object.keys(colors).sort()).toEqual(Object.keys(palettes.light).sort());
  });

  it.each(PAIRS)('%s on %s is readable (>= 4.5:1)', (text, bg) => {
    expect(contrast(colors[text], colors[bg])).toBeGreaterThanOrEqual(4.5);
  });
});

describe('no raw colors outside the theme', () => {
  const root = join(__dirname, '..', 'src');
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.tsx?$/.test(name)) files.push(path);
    }
  };
  walk(root);

  it.each(files.filter((f) => !f.includes(join('shared', 'theme'))).map((f) => relative(root, f)))('%s', (file) => {
    const code = readFileSync(join(root, file), 'utf8');
    expect(code.match(/['"]#[0-9a-fA-F]{3,8}['"]|rgba?\(/g) ?? []).toEqual([]);
  });
});

describe('Urdu text direction', () => {
  it('knows Urdu script is right-to-left and Roman Urdu is not', () => {
    expect(isRtlText('دو کلو چینی')).toBe(true);
    expect(isRtlText('do kilo cheeni')).toBe(false);
    expect(isRtlText('2 کلو')).toBe(true);
    expect(isRtlText('')).toBe(false);
  });
});
