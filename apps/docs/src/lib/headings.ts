/** A heading as an address: "OTP field" is `otp-field`, which is also the name of its component. */
export const slugify = (heading: string): string =>
  heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
