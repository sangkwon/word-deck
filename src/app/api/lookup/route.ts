import { lookupWord } from "@/core/words/lookup";
import { handle, readJson } from "@/server/http";
import { services } from "@/server/services";

export const maxDuration = 60;

export const POST = (req: Request) =>
  handle(async () => {
    const { query } = await readJson(req);
    return Response.json(await lookupWord(String(query ?? ""), services()));
  });
