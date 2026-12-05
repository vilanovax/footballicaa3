import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isValidIranMobile, normalizePhone } from "@/lib/auth";
import { allowOtpHint } from "@/lib/env";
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

    // Ship: SMS not wired yet. Hint only when ALLOW_OTP_HINT / non-production.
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
      const config = await prisma.gameConfig.findUnique({ where: { id: "default" } });
      payload.otpHint = config?.otpDevCode ?? "123456";
    }

    return NextResponse.json(payload);
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}
