import { HtmlLocator, HtmlPlay, HtmlScene } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";
import { describe, it } from "@effect/vitest";
import { ComposeMeter, indicatorClass, rootClass, trackClass } from "@compose/ui/effect/meter";
import { Effect } from "effect";

const bar = HtmlLocator.role("meter", { name: "Usage" });
const base = { value: 40, ariaLabel: "Usage" } as const;

describe("ComposeMeter (Effect UI)", () => {
  it.layer(TestHost.layer(), { buildPerTest: true })("play", (it) => {
    it.effect("reports the value and carries the React classes", () =>
      Effect.gen(function* () {
        const play = yield* HtmlPlay.make(ComposeMeter, base);
        yield* play.expect(bar).toHaveAttribute("aria-valuenow", "40");
        yield* play.expect(bar).toHaveAttribute("aria-valuemin", "0");
        yield* play.expect(bar).toHaveAttribute("aria-valuemax", "100");
        yield* play.expect(bar).toHaveAttribute("class", rootClass());
      }),
    );

    it.effect("merges a caller className and honours min and max", () =>
      Effect.gen(function* () {
        const play = yield* HtmlPlay.make(ComposeMeter, {
          ...base,
          value: 5,
          min: 0,
          max: 10,
          className: "w-40",
        });
        yield* play.expect(bar).toHaveAttribute("class", rootClass("w-40"));
        yield* play.expect(bar).toHaveAttribute("aria-valuenow", "5");
        yield* play.expect(bar).toHaveAttribute("aria-valuemax", "10");
      }),
    );

    it.effect("draws a track and an indicator with the React classes", () =>
      Effect.gen(function* () {
        const play = yield* HtmlPlay.make(ComposeMeter, base);
        yield* play
          .expect(Locator.attr("data-slot", "meter-track"))
          .toHaveAttribute("class", trackClass());
        yield* play
          .expect(Locator.attr("data-slot", "meter-indicator"))
          .toHaveAttribute("class", indicatorClass());
      }),
    );
  });

  it.effect("scene: new props move the reported value", () =>
    Effect.gen(function* () {
      const scene = yield* HtmlScene.make(ComposeMeter, base);
      scene
        .props({ ...base, value: 90 })
        .expect(bar)
        .toHaveAttribute("aria-valuenow", "90");
    }).pipe(Effect.scoped),
  );
});
