/** Ways to write a codepoint, by where it goes. `U+` is first, because it is how Unicode names a character. */
export const FORMATS = {
  Unicode: (hex: string) => `U+${hex}`,
  CSS: (hex: string) => `\\${hex}`,
  HTML: (hex: string) => `&#x${hex};`,
  Character: (hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)),
} as const;

export type Format = keyof typeof FORMATS;
