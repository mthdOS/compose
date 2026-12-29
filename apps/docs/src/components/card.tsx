import type { CSSProperties } from "react";
import { LARGE } from "@/lib/mark";

/** The image's size in pixels. Apps crop a shared link's image to this shape. */
export const CARD_SIZE = { width: 1200, height: 630 };

/** Room for the text: the paper's 744 pixels less its margins. The right one is wider, so a full line stays clear of the ink. */
export const TEXT_WIDTH = 552;

/** The logo is wider than Sapling's and Parade's, which are 256 pixels each way. At this height it covers as much as they do. */
const LOGO_HEIGHT = 220;

const PAPER = { background: "#f5f5f5", title: "#343434", text: "#636363" };
const INK = { background: "#161616", logo: "#f5f5f5" };

export interface CardText {
  title: string;
  /** This and the section are left out on the home page, which stands for the whole site. */
  description?: string;
  section?: string;
}

/** A text in its lines. Without `lines` it wraps by itself, and is cut after `most`. */
export interface Setting {
  size: number;
  lines?: string[];
  most: number;
}

interface Props extends CardText {
  titleSetting: Setting;
  descriptionSetting?: Setting;
}

/** How the two texts look apart from their size, so `lib/card.ts` can measure them before the image is drawn. */
export const TITLE = {
  color: PAPER.title,
  fontFamily: "Compose Serif",
  letterSpacing: "-0.025em",
  lineHeight: 1.08,
} as const;
export const DESCRIPTION = { fontFamily: "Compose Sans", lineHeight: 1.4 } as const;

function Lines({
  text,
  setting: { size, lines, most },
  style,
}: {
  text: string;
  setting: Setting;
  style: CSSProperties;
}) {
  if (!lines) {
    const wrap = { lineClamp: most, overflowWrap: "anywhere", width: TEXT_WIDTH } as const;
    return <div style={{ ...style, ...wrap, fontSize: size }}>{text}</div>;
  }
  return (
    <div style={{ ...style, display: "flex", flexDirection: "column", fontSize: size }}>
      {lines.map((line) => (
        <div key={line} style={{ whiteSpace: "nowrap" }}>
          {line}
        </div>
      ))}
    </div>
  );
}

/**
 * The image an app shows for a shared link: text on paper, the logo on ink. Apps show one image to everyone, so it
 * has both themes in it and suits a light or a dark chat. It matches the images of the sites built with Sapling.
 */
export function Card({ section, title, titleSetting, description, descriptionSetting }: Props) {
  return (
    <div style={{ display: "flex", ...CARD_SIZE, fontFamily: "Compose Sans" }}>
      <div
        style={{
          background: PAPER.background,
          color: PAPER.text,
          display: "flex",
          flexDirection: "column",
          padding: "64px 120px 68px 72px",
          width: 744,
        }}
      >
        <div style={{ alignItems: "baseline", display: "flex", gap: 22, whiteSpace: "nowrap" }}>
          <div
            style={{
              color: PAPER.title,
              fontFamily: "Compose Serif",
              fontSize: 36,
              letterSpacing: "-0.02em",
              lineHeight: 1.2,
            }}
          >
            Compose
          </div>
          <div style={{ fontSize: 26 }}>{section}</div>
        </div>
        <div style={{ flex: 1 }} />
        <Lines text={title} setting={titleSetting} style={TITLE} />
        {description && descriptionSetting && (
          <Lines
            text={description}
            setting={descriptionSetting}
            style={{ ...DESCRIPTION, marginTop: 30 }}
          />
        )}
      </div>
      <div
        style={{
          alignItems: "center",
          background: INK.background,
          display: "flex",
          flex: 1,
          justifyContent: "center",
        }}
      >
        <svg
          viewBox="0 0 20 16"
          width={LOGO_HEIGHT * 1.25}
          height={LOGO_HEIGHT}
          fill="none"
          stroke={INK.logo}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path strokeWidth={LARGE.width} d={LARGE.shape} />
          <path strokeWidth={LARGE.line} d={LARGE.shading} />
        </svg>
      </div>
    </div>
  );
}
