import { Label } from "@compose/ui/components/label";
import { OTPField, OTPFieldInput } from "@compose/ui/components/otp-field";

const LENGTH = 4;

export default function OtpFieldFour() {
  return (
    <div className="flex flex-col items-center gap-3">
      <Label htmlFor="door-code">Door code</Label>
      <OTPField id="door-code" length={LENGTH}>
        {Array.from({ length: LENGTH }, (_, index) => (
          <OTPFieldInput aria-label={index === 0 ? undefined : `Digit ${index + 1}`} key={index} />
        ))}
      </OTPField>
    </div>
  );
}
