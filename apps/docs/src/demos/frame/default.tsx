import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@compose/ui/components/frame";

export default function FrameDemo() {
  return (
    <Frame className="w-full max-w-96">
      <FrameHeader>
        <FrameTitle>Usage</FrameTitle>
        <FrameDescription>This billing period</FrameDescription>
      </FrameHeader>
      <FramePanel className="text-sm">12,480 requests</FramePanel>
      <FramePanel className="text-sm">1.8 GB stored</FramePanel>
    </Frame>
  );
}
