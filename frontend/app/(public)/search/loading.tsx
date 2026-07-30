/*
 * 검색 로딩 스켈레톤 (M27 — (public)/loading.tsx 세그먼트 재배치).
 *
 * /search 는 force-dynamic 이라 매 요청 서버 렌더된다(프리렌더 없음). notFound() 를 쓰지 않으므로
 * 스켈레톤을 유지하며, 백엔드 검색 지연 동안 빈 화면 대신 스켈레톤을 보여준다.
 */
export { default } from "@/components/public/PageSkeleton";
