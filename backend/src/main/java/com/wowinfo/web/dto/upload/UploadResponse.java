package com.wowinfo.web.dto.upload;

import java.util.Map;

/**
 * 이미지 업로드 응답 (api-spec §5.2) — 201 Created.
 * <p>
 * 모든 url 은 nginx 정적 서빙 상대 경로({@code /uploads/...})이며 서버 절대경로를 노출하지 않는다(security-spec §7).
 * {@code width}/{@code height} 는 기준(body) 변환본의 픽셀 크기. {@code variants} 는 thumb/body/large 키.
 *
 * @param url      기본(body) 이미지 URL
 * @param variants 사이즈별 URL 맵(thumb/body/large) — 애니메이션 GIF 원본 서빙 시 단일 키만 채워질 수 있다
 * @param width    기준 이미지 너비(px)
 * @param height   기준 이미지 높이(px)
 * @param alt      대체 텍스트(요청 alt 그대로, 없으면 null)
 */
public record UploadResponse(
        String url,
        Map<String, String> variants,
        int width,
        int height,
        String alt
) {
}
