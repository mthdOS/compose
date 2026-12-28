import {
  Autocomplete,
  AutocompleteEmpty,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
  AutocompletePopup,
} from "@compose/ui/components/autocomplete";

const TAGS = ["accessibility", "animation", "colour", "layout", "type", "writing"];

export default function AutocompleteDemo() {
  return (
    <div className="w-full max-w-64">
      <Autocomplete items={TAGS}>
        <AutocompleteInput aria-label="Tag" placeholder="Add a tag" />
        <AutocompletePopup>
          <AutocompleteEmpty>No saved tag matches. Your text is kept.</AutocompleteEmpty>
          <AutocompleteList>
            {(tag: string) => (
              <AutocompleteItem key={tag} value={tag}>
                {tag}
              </AutocompleteItem>
            )}
          </AutocompleteList>
        </AutocompletePopup>
      </Autocomplete>
    </div>
  );
}
