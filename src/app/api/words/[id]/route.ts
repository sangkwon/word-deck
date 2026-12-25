import { AppError } from "@/core/errors";
import { handle, readJson, uuid } from "@/server/http";
import { services } from "@/server/services";

type Context = { params: Promise<{ id: string }> };

/** 단어를 감추거나 다시 보이게 한다. */
export const PATCH = (req: Request, { params }: Context) =>
  handle(async () => {
    const { hidden } = await readJson(req);
    if (typeof hidden !== "boolean") throw new AppError("invalid_input");
    await services().repo.setHidden(uuid((await params).id), hidden);
    return new Response(null, { status: 204 });
  });

export const DELETE = (_req: Request, { params }: Context) =>
  handle(async () => {
    await services().repo.deleteWord(uuid((await params).id));
    return new Response(null, { status: 204 });
  });
