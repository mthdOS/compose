/**
 * Generate mapping.ts: which Lucide names this package also answers to.
 *
 * A Lucide name is matched, in this order, by
 * 1. the CURATED table in this file,
 * 2. an identical slug,
 * 3. the same words in another order (`circle-arrow-left` = `arrow-left-circle`).
 * A historical Lucide alias follows its canonical name. A Lucide name with no
 * counterpart gets no row, so importing it fails at build time instead of
 * drawing a different icon. Nor does one that is also the name of an icon here
 * with another drawing, because `NameIcon` would be ours and `Name` Lucide's.
 *
 * Run verify.mts --apply afterwards: it renders both icons of every pair and
 * turns off the ones that do not look alike.
 *
 * The Lucide catalog comes from the `lucide-static` devDependency, so this is
 * reproducible on a clean checkout and the version is pinned in package.json.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const __dirname = import.meta.dirname;
const packageRoot = path.join(__dirname, "../..");
const mappingOut = path.join(__dirname, "mapping.ts");
const svgDir = path.join(packageRoot, "icons-svg");
const dataDir = path.join(packageRoot, "icons-data");

const require = createRequire(import.meta.url);

/** A row of the generated mapping file. */
interface Mapping {
  blodeName: string;
  category: string;
  lucideName: string;
  match: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function kebabToPascal(kebab: string): string {
  return kebab
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

function sortedWords(slug: string): string {
  return slug.split("-").toSorted().join("-");
}

/** Lucide names whose icon goes by another slug here. Every slug must exist. */
const CURATED: Record<string, string> = {
  // Decide and status
  Check: "checkmark",
  CheckCheck: "double-checkmark",
  X: "cross",
  Plus: "plus",
  Minus: "minus",
  CircleCheck: "circle-check",
  CircleCheckBig: "circle-check",
  CircleX: "circle-x",
  OctagonX: "circle-x",
  Ban: "circle-ban",
  CirclePlus: "circle-plus",
  CircleMinus: "circle-minus",
  SquareCheck: "square-check",
  SquareCheckBig: "square-check",
  SquareMinus: "square-minus",
  SquarePlus: "square-plus",
  Square: "square",
  SquareDashed: "square-dashed",
  Heart: "heart",
  Star: "star",
  StarHalf: "star-half",
  ThumbsUp: "thumbs-up",
  ThumbsDown: "thumbs-down",
  SmilePlus: "add-reaction",
  Smile: "emoji-smile",
  Meh: "emoji-neutral",
  Frown: "emoji-sad",
  Info: "circle-info",
  CircleQuestionMark: "circle-question",
  CircleAlert: "circle-alert",
  TriangleAlert: "triangle-alert",
  LoaderCircle: "loading-circle",
  Loader: "loading-circle",
  Circle: "circle",
  CircleDashed: "circle-dashed",
  Bell: "bell",
  BellRing: "bell-active",
  BellOff: "bell-off",
  Flag: "flag",
  Siren: "siren",
  Construction: "wip",
  TrafficCone: "traffic-cone",
  BadgeCheck: "badge-check",
  Hourglass: "hourglass",
  Timer: "stopwatch",
  ClockAlert: "clock-alert",
  // Navigate
  ChevronsUpDown: "chevrons-up-down",
  ChevronsDownUp: "chevrons-down-up",
  ChevronsUp: "chevron-double-up",
  ChevronsRight: "chevron-double-right",
  ChevronsDown: "chevron-double-down",
  ChevronsLeft: "chevron-double-left",
  CircleArrowUp: "arrow-up-circle",
  CircleArrowRight: "arrow-right-circle",
  CircleArrowDown: "arrow-down-circle",
  CircleArrowLeft: "arrow-left-circle",
  ArrowUpToLine: "arrow-wall-up",
  ArrowRightToLine: "arrow-wall-right",
  ArrowDownToLine: "arrow-wall-down",
  ArrowLeftToLine: "arrow-wall-left",
  CornerDownLeft: "corner-down-left",
  CornerDownRight: "corner-down-right",
  ExternalLink: "square-arrow-out",
  SquareArrowOutUpRight: "square-arrow-out",
  Menu: "bars-three",
  Equal: "bars-two",
  Ellipsis: "dots-horizontal",
  EllipsisVertical: "dots-vertical",
  Grip: "dot-grid",
  House: "home",
  Compass: "compass",
  Signpost: "direction",
  LogOut: "arrow-box-left",
  LogIn: "arrow-box-right",
  DoorClosed: "door",
  // Arrange
  GripVertical: "drag-handle",
  Move: "move",
  Hand: "hand",
  ArrowUpDown: "arrow-top-bottom",
  ArrowLeftRight: "arrow-left-right",
  ArrowRightLeft: "arrow-left-right",
  MoveHorizontal: "arrow-expand-hor",
  MoveVertical: "arrow-expand-ver",
  Maximize2: "expand",
  Expand: "expand",
  Shrink: "shrink",
  Minimize2: "shrink",
  Maximize: "full-screen",
  Minimize: "exit-full-screen",
  UnfoldVertical: "arrows-show",
  FoldVertical: "arrows-hide",
  Split: "arrow-split-up",
  PanelLeft: "sidebar-left",
  PanelRight: "sidebar-right",
  PanelBottom: "layout-bottom",
  Columns2: "columns",
  Rows2: "rows",
  Columns3: "columns-3",
  LayoutGrid: "layout-grid",
  Grid2x2: "table",
  LayoutDashboard: "layout-dashboard",
  Table2: "table",
  Kanban: "kanban-view",
  Layers: "layers-three",
  AlignStartVertical: "align-objects-left",
  AlignCenterVertical: "align-objects-center",
  AlignEndVertical: "align-objects-right",
  AlignStartHorizontal: "align-objects-top",
  AlignCenterHorizontal: "align-objects-middle",
  AlignEndHorizontal: "align-objects-bottom",
  // Find
  Search: "magnifying-glass",
  ZoomIn: "zoom-in",
  ZoomOut: "zoom-out",
  FileSearch: "page-search",
  Funnel: "filter",
  ListFilter: "filter-lines",
  ArrowUpNarrowWide: "sort-ascending",
  ArrowDownWideNarrow: "sort-descending",
  ArrowDownAZ: "sort-a-z",
  ArrowDownZA: "sort-z-a",
  Settings: "settings-gear",
  Cog: "settings-gear",
  Settings2: "sliders",
  SlidersHorizontal: "sliders",
  ToggleRight: "toggle",
  Target: "target",
  // Act
  Copy: "copy",
  Scissors: "scissors",
  Clipboard: "clipboard",
  ClipboardList: "square-checklist",
  Pencil: "pencil",
  PencilLine: "pencil",
  SquarePen: "square-pencil",
  Signature: "signature",
  Trash: "trash-can",
  Trash2: "trash-can",
  Eraser: "eraser",
  Archive: "archive",
  ArchiveRestore: "unarchive",
  Undo2: "arrow-undo-up",
  Redo2: "arrow-redo-up",
  RotateCw: "rotate-right",
  RotateCcw: "rotate-left",
  RefreshCw: "refresh",
  RefreshCcw: "refresh",
  Repeat: "arrows-repeat",
  Repeat2: "arrows-repeat",
  Share: "share",
  Share2: "share-nodes",
  Forward: "arrow-share-right",
  Reply: "arrow-share-left",
  Send: "paper-plane",
  Download: "arrow-inbox",
  Upload: "arrow-out-of-box",
  Import: "import",
  Save: "floppy-disk",
  Link: "chain-link",
  Link2: "chain-link",
  Unlink: "broken-chain-link",
  Paperclip: "paperclip",
  Pin: "pin",
  PinOff: "unpin",
  Bookmark: "bookmark",
  BookmarkMinus: "bookmark-delete",
  BookmarkX: "bookmark-delete",
  Eye: "eye-open",
  EyeOff: "eye-slash",
  Printer: "printer",
  Wrench: "maintenance",
  Brush: "brush",
  Paintbrush: "brush",
  // Input
  Command: "cmd",
  Option: "opt",
  ArrowBigUp: "shift",
  Delete: "backward",
  Space: "spacebar",
  Keyboard: "keyboard-cable",
  MousePointer: "cursor",
  MousePointer2: "cursor",
  MousePointerClick: "cursor-click",
  Mouse: "mouse",
  AtSign: "at",
  Hash: "hashtag",
  SquareSlash: "run-shortcut",
  TextCursor: "text-indicator",
  TextCursorInput: "input-form",
  RectangleEllipsis: "password",
  // Write
  Strikethrough: "strike-through",
  Baseline: "text-color",
  LineHeight: "line-height",
  Highlighter: "highlight",
  RemoveFormatting: "remove-textstyle",
  Heading1: "h1",
  Heading2: "h2",
  Heading3: "h3",
  Pilcrow: "paragraph",
  Type: "text",
  ALargeSmall: "text-size",
  CaseSensitive: "title-case",
  TextAlignStart: "alignment-left",
  TextAlignCenter: "alignment-center",
  TextAlignEnd: "alignment-right",
  TextAlignJustify: "alignment-justify",
  List: "bullet-list",
  ListOrdered: "numbered-list",
  ListChecks: "checklist",
  ListTodo: "checklist",
  ListPlus: "list-add",
  ListIndentIncrease: "text-indent-left",
  ListIndentDecrease: "text-indent-right",
  Quote: "quote",
  SpellCheck: "auto-correct",
  Languages: "translate",
  TextSelect: "text-select",
  SeparatorHorizontal: "divider",
  // Know
  File: "file-bend",
  FileInput: "file-import",
  FileOutput: "file-export",
  FileChartColumn: "file-chart",
  FileArchive: "file-zip",
  FileDown: "file-download",
  ScrollText: "script",
  LibraryBig: "books",
  StickyNote: "note",
  FolderPlus: "folder-add",
  FolderX: "folder-delete",
  FolderPen: "folder-edit",
  FolderSymlink: "folder-link",
  FolderLock: "folder-restricted",
  FolderInput: "move-folder",
  FolderUp: "folder-upload",
  FolderDown: "folder-download",
  Folder: "folder",
  Inbox: "inbox-empty",
  Rss: "rss-feed",
  History: "history",
  // Think and build
  Bot: "robot",
  Network: "organisation",
  Sparkles: "sparkles",
  WandSparkles: "magic-wand",
  Lightbulb: "light-bulb",
  Gavel: "judge-gavel",
  AudioLines: "voice",
  Code: "code",
  CodeXml: "code",
  SquareCode: "code",
  Braces: "braces",
  Brackets: "brackets",
  Terminal: "console",
  SquareTerminal: "console",
  GitBranch: "branch",
  GitCommitHorizontal: "commits",
  GitCommitVertical: "commits",
  GitPullRequest: "pull-request",
  GitPullRequestClosed: "request-closed",
  GitPullRequestDraft: "draft",
  GitMerge: "merged",
  GitMergeConflict: "merge-conflict",
  GitFork: "fork-code",
  Diff: "changes",
  ListTree: "code-tree",
  Component: "components",
  Variable: "variables",
  Box: "cube",
  Webhook: "webhooks",
  Plug: "plugin",
  PackagePlus: "package-add",
  PackageMinus: "package-remove",
  PackageX: "package-block",
  AppWindow: "window",
  // Prove, ship, operate and protect
  FlaskConical: "lab",
  Scale: "law",
  Receipt: "receipt-bill",
  ReceiptText: "receipt-bill",
  CalendarClock: "calendar-clock",
  CalendarSync: "calendar-repeat",
  Gauge: "dashboard-middle",
  HardHat: "hard-hat",
  Database: "database",
  Server: "server",
  HardDrive: "storage",
  Microchip: "chip",
  Cpu: "chip",
  Activity: "activity",
  RadioTower: "signal-tower",
  HeartPulse: "heart-beat",
  ChartColumn: "bar-chart",
  ChartBar: "bar-chart-horizontal",
  ChartNoAxesColumn: "poll",
  ChartNoAxesColumnIncreasing: "signal-bars",
  Signal: "signal-bars",
  ChartLine: "line-chart",
  ChartPie: "pie-chart",
  ChartScatter: "point-chart",
  ChartColumnStacked: "stacked-bar-chart",
  TrendingUp: "trending-up",
  TrendingDown: "trending-down",
  LockOpen: "unlocked",
  Key: "key",
  KeyRound: "key",
  FingerprintPattern: "fingerprint",
  ScanFace: "face-id",
  ShieldX: "shield-crossed",
  ShieldAlert: "shield-access",
  HatGlasses: "incognito",
  // Time, talk and people
  Calendar: "calendar",
  CalendarPlus: "calendar-add",
  CalendarMinus: "calendar-remove",
  MessageCircle: "chat-bubble",
  MessagesSquare: "chat-bubbles",
  MessageSquare: "bubble",
  MessageSquareText: "bubble-text",
  MessageSquarePlus: "bubble-plus",
  MessageSquareCheck: "bubble-check",
  MessageSquareX: "bubble-crossed",
  MessageSquareWarning: "bubble-alert",
  MessageSquareQuote: "bubble-quotes",
  MessageSquareMore: "bubble-dots",
  MessageCircleQuestionMark: "bubble-question",
  Mail: "email",
  MailPlus: "email-plus",
  MailCheck: "email-check",
  MailMinus: "email-remove",
  PhoneOff: "call-cancel",
  PhoneIncoming: "call-incoming",
  PhoneOutgoing: "call-outgoing",
  Headset: "support",
  User: "people",
  UserRound: "people",
  CircleUser: "people-circle",
  CircleUserRound: "people-circle",
  IdCard: "people-id-card",
  Contact: "contacts",
  UserPlus: "people-add",
  UserCheck: "people-added",
  UserMinus: "people-remove",
  UserPen: "people-edit",
  UserCog: "people-gear",
  Users: "group",
  UsersRound: "team",
  PersonStanding: "circle-person",
  Accessibility: "wheelchair",
  Captions: "closed-captioning",
  // Media, design and devices
  Image: "image",
  ImagePlus: "add-image",
  Camera: "camera",
  CameraOff: "camera-off",
  PictureInPicture2: "picture-in-picture",
  Monitor: "studio-display",
  ScreenShare: "share-screen",
  Cast: "chromecast",
  CirclePlay: "play-circle",
  CircleStop: "stop-circle",
  SkipForward: "skip",
  SkipBack: "back",
  Podcast: "podcast",
  ListMusic: "playlist",
  Music: "audio",
  Mic: "microphone",
  MicOff: "microphone-off",
  Volume2: "volume-full",
  Volume1: "volume-half",
  Volume: "volume-low",
  VolumeX: "volume-off",
  Palette: "color-palette",
  SwatchBook: "color-swatch",
  Pipette: "eyedropper",
  Ruler: "ruler",
  Contrast: "circle-half",
  Spline: "bezier-curve",
  PaintBucket: "paint-bucket",
  RectangleHorizontal: "rectangle",
  Shapes: "shapes",
  Smartphone: "smartphone",
  Laptop: "macbook",
  MonitorSmartphone: "devices",
  Watch: "smartwatch",
  Tv: "television",
  Gamepad2: "gamecontroller",
  Battery: "battery-empty",
  BatteryMedium: "battery-half",
  BatteryCharging: "battery-loading",
  Wifi: "wifi",
  WifiLow: "wifi-weak",
  WifiOff: "wifi-no-signal",
  Nfc: "nfc",
  // Trade, place, weather and categories
  CreditCard: "credit-card",
  Wallet: "wallet",
  CircleDollarSign: "coin-dollar",
  CirclePoundSterling: "coin-pounds",
  Banknote: "banknote",
  Coins: "coins",
  Landmark: "bank",
  ShoppingCart: "basket",
  ShoppingBag: "shopping-bag",
  Gift: "gift",
  Building2: "buildings",
  Store: "store",
  Plane: "airplane",
  PlaneTakeoff: "airplane-up",
  PlaneLanding: "airplane-down",
  Car: "car",
  CarFront: "car",
  CarTaxiFront: "car-taxi",
  TrainFront: "train",
  Luggage: "suitcase",
  Sailboat: "boat",
  CloudSun: "cloudy-sun",
  CloudRain: "rainy",
  Zap: "thunder",
  Snowflake: "snow-flakes",
  Droplet: "drop",
  Thermometer: "thermostat",
  Umbrella: "umbrella",
  Briefcase: "suitcase-work",
  GraduationCap: "graduate-cap",
  PartyPopper: "celebrate",
  Gem: "diamond",
  Flame: "fire",
  Sprout: "growth",
  TreeDeciduous: "tree",
  PawPrint: "pets",
  Pill: "medicine-tablet",
  Syringe: "injection",
  Utensils: "fork-knife",
  Coffee: "cup-hot",
  Apple: "apples",
  Martini: "cocktail",
  Cake: "birthday-cake",
  Shirt: "fashion",
  Flashlight: "torch",
  VenetianMask: "mask",
  LampDesk: "desk-lamp",
  Footprints: "footsteps",
};

/** Same word, different thing: in Lucide, `Group` puts objects together. */
const UNRELATED = new Set(["Group"]);

function loadLucideCatalog(): {
  aliasToCanonical: Record<string, string>;
  slugs: string[];
} {
  const tags: unknown = require("lucide-static/tags.json");
  if (!isRecord(tags)) {
    throw new Error("lucide-static/tags.json is not an object.");
  }
  // lucide-static's declaration file ends in one `export { ... }` listing every
  // public name. Historical aliases appear there as `Canonical as Alias`, which
  // is the only machine-readable alias map Lucide publishes.
  const declarationPath = require.resolve("lucide-static/dist/lucide-static.d.ts");
  const declaration = fs.readFileSync(declarationPath, "utf-8");
  const exportBlock = declaration.match(/export \{([^}]*)\};?\s*$/m);
  if (!exportBlock) {
    throw new Error(
      `Could not find the export list in ${declarationPath}. The lucide-static layout changed; update this parser.`,
    );
  }

  const aliasToCanonical: Record<string, string> = {};
  for (const entry of exportBlock[1].split(",")) {
    const aliased = entry.trim().match(/^(\w+) as (\w+)$/);
    if (aliased) {
      aliasToCanonical[aliased[2]] = aliased[1];
    }
  }

  return { aliasToCanonical, slugs: Object.keys(tags) };
}

/** Line icon slug → its category. Filled icons share their line icon's record. */
function loadIcons(): Map<string, string> {
  return new Map(
    fs
      .readdirSync(svgDir)
      .filter((file) => file.endsWith(".svg") && !file.endsWith("-filled.svg"))
      .toSorted()
      .map((file) => {
        const slug = path.basename(file, ".svg");
        const meta: unknown = JSON.parse(
          fs.readFileSync(path.join(dataDir, `${slug}.json`), "utf-8"),
        );
        if (!isRecord(meta) || typeof meta.category !== "string") {
          throw new Error(`icons-data/${slug}.json has no category.`);
        }
        return [slug, meta.category] as const;
      }),
  );
}

function main(): void {
  const { aliasToCanonical, slugs: lucideSlugs } = loadLucideCatalog();
  const icons = loadIcons();
  const out = new Map<string, Mapping>();

  const ours = new Map([...icons.keys()].map((slug) => [kebabToPascal(slug), slug]));
  /** `Cross` is a first-aid cross in Lucide and `cross` closes things here. `CrossIcon` is ours, so `Cross` gets no row. */
  const isTaken = (lucideName: string, slug: string): boolean =>
    (ours.get(lucideName) ?? slug) !== slug;

  const add = (lucideName: string, slug: string, match: string): void => {
    const category = icons.get(slug);
    if (category === undefined || out.has(lucideName) || isTaken(lucideName, slug)) {
      return;
    }
    out.set(lucideName, {
      blodeName: `${kebabToPascal(slug)}Icon`,
      category,
      lucideName,
      match,
    });
  };

  const lucideNames = new Set(lucideSlugs.map(kebabToPascal));
  for (const [lucideName, slug] of Object.entries(CURATED)) {
    if (!icons.has(slug)) {
      throw new Error(`CURATED sends ${lucideName} to "${slug}", which is not an icon.`);
    }
    if (!(lucideNames.has(lucideName) || lucideName in aliasToCanonical)) {
      throw new Error(`CURATED maps "${lucideName}", which is not a Lucide name.`);
    }
    add(lucideName, slug, "curated");
  }

  for (const slug of lucideSlugs) {
    if (!UNRELATED.has(kebabToPascal(slug))) {
      add(kebabToPascal(slug), slug, "exact");
    }
  }

  const byWords = new Map([...icons.keys()].map((slug) => [sortedWords(slug), slug]));
  for (const slug of lucideSlugs) {
    add(kebabToPascal(slug), byWords.get(sortedWords(slug)) ?? "", "reordered");
  }

  const slugOf = new Map([...ours].map(([name, slug]) => [`${name}Icon`, slug]));
  for (const [alias, canonical] of Object.entries(aliasToCanonical)) {
    const target = out.get(canonical);
    if (target && !out.has(alias) && !isTaken(alias, slugOf.get(target.blodeName) ?? "")) {
      out.set(alias, { ...target, lucideName: alias, match: `alias:${target.match}` });
    }
  }

  const entries = [...out.values()].toSorted((a, b) => a.lucideName.localeCompare(b.lucideName));
  const body = entries
    .map(
      (entry) => `  {
    blodeName: "${entry.blodeName}",
    category: "${entry.category}",
    hasMatch: true,
    lucideName: "${entry.lucideName}",
    match: "${entry.match}",
  },`,
    )
    .join("\n");

  fs.writeFileSync(
    mappingOut,
    `// Generated by scripts/lucide/generate.mts. Run scripts/lucide/verify.mts --apply next.
export const mappings = [
${body}
];
`,
  );
  console.log(
    `Wrote ${entries.length} of ${lucideSlugs.length} Lucide names and ${Object.keys(aliasToCanonical).length} historical aliases`,
  );
}

main();
