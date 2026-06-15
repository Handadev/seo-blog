import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Docker 런타임 이미지 최소화 — .next/standalone 에 서버+최소 node_modules 출력 (infra §4)
  output: "standalone",
  // 다중 lockfile 환경에서 워크스페이스 루트를 frontend/ 로 고정 (잘못된 루트 추론 방지)
  turbopack: {
    root: __dirname,
  },
  // 로컬 개발 전용 — 운영에선 nginx 가 /api/* 를 백엔드로 라우팅하지만 dev 엔 nginx 가 없어
  // 관리자 클라이언트(상대경로 /api/admin/*)가 Next(3000)에 떨어져 404 가 난다.
  // DEV_API_PROXY(예: http://localhost:8080)가 설정된 경우에만 nginx 를 흉내내 백엔드로 프록시.
  // 운영 빌드는 이 변수를 두지 않으므로 [] → 동작 무변경. (배열형 rewrites=afterFiles 라
  // Next 자체 /api/health·/api/revalidate route handler 가 우선 매칭되고 나머지만 백엔드로 감)
  async rewrites() {
    const backend = process.env.DEV_API_PROXY;
    if (!backend) return [];
    return [
      { source: "/api/:path*", destination: `${backend}/api/:path*` },
      // 업로드 이미지(/uploads/*)도 dev 엔 nginx 가 없어 백엔드(local 정적 핸들러)로 프록시.
      { source: "/uploads/:path*", destination: `${backend}/uploads/:path*` },
    ];
  },
};

export default nextConfig;
