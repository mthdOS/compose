/** Draws every symbol once into one picture, which the field samples as a texture. */

export interface Atlas {
  canvas: HTMLCanvasElement;
  columns: number;
  /** The side of one cell in pixels. */
  cell: number;
  /** The share of a cell that the symbol's 24-unit grid covers. */
  grid: number;
}

export async function drawAtlas(
  characters: string[],
  weight: number,
  maxSize: number,
): Promise<Atlas> {
  const limit = Math.min(maxSize, 4096);
  const cell = Math.min(136, Math.floor(limit / Math.ceil(Math.sqrt(characters.length))));
  const columns = Math.floor(limit / cell);
  const canvas = document.createElement("canvas");
  canvas.width = columns * cell;
  canvas.height = Math.ceil(characters.length / columns) * cell;

  const grid = 0.82;
  // The font draws a 24-unit grid 1.2em wide.
  const font = `${weight} ${(cell * grid) / 1.2}px "Compose Symbols"`;
  await document.fonts.load(font, characters.join(""));

  const context = canvas.getContext("2d")!;
  context.font = font;
  context.fillStyle = "white";
  context.textAlign = "center";
  context.textBaseline = "alphabetic";
  // Where the ink of one symbol sits says where the middle of the grid is above the baseline.
  const probe = context.measureText(characters[0]!);
  const rise = (probe.fontBoundingBoxAscent - probe.fontBoundingBoxDescent) / 2;
  for (const [index, character] of characters.entries()) {
    const x = (index % columns) * cell + cell / 2;
    const y = Math.floor(index / columns) * cell + cell / 2;
    context.fillText(character, x, y + rise);
  }
  return { canvas, columns, cell, grid };
}
