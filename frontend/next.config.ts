import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 다중 lockfile 환경에서 워크스페이스 루트를 frontend/ 로 고정 (잘못된 루트 추론 방지)
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
