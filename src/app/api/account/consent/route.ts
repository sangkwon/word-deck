import { isFullConsent } from "@/core/consent";
import { AppError } from "@/core/errors";
import { requestAuth } from "@/server/auth";
import { handle, readJson } from "@/server/http";
import { agree, decline, isSignupBlocked, requireAccount } from "@/server/services";

const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });

/** 연령, 처리방침, Google 전달을 확인하고 쓰기 시작한다. */
export const POST = (req: Request) =>
  handle(async () => {
    const { id } = await requireAccount();
    if (!isFullConsent(await readJson(req))) throw new AppError("invalid_input", "모든 항목을 확인해 주세요. 내용이 바뀌었으면 화면을 새로 고쳐 주세요.");
    if (await isSignupBlocked(req, id)) throw new AppError("region_blocked");
    await agree(id);
    return done();
  });

/** 동의하지 않고 나간다. 아직 아무것도 저장하지 않은 계정은 지우고, 이 기기에서 로그아웃한다. */
export const DELETE = () =>
  handle(async () => {
    const { id } = await requireAccount();
    await decline(id);
    // 지운 계정이면 서버의 로그아웃은 실패할 수 있다. 쿠키는 그래도 지워진다.
    await (await requestAuth())?.auth.signOut({ scope: "local" });
    return done();
  });
