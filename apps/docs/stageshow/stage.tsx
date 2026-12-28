import { useCallback, useEffect, useState } from "react";
import { Phone, Stage, Window } from "../../../packages/ui/stageshow/kit";
import { PHONE } from "./frames";

const WIDTH = 1720;
const HEIGHT = 1000;

/** The system theme, which the framed site follows too. */
function useDark(): boolean {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const system = matchMedia("(prefers-color-scheme: dark)");
    const read = () => {
      setDark(system.matches);
      document.documentElement.classList.toggle("dark", system.matches);
    };
    read();
    system.addEventListener("change", read);
    return () => system.removeEventListener("change", read);
  }, []);
  return dark;
}

/** The live site at desktop and phone size. The phone follows the page open in the window. */
export function Site() {
  const dark = useDark();
  const [path, setPath] = useState("/");
  /** Keeps `path` on the page open in a frame. The site changes pages without loading a new document, so each document is listened to as well. */
  const follow = useCallback((frame: HTMLIFrameElement) => {
    let site: Document | null = null;
    const update = () => setPath(site?.location.pathname ?? "/");
    const load = () => {
      site?.removeEventListener("astro:after-swap", update);
      site = frame.contentDocument;
      site?.addEventListener("astro:after-swap", update);
      update();
    };
    frame.addEventListener("load", load);
    return () => {
      frame.removeEventListener("load", load);
      site?.removeEventListener("astro:after-swap", update);
    };
  }, []);

  return (
    <div style={{ inlineSize: `min(100%, calc((100svh - 2rem) * ${WIDTH / HEIGHT}))` }}>
      <Stage fill height={HEIGHT} theme={dark ? "dark" : "light"} unframed width={WIDTH}>
        {() => (
          <>
            <Window
              nav
              style={{ position: "absolute", inset: "0 380px 0 0" }}
              url={`${location.host}${path === "/" ? "" : path}`}
            >
              {/* react-doctor-disable-next-line react-doctor/iframe-missing-sandbox -- this is the site itself, which needs its scripts and origin */}
              <iframe
                className="block size-full border-0"
                ref={follow}
                src="/"
                title="The site in a browser"
              />
            </Window>
            <Phone
              dark={dark}
              style={{ position: "absolute", insetInlineEnd: 0, insetBlockEnd: 0 }}
              wallpaper="var(--background)"
              width={350}
            >
              {/* react-doctor-disable-next-line react-doctor/iframe-missing-sandbox -- this is the site itself, which needs its scripts and origin */}
              <iframe
                className="block size-full border-0"
                name={PHONE}
                src={path}
                title="The site on a phone"
              />
            </Phone>
          </>
        )}
      </Stage>
    </div>
  );
}
