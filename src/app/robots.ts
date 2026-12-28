import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  // 검색에서 뺄 화면은 next.config.ts에서 정한다. /api를 막으면 검색 로봇이 첫 화면을 그리지 못한다.
  return { rules: { userAgent: "*", allow: "/" } };
}
