import { suggestWords } from "@/core/words/suggest";
import { readJson } from "@/server/http";
import { signedIn } from "@/server/services";

/** 치는 동안 보여 줄 후보. 치는 글이 접속 기록에 남지 않게 주소가 아니라 본문으로 받는다. */
export const POST = (req: Request) =>
  signedIn(async ({ studyDictionary }) => {
    const { query } = await readJson(req);
    return Response.json(await suggestWords(String(query ?? ""), studyDictionary));
  });
