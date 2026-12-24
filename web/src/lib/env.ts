/** Runtime flags for Ship → production hardening. */

export function isProductionRuntime() {
  return process.env.NODE_ENV === "production";
}

/**
 * Dev OTP hint may leave the server only when explicitly allowed.
 * Production never leaks otpDevCode via API responses.
 */
export function allowOtpHint() {
  if (isProductionRuntime() && !allowDevOtp()) return false;
  const flag = process.env.ALLOW_OTP_HINT?.trim().toLowerCase();
  if (flag === "0" || flag === "false" || flag === "off") return false;
  // Default on in development so local Ship stays usable without SMS.
  if (!isProductionRuntime()) {
    return flag !== undefined ? flag === "1" || flag === "true" || flag === "on" : true;
  }
  // Closed production test: hint only when the operator explicitly keeps test login open.
  return allowDevOtp();
}

/**
 * Fixed / issued test OTP is accepted only outside public production,
 * or when ALLOW_DEV_OTP is explicitly enabled for a closed test.
 * SMS is still unwired, so public production must not accept a shared code.
 */
export function allowDevOtp() {
  if (!isProductionRuntime()) return true;
  const flag = process.env.ALLOW_DEV_OTP?.trim().toLowerCase();
  return flag === "1" || flag === "true" || flag === "on";
}
