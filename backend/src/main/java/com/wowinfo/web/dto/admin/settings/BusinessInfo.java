package com.wowinfo.web.dto.admin.settings;

/**
 * 사업자 정보 (M9.2, data-model §4.8) — {@code business_info} 키.
 * <p>
 * 푸터·법적 페이지(이용약관·개인정보처리방침 등)에 표기할 사업자 정보. 코드 배포 없이 운영자가 갱신한다.
 * 관리자 PUT/공개 GET 모두에서 노출된다(어차피 공개 푸터·법적 페이지에 표기되는 공개 정보). 모든 필드는
 * 일반 텍스트라 메타태그 같은 구조 검증은 없다. 단 키 단위 통째 저장(필드별 merge 아님)이라, 전송 시 핵심
 * 필드({@code companyName·ceo·bizRegNo·address·email})는 모두 채워져 있어야 한다(법적 페이지 계약 — 누락 시 422).
 *
 * @param companyName    상호(회사명, 필수)
 * @param ceo            대표자명(필수)
 * @param bizRegNo       사업자등록번호(필수)
 * @param mailOrderNo    통신판매업 신고번호(선택)
 * @param address        사업장 주소(필수)
 * @param email          대표 이메일(필수)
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
