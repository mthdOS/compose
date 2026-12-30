/** Draws the field's circles and symbols with one instanced WebGL2 call. */
import type { Atlas } from "./atlas";

export type Colour = [number, number, number, number];

/** Floats for each circle: x, y, radius, symbol size, atlas index, alpha, tone, ring. */
export const STRIDE = 8;

export interface Palette {
  tile: Colour;
  ink: Colour;
  current: Colour;
  currentInk: Colour;
  ring: Colour;
}

const VERTEX = `#version 300 es
layout(location = 0) in vec2 corner;
layout(location = 1) in vec4 place;  // x, y, radius, symbol size
layout(location = 2) in vec4 look;   // atlas index, alpha, tone, ring
uniform vec2 view;
out vec2 offset;
flat out vec4 shape;
flat out vec4 style;
void main() {
  offset = corner * (place.z + 5.0);
  shape = place;
  style = look;
  vec2 position = (place.xy + offset) / view * 2.0;
  gl_Position = vec4(position.x, -position.y, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 offset;
flat in vec4 shape;
flat in vec4 style;
uniform sampler2D symbols;
uniform vec4 atlas;  // columns, rows, share of a cell the grid covers, pixels for each CSS pixel
uniform vec4 tile, ink, current, currentInk, ring;
out vec4 colour;

vec4 over(vec4 top, float coverage, vec4 under) {
  float a = top.a * coverage;
  return vec4(top.rgb * a, a) + under * (1.0 - a);
}

void main() {
  float pixel = 1.0 / atlas.w;
  float distance = length(offset);
  bool chosen = style.z > 0.5;
  colour = over(chosen ? current : tile, smoothstep(shape.z + pixel, shape.z - pixel, distance), vec4(0.0));
  float edge = abs(distance - shape.z - 3.0);
  colour = over(ring, style.w * smoothstep(1.0 + pixel, 1.0 - pixel, edge), colour);
  vec2 inCell = offset / (shape.w / atlas.z) + 0.5;
  vec2 column = vec2(mod(style.x, atlas.x), floor(style.x / atlas.x));
  // Sampled outside the branch so that the mipmap level is defined at the edge of the cell.
  float coverage = texture(symbols, (column + clamp(inCell, 0.0, 1.0)) / atlas.xy).a;
  if (inCell == clamp(inCell, 0.0, 1.0)) colour = over(chosen ? currentInk : ink, coverage, colour);
  colour *= style.y;
}`;

export function createPainter(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: false });
  if (!gl) return undefined;

  const program = gl.createProgram()!;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return undefined;
  gl.useProgram(program);

  gl.bindVertexArray(gl.createVertexArray());
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const instances = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, instances);
  for (const location of [1, 2]) {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 4, gl.FLOAT, false, STRIDE * 4, (location - 1) * 16);
    gl.vertexAttribDivisor(location, 1);
  }

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const texture = gl.createTexture();
  let columns = 1;
  let rows = 1;
  let grid = 1;

  return {
    maxSize: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,

    upload(atlas: Atlas) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      columns = atlas.columns;
      rows = atlas.canvas.height / atlas.cell;
      grid = atlas.grid;
    },

    colours(palette: Palette) {
      for (const [name, value] of Object.entries(palette)) gl.uniform4fv(uniform(name), value);
    },

    draw(data: Float32Array, count: number, width: number, height: number, ratio: number) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uniform("view"), width, height);
      gl.uniform4f(uniform("atlas"), columns, rows, grid, ratio);
      gl.bindBuffer(gl.ARRAY_BUFFER, instances);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * STRIDE), gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    },
  };
}

export type Painter = NonNullable<ReturnType<typeof createPainter>>;
