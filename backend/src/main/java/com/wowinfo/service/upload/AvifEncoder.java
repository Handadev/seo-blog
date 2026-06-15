package com.wowinfo.service.upload;

import com.sksamuel.scrimage.ImmutableImage;
import com.sksamuel.scrimage.nio.PngWriter;
import com.wowinfo.web.error.ApiException;
import com.wowinfo.web.error.ErrorCode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

/**
 * AVIF 인코더 (M11.1) — scrimage 에는 AVIF writer 가 없어 네이티브 {@code avifenc}(libavif-apps)를
 * {@code ProcessBuilder} 로 호출한다(번들 cwebp 가 WebpWriter 로 동작하는 것과 동일한 외부 바이너리 패턴).
 * <p>
 * 디코드된 {@link ImmutableImage} 를 임시 PNG({@link PngWriter})로 쓰고 {@code avifenc --speed <s> -q <q>
 * in.png out.avif} 를 실행한 뒤 결과 바이트를 읽는다. 블로킹이므로 호출측(ImageProcessingService→컨트롤러)이
 * {@code boundedElastic} 스케줄러에서 실행한다. 비0 종료·타임아웃·IO 실패는 모두
 * {@link ApiException}(INTERNAL_ERROR "이미지 변환 실패")로 매핑하고, 임시파일은 finally 에서 정리한다.
 * <p>
 * 자식 출력은 임시 로그파일로 redirect 한다 — {@code waitFor} 전에 파이프버퍼(~64KB)를 비우지 않으면 avifenc 가
 * stderr 를 많이 뱉을 때 버퍼가 차서 자식이 멈추고 부모가 타임아웃까지 대기하는 데드락이 생긴다(성공인데 실패로 오판).
 * 파일 redirect 면 OS 가 버퍼링을 대신하므로 drain 스레드 없이 안전하고, 실패(비0)일 때만 로그를 읽는다.
 * <p>
 * CPU 증폭 DoS 완화: 업로드 1건이 thumb/body/large 3회 avifenc 를 spawn 하므로 동시성이 무제한이면 burst 시
 * CPU 가 포화된다. {@link Semaphore}(코어 수, 최소 2)로 동시 인코딩을 제한하고, 짧은 대기(2s) 후에도 슬롯을
 * 못 얻으면 {@link ErrorCode#RATE_LIMITED}(429)로 빠르게 거부한다(블로킹 스레드 고갈 방지).
 * <p>
 * 바이너리 경로·품질·speed 는 설정으로 뺀다({@code app.upload.avif.bin|quality|speed}). 운영 런타임 이미지
 * (Alpine)에는 {@code apk add libavif-apps} 로 avifenc 가 설치된다(Dockerfile).
 */
@Component
public class AvifEncoder {

    private static final Logger log = LoggerFactory.getLogger(AvifEncoder.class);

    /** avifenc 실행 타임아웃 — speed 6 웹이미지 인코딩은 수백 ms~수 초. 초과 시 폭주 프로세스로 보고 중단. */
    private static final long TIMEOUT_SECONDS = 15;

    /** 동시 인코딩 슬롯 획득 대기 상한 — 초과 시 RATE_LIMITED 로 빠르게 거부(블로킹 스레드 점유 회피). */
    private static final long ACQUIRE_TIMEOUT_SECONDS = 2;

    private final String bin;
    private final int quality;
    private final int speed;
    /** 동시 avifenc 프로세스 상한 — 코어 수(최소 2). CPU 증폭 DoS 완화. */
    private final Semaphore slots = new Semaphore(Math.max(2, Runtime.getRuntime().availableProcessors()));

    public AvifEncoder(@Value("${app.upload.avif.bin:avifenc}") String bin,
                       @Value("${app.upload.avif.quality:63}") int quality,
                       @Value("${app.upload.avif.speed:6}") int speed) {
        this.bin = bin;
        this.quality = quality;
        this.speed = speed;
    }

    /**
     * 이미지를 AVIF 바이트로 인코딩(블로킹). 호출측이 적절한 스케줄러에서 실행할 것.
     *
     * @param image scrimage 로 디코드된 이미지(EXIF 등은 이미 제거된 픽셀)
     * @return AVIF 인코딩 바이트
     * @throws ApiException RATE_LIMITED — 동시 인코딩 한도 초과 / INTERNAL_ERROR — avifenc 부재·비0 종료·타임아웃·IO 실패
     */
    public byte[] encode(ImmutableImage image) {
        boolean acquired;
        try {
            acquired = slots.tryAcquire(ACQUIRE_TIMEOUT_SECONDS, TimeUnit.SECONDS);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "이미지 변환에 실패했습니다.");
        }
        if (!acquired) {
            log.warn("avifenc 동시 인코딩 한도 초과 — 업로드 거부(429)");
            throw new ApiException(ErrorCode.RATE_LIMITED,
                    "이미지 변환이 혼잡합니다. 잠시 후 다시 시도해 주세요.");
        }
        try {
            return runAvifenc(image);
        } finally {
            slots.release();
        }
    }

    /** 슬롯을 점유한 상태로 avifenc 1회 실행. 임시 입력 PNG·출력 AVIF·로그파일은 finally 에서 정리. */
    private byte[] runAvifenc(ImmutableImage image) {
        Path in = null;
        Path out = null;
        Path procLog = null;
        try {
            in = Files.createTempFile("wowinfo-avif-", ".png");
            out = Files.createTempFile("wowinfo-avif-", ".avif");
            procLog = Files.createTempFile("wowinfo-avif-", ".log");
            Files.write(in, image.bytes(PngWriter.NoCompression));

            // 자식 출력(stdout+stderr)을 파일로 redirect — 파이프버퍼 데드락 방지(클래스 javadoc 참조).
            Process proc = new ProcessBuilder(
                    bin, "--speed", String.valueOf(speed), "-q", String.valueOf(quality),
                    in.toString(), out.toString())
                    .redirectErrorStream(true)
                    .redirectOutput(procLog.toFile())
                    .start();

            boolean finished = proc.waitFor(TIMEOUT_SECONDS, TimeUnit.SECONDS);
            if (!finished) {
                proc.destroyForcibly();
                log.error("avifenc 타임아웃({}s) — bin={}", TIMEOUT_SECONDS, bin);
                throw new ApiException(ErrorCode.INTERNAL_ERROR, "이미지 변환에 실패했습니다.");
            }
            int exit = proc.exitValue();
            if (exit != 0) {
                log.error("avifenc 비정상 종료(exit={}) — bin={}, output={}",
                        exit, bin, readLogTail(procLog));
                throw new ApiException(ErrorCode.INTERNAL_ERROR, "이미지 변환에 실패했습니다.");
            }
            return Files.readAllBytes(out);
        } catch (IOException ex) {
            log.error("avifenc 실행/IO 실패 — bin={}", bin, ex);
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "이미지 변환에 실패했습니다.");
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "이미지 변환에 실패했습니다.");
        } finally {
            deleteQuietly(in);
            deleteQuietly(out);
            deleteQuietly(procLog);
        }
    }

    /** 실패 진단용 로그 꼬리(앞 2KB). 읽기 실패 시 빈 문자열 — 진단 누락이 변환 실패를 가리지 않게. */
    private static String readLogTail(Path procLog) {
        try {
            byte[] all = Files.readAllBytes(procLog);
            int len = Math.min(all.length, 2048);
            return new String(all, 0, len, java.nio.charset.StandardCharsets.UTF_8);
        } catch (IOException ignored) {
            return "";
        }
    }

    private static void deleteQuietly(Path p) {
        if (p == null) {
            return;
        }
        try {
            Files.deleteIfExists(p);
        } catch (IOException ignored) {
            // 임시파일 삭제 실패는 무시(OS 가 정리). 변환 결과에는 영향 없음.
        }
    }
}
