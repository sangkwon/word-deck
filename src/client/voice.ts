type Voice = Pick<SpeechSynthesisVoice, "name" | "voiceURI" | "lang">;

/** Apple 기기의 Eloquence 음성과 Chrome OS의 eSpeak. 글자를 하나씩 읽는 듯한 기계음이라 다른 음성이 없을 때만 쓴다. */
const ROBOTIC = /eloquence|espeak|^(eddy|flo|grandma|grandpa|jacques|reed|rocko|sandy|shelley)\b/i;
/** 앞에 있을수록 먼저 고른다. 순서는 https://github.com/readium/speech 의 음성 품질 목록을 참고했다. */
const PREFERRED = [
  /^Microsoft .*\(Natural\)/, // Edge
  /^Google 日本語/, // 데스크탑 Chrome
  /hattori|premium|enhanced/i, // 사용자가 내려받은 Apple 고품질 음성
  /kyoko|o-ren|otoya/i, // Apple 기본 음성
];

const rank = ({ name, voiceURI }: Voice) => {
  if (ROBOTIC.test(name) || ROBOTIC.test(voiceURI)) return PREFERRED.length + 1;
  const i = PREFERRED.findIndex((p) => p.test(name) || p.test(voiceURI));
  return i < 0 ? PREFERRED.length : i;
};

/** 그 언어의 음성 가운데 가장 자연스러운 것. 우열을 모르면 기기가 준 순서를 따른다. */
export function pickVoice<V extends Voice>(voices: V[], lang: string): V | undefined {
  return voices.filter((v) => v.lang.replace("_", "-") === lang).sort((a, b) => rank(a) - rank(b))[0];
}
