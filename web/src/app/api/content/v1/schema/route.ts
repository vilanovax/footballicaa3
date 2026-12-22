import { NextResponse } from "next/server";
import {
  contentApiErrorResponse,
  requireContentApiAuth,
} from "@/lib/content-api-auth";
import {
  CONTENT_IMPORT_MAX,
  CONTENT_IMPORT_VERSION,
  contentImportSchemaHelp,
} from "@/lib/content-import";
import { rateLimitOrThrow, securityErrorResponse, userOrIpKey } from "@/lib/security";

/** GET — live schema help for content-team tooling (Bearer token). */
export async function GET(req: Request) {
  try {
    const actor = requireContentApiAuth(req);
    rateLimitOrThrow(userOrIpKey("content-v1-schema", req, actor.id), 60, 60_000);

    return NextResponse.json({
      ok: true,
      actor: { id: actor.id, kind: actor.kind },
      api: {
        version: "content-v1",
        auth: "Authorization: Bearer <token>  یا  x-content-api-key",
        endpoints: [
          { method: "GET", path: "/api/content/v1/schema" },
          { method: "POST", path: "/api/content/v1/import?dryRun=1" },
          { method: "POST", path: "/api/content/v1/import" },
          {
            method: "GET",
            path: "/api/content/v1/export?category=slug&published=false",
          },
          {
            method: "GET",
            path: "/api/content/v1/questions?keyPrefix=qz-cp-&limit=100",
          },
          {
            method: "GET",
            path: "/api/content/v1/questions?key=QUESTION_KEY",
          },
          {
            method: "GET",
            path: "/api/content/v1/stats?category=slug&active=1",
          },
          {
            method: "PATCH",
            path: "/api/content/v1/questions",
            body: "{ key, prompt?, options?[4], correct?, difficulty?, categories?, payload?, isPublished? }",
          },
          {
            method: "POST",
            path: "/api/content/v1/delete",
            body: "{ keys? , keyPrefix? , dryRun? , confirm: \"DELETE\" }",
          },
          {
            method: "POST",
            path: "/api/content/v1/publish",
            body: "{ keys? , keyPrefix? , dryRun? , confirm: \"PUBLISH\" }",
          },
          {
            method: "GET",
            path: "/api/content/v1/reports?status=OPEN|REVIEWED|DISMISSED|ALL&reason=ALL&take=40",
          },
          {
            method: "PATCH",
            path: "/api/content/v1/reports",
            body: "{ id, status?: OPEN|REVIEWED|DISMISSED, unpublish?, question?: { prompt?, options?, correct? } }",
          },
        ],
        rules: [
          "ورود (import) همیشه unpublished است؛ برای بازی‌شدن باید جداگانه publish شود",
          "ساخت دستهٔ جدید از این API مجاز نیست — فقط slugهای موجود",
          `حداکثر ${CONTENT_IMPORT_MAX} سؤال در هر درخواست`,
          "حذف فقط unpublished؛ سؤال publish‌شده با delete پاک نمی‌شود",
          "انتشار با POST /publish و confirm=PUBLISH روی keys/keyPrefix",
          "صف گزارش بازیکن: GET /reports?status=OPEN و تاریخچه REVIEWED؛ PATCH برای رسیدگی، اصلاح سؤال، یا unpublish",
          "آمار بانک و دسته‌ها: GET /stats — تعداد، پیش‌نویس، گزارش باز، تاریخ ساخت و آخرین به‌روزرسانی",
          "حذف گسترده / pack purge فقط از پنل ادمین",
        ],
        importVersion: CONTENT_IMPORT_VERSION,
      },
      schema: contentImportSchemaHelp(),
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "status" in error &&
      Number((error as { status: number }).status) === 429
    ) {
      return securityErrorResponse(error);
    }
    const { body, status } = contentApiErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
