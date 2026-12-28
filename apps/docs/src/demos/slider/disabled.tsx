import { Slider } from "@compose/ui/components/slider";

export default function SliderDisabled() {
  return (
    <div className="w-full max-w-72">
      <Slider disabled label="Volume" onChange={() => {}} showValue value={40} />
    </div>
  );
}
