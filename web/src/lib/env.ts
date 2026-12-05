/** Runtime flags for Ship → production hardening. */

export function isProductionRuntime() {
  return process.env.NODE_ENV === "production";
}

/**
 * Dev OTP hint may leave the server only when explicitly allowed.
 * Production never leaks otpDevCode via API responses.
 */
export function allowOtpHint() {
  if (isProductionRuntime()) return false;
  const flag = process.env.ALLOW_OTP_HINT?.trim().toLowerCase();
  if (flag === "0" || flag === "false" || flag === "off") return false;
  // Default on in development so local Ship stays usable without SMS.
  return flag !== undefined ? flag === "1" || flag === "true" || flag === "on" : true;
}
