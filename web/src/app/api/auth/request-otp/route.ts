import { NextResponse } from "next/server";
import { isValidIranMobile, normalizePhone } from "@/lib/auth";
import { allowDevOtp, allowOtpHint } from "@/lib/env";
import { issueOtpChallenge, newOtpCode } from "@/lib/otp-challenge";
import { clientIp, takeRateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const ip = clientIp(req);
    const limited = takeRateLimit(`otp-request:${ip}`, 8, 60_000);
    if (!limited.ok) {
      return NextResponse.json(
        { ok: false, error: "زیادی درخواست دادی — کمی صبر کن" },
        { status: 429 },
      );
    }

    const body = (await req.json()) as { phone?: string };
    const phone = normalizePhone(body.phone ?? "");
    if (!isValidIranMobile(phone)) {
      return NextResponse.json(
        { ok: false, error: "شماره موبایل معتبر نیست (۰۹xxxxxxxxx)" },
        { status: 400 },
      );
    }

    const phoneLimited = takeRateLimit(`otp-request-phone:${phone}`, 5, 60_000);
    if (!phoneLimited.ok) {
      return NextResponse.json(
        { ok: false, error: "برای این شماره زیاد درخواست شده" },
        { status: 429 },
      );
    }

    if (!allowDevOtp()) {
      return NextResponse.json(
        { ok: false, error: "ارسال پیامک هنوز فعال نیست" },
        { status: 503 },
      );
    }

    const code = newOtpCode();
    await issueOtpChallenge(phone, code);

    const payload: {
      ok: true;
      phone: string;
      message: string;
      otpHint?: string;
    } = {
      ok: true,
      phone,
      message: "کد ارسال شد",
    };

    if (allowOtpHint()) {
      payload.otpHint = code;
    }

    return NextResponse.json(payload);
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}
