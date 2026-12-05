import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const take = Math.min(100, Math.max(1, Number(url.searchParams.get("take") ?? "40")));
    const skip = Math.max(0, Number(url.searchParams.get("skip") ?? "0"));
    const q = (url.searchParams.get("q") ?? "").trim();
    const active = url.searchParams.get("active");

    const where: Prisma.UserWhereInput = {};
    if (active === "true") where.isActive = true;
    if (active === "false") where.isActive = false;
    if (q) {
      where.OR = [
        { phone: { contains: q } },
        { displayName: { contains: q, mode: "insensitive" } },
        { username: { contains: q, mode: "insensitive" } },
      ];
    }

    const [total, rows] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
        select: {
          id: true,
          phone: true,
          displayName: true,
          username: true,
          level: true,
          xp: true,
          coin: true,
          fan: true,
          money: true,
          vaultStored: true,
          vaultLevel: true,
          ratingClassic: true,
          soloBestScore: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
          _count: { select: { matches: true, sessions: true } },
        },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      total,
      users: rows.map((u) => ({
        id: u.id,
        phone: u.phone,
        displayName: u.displayName,
        username: u.username,
        level: u.level,
        xp: u.xp,
        coin: u.coin,
        fan: u.fan,
        money: u.money,
        vaultStored: u.vaultStored,
        vaultLevel: u.vaultLevel,
        ratingClassic: u.ratingClassic,
        soloBestScore: u.soloBestScore,
        isActive: u.isActive,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
        matchCount: u._count.matches,
        sessionCount: u._count.sessions,
      })),
    });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = (await req.json()) as {
      id?: string;
      displayName?: string;
      username?: string | null;
      level?: number;
      xp?: number;
      coin?: number;
      fan?: number;
      money?: number;
      vaultStored?: number;
      vaultLevel?: number;
      ratingClassic?: number;
      soloBestScore?: number;
      isActive?: boolean;
    };
    if (!body.id) {
      return NextResponse.json({ ok: false, error: "id لازم است" }, { status: 400 });
    }

    const target = await prisma.user.findUnique({
      where: { id: body.id },
      select: { id: true, phone: true, isActive: true },
    });
    if (!target) {
      return NextResponse.json({ ok: false, error: "کاربر پیدا نشد" }, { status: 404 });
    }

    if (typeof body.isActive === "boolean" && body.isActive === false && target.id === admin.id) {
      return NextResponse.json(
        { ok: false, error: "نمی‌تونی حساب خودت را غیرفعال کنی" },
        { status: 400 },
      );
    }

    const data: Prisma.UserUpdateInput = {};
    if (typeof body.displayName === "string" && body.displayName.trim()) {
      data.displayName = body.displayName.trim();
    }
    if (body.username !== undefined) {
      const u = body.username === null ? null : String(body.username).trim();
      data.username = u || null;
    }
    if (typeof body.isActive === "boolean") {
      data.isActive = body.isActive;
    }

    const ints = [
      "level",
      "xp",
      "coin",
      "fan",
      "money",
      "vaultStored",
      "ratingClassic",
      "soloBestScore",
    ] as const;
    for (const key of ints) {
      const v = body[key];
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
        data[key] = Math.floor(v);
      }
    }
    if (typeof body.vaultLevel === "number" && Number.isFinite(body.vaultLevel)) {
      const vl = Math.floor(body.vaultLevel);
      if (vl >= 1 && vl <= 5) data.vaultLevel = vl;
    }

    const user = await prisma.user.update({
      where: { id: body.id },
      data,
      select: {
        id: true,
        phone: true,
        displayName: true,
        username: true,
        level: true,
        xp: true,
        coin: true,
        fan: true,
        money: true,
        vaultStored: true,
        vaultLevel: true,
        ratingClassic: true,
        soloBestScore: true,
        isActive: true,
      },
    });

    // Kick disabled users out of all sessions
    if (body.isActive === false) {
      await prisma.authSession.deleteMany({ where: { userId: body.id } });
    }

    return NextResponse.json({ ok: true, user });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "code" in error &&
      (error as { code: string }).code === "P2002"
    ) {
      return NextResponse.json({ ok: false, error: "username تکراری است" }, { status: 409 });
    }
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
