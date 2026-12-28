import { Label } from "@compose/ui/components/label";
import { OTPField, OTPFieldInput, OTPFieldSeparator } from "@compose/ui/components/otp-field";
import { Fragment } from "react";

const LENGTH = 6;

export default function OtpFieldDemo() {
  return (
    <div className="flex flex-col items-center gap-3">
      <Label htmlFor="sign-in-code">Sign-in code</Label>
      <OTPField id="sign-in-code" length={LENGTH}>
        {Array.from({ length: LENGTH }, (_, index) => (
          <Fragment key={index}>
            {index === LENGTH / 2 && <OTPFieldSeparator />}
            <OTPFieldInput aria-label={index === 0 ? undefined : `Digit ${index + 1}`} />
          </Fragment>
        ))}
      </OTPField>
    </div>
  );
}
