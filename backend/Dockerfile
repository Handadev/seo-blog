# ============================================================================
# WowInfo backend (Spring Boot 4.1 · Java 25 · WebFlux) — 멀티스테이지 빌드
# build: JDK 25로 bootJar 생성 / runtime: JRE 25-alpine(busybox wget 내장 — compose healthcheck)
# ============================================================================

# ── build stage ──
FROM eclipse-temurin:25-jdk AS build
WORKDIR /app
# Gradle wrapper·빌드 스크립트 먼저 복사(의존성 레이어 캐시)
COPY gradlew settings.gradle build.gradle ./
COPY gradle ./gradle
RUN chmod +x gradlew && ./gradlew --no-daemon dependencies > /dev/null 2>&1 || true
# 소스 복사 후 bootJar (테스트는 CI/로컬에서 — 이미지 빌드에선 제외)
COPY src ./src
RUN ./gradlew --no-daemon clean bootJar -x test \
    && cp build/libs/*-SNAPSHOT.jar app.jar 2>/dev/null || cp build/libs/*.jar app.jar

# ── runtime stage ──
FROM eclipse-temurin:25-jre-alpine AS runtime
WORKDIR /app
# 비루트 사용자(업로드 디렉터리 소유와 정합 — infra §6.2)
RUN addgroup -S app && adduser -S app -G app
# AVIF 인코더(avifenc, M11.1) — scrimage 미지원이라 네이티브 바이너리로 호출. cwebp 는 scrimage-webp 번들.
RUN apk add --no-cache libavif-apps
COPY --from=build /app/app.jar ./app.jar
# 업로드 bind mount 마운트포인트(소유 app) — compose 가 ${UPLOAD_DIR_HOST}:/data/uploads 로 덮어씀
RUN mkdir -p /data/uploads && chown -R app:app /data/uploads /app
USER app
EXPOSE 8080
ENV JAVA_OPTS="-XX:MaxRAMPercentage=75.0"
# SIGTERM 종료훅(조회수 버퍼 flush, X-28)이 동작하도록 exec 폼으로 PID 1 신호 전달
ENTRYPOINT ["sh","-c","exec java $JAVA_OPTS -jar /app/app.jar"]
