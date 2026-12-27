import { AppError } from "@/core/errors";
import { createMemo } from "@/core/words/memo";
import { handle, uuid } from "@/server/http";
import { services } from "@/server/services";

export const maxDuration = 60;

export const POST = (_req: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const word = await services().repo.getWord(uuid((await params).id));
    if (!word) throw new AppError("not_found");
    return Response.json({ memo: await createMemo(word, services()) });
  });
