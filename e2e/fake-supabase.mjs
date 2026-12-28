// 로그인 시험에 쓰는 가짜 Supabase. Google 화면 없이 바로 돌아가고, 진짜처럼 서명한 토큰을 준다.
import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { createServer } from "node:http";

const port = Number(process.argv[2]);
const origin = `http://localhost:${port}`;
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
/** 이미 쓰던 사용자와, 가입 확인을 아직 하지 않은 새 사용자. /test/user로 바꾼다. */
const owner = { id: "11111111-1111-4111-8111-111111111111", aud: "authenticated", role: "authenticated", email: "tester@example.com", app_metadata: {}, user_metadata: {} };
const newcomer = { ...owner, id: "44444444-4444-4444-8444-444444444444", email: "newcomer@example.com" };
let user = owner;
let consents = new Set(["signup", "recording"]);
const deleted = [];
/** 탈퇴한 사용자가 지운 표 */
let cleared = new Set();
/** 다음 계정 삭제를 한 번 실패하게 한다. */
let failNext = false;
/** People API가 알려 줄 연령대. 비어 있으면 값이 없는 계정 */
let ageRange = "";
/** 마지막 로그인에서 요청한 권한 */
let scopes = "";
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
    case "/test/user":
      // 새 사용자로 바꾸거나 되돌리고, 지운 계정을 알려 준다.
      user = url.searchParams.get("as") === "newcomer" ? newcomer : owner;
      cleared = new Set();
      ageRange = url.searchParams.get("age") ?? "";
      failNext = url.searchParams.get("fail") === "1";
      consents = new Set(user === owner ? ["signup", "recording"] : []);
      return json(200, deleted.splice(0));
    case "/rest/v1/consents": {
      if (req.method === "POST") consents.add(JSON.parse(text).kind);
      if (req.method === "DELETE") consents.delete(url.searchParams.get("kind").replace("eq.", ""));
      return json(200, [...consents].map((kind) => ({ kind })));
    }
    case `/auth/v1/admin/users/${owner.id}`:
    case `/auth/v1/admin/users/${newcomer.id}`: {
      const id = url.pathname.split("/").at(-1);
      if (req.method !== "DELETE") return json(200, { ...user, id });
      if (failNext) {
        failNext = false;
        return json(500, { error_code: "unexpected_failure", msg: "Database error deleting user" });
      }
      // 진짜처럼, 단어와 기록이 남아 있으면 계정을 지울 수 없다.
      if (id === owner.id && !["quiz_attempts", "reading_attempts", "examples", "words"].every((t) => cleared.has(t))) return json(500, { error_code: "unexpected_failure", msg: "Database error deleting user" });
      deleted.push(id);
      return json(200, {});
    }
    case "/rest/v1/quiz_attempts":
    case "/rest/v1/reading_attempts":
    case "/rest/v1/examples":
      if (req.method === "DELETE" && url.searchParams.get("user_id") === `eq.${user.id}`) cleared.add(url.pathname.split("/").at(-1));
      return json(200, []);
    case "/people":
      // 권한을 요청하지 않았으면 진짜처럼 거절한다.
      if (!scopes.includes("profile.agerange.read") || req.headers.authorization !== "Bearer google-token") return json(403, {});
      return json(200, ageRange ? { ageRanges: [{ ageRange }] } : {});
    case "/auth/v1/authorize": {
      scopes = url.searchParams.get("scopes") ?? "";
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
      return json(200, { ...session(5), provider_token: "google-token" });
    }
    case "/auth/v1/.well-known/jwks.json":
      return json(200, { keys: [{ ...publicKey.export({ format: "jwk" }), kid: "test", alg: "ES256", use: "sig", key_ops: ["verify"] }] });
    case "/auth/v1/logout":
      return res.writeHead(204).end();
    case "/rest/v1/words":
      if (req.method === "DELETE" && url.searchParams.get("user_id") === `eq.${user.id}`) cleared.add("words");
      // 진짜처럼, 사용자를 거르지 않으면 남의 단어까지 준다.
      return json(200, url.searchParams.get("user_id") === `eq.${owner.id}` ? [mine] : url.searchParams.get("user_id") === `eq.${newcomer.id}` ? [] : [mine, others]);
    case "/storage/v1/object/list/example-audio":
      return json(200, []);
    default:
      return json(404, { msg: `가짜 Supabase에 없는 주소: ${url.pathname}` });
  }
}).listen(port);
