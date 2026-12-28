import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
} from "@compose/ui/components/progress";

export default function ProgressDemo() {
  return (
    <Progress className="w-full max-w-72" value={64}>
      <div className="flex items-baseline justify-between gap-2">
        <ProgressLabel>Importing contacts</ProgressLabel>
        <ProgressValue />
      </div>
      <ProgressTrack>
        <ProgressIndicator />
      </ProgressTrack>
    </Progress>
  );
}
