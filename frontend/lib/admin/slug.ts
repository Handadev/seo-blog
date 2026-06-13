/*
 * slug 자동생성 (M7). 카테고리·태그 추가/편집 모달에서 이름으로부터 slug 를 만든다.
 *
 * 한글 보존, 공백·언더스코어→하이픈, 영문 소문자화, 허용 외 문자 제거, 중복/양끝 하이픈 정리.
 * 백엔드는 자체 Slugifier 로 최종 정규화하므로(태그는 미지정 시 name 기반 생성), 이건 UX 용 미리보기다.
 */
export function slugify(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9가-힣-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}
