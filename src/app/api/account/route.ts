import { AppError } from "@/core/errors";
import { requestAuth } from "@/server/auth";
import { handle } from "@/server/http";
import { accountStatus } from "@/server/services";

export const dynamic = "force-dynamic";

export const GET = () => handle(async () => Response.json(await accountStatus(), { headers: { "Cache-Control": "private, no-store" } }));

/** 이 기기에서만 로그아웃한다. */
export const DELETE = () =>
  handle(async () => {
    const auth = await requestAuth();
    const { error } = (await auth?.auth.signOut({ scope: "local" })) ?? {};
    if (error) throw new AppError("unavailable", error.message, { cause: error });
    return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
  });
