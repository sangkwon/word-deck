import { lookupWord } from "@/core/words/lookup";
import { readJson } from "@/server/http";
import { signedIn } from "@/server/services";

export const maxDuration = 60;

export const POST = (req: Request) =>
  signedIn(async (services) => {
    const { query } = await readJson(req);
    return Response.json(await lookupWord(String(query ?? ""), services));
  });
