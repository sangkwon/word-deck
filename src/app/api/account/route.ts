import { AppError } from "@/core/errors";
import type { AccountStatus } from "@/core/types";
import { requestAuth, signedInAccount } from "@/server/auth";
import { handle } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = () =>
  handle(async () => {
    const auth = await requestAuth();
    const account = auth && (await signedInAccount(auth));
    const status: AccountStatus = { enabled: auth !== null, email: account?.email ?? null };
    return Response.json(status, { headers: { "Cache-Control": "private, no-store" } });
  });

/** 이 기기에서만 로그아웃한다. */
export const DELETE = () =>
  handle(async () => {
    const auth = await requestAuth();
    const { error } = (await auth?.auth.signOut({ scope: "local" })) ?? {};
    if (error) throw new AppError("unavailable", error.message, { cause: error });
    return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
  });
