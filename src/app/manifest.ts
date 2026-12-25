import type { MetadataRoute } from "next";

// 휴대폰 홈 화면에 추가할 때 쓰는 이름과 아이콘. 원본 그림은 design/app-icon.svg.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "일본어 단어장",
    short_name: "단어장",
    start_url: "/",
    display: "browser",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
