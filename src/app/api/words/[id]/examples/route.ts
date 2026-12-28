import { createExamples } from "@/core/words/examples";
import { uuid } from "@/server/http";
import { signedIn } from "@/server/services";

/** 늘리면 저장소의 MAKING_LIMIT도 늘려야 한다. */
export const maxDuration = 120;

export const POST = (_req: Request, { params }: { params: Promise<{ id: string }> }) =>
  signedIn(async (services) => Response.json(await createExamples({ id: uuid((await params).id) }, services)));
