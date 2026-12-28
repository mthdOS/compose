import { Agentation } from "agentation";
import { createRoot } from "react-dom/client";
import { PHONE } from "./frames";

// The stage holds two copies of the site. Notes belong on the one in the window.
if (window.name !== PHONE && location.pathname !== "/stageshow") {
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  // Agentation reads the page's address only as it starts, so each page gets its own.
  const show = () => root.render(<Agentation key={location.pathname} />);
  show();
  document.addEventListener("astro:after-swap", show);
}
