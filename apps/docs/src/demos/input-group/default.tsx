import { SearchIcon } from "@compose/symbols/unicode";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@compose/ui/components/input-group";

export default function InputGroupDemo() {
  return (
    <InputGroup className="max-w-80">
      <InputGroupInput aria-label="Search invoices" placeholder="INV-2041" type="search" />
      <InputGroupAddon>
        <SearchIcon aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupAddon align="inline-end">
        <InputGroupText>128 invoices</InputGroupText>
      </InputGroupAddon>
    </InputGroup>
  );
}
