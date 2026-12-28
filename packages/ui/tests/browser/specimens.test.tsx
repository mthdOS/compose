import { ToastProvider } from "@compose/ui/components/toast";
import { render } from "@testing-library/react";
import { describe, test } from "vitest";
import { SPECIMENS } from "../../stageshow/specimens";
import { expectAccessible, setTheme, THEMES } from "./axe";

describe.each(THEMES)("%s theme", (theme) => {
  test.each(SPECIMENS.map(({ title, body }) => ({ title, body })))(
    "$title at rest meets WCAG AA",
    async ({ body }) => {
      setTheme(theme);
      const { container } = render(<ToastProvider>{body}</ToastProvider>);
      await expectAccessible(container);
    },
  );
});
