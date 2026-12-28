/**
 * Generate mapping.ts: which Lucide names this package also answers to.
 *
 * A Lucide name is matched, in this order, by
 * 1. the CURATED table in this file,
 * 2. an identical slug,
 * 3. the same words in another order (`circle-arrow-left` = `arrow-left-circle`).
 * A historical Lucide alias follows its canonical name. A Lucide name with no
 * counterpart gets no row, so importing it fails at build time instead of
 * drawing a different icon.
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
  Check: "checkmark-1",
  CheckCheck: "double-checkmark-1",
  X: "cross-large",
  Plus: "plus-medium",
  Minus: "minus-medium",
  CircleCheck: "check-circle-2",
  CircleCheckBig: "check-circle-2",
  CircleX: "circle-x",
  OctagonX: "circle-x",
  Ban: "circle-ban-sign",
  CirclePlus: "circle-plus",
  CircleMinus: "circle-minus",
  SquareCheck: "square-check",
  SquareCheckBig: "square-check",
  SquareMinus: "square-minus",
  SquarePlus: "square-plus",
  Square: "square-placeholder",
  SquareDashed: "square-placeholder-dashed",
  Heart: "heart",
  Star: "star",
  StarHalf: "star-half",
  ThumbsUp: "thumbs-up",
  ThumbsDown: "thumbs-down",
  SmilePlus: "emoji-add-reaction",
  Smile: "emoji-smile",
  Meh: "emoji-neutral",
  Frown: "emoji-sad",
  Info: "circle-info",
  CircleQuestionMark: "circle-questionmark",
  CircleAlert: "exclamation-circle",
  TriangleAlert: "exclamation-triangle",
  LoaderCircle: "loading-circle",
  Loader: "loading-circle",
  Circle: "form-circle",
  CircleDashed: "circle-dashed",
  Bell: "bell-2",
  BellRing: "bell-2-active",
  BellOff: "bell-2-off",
  Flag: "flag-1",
  Siren: "siren",
  Construction: "wip",
  TrafficCone: "traffic-cone",
  BadgeCheck: "subscription-tick-2",
  Hourglass: "hourglass",
  Timer: "stopwatch",
  ClockAlert: "clock-alert",
  // Navigate
  ChevronsUpDown: "chevron-grabber-vertical",
  ChevronsDownUp: "chevron-grabber-vertical-toward",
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
  CornerDownLeft: "arrow-corner-down-left",
  CornerDownRight: "arrow-corner-down-right",
  ExternalLink: "square-arrow-top-right-2",
  SquareArrowOutUpRight: "square-arrow-top-right-2",
  Menu: "bars-three",
  Equal: "bars-two",
  Ellipsis: "dot-grid-1x3-horizontal",
  EllipsisVertical: "dot-grid-1x3-vertical",
  Grip: "dot-grid-3x3",
  House: "home-roof-door",
  Compass: "compass-round",
  Signpost: "direction-1",
  LogOut: "arrow-box-left",
  LogIn: "arrow-box-right",
  DoorClosed: "door",
  // Arrange
  GripVertical: "dot-grid-2x3-vertical",
  Move: "arrow-up-down-left-right",
  Hand: "hand-5-finger",
  ArrowUpDown: "arrow-top-bottom",
  ArrowLeftRight: "arrow-left-right",
  ArrowRightLeft: "arrow-left-right",
  MoveHorizontal: "arrow-expand-hor",
  MoveVertical: "arrow-expand-ver",
  Maximize2: "expand-45",
  Minimize2: "minimize-45",
  Maximize: "full-screen",
  Minimize: "downsize",
  UnfoldVertical: "arrows-show",
  FoldVertical: "arrows-hide",
  Split: "arrow-split-up",
  PanelLeft: "sidebar-simple-left-wide",
  PanelRight: "sidebar-simple-right-wide",
  PanelBottom: "layout-bottom",
  Columns2: "column-wide-half",
  Columns3: "columns-3-wide",
  LayoutGrid: "layout-grid-3",
  Grid2x2: "table",
  LayoutDashboard: "layout-dashboard",
  Table2: "table",
  Kanban: "kanban-view",
  Layers: "layers-three",
  AlignStartVertical: "vertical-alignment-left",
  AlignCenterVertical: "vertical-alignment-center",
  AlignEndVertical: "vertical-alignment-right",
  AlignStartHorizontal: "horizontal-alignment-top",
  AlignCenterHorizontal: "horizontal-alignment-center",
  AlignEndHorizontal: "horizontal-alignment-bottom",
  // Find
  Search: "magnifying-glass",
  ZoomIn: "zoom-in",
  ZoomOut: "zoom-out",
  FileSearch: "page-text-search",
  Funnel: "filter-1",
  ListFilter: "filter-2",
  ArrowUpNarrowWide: "filter-asc",
  ArrowDownWideNarrow: "filter-desc",
  ArrowDownAZ: "filter-ascending",
  ArrowDownZA: "filter-descending",
  Settings: "settings-gear-2",
  Cog: "settings-gear-2",
  Settings2: "settings-slider-hor",
  SlidersHorizontal: "settings-slider-hor",
  ToggleRight: "settings-toggle-1",
  Target: "target",
  // Act
  Copy: "square-behind-square-1",
  Scissors: "scissors-1",
  Clipboard: "clipboard",
  ClipboardList: "square-checklist",
  Pencil: "pencil",
  PencilLine: "pencil",
  SquarePen: "edit-big",
  Signature: "signature",
  Trash: "trash-can",
  Trash2: "trash-can",
  Eraser: "eraser",
  Archive: "archive-1",
  ArchiveRestore: "unarchive",
  Undo2: "arrow-undo-up",
  Redo2: "arrow-redo-up",
  RotateCw: "arrow-rotate-clockwise",
  RotateCcw: "arrow-rotate-counter-clockwise",
  RefreshCw: "arrow-rotate-right-left",
  RefreshCcw: "arrow-rotate-right-left",
  Repeat: "arrows-repeat-right-left",
  Repeat2: "arrows-repeat-right-left",
  Share: "share-os",
  Share2: "share",
  Forward: "arrow-share-right",
  Reply: "arrow-share-left",
  Send: "paper-plane-top-right",
  Download: "arrow-inbox",
  Upload: "arrow-out-of-box",
  Import: "import",
  Save: "floppy-disk-1",
  Link: "chain-link-1",
  Link2: "chain-link-1",
  Unlink: "broken-chain-link-1",
  Paperclip: "paperclip-1",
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
  MousePointer: "cursor-1",
  MousePointer2: "cursor-1",
  MousePointerClick: "cursor-click",
  Mouse: "mouse-classic",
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
  Type: "text-1",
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
  Quote: "open-quote-2",
  SpellCheck: "auto-correct",
  Languages: "translate",
  TextSelect: "text-select",
  SeparatorHorizontal: "divider",
  // Know
  File: "file-bend",
  FileInput: "file-arrow-left-in",
  FileOutput: "file-arrow-right-out",
  FileChartColumn: "file-chart",
  FileArchive: "file-zip",
  FileDown: "file-download",
  ScrollText: "script",
  LibraryBig: "books",
  StickyNote: "note-1",
  FolderPlus: "folder-add-right",
  FolderX: "folder-delete",
  FolderPen: "folder-edit",
  FolderSymlink: "folder-link",
  FolderLock: "folder-restricted",
  FolderInput: "move-folder",
  FolderUp: "folder-upload",
  FolderDown: "folder-download",
  Folder: "folder-1",
  Inbox: "inbox-empty",
  Rss: "rss-feed",
  History: "history",
  // Think and build
  Bot: "robot",
  Network: "organisation",
  Sparkles: "sparkles-soft",
  WandSparkles: "magic-wand-2",
  Lightbulb: "light-bulb-simple",
  Gavel: "judge-gavel",
  AudioLines: "voice-1",
  Code: "code-large",
  CodeXml: "code-large",
  SquareCode: "code",
  Braces: "brackets-2",
  Brackets: "brackets-1",
  Terminal: "console-simple",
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
  Box: "threed-box-top",
  Webhook: "webhooks",
  Plug: "plugin-1",
  PackagePlus: "package-add",
  PackageMinus: "package-remove",
  PackageX: "package-block",
  AppWindow: "window",
  // Prove, ship, operate and protect
  FlaskConical: "lab",
  Scale: "law",
  Receipt: "receipt-bill",
  ReceiptText: "receipt-bill",
  CalendarClock: "calendar-clock-4",
  CalendarSync: "calendar-repeat",
  Gauge: "dashboard-middle",
  HardHat: "construction-helmet",
  Database: "server-1",
  Server: "server",
  HardDrive: "storage",
  Microchip: "chip-simple",
  Cpu: "processor",
  Activity: "trending-1",
  RadioTower: "signal-tower",
  HeartPulse: "heart-beat",
  ChartColumn: "chart-7",
  ChartLine: "line-chart-1",
  ChartPie: "pie-chart-1",
  ChartScatter: "point-chart",
  ChartColumnStacked: "stacked-bar-chart-2",
  TrendingUp: "trending-3",
  TrendingDown: "trending-6",
  LockOpen: "unlocked",
  Key: "key-2",
  KeyRound: "key-2",
  FingerprintPattern: "finger-print-1",
  ScanFace: "face-id",
  ShieldX: "shield-crossed",
  ShieldAlert: "shield-access",
  HatGlasses: "incognito",
  // Time, talk and people
  Calendar: "calendar-1",
  CalendarPlus: "calendar-add",
  CalendarMinus: "calendar-remove",
  MessageCircle: "bubble-3",
  MessagesSquare: "chat-bubbles",
  MessageSquare: "bubble-wide",
  MessageSquareText: "bubble-text",
  MessageSquarePlus: "bubble-plus",
  MessageSquareCheck: "bubble-check",
  MessageSquareX: "bubble-crossed",
  MessageSquareWarning: "bubble-alert",
  MessageSquareQuote: "bubble-quotes",
  MessageSquareMore: "bubble-dots",
  MessageCircleQuestionMark: "bubble-question",
  Mail: "email-3",
  MailPlus: "email-2-plus",
  MailCheck: "email-2-check",
  MailMinus: "email-2-remove",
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
  Users: "group-1",
  UsersRound: "team",
  PersonStanding: "circle-person",
  Accessibility: "wheelchair",
  Captions: "closed-captioning",
  // Media, design and devices
  Image: "images-1",
  ImagePlus: "add-image",
  Camera: "camera-1",
  CameraOff: "camera-off-1",
  PictureInPicture2: "picture-in-picture",
  Monitor: "studio-display",
  ScreenShare: "share-screen",
  Cast: "chromecast",
  CirclePlay: "play-circle",
  CircleStop: "stop-circle",
  SkipForward: "skip",
  SkipBack: "back",
  Podcast: "podcast-1",
  ListMusic: "playlist",
  Music: "audio",
  Mic: "microphone",
  MicOff: "microphone-off",
  Volume2: "volume-full",
  Volume1: "volume-half",
  Volume: "volume-minimum",
  VolumeX: "volume-off",
  Palette: "color-palette",
  SwatchBook: "color-swatch",
  Pipette: "eyedropper",
  Ruler: "ruler",
  Contrast: "circle-half-fill",
  Spline: "bezier-curve",
  PaintBucket: "paint-bucket-drop",
  RectangleHorizontal: "form-rectangle",
  Shapes: "forms-circle-square",
  Smartphone: "phone-dynamic-island",
  Laptop: "macbook",
  MonitorSmartphone: "devices-2",
  Watch: "smartwatch-1",
  Tv: "television",
  Gamepad2: "gamecontroller",
  Battery: "battery-empty",
  BatteryCharging: "battery-loading",
  Wifi: "wifi-full",
  WifiLow: "wifi-weak",
  WifiOff: "wifi-no-signal",
  Nfc: "nfc-1",
  // Trade, place, weather and categories
  CreditCard: "credit-card-1",
  Wallet: "wallet-1",
  CircleDollarSign: "coin-dollar",
  CirclePoundSterling: "coin-pounds",
  Banknote: "banknote-1",
  Coins: "coins",
  Landmark: "bank",
  ShoppingCart: "basket-1",
  ShoppingBag: "shopping-bag-1",
  Gift: "gift-1",
  Building2: "buildings",
  Store: "store-1",
  Plane: "airplane",
  PlaneTakeoff: "airplane-up",
  PlaneLanding: "airplane-down",
  Car: "car-front-view",
  CarFront: "car-front-view",
  CarTaxiFront: "car-taxi",
  TrainFront: "train-front-view",
  Luggage: "suitcase",
  Sailboat: "boat",
  CloudSun: "cloudy-sun",
  CloudRain: "rainy",
  Zap: "thunder",
  Snowflake: "snow-flakes",
  Droplet: "drop",
  Thermometer: "thermostat",
  Umbrella: "umbrella-security",
  Briefcase: "suitcase-work",
  GraduationCap: "graduate-cap",
  PartyPopper: "celebrate",
  Gem: "diamond",
  Flame: "fire-1",
  Sprout: "growth",
  TreeDeciduous: "tree",
  PawPrint: "pets",
  Cross: "medical-cross",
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

  const add = (lucideName: string, slug: string, match: string): void => {
    const category = icons.get(slug);
    if (category === undefined || out.has(lucideName)) {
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
    add(kebabToPascal(slug), slug, "exact");
  }

  const byWords = new Map([...icons.keys()].map((slug) => [sortedWords(slug), slug]));
  for (const slug of lucideSlugs) {
    add(kebabToPascal(slug), byWords.get(sortedWords(slug)) ?? "", "reordered");
  }

  for (const [alias, canonical] of Object.entries(aliasToCanonical)) {
    const target = out.get(canonical);
    if (target && !out.has(alias)) {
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
