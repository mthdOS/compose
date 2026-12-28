/** The ladder every grey comes from. `ink` is the share of ink in the paper, in percent. */
export const SHADES = [
  { ink: 5, token: "--shade-5", role: "Code, bands" },
  { ink: 10, token: "--shade-10", role: "Fields, raised rows" },
  { ink: 17, token: "--shade-17", role: "Hover, focus" },
  { ink: 22, token: "--shade-22", role: "Rules" },
  { ink: 55, token: "--shade-55", role: "Marks" },
  { ink: 70, token: "--shade-70", role: "Faint text" },
  { ink: 100, token: "--foreground", role: "Text" },
];

export const SHADOWS = [
  { name: "Raised", token: "--elevation-raised", utility: "shadow-raised" },
  { name: "Card", token: "--elevation-card", utility: "shadow-card" },
  { name: "Popup", token: "--elevation-popup", utility: "shadow-popup" },
  { name: "Toast", token: "--elevation-toast", utility: "shadow-(--elevation-toast)" },
];
