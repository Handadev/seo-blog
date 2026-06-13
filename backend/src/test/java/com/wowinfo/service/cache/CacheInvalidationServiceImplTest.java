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
 */
class CacheInvalidationServiceImplTest {

    private final RevalidateClient revalidate = mock(RevalidateClient.class);
    private final CloudflarePurgeClient cloudflare = mock(CloudflarePurgeClient.class);
    private final CacheInvalidationServiceImpl service =
            new CacheInvalidationServiceImpl(revalidate, cloudflare);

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
