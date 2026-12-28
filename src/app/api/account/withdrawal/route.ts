import { AppError } from "@/core/errors";
import { requestAuth } from "@/server/auth";
import { handle, readJson } from "@/server/http";
import { requireAccount, withdraw } from "@/server/services";

/** 탈퇴한다. 가입 확인을 마치지 않았어도 할 수 있다. */
export const POST = (req: Request) =>
  handle(async () => {
    const { id } = await requireAccount();
    if ((await readJson(req)).confirm !== true) throw new AppError("invalid_input", "지운 뒤에는 되돌릴 수 없는 것을 확인해 주세요.");
    await withdraw(id);
    // 지운 계정이라 서버의 로그아웃은 실패할 수 있다. 쿠키는 그래도 지워진다.
    await (await requestAuth())?.auth.signOut({ scope: "local" });
    return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
  });
