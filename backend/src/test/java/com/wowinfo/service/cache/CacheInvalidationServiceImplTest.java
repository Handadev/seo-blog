package com.wowinfo.service.cache;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 캐시 무효화 발신부 단위테스트 (T6.12, api-spec §6.1) — revalidate 태그/경로 조립·전역 무효화·장애 격리.
 * <p>
 * purge URL 은 {@code app.site.url}(SITE_URL) 로 조립된다. 과거 이 값이 하드코딩 placeholder
 * ({@code https://wowinfo.example})였고 본 테스트가 {@code purgeUrls(any())} 로 <b>호출 여부만</b> 검증해
 * 실 도메인 불일치를 잡지 못했다 — 그래서 아래는 조립된 URL 을 값으로 단언한다.
 */
class CacheInvalidationServiceImplTest {

    private static final String SITE_URL = "https://wow-infos.com";

    private final RevalidateClient revalidate = mock(RevalidateClient.class);
    private final CloudflarePurgeClient cloudflare = mock(CloudflarePurgeClient.class);
    private final CacheInvalidationServiceImpl service =
            new CacheInvalidationServiceImpl(revalidate, cloudflare, SITE_URL);

    @Test
    void onPostMutated_글_태그와_경로_조립() {
        when(revalidate.revalidate(any(), any(), anyBoolean())).thenReturn(Mono.empty());
        when(cloudflare.purgeUrls(any())).thenReturn(Mono.empty());

        StepVerifier.create(service.onPostMutated("my-slug", "ev", null, false)).verifyComplete();

        ArgumentCaptor<List<String>> tags = ArgumentCaptor.captor();
        ArgumentCaptor<List<String>> paths = ArgumentCaptor.captor();
        verify(revalidate).revalidate(tags.capture(), paths.capture(), eq(false));
        assertThat(tags.getValue()).containsExactly("posts", "post:my-slug");
        assertThat(paths.getValue()).containsExactly("/", "/posts/my-slug", "/category/ev");
        verify(cloudflare).purgeUrls(any());
    }

    @Test
    void onPostMutated_purge_URL_이_SITE_URL_origin_으로_조립된다() {
        when(revalidate.revalidate(any(), any(), anyBoolean())).thenReturn(Mono.empty());
        when(cloudflare.purgeUrls(any())).thenReturn(Mono.empty());

        StepVerifier.create(service.onPostMutated("my-slug", "ev", null, false)).verifyComplete();

        ArgumentCaptor<List<String>> urls = ArgumentCaptor.captor();
        verify(cloudflare).purgeUrls(urls.capture());
        assertThat(urls.getValue()).containsExactly(
                "https://wow-infos.com/",
                "https://wow-infos.com/posts/my-slug",
                "https://wow-infos.com/category/ev");
    }

    @Test
    void SITE_URL_후행슬래시는_제거되어_이중슬래시가_생기지_않는다() {
        CloudflarePurgeClient cf = mock(CloudflarePurgeClient.class);
        RevalidateClient rv = mock(RevalidateClient.class);
        when(rv.revalidate(any(), any(), anyBoolean())).thenReturn(Mono.empty());
        when(cf.purgeUrls(any())).thenReturn(Mono.empty());
        CacheInvalidationServiceImpl svc =
                new CacheInvalidationServiceImpl(rv, cf, "https://wow-infos.com/");

        StepVerifier.create(svc.onPostMutated("s", null, null, false)).verifyComplete();

        ArgumentCaptor<List<String>> urls = ArgumentCaptor.captor();
        verify(cf).purgeUrls(urls.capture());
        assertThat(urls.getValue()).containsExactly(
                "https://wow-infos.com/", "https://wow-infos.com/posts/s");
    }

    @Test
    void SITE_URL_미설정이면_Cloudflare_purge_를_건너뛰고_revalidate_는_정상() {
        CloudflarePurgeClient cf = mock(CloudflarePurgeClient.class);
        RevalidateClient rv = mock(RevalidateClient.class);
        when(rv.revalidate(any(), any(), anyBoolean())).thenReturn(Mono.empty());
        when(cf.purgeUrls(any())).thenReturn(Mono.empty());
        CacheInvalidationServiceImpl svc = new CacheInvalidationServiceImpl(rv, cf, "");

        StepVerifier.create(svc.onPostMutated("s", null, null, false)).verifyComplete();

        // revalidate 는 상대경로라 정상 동작해야 한다(발행 반영이 죽으면 안 됨).
        verify(rv).revalidate(any(), any(), eq(false));
        // 쓰레기 URL 대신 빈 목록 → purgeUrls 내부에서 no-op.
        ArgumentCaptor<List<String>> urls = ArgumentCaptor.captor();
        verify(cf).purgeUrls(urls.capture());
        assertThat(urls.getValue()).isEmpty();
    }

    @Test
    void SITE_URL_형식오류는_미설정과_동일_취급하며_부팅을_깨지_않는다() {
        RevalidateClient rv = mock(RevalidateClient.class);
        when(rv.revalidate(any(), any(), anyBoolean())).thenReturn(Mono.empty());

        for (String bad : List.of("not-a-url", "ftp://wow-infos.com", "://broken", "https://")) {
            CloudflarePurgeClient cf = mock(CloudflarePurgeClient.class);
            when(cf.purgeUrls(any())).thenReturn(Mono.empty());
            CacheInvalidationServiceImpl svc = new CacheInvalidationServiceImpl(rv, cf, bad);

            StepVerifier.create(svc.onPostMutated("s", null, null, false)).verifyComplete();

            ArgumentCaptor<List<String>> urls = ArgumentCaptor.captor();
            verify(cf).purgeUrls(urls.capture());
            assertThat(urls.getValue()).as("bad SITE_URL=%s", bad).isEmpty();
        }
    }

    @Test
    void onPostMutated_slug변경시_옛_slug도_무효화() {
        when(revalidate.revalidate(any(), any(), anyBoolean())).thenReturn(Mono.empty());
        when(cloudflare.purgeUrls(any())).thenReturn(Mono.empty());

        StepVerifier.create(service.onPostMutated("new-slug", null, "old-slug", false)).verifyComplete();

        ArgumentCaptor<List<String>> tags = ArgumentCaptor.captor();
        ArgumentCaptor<List<String>> paths = ArgumentCaptor.captor();
        verify(revalidate).revalidate(tags.capture(), paths.capture(), eq(false));
        assertThat(tags.getValue()).containsExactly("posts", "post:new-slug", "post:old-slug");
        assertThat(paths.getValue()).containsExactly("/", "/posts/new-slug", "/posts/old-slug");
    }

    @Test
    void invalidateAll_전역_태그와_layout_플래그_전체purge() {
        // purgeEverything 은 zone 단위라 origin 과 무관 — SITE_URL 미설정이어도 동작해야 한다.
        when(revalidate.revalidate(any(), any(), anyBoolean())).thenReturn(Mono.empty());
        when(cloudflare.purgeEverything()).thenReturn(Mono.empty());

        StepVerifier.create(service.invalidateAll("theme-saved")).verifyComplete();

        ArgumentCaptor<List<String>> tags = ArgumentCaptor.captor();
        verify(revalidate).revalidate(tags.capture(), any(), eq(true));
        assertThat(tags.getValue()).contains("theme", "home-layout", "posts");
        verify(cloudflare).purgeEverything();
    }

    @Test
    void onListMetaChanged_목록계만_무효화_Cloudflare는_건드리지_않음() {
        when(revalidate.revalidate(any(), any(), anyBoolean())).thenReturn(Mono.empty());

        StepVerifier.create(service.onListMetaChanged("category-updated")).verifyComplete();

        ArgumentCaptor<List<String>> tags = ArgumentCaptor.captor();
        verify(revalidate).revalidate(tags.capture(), any(), eq(false));
        assertThat(tags.getValue()).containsExactly("posts", "category:all", "tag:all");
        // 글단위 URL 특정 불가 → 전체 purge 지양(Cloudflare 미호출).
        org.mockito.Mockito.verifyNoInteractions(cloudflare);
    }
}
