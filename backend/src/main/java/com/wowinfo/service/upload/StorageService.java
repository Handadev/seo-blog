package com.wowinfo.service.upload;

import reactor.core.publisher.Mono;

/**
 * 스토리지 경로 추상화 (infra §6.3) — {@code save(bytes) → key}, {@code urlFor(key) → /uploads/...}.
 * <p>
 * 현재 구현은 로컬 디스크({@link LocalStorageService}). 용량 증가 시 S3 호환 오브젝트 스토리지로 구현만
 * 교체할 수 있도록 인터페이스로 분리한다(base_concept 11장). DB 에는 도메인·스토리지 종류 없이 상대
 * key(예: {@code 2026/06/9f/9f3c....webp})만 저장하고, 공개 URL 은 {@link #urlFor(String)} 로 조립한다.
 */
public interface StorageService {

    /**
     * 바이트를 주어진 상대 key 위치에 저장한다. key 는 호출측이 생성한 날짜+해시 샤딩 상대경로
     * (예: {@code 2026/06/9f/9f3c1a2b-...-800.webp}). 디렉터리는 없으면 생성한다. 경로 트래버설(`..`)은 거부.
     *
     * @param key   저장 상대 key (스토리지 루트 기준)
     * @param bytes 저장할 바이트
     * @return 저장 완료 시 동일 key 를 방출
     */
    Mono<String> save(String key, byte[] bytes);

    /**
     * 저장 key 를 공개 URL 로 변환한다(예: {@code /uploads/2026/06/9f/9f3c....webp}).
     * 서버 절대경로를 노출하지 않는다(security-spec §7).
     */
    String urlFor(String key);

    /**
     * 공개 URL 을 저장 상대 key 로 되돌린다({@link #urlFor(String)} 의 역). public base URL 접두를 제거한
     * 상대경로를 반환하며, 접두가 없으면 {@link Optional#empty()}(자사 스토리지 URL 아님 — 삭제 대상 아님).
     * 미디어 삭제(M13)에서 DB 에 저장된 url/variants 를 디스크 key 로 환원하는 데 쓴다.
     */
    java.util.Optional<String> keyFor(String url);

    /**
     * 주어진 상대 key 의 파일을 삭제한다(M13). 파일이 없으면 조용히 통과(멱등). 경로 트래버설(`..`)은 거부.
     *
     * @param key 삭제 상대 key (스토리지 루트 기준)
     * @return 삭제 완료 시그널(파일 부재 포함)
     */
    Mono<Void> delete(String key);
}
