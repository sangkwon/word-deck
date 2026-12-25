import { handle, uuid } from "@/server/http";
import { services } from "@/server/services";

export const DELETE = (_req: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    await services().repo.deleteWord(uuid((await params).id));
    return new Response(null, { status: 204 });
  });
