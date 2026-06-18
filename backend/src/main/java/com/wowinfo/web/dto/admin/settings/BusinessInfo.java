package com.wowinfo.web.dto.admin.settings;

/**
 * 사업자 정보 (M9.2, data-model §4.8) — {@code business_info} 키.
 * <p>
 * 푸터·법적 페이지(이용약관·개인정보처리방침 등)에 표기할 사업자 정보. 코드 배포 없이 운영자가 갱신한다.
 * 관리자 PUT/공개 GET 모두에서 노출된다(어차피 공개 푸터·법적 페이지에 표기되는 공개 정보). 모든 필드는
 * 일반 텍스트라 메타태그 같은 구조 검증은 없다. <b>전 필드 선택(optional)</b> — 비사업자 운영자가 법적
 * 페이지 {@code {{토큰}}}을 채우려고 가짜 사업자 정보를 넣을 필요가 없도록 필수 강제를 두지 않는다(미설정
 * 토큰은 공개 렌더에서 빈 문자열로 치환). 키 단위 통째 저장(필드별 merge 아님).
 *
 * @param companyName    상호(회사명, 선택)
 * @param ceo            대표자명(선택)
 * @param bizRegNo       사업자등록번호(선택)
 * @param mailOrderNo    통신판매업 신고번호(선택)
 * @param address        사업장 주소(선택)
 * @param email          대표 이메일(선택)
 * @param phone          대표 전화번호(선택)
 * @param privacyOfficer 개인정보 보호책임자(선택)
 */
public record BusinessInfo(
        String companyName,
        String ceo,
        String bizRegNo,
        String mailOrderNo,
        String address,
        String email,
        String phone,
        String privacyOfficer) {
}
