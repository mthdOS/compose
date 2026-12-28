import {
  PreviewCard,
  PreviewCardPopup,
  PreviewCardTrigger,
} from "@compose/ui/components/preview-card";

export default function PreviewCardDemo() {
  return (
    <div className="text-sm">
      Written by{" "}
      <PreviewCard>
        <PreviewCardTrigger className="underline underline-offset-4" href="/brand">
          Method Computer
        </PreviewCardTrigger>
        <PreviewCardPopup>
          <p className="text-meta text-muted-foreground">
            The maker of Compose and its three typefaces.
          </p>
        </PreviewCardPopup>
      </PreviewCard>
    </div>
  );
}
