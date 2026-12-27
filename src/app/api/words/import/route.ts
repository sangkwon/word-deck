import { AppError } from "@/core/errors";
import { IMPORT_BATCH, parsePortableWord } from "@/core/words/file";
import { readJson } from "@/server/http";
import { signedIn } from "@/server/services";

/** 단어장에 없는 단어만 넣는다. 이미 있는 단어는 바꾸지 않는다. */
export const POST = (req: Request) =>
  signedIn(async ({ repo }) => {
    const { words } = await readJson(req);
    if (!Array.isArray(words) || !words.length || words.length > IMPORT_BATCH) throw new AppError("invalid_input");
    return Response.json({ added: await repo.importWords(words.map(parsePortableWord)) });
  });
