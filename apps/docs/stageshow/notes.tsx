import { Agentation } from "agentation";
import { createRoot } from "react-dom/client";
import { PHONE } from "./frames";

// The stage holds two copies of the site. Notes belong on the one in the window.
if (window.name !== PHONE && location.pathname !== "/stageshow") {
  const root = document.createElement("div");
  document.body.append(root);
  createRoot(root).render(<Agentation />);
}
