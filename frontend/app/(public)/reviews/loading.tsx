/*
 * 리뷰 허브 로딩 스켈레톤 (M27).
 *
 * 원래는 (public)/loading.tsx 하나가 그룹 전체를 덮었지만, 그 경우 notFound() 를 쓰는
 * 세그먼트에서 HTTP 404 를 낼 수 없어(스트리밍 선행 → 200 고정) 세그먼트별로 재배치했다.
 * 이 세그먼트는 notFound() 를 쓰지 않으므로 스켈레톤을 그대로 유지한다.
 * 또한 ReviewTabs·SortSelect(useSearchParams)의 Suspense 경계 역할도 겸한다
 * — 이 파일이 없으면 /reviews 프리렌더가 missing-suspense-with-csr-bailout 으로 실패한다.
 */
export { default } from "@/components/public/PageSkeleton";
