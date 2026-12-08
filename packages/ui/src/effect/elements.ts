import { BrowserHost } from "@effect/ui/html";
import { Effect, Layer } from "effect";
import { ComposeCheckbox } from "./checkbox";
import { ComposeSwitch } from "./switch";

export const SWITCH_TAG = "compose-switch";
export const CHECKBOX_TAG = "compose-checkbox";

// Every key must be listed: only the keys of `props` become element properties.
const switchProps = {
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
};

const checkboxProps = {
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
};

/**
 * Registers `<compose-switch>` once per document. Safe to call from every render path:
 * a second call is a no-op. Browser only (needs `customElements`).
 */
export function defineSwitchElement(): void {
  if (customElements.get(SWITCH_TAG) !== undefined) return;
  Effect.runFork(
    Layer.launch(BrowserHost.defineElement(SWITCH_TAG, ComposeSwitch, { props: switchProps })),
  );
}

/** Registers `<compose-checkbox>` once per document, like `defineSwitchElement`. */
export function defineCheckboxElement(): void {
  if (customElements.get(CHECKBOX_TAG) !== undefined) return;
  Effect.runFork(
    Layer.launch(
      BrowserHost.defineElement(CHECKBOX_TAG, ComposeCheckbox, { props: checkboxProps }),
    ),
  );
}
