import {
  Combobox,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
} from "@compose/ui/components/combobox";

const LANGUAGES = ["Dutch", "English", "French", "German", "Japanese", "Mandarin", "Spanish"];

export default function ComboboxDemo() {
  return (
    <div className="w-full max-w-64">
      <Combobox items={LANGUAGES}>
        <ComboboxInput aria-label="Language" placeholder="Choose a language" />
        <ComboboxPopup>
          <ComboboxEmpty>No language matches.</ComboboxEmpty>
          <ComboboxList>
            {(language: string) => (
              <ComboboxItem key={language} value={language}>
                {language}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxPopup>
      </Combobox>
    </div>
  );
}
