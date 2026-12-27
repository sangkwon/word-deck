import { AppError } from "@/core/errors";
import { parseNotes } from "@/core/words/validate";
import { readJson, uuid } from "@/server/http";
import { signedIn } from "@/server/services";

type Context = { params: Promise<{ id: string }> };

/** 단어를 감추거나 다시 보이게 하고, 발음과 메모를 고친다. */
export const PATCH = (req: Request, { params }: Context) =>
  signedIn(async ({ repo }) => {
    const body = await readJson(req);
    const id = uuid((await params).id);
    if ("hidden" in body) {
      if (typeof body.hidden !== "boolean") throw new AppError("invalid_input");
      await repo.setHidden(id, body.hidden);
    } else {
      await repo.setNotes(id, parseNotes(body));
    }
    return new Response(null, { status: 204 });
  });

export const DELETE = (_req: Request, { params }: Context) =>
  signedIn(async ({ repo }) => {
    await repo.deleteWord(uuid((await params).id));
    return new Response(null, { status: 204 });
  });
