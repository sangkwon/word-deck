export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const isTheme = (v: unknown): v is Theme => THEMES.includes(v as Theme);

export const SETTINGS_KEY = "word-deck:settings";

/** 브라우저 주소창 색. globals.css의 --bg와 같아야 한다. */
export const THEME_COLOR = { light: "#ffffff", dark: "#1c1615" };

/** 고른 테마를 문서에 적는다. system이면 표시를 지워 기기 설정을 따른다. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  // 기기 설정용 theme-color는 React가 관리하므로 그대로 두고, 고른 색을 맨 앞에 끼워 먼저 쓰이게 한다.
  document.getElementById("picked-theme-color")?.remove();
  if (theme === "system") {
    delete root.dataset.theme;
    return;
  }
  root.dataset.theme = theme;
  const meta = document.createElement("meta");
  meta.id = "picked-theme-color";
  meta.name = "theme-color";
  meta.content = THEME_COLOR[theme];
  document.head.prepend(meta);
}

/**
 * 저장한 테마를 첫 화면을 그리기 전에 넣는 스크립트. 늦게 넣으면 다른 테마가 잠깐 비친다.
 * 묶음 도구가 이름을 바꿀 수 있어 applyTheme을 글자로 옮기지 않고 따로 적는다.
 */
export const THEME_SCRIPT = `try{var t=JSON.parse(localStorage.getItem("${SETTINGS_KEY}")||"{}").theme,c=${JSON.stringify(THEME_COLOR)}[t];if(c){document.documentElement.dataset.theme=t;var m=document.createElement("meta");m.id="picked-theme-color";m.name="theme-color";m.content=c;document.head.prepend(m)}}catch(e){}`;
