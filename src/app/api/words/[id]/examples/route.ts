import { AppError } from "@/core/errors";
import { createExamples } from "@/core/words/examples";
import { handle, uuid } from "@/server/http";
import { services } from "@/server/services";

export const maxDuration = 120;

export const POST = (_req: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const word = await services().repo.getWord(uuid((await params).id));
    if (!word) throw new AppError("not_found");
    return Response.json(await createExamples(word, services()));
  });
