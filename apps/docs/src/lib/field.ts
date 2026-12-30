/**
 * `<symbol-field>`: every symbol in an endless honeycomb that is dragged, flicked and zoomed, like a watch's home screen.
 * The bar under it names one symbol and copies its name or codepoint. It listens for `symbols:change` from the
 * search controls around it.
 */
import { drawAtlas } from "./atlas";
import { FORMATS, type Format } from "./formats";
import {
  cellAt,
  lens,
  position,
  project,
  rubberband,
  spring,
  tile,
  visible,
  type Cell,
  type Point,
} from "./hex";
import { createPainter, STRIDE, type Colour, type Painter } from "./paint";

export interface FieldSymbol {
  name: string;
  character: string;
  /** The codepoint in hexadecimal, such as `F509A`. */
  hex: string;
  /** The kind of work the symbol is for. */
  group: string;
}

export interface SymbolsChange {
  /** The symbols a search found, by their place in the field's list, or `undefined` for no search. */
  items: number[] | undefined;
  weight: number;
  size: number;
  format: Format;
}

/** Symbols people look for first. They take the middle of the field. */
const FIRST = [
  "home",
  "heart",
  "magnifying-glass",
  "star",
  "person",
  "bell",
  "gear",
  "cloud",
  "moon",
  "bolt",
  "code",
  "play",
];

const ZOOM = { least: 0.6, most: 2 };
const MOVES: Record<string, Cell> = {
  ArrowLeft: { col: -1, row: 0 },
  ArrowRight: { col: 1, row: 0 },
  ArrowUp: { col: 0, row: -1 },
  ArrowDown: { col: 0, row: 1 },
};

const clamp = (value: number, least: number, most: number) =>
  Math.min(most, Math.max(least, value));

const same = (a: Cell | undefined, b: Cell | undefined) =>
  a !== undefined && a.col === b?.col && a.row === b.row;

/** How long new search results take to fade in, in milliseconds. */
const FADE = 200;

interface Glide {
  from: Point;
  to: Point;
  velocity: Point;
  start: number;
  response: number;
  /** Whether the bar names each symbol as it passes the middle, as after a flick. */
  follow: boolean;
}

class SymbolField extends HTMLElement {
  #symbols: FieldSymbol[] = [];
  /** The symbols on show, by their place in `#symbols`, best first. */
  #items: number[] = [];
  /** Which of `#items` is in a cell. */
  #tile: (cell: Cell) => number = tile(1);
  /** The circles of the last frame, for finding the one under a pointer. */
  #drawn: { cell: Cell; x: number; y: number; radius: number }[] = [];
  #size = 24;
  #weight = 400;
  #format: Format = "Unicode";
  #found: string | undefined;
  /** The point of the honeycomb in the middle of the view. */
  #centre: Point = { x: 0, y: 0 };
  #zoom = 1;
  /** The zoom the buttons are springing towards. */
  #zooming: { from: number; to: number; start: number } | undefined;
  #width = 0;
  #height = 0;
  #data = new Float32Array(0);
  #painter: Painter | undefined;
  #canvas!: HTMLCanvasElement;
  #frame = 0;
  #glide: Glide | undefined;
  /** When the symbols on show last changed, to fade them in. */
  #fade = 0;
  /** Where the field was when a search began, to pan back to. */
  #browsed: Point | undefined;
  #pointers = new Map<number, Point>();
  #drag:
    | { from: Point; centre: Point; moved: boolean; trail: (Point & { time: number })[] }
    | undefined;
  #pinch: { distance: number; zoom: number } | undefined;
  /** The place under a finger or button that has not moved yet. */
  #pressed: Cell | undefined;
  #hovered: Cell | undefined;
  /** The highlighted cell, and the symbol the bar names. */
  #cell: Cell = { col: 0, row: 0 };
  #shown = 0;
  #copied: number | undefined;
  #abort = new AbortController();
  #observers: (ResizeObserver | MutationObserver)[] = [];
  #reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  connectedCallback() {
    this.#abort = new AbortController();
    const { signal } = this.#abort;
    this.#canvas = this.querySelector("canvas")!;
    this.#symbols = JSON.parse(this.querySelector("script")!.textContent!) as FieldSymbol[];
    this.#painter = createPainter(this.#canvas);
    this.#arrange(undefined);

    this.closest("[data-symbols]")?.addEventListener(
      "symbols:change",
      (event) => this.#change((event as CustomEvent<SymbolsChange>).detail),
      { signal },
    );
    for (const button of this.querySelectorAll<HTMLButtonElement>("[data-take]")) {
      button.addEventListener(
        "click",
        () => void this.#copy(this.#shown, button.dataset.take as "name" | "code"),
        { signal },
      );
    }

    if (!this.#painter) return this.#list();

    this.#recolour();
    void this.#redraw();

    const on = <K extends keyof HTMLElementEventMap>(
      type: K,
      listener: (event: HTMLElementEventMap[K]) => void,
    ) => this.#canvas.addEventListener(type, listener, { signal });
    on("pointerdown", (event) => this.#down(event));
    on("pointermove", (event) => this.#move(event));
    on("pointerup", (event) => this.#up(event));
    on("pointercancel", (event) => this.#up(event));
    on("pointerleave", () => this.#hover(undefined));
    on("click", (event) => this.#click(event));
    on("keydown", (event) => this.#key(event));
    on("focus", () => this.#paintSoon());
    on("blur", () => this.#paintSoon());
    this.#canvas.addEventListener("webglcontextlost", (event) => event.preventDefault(), {
      signal,
    });
    this.#canvas.addEventListener(
      "webglcontextrestored",
      () => {
        this.#painter = createPainter(this.#canvas);
        this.#recolour();
        void this.#redraw();
      },
      { signal },
    );

    // A scroll that began outside the field carries on through it.
    let outside = 0;
    window.addEventListener(
      "wheel",
      (event) => {
        if (event.target !== this.#canvas) outside = event.timeStamp;
        else if (event.ctrlKey || event.timeStamp - outside > 200) this.#wheel(event);
        else outside = event.timeStamp;
      },
      { passive: false, signal },
    );

    for (const button of this.querySelectorAll<HTMLButtonElement>("[data-zoom]")) {
      button.addEventListener(
        "click",
        () => {
          const by = Number(button.dataset.zoom);
          this.#zoomTo(by ? (this.#zooming?.to ?? this.#zoom) * by : 1);
          if (!by) this.#glideTo({ x: 0, y: 0 }, { x: 0, y: 0 }, 0.4, true);
        },
        { signal },
      );
    }

    const resize = new ResizeObserver(() => this.#resize());
    resize.observe(this.#canvas);
    const theme = new MutationObserver(() => this.#recolour());
    theme.observe(document.documentElement, { attributeFilter: ["class", "data-theme", "style"] });
    this.#observers = [resize, theme];
    window
      .matchMedia("(prefers-color-scheme: dark)")
      .addEventListener("change", () => this.#recolour(), { signal });
  }

  disconnectedCallback() {
    this.#abort.abort();
    for (const observer of this.#observers) observer.disconnect();
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
  }

  #change({ items, size, weight, format }: SymbolsChange) {
    const found = items?.join() !== this.#found;
    this.#format = format;
    if (size !== this.#size) {
      // The same symbols stay in view at a new size.
      const before = this.#diameter;
      this.#size = size;
      const by = this.#diameter / before;
      this.#centre = { x: this.#centre.x * by, y: this.#centre.y * by };
      this.#glide = undefined;
    }
    if (found) {
      this.#find(items);
      if (!this.#painter) return this.#list();
    } else this.#show(this.#shown);
    if (weight !== this.#weight) {
      this.#weight = weight;
      if (this.#painter) void this.#redraw();
    }
    this.#paintSoon();
  }

  /**
   * Shows new results and pans to the best of them, which is at the origin. Typing on keeps the one pan going.
   * Clearing the search pans back the way it came.
   */
  #find(items: number[] | undefined) {
    const searching = this.#browsed !== undefined;
    const moving = this.#glide !== undefined;
    const from = this.#centre;
    const velocity = this.#velocity();
    if (items && !searching) this.#browsed = from;
    const to = items ? { x: 0, y: 0 } : (this.#browsed ?? { x: 0, y: 0 });
    if (!items) this.#browsed = undefined;

    this.#arrange(items);
    // At rest there is nowhere to pan from, so it starts a few circles to one side.
    const side = (items ? -1 : 1) * this.#spacing;
    this.#centre = moving ? from : { x: to.x + side * 3, y: to.y + side * 1.5 };
    if (!moving) this.#fade = performance.now();
    this.#glideTo(to, velocity, 0.45);
    this.#caption(cellAt(to, this.#spacing));
  }

  #velocity(): Point {
    const glide = this.#glide;
    if (!glide) return { x: 0, y: 0 };
    const seconds = Math.max(0, (performance.now() - glide.start) / 1000);
    const { from, to, velocity, response } = glide;
    return {
      x: spring(from.x, to.x, velocity.x, response, seconds).velocity,
      y: spring(from.y, to.y, velocity.y, response, seconds).velocity,
    };
  }

  /** The diameter of a circle before zoom. */
  get #diameter() {
    return Math.max(64, this.#size * 1.75);
  }

  /** From the middle of one circle to the next, before zoom. */
  get #spacing() {
    return this.#diameter * 1.12;
  }

  /** Lays the symbols out again: all of them, or what a search found, best first. */
  #arrange(found: number[] | undefined) {
    this.#found = found?.join();
    if (found) this.#items = found;
    else {
      const rank = (index: number) => {
        const place = FIRST.indexOf(this.#symbols[index]!.name);
        return place < 0 ? FIRST.length : place;
      };
      this.#items = this.#symbols.map((_, index) => index).sort((a, b) => rank(a) - rank(b));
    }
    this.#tile = tile(Math.max(1, this.#items.length));
    this.#glide = undefined;
    this.#centre = { x: 0, y: 0 };
    this.#hovered = undefined;
    this.querySelector<HTMLElement>(".empty")!.hidden = this.#items.length > 0;
    this.#caption({ col: 0, row: 0 });
  }

  /** Without WebGL the symbols are ordinary buttons. */
  #list() {
    this.#canvas.hidden = true;
    this.querySelector<HTMLElement>(".zoom")!.hidden = true;
    let list = this.querySelector("ul");
    if (!list) {
      list = document.createElement("ul");
      this.#canvas.after(list);
    }
    list.replaceChildren(
      ...this.#items.map((item) => {
        const { character, name } = this.#symbols[item]!;
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = character;
        button.setAttribute("aria-label", `Copy ${name}`);
        button.addEventListener("click", () => {
          this.#show(item);
          void this.#copy(item, "name");
        });
        const row = document.createElement("li");
        row.append(button);
        return row;
      }),
    );
  }

  async #redraw() {
    const weight = this.#weight;
    const atlas = await drawAtlas(
      this.#symbols.map(({ character }) => character),
      weight,
      this.#painter!.maxSize,
    );
    // A later weight may have been asked for while the font loaded.
    if (weight !== this.#weight || !this.isConnected) return;
    this.#painter!.upload(atlas);
    this.toggleAttribute("data-ready", true);
    this.#paintSoon();
  }

  /** Reads the theme's colours. The browser resolves each token, and a canvas turns it into numbers. */
  #recolour() {
    const probe = document.createElement("span");
    this.append(probe);
    const context = Object.assign(document.createElement("canvas"), {
      width: 1,
      height: 1,
    }).getContext("2d", { willReadFrequently: true })!;
    const read = (token: string): Colour => {
      probe.style.color = `var(${token})`;
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = getComputedStyle(probe).color;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
      return [r! / 255, g! / 255, b! / 255, a! / 255];
    };
    this.#painter!.colours({
      tile: read("--shade-5"),
      ink: read("--foreground"),
      current: read("--primary"),
      currentInk: read("--primary-foreground"),
      ring: read("--ring"),
    });
    probe.remove();
    this.#paintSoon();
  }

  #resize() {
    const { width, height } = this.#canvas.getBoundingClientRect();
    const ratio = Math.min(2, window.devicePixelRatio);
    this.#width = width;
    this.#height = height;
    this.#canvas.width = Math.round(width * ratio);
    this.#canvas.height = Math.round(height * ratio);
    this.#paintSoon();
  }

  #paintSoon() {
    if (!this.#painter) return;
    this.#frame ||= requestAnimationFrame((time) => {
      this.#frame = 0;
      this.#step(time);
      this.#paint();
    });
  }

  /** Where the springs are now. Their velocity carries into whatever interrupts them. */
  #step(time: number) {
    const zooming = this.#zooming;
    if (zooming) {
      const seconds = Math.max(0, (time - zooming.start) / 1000);
      const { value } = spring(zooming.from, zooming.to, 0, 0.3, seconds);
      const done = Math.abs(value - zooming.to) < 0.002;
      this.#zoom = done ? zooming.to : value;
      if (done) this.#zooming = undefined;
      else this.#paintSoon();
    }
    const glide = this.#glide;
    if (!glide) return;
    const seconds = Math.max(0, (time - glide.start) / 1000);
    const x = spring(glide.from.x, glide.to.x, glide.velocity.x, glide.response, seconds);
    const y = spring(glide.from.y, glide.to.y, glide.velocity.y, glide.response, seconds);
    this.#centre = { x: x.value, y: y.value };
    const still =
      Math.hypot(x.value - glide.to.x, y.value - glide.to.y) < 0.3 &&
      Math.hypot(x.velocity, y.velocity) < 8;
    if (still) {
      this.#centre = glide.to;
      this.#glide = undefined;
    } else this.#paintSoon();
    if (glide.follow) this.#caption();
  }

  #glideTo(to: Point, velocity: Point, response: number, follow = false) {
    if (this.#reduced.matches) {
      this.#glide = undefined;
      this.#centre = to;
      if (follow) this.#caption();
    } else {
      this.#glide = {
        from: this.#centre,
        to,
        velocity,
        response,
        follow,
        start: performance.now(),
      };
    }
    this.#paintSoon();
  }

  #zoomTo(zoom: number) {
    const to = clamp(zoom, ZOOM.least, ZOOM.most);
    if (this.#reduced.matches) this.#zoom = to;
    else this.#zooming = { from: this.#zoom, to, start: performance.now() };
    this.#paintSoon();
  }

  /** A honeycomb point as it appears, in pixels from the middle of the view. */
  #project(point: Point) {
    return lens(
      (point.x - this.#centre.x) * this.#zoom,
      (point.y - this.#centre.y) * this.#zoom,
      this.#width / 2,
      this.#height / 2,
    );
  }

  #paint() {
    const spacing = this.#spacing;
    const radius = (this.#diameter / 2) * this.#zoom;
    const focused = this.#canvas.matches(":focus-visible");
    // The lens draws circles inwards, so some from just outside the view show in it.
    const across = (this.#width * 0.6) / this.#zoom;
    const down = (this.#height * 0.6) / this.#zoom;
    const cells = this.#items.length ? visible(this.#centre, across, down, spacing) : [];
    if (this.#data.length < cells.length * STRIDE) {
      this.#data = new Float32Array(cells.length * STRIDE);
    }
    this.#drawn = [];
    let count = 0;
    const shown = Math.min(1, (performance.now() - this.#fade) / FADE);
    if (shown < 1) this.#paintSoon();
    for (const cell of cells) {
      const { x, y, scale, alpha } = this.#project(position(cell, spacing));
      if (Math.abs(x) > this.#width / 2 + radius || Math.abs(y) > this.#height / 2 + radius)
        continue;
      const current = same(cell, this.#cell);
      const grow = same(cell, this.#pressed) ? 0.96 : same(cell, this.#hovered) ? 1.06 : 1;
      this.#drawn.push({ cell, x, y, radius: radius * scale });
      this.#data.set(
        [
          x,
          y,
          radius * scale * grow,
          this.#size * this.#zoom * scale * grow,
          this.#items[this.#tile(cell)]!,
          (current ? 1 : alpha) * shown,
          current ? 1 : 0,
          current && focused ? 1 : 0,
        ],
        count++ * STRIDE,
      );
    }
    const ratio = this.#canvas.width / this.#width || 1;
    this.#painter!.draw(this.#data, count, this.#width, this.#height, ratio);
  }

  /** The point of the view under the pointer, from its middle. */
  #at(event: MouseEvent): Point {
    const box = this.#canvas.getBoundingClientRect();
    return {
      x: event.clientX - box.left - box.width / 2,
      y: event.clientY - box.top - box.height / 2,
    };
  }

  #hit(at: Point): Cell | undefined {
    return this.#drawn.find(({ x, y, radius }) => Math.hypot(at.x - x, at.y - y) <= radius)?.cell;
  }

  #down(event: PointerEvent) {
    if (event.button !== 0) return;
    this.#canvas.setPointerCapture(event.pointerId);
    this.#pointers.set(event.pointerId, this.#at(event));
    // Catching a glide stops it where it is.
    const caught = this.#glide !== undefined;
    this.#glide = undefined;
    this.#zooming = undefined;
    if (this.#pointers.size === 2) {
      const [a, b] = [...this.#pointers.values()] as [Point, Point];
      this.#pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.#zoom };
      this.#drag = undefined;
      this.#pressed = undefined;
    } else {
      const from = this.#at(event);
      // A press that stops a glide is not a choice of symbol.
      this.#drag = {
        from,
        centre: this.#centre,
        moved: caught,
        trail: [{ ...from, time: event.timeStamp }],
      };
      this.#pressed = caught ? undefined : this.#hit(from);
    }
    this.#paintSoon();
  }

  #move(event: PointerEvent) {
    const at = this.#at(event);
    if (this.#pointers.has(event.pointerId)) this.#pointers.set(event.pointerId, at);
    if (this.#pinch && this.#pointers.size === 2) {
      const [a, b] = [...this.#pointers.values()] as [Point, Point];
      const zoom = (this.#pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / this.#pinch.distance;
      // Past a limit the pinch resists. Lifting springs back.
      const soft =
        zoom > ZOOM.most
          ? ZOOM.most + rubberband(zoom - ZOOM.most, 1)
          : zoom < ZOOM.least
            ? ZOOM.least - rubberband(ZOOM.least - zoom, 0.3)
            : zoom;
      this.#setZoom(soft, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      return;
    }
    const drag = this.#drag;
    if (!drag) {
      if (event.pointerType === "mouse") this.#hover(this.#hit(at));
      return;
    }
    const dx = at.x - drag.from.x;
    const dy = at.y - drag.from.y;
    if (!drag.moved && Math.hypot(dx, dy) < 8) return;
    drag.moved = true;
    this.toggleAttribute("data-dragging", true);
    this.#hovered = undefined;
    this.#pressed = undefined;
    drag.trail.push({ ...at, time: event.timeStamp });
    while (drag.trail.length > 2 && event.timeStamp - drag.trail[0]!.time > 100) drag.trail.shift();
    this.#centre = { x: drag.centre.x - dx / this.#zoom, y: drag.centre.y - dy / this.#zoom };
    this.#caption();
    this.#paintSoon();
  }

  #up(event: PointerEvent) {
    this.#pointers.delete(event.pointerId);
    this.#pressed = undefined;
    this.#paintSoon();
    if (this.#pinch) {
      // The finger that stays does not take over as a drag, which would jump.
      if (this.#pointers.size < 2) {
        this.#pinch = undefined;
        this.#zoomTo(this.#zoom);
      }
      return;
    }
    const drag = this.#drag;
    this.removeAttribute("data-dragging");
    if (!drag?.moved) return;
    const first = drag.trail[0]!;
    const last = drag.trail.at(-1)!;
    const seconds = (last.time - first.time) / 1000;
    // A finger that rested before lifting has no velocity.
    const rested = event.timeStamp - last.time > 80 || seconds <= 0;
    const velocity = rested
      ? { x: 0, y: 0 }
      : {
          x: -(last.x - first.x) / seconds / this.#zoom,
          y: -(last.y - first.y) / seconds / this.#zoom,
        };
    const coast = {
      x: this.#centre.x + project(velocity.x),
      y: this.#centre.y + project(velocity.y),
    };
    // It settles with a symbol in the middle.
    const spacing = this.#spacing;
    this.#glideTo(position(cellAt(coast, spacing), spacing), velocity, 0.55, true);
  }

  #click(event: MouseEvent) {
    const moved = this.#drag?.moved;
    this.#drag = undefined;
    if (moved) return;
    const cell = this.#hit(this.#at(event));
    if (cell) this.#choose(cell);
  }

  /** Copies the symbol's name and brings it to the middle. */
  #choose(cell: Cell) {
    this.#caption(cell);
    void this.#copy(this.#shown, "name");
    this.#glideTo(position(cell, this.#spacing), { x: 0, y: 0 }, 0.4);
  }

  async #copy(index: number, take: "name" | "code") {
    const symbol = this.#symbols[index];
    if (!symbol) return;
    const text = take === "name" ? symbol.name : FORMATS[this.#format](symbol.hex);
    const what = take === "name" ? symbol.name : `the code of ${symbol.name}`;
    const status = this.querySelector("[data-field-status]")!;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      status.textContent = `Unable to copy ${what}.`;
      return;
    }
    this.#release();
    this.querySelector(`[data-take="${take}"] .state`)!.textContent = "Copied";
    status.textContent = `Copied ${what}`;
    this.#copied = window.setTimeout(() => this.#release(), 2000);
  }

  /** Puts "Copy" back on the bar. */
  #release() {
    clearTimeout(this.#copied);
    for (const state of this.querySelectorAll(".state")) state.textContent = "Copy";
  }

  #hover(cell: Cell | undefined) {
    if (same(cell, this.#hovered) || (!cell && !this.#hovered)) return;
    this.#hovered = cell;
    this.#canvas.style.cursor = cell ? "pointer" : "";
    this.#caption();
    this.#paintSoon();
  }

  /** Zooms at once, keeping the point of the honeycomb under `about` where it is. */
  #setZoom(zoom: number, about: Point) {
    const shift = 1 / this.#zoom - 1 / zoom;
    const { x, y } = this.#centre;
    this.#centre = { x: x + about.x * shift, y: y + about.y * shift };
    this.#zoom = zoom;
    this.#glide = undefined;
    this.#zooming = undefined;
    this.#caption();
    this.#paintSoon();
  }

  #wheel(event: WheelEvent) {
    event.preventDefault();
    if (event.ctrlKey) {
      const zoom = this.#zoom * Math.exp(-event.deltaY * 0.01);
      this.#setZoom(clamp(zoom, ZOOM.least, ZOOM.most), this.#at(event));
      return;
    }
    const lines = event.deltaMode === 1 ? 16 : 1;
    this.#glide = undefined;
    this.#centre = {
      x: this.#centre.x + (event.deltaX * lines) / this.#zoom,
      y: this.#centre.y + (event.deltaY * lines) / this.#zoom,
    };
    // The symbols move under a resting pointer, so it no longer says which one is meant.
    this.#hovered = undefined;
    this.#caption();
    this.#paintSoon();
  }

  /** Keys are pressed many times over, so what they do is immediate. */
  #key(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey || !this.#items.length) return;
    const move = MOVES[event.key];
    this.#hovered = undefined;
    if (move) {
      const cell = { col: this.#cell.col + move.col, row: this.#cell.row + move.row };
      this.#glide = undefined;
      this.#centre = position(cell, this.#spacing);
      this.#caption(cell);
      this.querySelector("[data-field-status]")!.textContent = this.#symbols[this.#shown]!.name;
    } else if (event.key === "Enter" || event.key === " ") {
      void this.#copy(this.#shown, event.shiftKey ? "code" : "name");
    } else if (event.key === "+" || event.key === "=") {
      this.#setZoom(clamp(this.#zoom * 1.25, ZOOM.least, ZOOM.most), { x: 0, y: 0 });
    } else if (event.key === "-") {
      this.#setZoom(clamp(this.#zoom / 1.25, ZOOM.least, ZOOM.most), { x: 0, y: 0 });
    } else return;
    event.preventDefault();
    this.#paintSoon();
  }

  /** Highlights a cell, by default the one under the pointer or in the middle, and names its symbol. */
  #caption(cell = this.#hovered ?? cellAt(this.#centre, this.#spacing)) {
    const moved = !same(cell, this.#cell);
    this.#cell = cell;
    this.#show(this.#items[this.#tile(cell)]);
    if (moved) this.#paintSoon();
  }

  #show(index: number | undefined) {
    const symbol = index === undefined ? undefined : this.#symbols[index];
    for (const button of this.querySelectorAll<HTMLButtonElement>("[data-take]")) {
      button.hidden = !symbol;
    }
    if (!symbol) return;
    this.#shown = index!;
    const format = this.#format === "Character" ? "Unicode" : this.#format;
    const name = this.querySelector(".name")!;
    const code = this.querySelector(".code")!;
    // The character itself is a blank box in the bar's font, so it keeps its Unicode name.
    const written = FORMATS[format](symbol.hex);
    if (name.textContent === symbol.name && code.textContent === written) return;
    name.textContent = symbol.name;
    code.textContent = written;
    this.querySelector(".group")!.textContent = symbol.group;
    this.querySelector('[data-take="name"]')!.setAttribute("aria-label", `Copy ${symbol.name}`);
    this.querySelector('[data-take="code"]')!.setAttribute(
      "aria-label",
      `Copy the code of ${symbol.name}, ${written}`,
    );
    this.#release();
  }
}

if (!customElements.get("symbol-field")) customElements.define("symbol-field", SymbolField);
