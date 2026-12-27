import { AppError } from "@/core/errors";
import { createExamples } from "@/core/words/examples";
import { uuid } from "@/server/http";
import { signedIn } from "@/server/services";

export const maxDuration = 120;

export const POST = (_req: Request, { params }: { params: Promise<{ id: string }> }) =>
  signedIn(async (services) => {
    const word = await services.repo.getWord(uuid((await params).id));
    if (!word) throw new AppError("not_found");
    return Response.json(await createExamples(word, services));
  });
