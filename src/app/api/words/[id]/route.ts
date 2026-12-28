import { AppError } from "@/core/errors";
import { editWord } from "@/core/words/edit";
import { readJson, uuid } from "@/server/http";
import { signedIn } from "@/server/services";

type Context = { params: Promise<{ id: string }> };

export const GET = (_req: Request, { params }: Context) =>
  signedIn(async ({ repo }) => {
    const word = await repo.getWord(uuid((await params).id));
    if (!word) throw new AppError("not_found");
    return Response.json(word);
  });

/** 단어를 감추거나 다시 보이게 하고, 내용을 고친다. 고쳤으면 고친 단어를 돌려준다. */
export const PATCH = (req: Request, { params }: Context) =>
  signedIn(async ({ repo }) => {
    const body = await readJson(req);
    const id = uuid((await params).id);
    if ("hidden" in body) {
      if (typeof body.hidden !== "boolean") throw new AppError("invalid_input");
      await repo.setHidden(id, body.hidden);
      return new Response(null, { status: 204 });
    }
    return Response.json(await editWord(id, body, repo));
  });

export const DELETE = (_req: Request, { params }: Context) =>
  signedIn(async ({ repo }) => {
    await repo.deleteWord(uuid((await params).id));
    return new Response(null, { status: 204 });
  });
