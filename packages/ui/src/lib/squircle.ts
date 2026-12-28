import { getSvgPath } from "figma-squircle";
import { type CSSProperties, useEffect, useRef, useState } from "react";

const NO_CLIP: CSSProperties = {};

/**
 * Clips an element to a squircle. The radius is the element's own resolved border radius, so a
 * `rounded-*` token class is the only place a corner size is declared.
 */
export function useSquircle<T extends HTMLElement = HTMLElement>(cornerSmoothing = 1) {
  const ref = useRef<T | null>(null);
  const [style, setStyle] = useState(NO_CLIP);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const update = () => {
      const { offsetWidth: width, offsetHeight: height } = element;
      if (width <= 0 || height <= 0) return;
      const cornerRadius = Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;
      const clipPath = `path('${getSvgPath({ width, height, cornerRadius, cornerSmoothing })}')`;
      setStyle({ clipPath, WebkitClipPath: clipPath });
    };

    update();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(update);
      observer.observe(element);
      return () => observer.disconnect();
    }
  }, [cornerSmoothing]);

  return { ref, style };
}
