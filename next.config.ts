import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    // 검색에는 첫 화면, 약관, 처리방침만 나오게 한다. robots.txt로 막으면 이 표시를 읽지 못하므로 여기서만 뺀다.
    const hidden = ["/quiz", "/blank", "/speak", "/settings", "/withdraw", "/licenses", "/api/:path*", "/auth/:path*"];
    return hidden.map((source) => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex" }] }));
  },
};

export default nextConfig;
