// 로그인 시험에 쓰는 가짜 Supabase. Google 화면 없이 바로 돌아가고, 진짜처럼 서명한 토큰을 준다.
import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { createServer } from "node:http";

const port = Number(process.argv[2]);
const origin = `http://localhost:${port}`;
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const user = { id: "11111111-1111-4111-8111-111111111111", aud: "authenticated", role: "authenticated", email: "tester@example.com", app_metadata: {}, user_metadata: {} };
/** 코드마다 처음 받은 확인값(PKCE). 한 번 쓰면 지운다. */
const codes = new Map();
const refreshTokens = new Set();

const encode = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
const word = (id, term, reading, meaning_ko) => ({
  id, lang: "ja", term, reading, meaning_ko, pos: "noun", source: "manual", examples_status: "ready", hidden_at: null, pronunciation_ko: "", memo: "", created_at: "2026-12-27T00:00:00Z", examples: [],
});
const mine = word("22222222-2222-4222-8222-222222222222", "鍵", "かぎ", "열쇠");
const others = word("33333333-3333-4333-8333-333333333333", "傘", "かさ", "우산");

/** ttl은 초 */
function session(ttl) {
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const body = `${encode({ alg: "ES256", typ: "JWT", kid: "test" })}.${encode({ iss: `${origin}/auth/v1`, sub: user.id, aud: "authenticated", role: "authenticated", email: user.email, session_id: randomUUID(), exp, iat: exp - 3600 })}`;
  const refresh_token = randomUUID();
  refreshTokens.add(refresh_token);
  return { access_token: `${body}.${sign("sha256", Buffer.from(body), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}`, token_type: "bearer", expires_in: ttl, expires_at: exp, refresh_token, user };
}

createServer(async (req, res) => {
  const url = new URL(req.url, origin);
  let text = "";
  for await (const chunk of req) text += chunk;
  const json = (status, body) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));

  switch (url.pathname) {
    case "/":
      return res.end("ok");
    case "/auth/v1/authorize": {
      const back = new URL(url.searchParams.get("redirect_to"));
      const code = randomUUID();
      codes.set(code, url.searchParams.get("code_challenge"));
      back.searchParams.set("code", code);
      return res.writeHead(302, { Location: back.href }).end();
    }
    case "/auth/v1/token": {
      const body = JSON.parse(text);
      if (url.searchParams.get("grant_type") === "refresh_token")
        return refreshTokens.delete(body.refresh_token) ? json(200, session(3600)) : json(400, { error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" });
      const challenge = codes.get(body.auth_code);
      codes.delete(body.auth_code);
      if (!challenge || createHash("sha256").update(body.code_verifier).digest("base64url") !== challenge) return json(400, { error_code: "flow_state_not_found", msg: "invalid flow state" });
      // 첫 토큰은 곧 끝나게 해서, 다음 요청에서 새로 받는지까지 본다.
      return json(200, session(5));
    }
    case "/auth/v1/.well-known/jwks.json":
      return json(200, { keys: [{ ...publicKey.export({ format: "jwk" }), kid: "test", alg: "ES256", use: "sig", key_ops: ["verify"] }] });
    case "/auth/v1/logout":
      return res.writeHead(204).end();
    case "/rest/v1/words":
      // 진짜처럼, 사용자를 거르지 않으면 남의 단어까지 준다.
      return json(200, url.searchParams.get("user_id") === `eq.${user.id}` ? [mine] : [mine, others]);
    default:
      return json(404, { msg: `가짜 Supabase에 없는 주소: ${url.pathname}` });
  }
}).listen(port);
