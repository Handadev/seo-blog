package com.wowinfo.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.web.reactive.config.ResourceHandlerRegistry;
import org.springframework.web.reactive.config.WebFluxConfigurer;

import java.nio.file.Path;

/**
 * 로컬 개발 전용 — 업로드 이미지(/uploads/**) 정적 서빙 (local 프로파일 한정).
 * <p>
 * 운영에서는 nginx 가 {@code /uploads/*} 를 디스크에서 직접 서빙하므로 백엔드에 핸들러가 없다(infra §3).
 * 그러나 로컬 개발(호스트에서 be/fe 직접 실행)에는 nginx 가 없어, 에디터가 삽입한 {@code /uploads/...}
 * 이미지를 아무도 내보내지 못해 깨진다. 이 설정은 <b>local 프로파일에서만</b> WebFlux 정적 리소스 핸들러를
 * 등록해 {@code app.upload.dir}(기본 {@code ./uploads}) 아래 파일을 {@code /uploads/**} 로 서빙한다.
 * 운영(prod)에서는 빈이 등록되지 않으므로 동작·보안에 영향이 없다(여전히 nginx 전담).
 * 보안: {@code GET /uploads/**} 는 SecurityConfig 에서 이미 permitAll.
 */
@Configuration
@Profile("local")
public class LocalUploadResourceConfig implements WebFluxConfigurer {

    private final String uploadLocation;

    public LocalUploadResourceConfig(@Value("${app.upload.dir:./uploads}") String dir) {
        // LocalStorageService 와 동일하게 절대경로로 정규화. file: URL 은 끝 슬래시 필수.
        String abs = Path.of(dir).toAbsolutePath().normalize().toString();
        this.uploadLocation = "file:" + abs + "/";
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/uploads/**")
                .addResourceLocations(uploadLocation);
    }
}
