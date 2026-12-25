import { AppError } from "@/core/errors";
import type { QuizKind } from "@/core/types";
import { handle, readJson, uuid } from "@/server/http";
import { services } from "@/server/services";

const KINDS: readonly QuizKind[] = ["text", "sound", "blank"];

export const POST = (req: Request) =>
  handle(async () => {
    const b = await readJson(req);
    if (!KINDS.includes(b.kind as QuizKind)) throw new AppError("invalid_input", "퀴즈 종류가 올바르지 않습니다.");
    const wordId = uuid(b.wordId);
    const chosenWordId = uuid(b.chosenWordId);
    await services().repo.addQuizAttempt({
      kind: b.kind as QuizKind,
      wordId,
      chosenWordId,
      exampleId: b.exampleId == null ? null : uuid(b.exampleId),
      correct: wordId === chosenWordId,
    });
    return new Response(null, { status: 204 });
  });
