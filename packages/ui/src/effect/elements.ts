import { BrowserHost } from "effect/ui/html";
import type { Html } from "effect/ui/html";
import { Effect, Layer } from "effect";
import { ComposeAvatar } from "./avatar";
import { ComposeCheckbox } from "./checkbox";
import { inputElement } from "./input";
import { meterElement } from "./meter";
import { progressElement } from "./progress";
import { ComposeSwitch } from "./switch";
import { ComposeToggle } from "./toggle";

/** A registered primitive: its custom element tag and an idempotent, browser-only `define`. */
export type ElementEntry = {
  readonly tag: string;
  /** Defines the tag once per document; a second call is a no-op. Needs `customElements`. */
  readonly define: () => void;
};

function entry<
  Name extends string,
  Props,
  Model,
  Msg,
  Events extends { readonly _tag: string },
  R,
  V extends Html.Elements,
>(
  tag: string,
  component: Parameters<typeof BrowserHost.defineElement<Name, Props, Model, Msg, Events, R, V>>[1],
  // Every key must be listed: only the keys of `props` become element properties.
  props: Props,
): ElementEntry {
  return {
    tag,
    define: () => {
      if (customElements.get(tag) !== undefined) return;
      Effect.runFork(Layer.launch(BrowserHost.defineElement(tag, component, { props }) as never));
    },
  };
}

/**
 * The element registry. A new primitive adds one entry: `name: entry("compose-name", ComposeName, defaults)`.
 */
export const elements = {
  switch: entry("compose-switch", ComposeSwitch, {
    checked: false,
    disabled: undefined,
    readOnly: undefined,
    required: undefined,
    name: undefined,
    value: undefined,
    uncheckedValue: undefined,
    id: undefined,
    className: undefined,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    ariaDescribedby: undefined,
  }),
  checkbox: entry("compose-checkbox", ComposeCheckbox, {
    checked: false,
    indeterminate: undefined,
    disabled: undefined,
    readOnly: undefined,
    required: undefined,
    name: undefined,
    value: undefined,
    uncheckedValue: undefined,
    id: undefined,
    className: undefined,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    ariaDescribedby: undefined,
    ariaInvalid: undefined,
  }),
  toggle: entry("compose-toggle", ComposeToggle, {
    pressed: false,
    disabled: undefined,
    id: undefined,
    className: undefined,
    variant: undefined,
    size: undefined,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    ariaDescribedby: undefined,
  }),
  avatar: entry("compose-avatar", ComposeAvatar, {
    src: undefined,
    srcSet: undefined,
    sizes: undefined,
    crossOrigin: undefined,
    referrerPolicy: undefined,
    fallbackDelay: undefined,
    className: undefined,
    imageClassName: undefined,
    imageAlt: undefined,
    fallbackClassName: undefined,
    hasFallback: undefined,
  }),
  input: inputElement,
  meter: meterElement,
  progress: progressElement,
} satisfies Record<string, ElementEntry>;

export type ElementName = keyof typeof elements;
