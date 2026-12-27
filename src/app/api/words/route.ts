import { parseNewWord } from "@/core/words/validate";
import { readJson } from "@/server/http";
import { signedIn } from "@/server/services";

export const dynamic = "force-dynamic";

export const GET = () => signedIn(async ({ repo }) => Response.json(await repo.listWords()));

export const POST = (req: Request) =>
  signedIn(async ({ repo }) => Response.json(await repo.addWord(parseNewWord(await readJson(req))), { status: 201 }));
