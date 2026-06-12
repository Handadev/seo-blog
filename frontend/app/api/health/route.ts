import { NextResponse } from "next/server";

/**
 * 경량 헬스 라우트 — compose frontend 서비스 healthcheck 대상(infra §8.2).
 * 백엔드/DB 상태와 무관하게 프론트 프로세스 가용성만 보고한다.
 */
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ status: "UP" });
}
