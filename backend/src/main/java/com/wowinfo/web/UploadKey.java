package com.wowinfo.web;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;

/**
 * 업로드 저장 key 의 날짜+해시 샤딩 디렉터리 규약 (infra §6.1).
 * <p>
 * {@code yyyy/MM/{해시앞2자}} 형태로 디렉터리당 파일 수를 억제한다(예: {@code 2026/06/9f}). 날짜는 UTC
 * 기준(저장 시각). 해시 앞 2자는 파일명 UUID 의 선행 2자를 그대로 사용한다.
 */
final class UploadKey {

    private static final DateTimeFormatter YYYY_MM =
            DateTimeFormatter.ofPattern("yyyy/MM");

    private UploadKey() {
    }

    /** {@code yyyy/MM/{uuid 앞2자}} 샤딩 디렉터리 상대경로(UTC 기준). */
    static String shardDir(String uuid) {
        String date = OffsetDateTime.now(ZoneOffset.UTC).format(YYYY_MM);
        String shard = uuid.length() >= 2 ? uuid.substring(0, 2) : "00";
        return date + "/" + shard;
    }
}
