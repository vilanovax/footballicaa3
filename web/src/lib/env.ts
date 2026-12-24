/** Runtime flags for Ship → production hardening. */

export function isProductionRuntime() {
  return process.env.NODE_ENV === "production";
}

/**
 * Dev OTP hint may leave the server only outside production.
 * A closed production test may still accept an issued code, but the code
 * must never be returned to the browser or shown on the login page.
 */
export function allowOtpHint() {
  if (isProductionRuntime()) return false;
  const flag = process.env.ALLOW_OTP_HINT?.trim().toLowerCase();
  if (flag === "0" || flag === "false" || flag === "off") return false;
  // Default on in development so local Ship stays usable without SMS.
  return flag !== undefined ? flag === "1" || flag === "true" || flag === "on" : true;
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
