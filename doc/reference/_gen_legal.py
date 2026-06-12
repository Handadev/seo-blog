#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import os, sys

BASE = os.path.dirname(os.path.abspath(__file__))

# ---------------------------------------------------------------- 1) CSS append
CSS = """

/* ===================== Legal / info pages ===================== */
.legal-page{max-width:820px;margin:0 auto;padding:40px 24px 80px;}
.legal-page .lp-head{margin-bottom:30px;padding-bottom:22px;border-bottom:1px solid var(--border);}
.legal-page h1{font-size:30px;font-weight:800;letter-spacing:-0.02em;margin:0 0 10px;color:var(--text);}
.legal-page .lp-sub{color:var(--text-muted);font-size:15px;line-height:1.7;margin:0;}
.legal-page .lp-meta{color:var(--text-faint);font-size:13px;margin-top:10px;}
.legal-page h2{font-size:20px;font-weight:700;letter-spacing:-0.01em;margin:38px 0 14px;color:var(--text);}
.legal-page h3{font-size:16px;font-weight:700;margin:22px 0 10px;color:var(--text);}
.legal-page p{color:var(--text);font-size:15.5px;line-height:1.78;margin:0 0 14px;}
.legal-page ul,.legal-page ol{margin:0 0 16px;padding-left:22px;}
.legal-page li{font-size:15.5px;line-height:1.75;margin:6px 0;color:var(--text);}
.legal-page a{color:var(--accent-strong);text-decoration:underline;text-underline-offset:2px;}
.legal-page strong{font-weight:700;}
.legal-page blockquote{margin:0 0 16px;padding:13px 16px;background:var(--bg-subtle);border-left:3px solid var(--accent);border-radius:var(--radius-sm);color:var(--text-muted);font-size:14.5px;line-height:1.72;}
.legal-page blockquote p{color:var(--text-muted);margin:0;}
.legal-page table{width:100%;border-collapse:collapse;margin:0 0 20px;font-size:13.5px;}
.legal-page th,.legal-page td{border:1px solid var(--border);padding:10px 12px;text-align:left;vertical-align:top;line-height:1.6;}
.legal-page th{background:var(--surface-2);font-weight:700;}
.legal-page hr{border:none;border-top:1px solid var(--border);margin:34px 0;}
.legal-page .lp-email{display:inline-block;font-size:19px;font-weight:800;color:var(--accent-strong);letter-spacing:-0.01em;margin:4px 0 2px;}
@media (max-width:640px){.legal-page{padding:28px 20px 60px;}.legal-page h1{font-size:25px;}.legal-page table{font-size:12.5px;}}
"""

css_path = os.path.join(BASE, "assets", "style.css")
with open(css_path, "r", encoding="utf-8") as f:
    css = f.read()
if "Legal / info pages" not in css:
    with open(css_path, "a", encoding="utf-8") as f:
        f.write(CSS)
    print("CSS appended")
else:
    print("CSS already present, skipped")

# ---------------------------------------------------------------- shared shell
HEADER = """<!DOCTYPE html>
<html lang="ko" data-theme="light">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} — 와우인포</title>
<link rel="preconnect" href="https://cdn.jsdelivr.net">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable.min.css">
<link rel="stylesheet" href="assets/style.css">
</head>
<body>

<!-- ============ HEADER ============ -->
<header class="site-header">
  <div class="wrap header-inner">
    <button class="icon-btn menu-btn" aria-label="메뉴">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
    </button>
    <a class="brand" href="index.html">
      <span class="mark">W</span>
      <span class="name" data-html data-ko="와우<b>인포</b>" data-en="Wow<b>Info</b>">와우<b>인포</b></span>
    </a>
    <nav class="main-nav">
      <a href="category.html" data-ko="홈" data-en="Home">홈</a>
      <a href="category.html" data-ko="자동차" data-en="Cars">자동차</a>
      <a href="category.html" data-ko="IT·테크" data-en="IT·Tech">IT·테크</a>
      <a href="review.html" data-ko="리뷰" data-en="Reviews">리뷰</a>
      <a href="article.html" data-ko="뉴스" data-en="News">뉴스</a>
    </nav>
    <div class="header-tools">
      <form class="header-search" role="search" action="search.html" method="get">
        <input class="hs-input" type="search" name="q" placeholder="자동차, 리뷰, 기사 검색…" aria-label="검색어" autocomplete="off">
        <button type="button" class="icon-btn hs-toggle" aria-label="검색">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>
        </button>
      </form>
      <button class="icon-btn theme-btn" aria-label="테마 전환">
        <svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19"/></svg>
        <svg class="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.5A8.5 8.5 0 1 1 11.5 3a6.5 6.5 0 0 0 9.5 9.5z"/></svg>
      </button>
    </div>
  </div>
  <nav class="cat-bar">
    <a href="category.html" data-ko="홈" data-en="Home">홈</a>
    <a href="category.html" data-ko="자동차" data-en="Cars">자동차</a>
    <a href="category.html" data-ko="IT·테크" data-en="IT·Tech">IT·테크</a>
    <a href="review.html" data-ko="리뷰" data-en="Reviews">리뷰</a>
    <a href="article.html" data-ko="뉴스" data-en="News">뉴스</a>
    <a href="category.html" data-ko="전기차" data-en="EV">전기차</a>
    <a href="category.html" data-ko="모빌리티" data-en="Mobility">모빌리티</a>
  </nav>
</header>

<div class="mobile-menu">
  <a href="index.html" data-ko="홈" data-en="Home">홈</a>
  <a href="category.html" data-ko="자동차" data-en="Cars">자동차</a>
  <a href="category.html" data-ko="IT·테크" data-en="IT·Tech">IT·테크</a>
  <a href="review.html" data-ko="리뷰" data-en="Reviews">리뷰</a>
  <a href="article.html" data-ko="뉴스" data-en="News">뉴스</a>
</div>

<main class="legal-page">
"""

FOOTER = """</main>

<!-- ============ FOOTER ============ -->
<footer class="site-footer">
  <div class="wrap footer-top">
    <div class="footer-brand">
      <a class="brand" href="index.html"><span class="mark">W</span><span class="name" data-html data-ko="와우<b>인포</b>" data-en="Wow<b>Info</b>">와우<b>인포</b></span></a>
      <p data-ko="자동차와 IT 기기의 새로운 소식, 그리고 솔직한 리뷰. 와우인포는 매일 가장 빠르고 깊이 있는 이야기를 전합니다." data-en="Fresh news on cars and tech gadgets — plus honest reviews. WowInfo brings you the fastest, deepest stories every day.">자동차와 IT 기기의 새로운 소식, 그리고 솔직한 리뷰. 와우인포는 매일 가장 빠르고 깊이 있는 이야기를 전합니다.</p>
    </div>
    <div class="footer-col">
      <h4 data-ko="콘텐츠" data-en="Content">콘텐츠</h4>
      <ul>
        <li><a href="category.html" data-ko="자동차" data-en="Cars">자동차</a></li>
        <li><a href="category.html" data-ko="IT·테크" data-en="IT·Tech">IT·테크</a></li>
        <li><a href="review.html" data-ko="리뷰" data-en="Reviews">리뷰</a></li>
        <li><a href="article.html" data-ko="속보·뉴스" data-en="Breaking·News">속보·뉴스</a></li>
      </ul>
    </div>
    <div class="footer-col">
      <h4 data-ko="회사" data-en="Company">회사</h4>
      <ul>
        <li><a href="about.html" data-ko="사이트 소개" data-en="About us">사이트 소개</a></li>
        <li><a href="contact.html" data-ko="문의하기" data-en="Contact">문의하기</a></li>
      </ul>
    </div>
    <div class="footer-col">
      <h4 data-ko="이용 안내" data-en="Legal">이용 안내</h4>
      <ul>
        <li><a href="terms.html" data-ko="이용약관" data-en="Terms of Service">이용약관</a></li>
        <li><a href="privacy.html" style="font-weight:700;color:var(--text)" data-ko="개인정보처리방침" data-en="Privacy Policy">개인정보처리방침</a></li>
        <li><a href="affiliate.html" data-ko="제휴 표시 안내" data-en="Affiliate disclosure">제휴 표시 안내</a></li>
      </ul>
    </div>
  </div>
  <div class="wrap">
    <div class="footer-bottom">
      <div class="legal">
        <a href="terms.html" data-ko="이용약관" data-en="Terms">이용약관</a>
        <a href="privacy.html" data-ko="개인정보처리방침" data-en="Privacy">개인정보처리방침</a>
        <a href="contact.html" data-ko="문의하기" data-en="Contact">문의하기</a>
      </div>
      <span style="margin-left:auto" data-ko="© 2026 와우인포. All rights reserved." data-en="© 2026 WowInfo. All rights reserved.">© 2026 와우인포. All rights reserved.</span>
      <div class="footer-biz" data-ko="와우인포 | 본 사이트의 콘텐츠는 저작권법의 보호를 받습니다." data-en="WowInfo | All content protected under copyright law.">와우인포 | 본 사이트의 콘텐츠는 저작권법의 보호를 받습니다.</div>
    </div>
  </div>
</footer>

<script src="assets/app.js"></script>
</body>
</html>
"""

def page(title, body):
    return HEADER.replace("{title}", title) + body.strip() + "\n" + FOOTER

# ---------------------------------------------------------------- page bodies
PAGES = {}

PAGES["about.html"] = ("사이트 소개", """
<div class="lp-head">
  <h1>사이트 소개</h1>
  <p class="lp-sub">자동차와 테크의 핵심 소식을, 빠르고 깔끔하게.</p>
</div>

<h2>와우인포는 어떤 곳인가요</h2>
<p>〈와우인포〉는 자동차와 테크 분야의 핵심 소식을 빠르고 깔끔하게 전하는 콘텐츠 사이트입니다. 복잡한 정보 속에서 독자가 꼭 알아야 할 내용만 추려, 누구나 쉽게 이해할 수 있도록 정리해 전달하는 것을 목표로 합니다.</p>
<ul>
  <li><strong>다루는 주제</strong>: 【자동차 신차·리뷰, 모빌리티, 테크 제품·트렌드 등】</li>
  <li><strong>지향점</strong>: 정확하고 군더더기 없는 정보, 광고에 휘둘리지 않는 솔직한 콘텐츠</li>
</ul>

<h2>콘텐츠 작성 원칙</h2>
<p>와우인포는 다음 원칙에 따라 콘텐츠를 제작합니다.</p>
<ol>
  <li><strong>정확성과 출처</strong>: 사실 확인을 거쳐 콘텐츠를 작성하며, 외부 자료를 인용할 때는 출처를 밝힙니다.</li>
  <li><strong>광고·제휴와 콘텐츠의 구분</strong>: 광고 및 제휴 링크는 일반 콘텐츠와 명확히 구분하여 표시합니다.</li>
  <li><strong>독립성</strong>: 광고·제휴 관계가 콘텐츠의 평가와 의견에 영향을 미치지 않도록 합니다.</li>
  <li><strong>정정과 책임</strong>: 오류가 확인되면 신속하게 정정하며, 독자의 지적과 의견을 환영합니다.</li>
</ol>

<h2>운영 방식과 수익 모델</h2>
<p>와우인포는 독자에게 콘텐츠를 무료로 제공하며, 운영비는 광고와 제휴 마케팅을 통해 충당합니다. 광고·제휴와 관련한 투명한 안내는 <a href="affiliate.html">제휴 표시 안내</a>에서 확인할 수 있습니다.</p>

<h2>문의</h2>
<p>콘텐츠 제안, 광고·제휴 문의, 정정 요청 등 모든 문의는 <a href="contact.html">문의하기</a>를 통해 보내주시면 확인 후 답변드리겠습니다.</p>
""")

PAGES["contact.html"] = ("문의하기", """
<div class="lp-head">
  <h1>문의하기</h1>
  <p class="lp-sub">궁금한 점이나 제안할 내용이 있으신가요? 아래 이메일로 보내주세요.</p>
</div>

<h2>이메일 문의</h2>
<p><span class="lp-email">【문의 이메일 주소】</span></p>
<p>문의를 보내실 때 아래 내용을 함께 적어주시면 더 빠르게 도와드릴 수 있습니다.</p>
<ul>
  <li>문의 유형 (일반 문의 / 광고·제휴 제안 / 콘텐츠 정정·삭제 요청 / 기타)</li>
  <li>구체적인 문의 내용</li>
  <li>관련 콘텐츠가 있다면 해당 페이지 주소(URL)</li>
</ul>

<h2>문의 유형 안내</h2>
<ul>
  <li><strong>일반 문의</strong>: 사이트 및 콘텐츠에 대한 질문</li>
  <li><strong>광고·제휴 제안</strong>: 광고 게재, 제휴 마케팅 등 비즈니스 문의</li>
  <li><strong>콘텐츠 정정·삭제 요청</strong>: 콘텐츠의 오류 정정 또는 권리 침해에 따른 게시 중단 요청</li>
</ul>

<h2>개인정보 처리 안내</h2>
<p>이메일로 문의를 보내시면 회신을 위해 이메일 주소와 문의 내용이 처리됩니다. 자세한 사항은 <a href="privacy.html">개인정보처리방침</a>을 참고해 주세요.</p>
""")

PAGES["affiliate.html"] = ("제휴 표시 안내", """
<div class="lp-head">
  <h1>제휴 표시 안내</h1>
  <p class="lp-sub">〈와우인포〉는 광고·제휴 관계를 투명하게 안내합니다.</p>
</div>

<p>〈와우인포〉(이하 '사이트')는 독자에게 유용한 정보를 무료로 제공하기 위해 광고 및 제휴 마케팅을 통해 운영비를 충당하고 있습니다. 사이트는 「추천·보증 등에 관한 표시·광고 심사지침」(공정거래위원회)에 따라 광고·제휴 관계를 투명하게 안내합니다.</p>

<h2>1. 광고 및 제휴 운영 고지</h2>
<p>사이트의 일부 콘텐츠에는 광고 또는 제휴 링크가 포함되어 있으며, 이용자가 해당 링크를 통해 상품·서비스를 구매하거나 특정 행동을 하는 경우 사이트가 일정액의 수수료를 받을 수 있습니다. 이때 이용자가 부담하는 가격은 달라지지 않습니다.</p>

<h2>2. 제휴 마케팅(쿠팡 파트너스 등) 표시</h2>
<p>사이트는 쿠팡 파트너스 등 제휴 마케팅 프로그램에 참여하고 있습니다. 제휴 링크가 포함된 콘텐츠에는 아래와 같은 문구를 함께 표기합니다.</p>
<blockquote>"이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따라 일정액의 수수료를 제공받습니다."</blockquote>
<ul>
  <li>제휴 링크는 콘텐츠 본문 또는 상품 안내 영역에 표시되며, 위 안내 문구를 함께 노출합니다.</li>
  <li>제휴 수수료는 사이트 운영 및 콘텐츠 제작에 사용됩니다.</li>
</ul>

<h2>3. 광고(Google AdSense) 안내</h2>
<p>사이트는 Google AdSense를 통해 배너 및 네이티브 형태의 광고를 게재합니다.</p>
<ul>
  <li>광고는 콘텐츠와 구분되도록 '광고', 'Sponsored' 등으로 표시됩니다.</li>
  <li>Google 등 제3자는 쿠키를 활용하여 이용자의 관심에 기반한 맞춤형 광고를 제공할 수 있습니다.</li>
  <li>쿠키 및 맞춤형 광고의 수집·거부 방법 등 자세한 사항은 <a href="privacy.html">개인정보처리방침</a>의 '쿠키' 및 '제3자 행태정보' 항목에서 확인할 수 있습니다.</li>
</ul>

<h2>4. 편집 독립성</h2>
<p>사이트는 광고 및 제휴 관계가 콘텐츠의 객관성과 평가에 영향을 미치지 않도록 노력합니다.</p>
<ul>
  <li>제휴·광고 여부와 무관하게 사이트의 기준에 따라 콘텐츠를 작성합니다.</li>
  <li>제휴 수수료를 받는다는 사실이 특정 상품·서비스에 대한 긍정적 평가를 보장하지 않습니다.</li>
  <li>콘텐츠에 대한 의견이나 정정 요청은 <a href="contact.html">문의하기</a>를 통해 접수할 수 있습니다.</li>
</ul>
""")

PAGES["terms.html"] = ("이용약관", """
<div class="lp-head">
  <h1>이용약관</h1>
  <p class="lp-sub">〈와우인포〉 서비스 이용에 관한 약관입니다.</p>
</div>

<h2>제1조 (목적)</h2>
<p>이 약관은 〈와우인포〉(이하 '사이트')가 제공하는 콘텐츠 및 관련 제반 서비스(이하 '서비스')의 이용과 관련하여 사이트와 이용자 간의 권리·의무 및 책임사항, 기타 필요한 사항을 규정함을 목적으로 합니다.</p>

<h2>제2조 (정의)</h2>
<p>이 약관에서 사용하는 용어의 정의는 다음과 같습니다.</p>
<ol>
  <li><strong>사이트</strong>: 〈와우인포〉가 콘텐츠를 게시하고 이용자가 이를 열람할 수 있도록 운영하는 인터넷 사이트(【도메인 주소】)를 말합니다.</li>
  <li><strong>이용자</strong>: 이 약관에 따라 사이트가 제공하는 서비스를 이용하는 모든 방문자를 말합니다.</li>
  <li><strong>콘텐츠</strong>: 사이트가 서비스를 통해 제공하는 글, 이미지, 영상, 도표 등 일체의 저작물 및 정보를 말합니다.</li>
</ol>

<h2>제3조 (약관의 효력 및 변경)</h2>
<p>① 이 약관은 사이트에 게시함으로써 효력이 발생합니다.</p>
<p>② 사이트는 「약관의 규제에 관한 법률」 등 관련 법령을 위반하지 않는 범위에서 이 약관을 변경할 수 있습니다.</p>
<p>③ 약관을 변경하는 경우 변경 내용과 적용 일자를 명시하여 적용 일자 7일 전부터 사이트에 공지합니다. 다만 이용자에게 불리한 변경의 경우에는 30일 전부터 공지합니다.</p>
<p>④ 이용자가 변경된 약관의 적용 일자 이후에도 서비스를 계속 이용하는 경우 변경된 약관에 동의한 것으로 봅니다.</p>

<h2>제4조 (서비스의 제공 및 변경)</h2>
<p>① 사이트는 이용자에게 별도의 회원가입 절차 없이 콘텐츠 열람 서비스를 제공합니다.</p>
<p>② 사이트는 서비스의 내용, 구성 및 제공 방식을 운영상·기술상의 필요에 따라 변경할 수 있습니다.</p>
<p>③ 사이트는 다음 각 호의 어느 하나에 해당하는 경우 서비스의 전부 또는 일부를 중단할 수 있으며, 이로 인해 이용자에게 발생한 손해에 대하여 고의 또는 중대한 과실이 없는 한 책임을 지지 않습니다.</p>
<ol>
  <li>서버 점검, 시스템 보수·교체, 통신두절 등 기술적 사유가 있는 경우</li>
  <li>천재지변, 정전, 서비스 설비의 장애 등 불가항력적 사유가 있는 경우</li>
  <li>기타 운영상 또는 법령상 서비스를 제공할 수 없는 사유가 발생한 경우</li>
</ol>

<h2>제5조 (콘텐츠의 저작권)</h2>
<p>① 사이트가 제작한 콘텐츠에 대한 저작권 및 기타 지식재산권은 사이트에 귀속됩니다.</p>
<p>② 이용자는 사이트의 사전 서면 동의 없이 콘텐츠를 복제, 전송, 출판, 배포, 방송하거나 기타 방법으로 영리·비영리 목적으로 이용하거나 제3자에게 이용하게 할 수 없습니다.</p>
<p>③ 이용자가 사이트의 콘텐츠를 인용하는 경우에는 출처를 명확히 표기하여야 하며, 「저작권법」이 허용하는 정당한 범위를 넘어 이용할 수 없습니다.</p>
<p>④ 사이트에 게시된 제3자의 상표, 로고, 콘텐츠 등의 저작권은 해당 권리자에게 있으며, 사이트는 이에 대한 권리를 주장하지 않습니다.</p>

<h2>제6조 (이용자의 의무 및 금지행위)</h2>
<p>이용자는 서비스를 이용함에 있어 다음 각 호의 행위를 하여서는 안 됩니다.</p>
<ol>
  <li>사이트의 콘텐츠를 무단으로 복제·배포·전송하는 행위</li>
  <li>자동화된 수단(크롤러, 봇 등)을 이용하여 사이트의 콘텐츠를 무단으로 수집하는 행위</li>
  <li>사이트의 정상적인 운영을 방해하거나 서버·네트워크에 부하를 일으키는 행위</li>
  <li>사이트 또는 제3자의 저작권 등 지식재산권을 침해하는 행위</li>
  <li>사이트 또는 제3자의 명예를 훼손하거나 권리를 침해하는 행위</li>
  <li>관련 법령 또는 이 약관이 금지하는 기타 행위</li>
</ol>

<h2>제7조 (광고 및 제휴 링크)</h2>
<p>① 사이트는 서비스 운영을 위하여 콘텐츠에 광고(배너 등)를 게재하거나 제휴 링크를 포함할 수 있습니다.</p>
<p>② 사이트는 제휴 마케팅 활동의 일환으로 일부 콘텐츠에 제휴 링크를 포함하며, 이를 통해 일정액의 수수료를 받을 수 있습니다. 이에 관한 구체적인 사항은 <a href="affiliate.html">제휴 표시 안내</a>에서 확인할 수 있습니다.</p>
<p>③ 광고 또는 제휴 링크를 통해 연결되는 제3자가 제공하는 서비스 및 거래는 해당 제3자와 이용자 간에 이루어지는 것이며, 사이트는 그 거래에 대하여 어떠한 책임도 지지 않습니다.</p>

<h2>제8조 (책임의 제한 및 면책)</h2>
<p>① 사이트는 콘텐츠의 정확성, 완전성, 신뢰성을 확보하기 위해 노력하나, 콘텐츠가 이용자의 특정 목적에 부합하거나 오류가 없음을 보증하지 않습니다.</p>
<p>② 이용자가 사이트의 콘텐츠 또는 정보를 신뢰하여 행한 판단 및 그 결과에 대한 책임은 이용자 본인에게 있습니다.</p>
<p>③ 사이트는 이용자가 서비스를 이용하여 기대하는 수익을 얻지 못하거나 콘텐츠를 통해 얻은 자료로 인해 발생한 손해에 대하여 책임을 지지 않습니다.</p>
<p>④ 사이트는 외부로 연결되는 링크 및 그 링크를 통해 제공되는 제3자의 콘텐츠·서비스에 대하여 보증하지 않으며, 이에 대한 책임을 지지 않습니다.</p>
<p>⑤ 사이트는 천재지변, 불가항력, 이용자의 귀책사유로 인한 서비스 이용 장애에 대하여 책임을 지지 않습니다.</p>

<h2>제9조 (게시물의 관리)</h2>
<p>① 사이트의 콘텐츠가 제3자의 권리를 침해한다고 주장하는 자는 사이트에 게시 중단 또는 삭제를 요청할 수 있으며, 사이트는 관련 법령에 따라 필요한 조치를 취합니다.</p>
<p>② 콘텐츠의 정정·삭제 요청 등 문의는 <a href="contact.html">문의하기</a>에 안내된 연락처를 통해 접수할 수 있습니다.</p>

<h2>제10조 (준거법 및 재판관할)</h2>
<p>① 이 약관 및 서비스 이용에 관하여는 대한민국 법령을 준거법으로 합니다.</p>
<p>② 서비스 이용과 관련하여 사이트와 이용자 간에 발생한 분쟁에 관한 소송의 관할은 「민사소송법」에 따른 관할 법원으로 합니다.</p>

<hr>
<h3>부칙</h3>
<p>이 약관은 【2026. 0. 0.】부터 시행합니다.</p>
""")

PAGES["privacy.html"] = ("개인정보처리방침", """
<div class="lp-head">
  <h1>개인정보처리방침</h1>
  <p class="lp-sub">〈와우인포〉(이하 '사이트')는 「개인정보 보호법」 제30조에 따라 정보주체의 개인정보를 보호하고 이와 관련한 고충을 신속하게 처리할 수 있도록 다음과 같이 개인정보처리방침을 수립·공개합니다.</p>
  <p class="lp-meta">시행일: 【2026. 0. 0.】 · 최종 개정일: 【2026. 0. 0.】</p>
</div>

<blockquote>본 사이트는 회원가입 절차가 없으며, 별도의 입력 폼을 통해 개인정보를 수집하지 않습니다. 사이트에서 이루어지는 개인정보 처리는 ① 광고·통계 목적의 자동 수집(쿠키·행태정보)과 ② 이용자가 자발적으로 보낸 이메일 문의의 응대로 한정됩니다.</blockquote>

<h2>1. 개인정보의 처리 목적</h2>
<p>사이트는 다음의 목적을 위하여 개인정보를 처리하며, 목적 이외의 용도로는 이용하지 않습니다. 이용 목적이 변경되는 경우에는 「개인정보 보호법」에 따라 별도의 동의를 받는 등 필요한 조치를 이행합니다.</p>
<ul>
  <li><strong>서비스 이용 통계 분석 및 개선</strong> — Google Analytics를 통한 방문·이용 통계 분석</li>
  <li><strong>관심 기반 맞춤형 광고 게재</strong> — Google AdSense를 통한 광고 제공</li>
  <li><strong>문의 응대</strong> — 이용자가 이메일로 보낸 문의에 대한 확인 및 회신</li>
</ul>

<h2>2. 처리하는 개인정보의 항목</h2>
<p><strong>가. 자동으로 수집되는 정보</strong><br>사이트 이용 과정에서 아래 정보가 자동으로 생성·수집될 수 있습니다.</p>
<ul><li>IP주소, 쿠키, 서비스 이용 기록, 방문 일시, 기기 정보(OS·브라우저 종류 등)</li></ul>
<p><strong>나. 이메일 문의 시 처리되는 정보</strong><br>이용자가 사이트에 안내된 이메일 주소로 자발적으로 문의를 보내는 경우, 회신을 위해 아래 정보가 처리됩니다.</p>
<ul><li>이메일 주소, 문의 내용(이용자가 본문에 기재한 정보)</li></ul>

<h2>3. 개인정보의 처리 및 보유 기간</h2>
<p>사이트는 법령에 따른 보유·이용 기간 또는 정보주체로부터 동의받은 보유·이용 기간 내에서 개인정보를 처리·보유합니다.</p>
<ul>
  <li><strong>자동 수집 정보(쿠키·행태정보·통계)</strong>: 수집·이용 동의일(사이트 방문 시점)로부터 해당 목적 달성 시까지. Google Analytics·Google AdSense를 통해 처리되는 정보의 보유 기간은 Google의 정책에 따릅니다.</li>
  <li><strong>이메일 문의 관련 정보</strong>: 문의 응대 완료 후 【1년】간 보관 후 파기</li>
</ul>

<h2>4. 개인정보의 파기 절차 및 방법</h2>
<ul>
  <li><strong>파기 절차</strong>: 보유 기간이 경과하거나 처리 목적이 달성되어 개인정보가 불필요하게 된 경우 지체 없이 파기합니다.</li>
  <li><strong>파기 방법</strong>: 전자적 파일 형태의 정보는 복구·재생이 불가능한 방법으로 영구 삭제하며, 종이 문서는 분쇄하거나 소각합니다.</li>
</ul>

<h2>5. 개인정보의 제3자 제공</h2>
<p>사이트는 정보주체의 개인정보를 제3자에게 제공하지 않습니다. 다만, 광고·통계 목적으로 제3자(Google 등)가 쿠키 등을 통해 행태정보를 수집하는 경우가 있으며, 이에 관한 사항은 '7. 개인정보의 국외 이전' 및 '9. 제3자 행태정보의 수집·이용 및 거부'에서 안내합니다.</p>

<h2>6. 개인정보 처리업무의 위탁</h2>
<p>사이트는 원활한 서비스 제공을 위해 아래와 같이 개인정보 처리업무를 위탁하고 있습니다. 위탁계약 체결 시 「개인정보 보호법」 제26조에 따라 수탁자가 개인정보를 안전하게 처리하도록 관리·감독합니다.</p>
<table>
  <tr><th>수탁자</th><th>위탁 업무</th></tr>
  <tr><td>【호스팅/인프라 업체명】</td><td>사이트 운영을 위한 서버 호스팅 및 유지관리</td></tr>
</table>
<blockquote>※ 위탁하는 업무가 없는 경우 본 항목은 "사이트는 개인정보 처리업무를 외부에 위탁하지 않습니다."로 대체합니다.</blockquote>

<h2>7. 개인정보의 국외 이전</h2>
<p>사이트는 Google Analytics 및 Google AdSense 서비스 이용 과정에서 아래와 같이 개인정보(쿠키·온라인 식별자 등)가 국외로 이전될 수 있습니다.</p>
<table>
  <tr><th>이전받는 자</th><th>이전 국가</th><th>이전 항목</th><th>이전 일시·방법</th><th>이전 목적</th><th>보유·이용 기간</th></tr>
  <tr><td>Google LLC</td><td>미국</td><td>쿠키, 온라인 식별자, 서비스 이용·방문 기록</td><td>서비스 이용 시 통신망을 통한 전송</td><td>통계 분석 및 맞춤형 광고 제공</td><td>Google의 정책에 따름</td></tr>
</table>
<blockquote>※ 이전받는 자의 연락처 및 처리 정책은 Google 개인정보처리방침(policies.google.com/privacy)에서 확인할 수 있습니다.</blockquote>

<h2>8. 쿠키 등 개인정보 자동 수집 장치의 설치·운영 및 거부</h2>
<p>① 사이트는 이용자에게 개별적인 서비스와 편의를 제공하기 위해 이용정보를 저장하고 수시로 불러오는 '쿠키(cookie)'를 사용합니다.</p>
<p>② 쿠키는 웹사이트 운영에 이용되는 서버(http)가 이용자의 브라우저에 보내는 소량의 정보로서, 이용자의 컴퓨터 또는 모바일 기기에 저장되며 사이트 접속 시 이용자의 브라우저에서 서버로 자동 전송됩니다.</p>
<p>③ 이용자는 브라우저 옵션 설정을 통해 쿠키 저장을 거부할 수 있습니다. 다만 쿠키 저장을 거부할 경우 일부 서비스 이용에 제한이 있을 수 있습니다.</p>
<h3>▶ 웹 브라우저에서 쿠키 차단 방법</h3>
<ul>
  <li>크롬(Chrome): 오른쪽 상단 ⋮ 선택 〉 새 시크릿 창 (단축키 Ctrl+Shift+N)</li>
  <li>엣지(Edge): 오른쪽 상단 ··· 선택 〉 새 InPrivate 창 (단축키 Ctrl+Shift+N)</li>
</ul>
<h3>▶ 모바일 브라우저에서 쿠키 차단 방법</h3>
<ul>
  <li>크롬(Chrome): 오른쪽 상단 ⋮ 선택 〉 새 시크릿 탭</li>
  <li>사파리(Safari): 기기 설정 〉 앱 〉 Safari 〉 고급 〉 모든 쿠키 차단</li>
  <li>삼성 인터넷: 브라우저 아래쪽 '탭' 아이콘 선택 〉 비밀모드 켜기 〉 시작</li>
</ul>

<h2>9. 제3자 행태정보의 수집·이용 및 거부</h2>
<p>사이트는 이용자에게 최적화된 맞춤형 서비스 및 온라인 맞춤형 광고 등을 제공하기 위하여, 제3자가 쿠키·광고식별자 등을 통해 행태정보를 수집하도록 허용하고 있습니다.</p>
<table>
  <tr><th>행태정보를 수집·처리하는 사업자</th><th>수집 항목</th><th>수집 목적</th></tr>
  <tr><td>Google LLC (AdSense)</td><td>웹사이트 방문·검색 이력, 브라우저 정보</td><td>관심 기반 맞춤형 광고 게재</td></tr>
  <tr><td>Google LLC (Analytics)</td><td>웹사이트 방문·이용 이력</td><td>서비스 이용 통계 분석</td></tr>
</table>
<p>사이트는 맞춤형 광고 등에 필요한 최소한의 행태정보만을 수집하며, 사상·신념·병력 등 개인의 권리·이익이나 사생활을 침해할 우려가 있는 민감한 행태정보는 수집하지 않습니다.</p>
<h3>▶ 맞춤형 광고 및 행태정보 수집 거부 방법</h3>
<ul>
  <li><strong>Google 광고 설정</strong>: Google 계정의 광고 설정(myadcenter.google.com)에서 맞춤형 광고를 해제할 수 있습니다.</li>
  <li><strong>Google Analytics 차단</strong>: Google Analytics 차단 브라우저 부가기능(tools.google.com/dlpage/gaoptout)을 설치하여 거부할 수 있습니다.</li>
  <li><strong>웹 브라우저 제3자 쿠키 차단</strong> — 크롬: 설정 〉 「개인정보 보호 및 보안」 〉 「서드파티 쿠키 차단」 / 엣지: 설정 〉 「개인정보, 검색 및 서비스」 〉 추적 방지 또는 「타사 쿠키 차단」</li>
  <li><strong>스마트폰 광고식별자 차단</strong> — 안드로이드: 설정 〉 보안 및 개인정보 보호 〉 개인정보 보호 〉 광고 〉 광고 ID 재설정·삭제 / 아이폰: 설정 〉 개인정보 보호 및 보안 〉 추적 〉 앱 추적 허용 해제</li>
</ul>
<blockquote>※ 행태정보와 관련하여 궁금한 사항, 거부권 행사, 피해 신고 등은 '12. 개인정보 보호책임자'의 연락처로 문의할 수 있습니다.</blockquote>

<h2>10. 개인정보의 안전성 확보조치</h2>
<p>사이트는 개인정보의 안전성 확보를 위해 다음과 같은 조치를 취하고 있습니다.</p>
<ul>
  <li><strong>관리적 조치</strong>: 내부관리계획 수립·시행, 개인정보 취급 최소화</li>
  <li><strong>기술적 조치</strong>: 개인정보처리시스템 접근권한 관리, 접속기록 보관, 보안 프로그램 설치 및 갱신</li>
  <li><strong>물리적 조치</strong>: 개인정보가 보관된 자료의 접근 통제</li>
</ul>

<h2>11. 정보주체와 법정대리인의 권리·의무 및 행사 방법</h2>
<p>① 정보주체는 사이트에 대해 언제든지 개인정보 열람·정정·삭제·처리정지를 요구할 수 있습니다.</p>
<p>② 권리 행사는 사이트에 안내된 문의 이메일을 통해 할 수 있으며, 사이트는 지체 없이 조치합니다.</p>
<p>③ 정보주체가 개인정보의 오류 등에 대한 정정·삭제를 요구한 경우, 사이트는 정정·삭제를 완료할 때까지 해당 개인정보를 이용하거나 제공하지 않습니다.</p>
<p>④ 권리 행사는 법정대리인이나 위임을 받은 자를 통하여 할 수 있으며, 이 경우 위임장을 제출해야 합니다.</p>

<h2>12. 개인정보 보호책임자 및 열람청구 부서</h2>
<p>사이트는 개인정보 처리에 관한 업무를 총괄해서 책임지고, 개인정보 처리와 관련한 정보주체의 문의·불만 처리·피해 구제 등을 위하여 아래와 같이 개인정보 보호책임자를 지정하고 있습니다.</p>
<ul>
  <li>개인정보 보호책임자: 【성명】</li>
  <li>연락처(이메일): 【문의 이메일 주소】</li>
</ul>
<p>정보주체는 사이트의 서비스를 이용하면서 발생한 모든 개인정보 보호 관련 문의·불만·피해 구제 등에 관한 사항을 위 연락처로 문의할 수 있으며, 사이트는 지체 없이 답변·처리합니다.</p>

<h2>13. 권익침해 구제 방법</h2>
<p>정보주체는 개인정보 침해로 인한 구제를 받기 위하여 아래 기관에 분쟁 해결이나 상담 등을 신청할 수 있습니다.</p>
<ul>
  <li>개인정보분쟁조정위원회: (국번 없이) 1833-6972 / www.kopico.go.kr</li>
  <li>개인정보침해신고센터: (국번 없이) 118 / privacy.kisa.or.kr</li>
  <li>대검찰청 사이버수사과: (국번 없이) 1301 / www.spo.go.kr</li>
  <li>경찰청 사이버수사국: (국번 없이) 182 / ecrm.police.go.kr</li>
</ul>

<h2>14. 개인정보 처리방침의 변경</h2>
<p>이 개인정보처리방침은 시행일로부터 적용되며, 법령 및 방침에 따른 변경 내용의 추가·삭제 및 정정이 있는 경우에는 변경사항의 시행 7일 전부터 사이트 공지를 통하여 고지합니다.</p>
<table>
  <tr><th>버전</th><th>시행일</th><th>주요 변경 내용</th></tr>
  <tr><td>v1.0</td><td>【2026. 0. 0.】</td><td>최초 제정</td></tr>
</table>
""")

# write pages
for fn, (title, body) in PAGES.items():
    with open(os.path.join(BASE, fn), "w", encoding="utf-8") as f:
        f.write(page(title, body))
    print("wrote", fn)

# ---------------------------------------------------------------- patch footers
REMOVE = [
    '        <li><a href="#" data-ko="편집 원칙" data-en="Editorial policy">편집 원칙</a></li>\n',
    '        <li><a href="#" data-ko="광고·제휴 문의" data-en="Advertise / Partner">광고·제휴 문의</a></li>\n',
    '        <li><a href="#" data-ko="보도자료 보내기" data-en="Submit a tip">보도자료 보내기</a></li>\n',
    '        <li><a href="#" data-ko="청소년보호정책" data-en="Youth Protection">청소년보호정책</a></li>\n',
    '        <li><a href="#" data-ko="쿠키 설정" data-en="Cookie settings">쿠키 설정</a></li>\n',
]
SUBS = [
    ('<li><a href="#" data-ko="사이트 소개"', '<li><a href="about.html" data-ko="사이트 소개"'),
    ('<li><a href="#" data-ko="문의하기" data-en="Contact">', '<li><a href="contact.html" data-ko="문의하기" data-en="Contact">'),
    ('<li><a href="#" data-ko="이용약관" data-en="Terms of Service">', '<li><a href="terms.html" data-ko="이용약관" data-en="Terms of Service">'),
    ('<li><a href="#" style="font-weight:700;color:var(--text)" data-ko="개인정보처리방침"', '<li><a href="privacy.html" style="font-weight:700;color:var(--text)" data-ko="개인정보처리방침"'),
    ('<li><a href="#" data-ko="제휴 표시 안내"', '<li><a href="affiliate.html" data-ko="제휴 표시 안내"'),
    ('<a href="#" data-ko="이용약관" data-en="Terms">', '<a href="terms.html" data-ko="이용약관" data-en="Terms">'),
    ('<a href="#" data-ko="개인정보처리방침" data-en="Privacy">', '<a href="privacy.html" data-ko="개인정보처리방침" data-en="Privacy">'),
    ('<a href="#" data-ko="문의하기" data-en="Contact">문의하기</a>', '<a href="contact.html" data-ko="문의하기" data-en="Contact">문의하기</a>'),
]
for fn in ["index.html", "article.html", "category.html", "review.html"]:
    p = os.path.join(BASE, fn)
    with open(p, "r", encoding="utf-8") as f:
        html = f.read()
    for r in REMOVE:
        assert html.count(r) == 1, f"{fn}: REMOVE not unique -> {r!r} ({html.count(r)})"
        html = html.replace(r, "")
    for old, new in SUBS:
        assert html.count(old) == 1, f"{fn}: SUB not unique -> {old!r} ({html.count(old)})"
        html = html.replace(old, new)
    with open(p, "w", encoding="utf-8") as f:
        f.write(html)
    print("patched", fn)

print("DONE")
