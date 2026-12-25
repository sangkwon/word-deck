import { parseNewWord } from "@/core/words/validate";
import { handle, readJson } from "@/server/http";
import { services } from "@/server/services";

export const dynamic = "force-dynamic";

export const GET = () => handle(async () => Response.json(await services().repo.listWords()));

export const POST = (req: Request) =>
  handle(async () => Response.json(await services().repo.addWord(parseNewWord(await readJson(req))), { status: 201 }));
