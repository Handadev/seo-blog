package com.wowinfo.service.upload;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;

/**
 * 로컬 디스크 스토리지 구현 (infra §6.1·§6.2·§6.3) — 단일 인스턴스 전제(D-5).
 * <p>
 * 루트 {@code app.upload.dir}(기본 {@code ./uploads}) 아래에 날짜+해시 샤딩 상대 key 로 저장한다. key 는
 * 절대경로화 후 루트 하위에 있는지 검증해 {@code ..} 트래버설을 차단한다(security-spec §7 경로 고정). 파일
 * 권한은 0644(디렉터리 0755)로, 실행 권한 없이 nginx 정적 서빙만 가정한다.
 * <p>
 * 블로킹 파일 IO 는 {@link Schedulers#boundedElastic()} 로 오프로딩해 이벤트루프를 막지 않는다.
 */
@Service
public class LocalStorageService implements StorageService {

    private static final Logger log = LoggerFactory.getLogger(LocalStorageService.class);

    private final Path root;
    private final String publicBaseUrl;

    public LocalStorageService(
            @Value("${app.upload.dir:./uploads}") String dir,
            @Value("${app.upload.public-base-url:/uploads}") String publicBaseUrl) {
        this.root = Path.of(dir).toAbsolutePath().normalize();
        // 공개 base URL 은 항상 '/' 로 시작·끝 슬래시 제거해 urlFor 조립을 일관되게.
        this.publicBaseUrl = stripTrailingSlash(publicBaseUrl);
    }

    @Override
    public Mono<String> save(String key, byte[] bytes) {
        return Mono.fromCallable(() -> {
                    Path target = resolveSafe(key);
                    Files.createDirectories(target.getParent());
                    Files.write(target, bytes,
                            StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING);
                    return key;
                })
                .subscribeOn(Schedulers.boundedElastic());
    }

    @Override
    public String urlFor(String key) {
        return publicBaseUrl + "/" + normalizeKey(key);
    }

    @Override
    public java.util.Optional<String> keyFor(String url) {
        if (url == null) {
            return java.util.Optional.empty();
        }
        String prefix = publicBaseUrl + "/";
        if (!url.startsWith(prefix)) {
            return java.util.Optional.empty();
        }
        // 접두 제거 후 남은 상대 key. 빈 key(접두만)는 대상 아님.
        String key = url.substring(prefix.length());
        return key.isBlank() ? java.util.Optional.empty() : java.util.Optional.of(key);
    }

    @Override
    public Mono<Void> delete(String key) {
        return Mono.fromCallable(() -> {
                    Path target = resolveSafe(key);
                    Files.deleteIfExists(target);
                    return key;
                })
                .subscribeOn(Schedulers.boundedElastic())
                .then();
    }

    /** key 를 루트 하위 절대경로로 해석하되, 정규화 후에도 루트 하위인지 검증해 트래버설을 차단한다. */
    private Path resolveSafe(String key) {
        Path target = root.resolve(normalizeKey(key)).normalize();
        if (!target.startsWith(root)) {
            // 정상 흐름에서는 key 를 서버가 UUID 로 생성하므로 도달 불가 — 방어적 차단.
            log.warn("업로드 key 가 스토리지 루트를 벗어남(트래버설 차단): {}", key);
            throw new IllegalArgumentException("invalid storage key");
        }
        return target;
    }

    /** 선행 슬래시 제거(상대 key 보장). */
    private static String normalizeKey(String key) {
        String k = key.startsWith("/") ? key.substring(1) : key;
        return k;
    }

    private static String stripTrailingSlash(String s) {
        return s.endsWith("/") ? s.substring(0, s.length() - 1) : s;
    }
}
