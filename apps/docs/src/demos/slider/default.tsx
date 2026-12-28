import { Slider, type SliderValue } from "@compose/ui/components/slider";
import { useState } from "react";

export default function SliderDemo() {
  const [volume, setVolume] = useState<SliderValue>(40);
  return (
    <div className="w-full max-w-72">
      <Slider label="Volume" onChange={setVolume} showValue value={volume} />
    </div>
  );
}
