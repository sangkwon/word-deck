// 로그인 시험 서버가 People API 대신 가짜 Supabase에 묻게 한다. node --import로 먼저 읽는다.
const real = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  return url.startsWith("https://people.googleapis.com/") ? real(`${process.env.SUPABASE_URL}/people`, init) : real(input, init);
};
