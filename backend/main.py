"""PathForge FastAPI application entry point."""

from __future__ import annotations

import asyncio
import html
import ipaddress
import json
import logging
import re
import socket
import time
import uuid
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator
from urllib.parse import urljoin, urlparse

import httpx
from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse

logger = logging.getLogger("pathforge.security")

import database as db
from agent import (
    AgentExecutionError,
    LLMNotConfiguredError,
    PathForgeAgent,
    load_catalog,
)
from config import get_settings
from models import (
    CompleteDayRequest,
    CompleteDayResponse,
    DemoDataResponse,
    DemoProfilesResponse,
    GeneratePlanResponse,
    HealthResponse,
    InterviewResponse,
    InterviewTurnRequest,
    InterviewTurnResponse,
    PlanDetailResponse,
    PolishTextRequest,
    PolishTextResponse,
    RealtimeFinishRequest,
    RealtimeSessionRequest,
)
from pdf_utils import PDFValidationError, extract_text_from_pdf


DEMO_CV_TEXT = """EMRE KAYA
Bilgisayar Mühendisliği 2. Sınıf Öğrencisi — Yaşar Üniversitesi (GPA: 3.35/4.00)
İzmir, Türkiye | github.com/emrekaya-dev

EĞİTİM
Yaşar Üniversitesi — Bilgisayar Mühendisliği (2024 – 2028)
İlgili Dersler: Veri Yapıları, Nesne Yönelimli Programlama, Veritabanı Yönetim Sistemleri (Giriş), Bilgisayar Ağları

TEKNİK YETKİNLİKLER
- Programlama Dilleri: Python (Orta), Java (Temel), SQL (Temel), HTML/CSS (Orta), JavaScript (Temel)
- Araçlar & Teknolojiler: Git, GitHub, VS Code, SQLite, Flask (Basit CRUD projesi)
- Dil: İngilizce (B2 – Teknik dokümantasyon okuyabilme)

PROJELER
1. Üniversite Ders Notu Paylaşım Uygulaması (Python, Flask, SQLite)
   - Öğrencilerin ders notu yükleyip araması için temel CRUD endpoint'leri geliştirildi.
   - Basit HTML şablonları ile liste ve detay ekranları oluşturuldu.
2. Kişisel Harcama Takip CLI Aracı (Python)
   - CSV dosyası üzerinden aylık gider özetleyen komut satırı aracı yazıldı.

HEDEFLER
Backend geliştirme alanında kendimi geliştirip yaz stajı ve Junior Backend Developer pozisyonlarına hazırlanmak istiyorum."""

DEMO_JD_TEXT = """Junior Backend Developer (Python)
Aranan Nitelikler:
- Python ile modern REST API geliştirme (tercihen FastAPI veya Django REST Framework)
- İlişkisel veritabanları (PostgreSQL), SQL sorgu optimizasyonu ve indeksleme temelleri
- JWT / OAuth2 tabanlı kimlik doğrulama ve temel API güvenliği (OWASP)
- Docker & Docker Compose ile konteynerleştirme ve temel Linux sunucu bilgisi
- Pytest ile otomatik unit / integration test yazma kültürü
- Redis ile temel caching kavramları ve GitHub Actions CI/CD süreçlerine aşinalık
- Temiz kod, Git iş akışları (PR/code review) ve dokümantasyon (OpenAPI/Swagger)"""


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    db.init_db()
    yield


settings = get_settings()

app = FastAPI(
    title="PathForge API",
    description="Otonom Kariyer Yol Haritası & Adaptif Mülakat Agent'ı",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept", "Authorization"],
)

# Sliding-window per-IP rate limiter to protect costly AI endpoints from abuse/DoS
_RATE_BUCKETS: dict[str, deque[float]] = defaultdict(deque)
_AI_HEAVY_PREFIXES = (
    "/api/plans/generate",
    "/api/plans/analyze-stream",
    "/api/ai/polish",
    "/api/interview/realtime-session",
    "/api/interview/tts",
    "/api/jobs/from-url",
)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next: Any) -> Any:
    path = request.url.path
    if request.method == "OPTIONS" or path == "/api/health":
        return await call_next(request)

    client_ip = (
        request.headers.get("x-real-ip")
        or (request.client.host if request.client else "unknown")
    )
    # Bypass rate limiting for local pytest TestClient
    if client_ip == "testclient":
        return await call_next(request)

    is_heavy = any(path.startswith(p) for p in _AI_HEAVY_PREFIXES) or path.endswith(
        ("/roadmap/generate", "/turn", "/complete", "/finish")
    )
    limit = 30 if is_heavy else 150
    window_sec = 60.0
    bucket_key = f"{client_ip}:{'heavy' if is_heavy else 'std'}"

    now = time.monotonic()
    q = _RATE_BUCKETS[bucket_key]
    while q and now - q[0] > window_sec:
        q.popleft()
    if len(q) >= limit:
        return JSONResponse(
            status_code=429,
            content={
                "detail": "Çok fazla istek gönderildi. Lütfen kısa bir süre bekleyip tekrar deneyin."
            },
        )
    q.append(now)

    # Periodic memory bound for rate-limit dictionary
    if len(_RATE_BUCKETS) > 5000:
        stale = [k for k, v in _RATE_BUCKETS.items() if not v or now - v[-1] > window_sec]
        for k in stale:
            _RATE_BUCKETS.pop(k, None)

    return await call_next(request)


def _get_agent() -> PathForgeAgent:
    return PathForgeAgent(get_settings())


def _handle_agent_exception(exc: Exception) -> HTTPException:
    if isinstance(exc, LLMNotConfiguredError):
        return HTTPException(status_code=503, detail=str(exc))
    if isinstance(exc, AgentExecutionError):
        logger.warning("Agent execution error: %s", exc)
        return HTTPException(
            status_code=502,
            detail="Yapay zeka servisi şu an yanıt veremedi. Lütfen birazdan tekrar deneyin.",
        )
    logger.exception("Unhandled internal error in agent endpoint")
    return HTTPException(
        status_code=500,
        detail="Sunucuda beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.",
    )


async def _resolve_cv_text(
    cv_text: str | None, cv_file: UploadFile | None
) -> str:
    pdf_extracted = ""
    if cv_file is not None and cv_file.filename:
        max_bytes = get_settings().max_pdf_size_bytes
        # Bounded read prevents memory exhaustion on oversized uploads
        raw_bytes = await cv_file.read(max_bytes + 1)
        try:
            pdf_extracted = extract_text_from_pdf(
                raw_bytes,
                filename=cv_file.filename,
                max_size_bytes=max_bytes,
            )
        except PDFValidationError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    typed_cleaned = (cv_text or "").strip()

    if pdf_extracted and typed_cleaned:
        combined = f"{pdf_extracted}\n\n--- EK CV BİLGİLERİ ---\n{typed_cleaned}"
        return combined[:15000]
    if pdf_extracted:
        return pdf_extracted[:15000]
    if len(typed_cleaned) >= 30:
        return typed_cleaned[:15000]

    raise HTTPException(
        status_code=400,
        detail="Lütfen en az 30 karakterlik CV metni girin veya geçerli bir PDF CV yükleyin.",
    )


def _validate_plan_inputs(
    target_role: str, plan_mode: str, time_commitment: str
) -> tuple[str, str, str]:
    role = target_role.strip()[:160]
    if len(role) < 2:
        raise HTTPException(
            status_code=400,
            detail="Lütfen hedeflediğiniz mesleği veya pozisyonu belirtin.",
        )
    mode = plan_mode.strip().lower()
    if mode not in ("short", "long"):
        mode = "short"
    commitment = time_commitment.strip().lower()
    if commitment not in ("1h", "2h", "weekend"):
        commitment = "2h"
    return role, mode, commitment


def _validate_public_http_url(raw_url: str) -> str:
    """Strict SSRF defense: validate scheme, port, and EVERY resolved DNS IP is globally routable."""
    parsed = urlparse(raw_url)
    if parsed.scheme not in ("http", "https"):
        raise HTTPException(
            status_code=400,
            detail="Yalnızca http:// veya https:// adresleri desteklenir.",
        )
    if parsed.port not in (None, 80, 443):
        raise HTTPException(
            status_code=400,
            detail="Standart dışı portlara erişime izin verilmiyor.",
        )
    host = (parsed.hostname or "").strip().lower()
    if (
        not host
        or host in ("localhost", "127.0.0.1", "0.0.0.0", "::1")
        or host.endswith((".local", ".internal", ".localhost"))
    ):
        raise HTTPException(
            status_code=400,
            detail="Geçersiz veya yerel adres kullanılamaz.",
        )

    # Check literal IP first
    try:
        ip_obj = ipaddress.ip_address(host)
        if not ip_obj.is_global:
            raise HTTPException(
                status_code=400,
                detail="Özel ağ veya dahili IP adresleri desteklenmiyor.",
            )
    except ValueError:
        # Resolve DNS and verify EVERY returned IP is strictly global (blocks nip.io / metadata / Docker IPs)
        try:
            addr_info = socket.getaddrinfo(host, parsed.port or 443, type=socket.SOCK_STREAM)
        except socket.gaierror as exc:
            raise HTTPException(
                status_code=400,
                detail="Girilen alan adı çözümlenemedi.",
            ) from exc
        if not addr_info:
            raise HTTPException(
                status_code=400,
                detail="Girilen alan adı çözümlenemedi.",
            )
        for family, _, _, _, sockaddr in addr_info:
            resolved_ip = sockaddr[0]
            try:
                ip_obj = ipaddress.ip_address(resolved_ip)
            except ValueError:
                raise HTTPException(status_code=400, detail="Geçersiz hedef adresi.")
            if not ip_obj.is_global:
                raise HTTPException(
                    status_code=400,
                    detail="Özel ağ veya dahili sunucu adreslerine erişim engellendi.",
                )

    return raw_url


# =============================================================================
# ENDPOINT 1: GET /api/health
# =============================================================================


@app.get("/api/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    cfg = get_settings()
    catalog = load_catalog()
    return HealthResponse(
        status="ok",
        service="PathForge Backend",
        llm_provider=cfg.llm_provider,
        llm_model=cfg.llm_model,
        llm_configured=cfg.is_llm_configured,
        catalog_skills_count=len(catalog.get("skills", [])),
        catalog_certificates_count=len(catalog.get("certificates", [])),
    )


# =============================================================================
# ENDPOINT 2: GET /api/demo-data
# =============================================================================


DEMO_PROFILES: list[dict[str, Any]] = [
    {
        "id": "backend-student",
        "label": "Junior Backend Developer (Python)",
        "target_role": "Junior Backend Developer (Python)",
        "cv_text": DEMO_CV_TEXT,
        "jd_text": DEMO_JD_TEXT,
        "plan_mode": "short",
        "time_commitment": "2h",
    },
    {
        "id": "frontend-newgrad",
        "label": "Frontend Developer (React & Next.js)",
        "target_role": "Frontend Developer (React & Next.js)",
        "cv_text": """ZEYNEP ARSLAN
Yazılım Mühendisliği Yeni Mezun — Ege Üniversitesi (2026)
İzmir, Türkiye

EĞİTİM
Ege Üniversitesi — Yazılım Mühendisliği (2022 – 2026)
Bitirme Projesi: Kampüs Etkinlik Takvim Web Arayüzü

TEKNİK YETKİNLİKLER
- Diller & İşaretleme: HTML5 (İleri), CSS3 (İleri), JavaScript ES6+ (Orta), Temel TypeScript
- Framework & Araçlar: React (Temel Hook'lar), Bootstrap, Figma, Git, GitHub
- Dil: İngilizce (B2)

PROJELER
1. Kişisel Portfolyo ve Blog Sitesi (HTML, CSS, Vanilla JS)
   - Mobil uyumlu landing page ve karanlık/aydınlık tema geçişi geliştirildi.
2. Hava Durumu & Şehir Rehberi Uygulaması (React)
   - Açık hava durumu API'sinden veri çekilip kartlar halinde listelendi.

HEDEFLER
Modern React, TypeScript ve Next.js ekosistemiyle üretim seviyesinde Frontend Developer olarak çalışmak istiyorum.""",
        "jd_text": """Frontend Developer (React & Next.js)
Aranan Nitelikler:
- React (Hooks, Context, state yönetimi) ve Next.js App Router ile SSR/CSR deneyimi
- Güçlü TypeScript bilgisi ve tip güvenli API entegrasyonu
- Tailwind CSS ile tasarım sistemlerine uygun responsive arayüz geliştirme
- Web erişilebilirliği (a11y), performans optimizasyonu ve temel Playwright/Jest testleri
- REST API tüketimi, hata yönetimi ve GitHub PR/Code Review iş akışları""",
        "plan_mode": "short",
        "time_commitment": "2h",
    },
    {
        "id": "data-analyst",
        "label": "Junior Data Analyst & BI Uzmanı",
        "target_role": "Junior Data Analyst & BI Uzmanı",
        "cv_text": """CAN DEMİR
Endüstri Mühendisliği 4. Sınıf Öğrencisi — Dokuz Eylül Üniversitesi
İzmir, Türkiye

EĞİTİM
Dokuz Eylül Üniversitesi — Endüstri Mühendisliği (2022 – 2026, GPA: 3.42)
İlgili Dersler: Olasılık ve İstatistik, Yöneylem Araştırması, Veri Tabanı Sistemlerine Giriş

TEKNİK YETKİNLİKLER
- Veri & Ofis Araçları: Microsoft Excel (İleri — Pivot, VLOOKUP, Makro), Google Sheets
- Programlama & Sorgulama: Python (Temel — döngüler, dosya okuma), SQL (Temel SELECT/JOIN)
- Görselleştirme: Temel Power BI raporları

DENEYİM & PROJELER
1. Üretim Planlama Yaz Stajı — Ege Otomotiv Yan Sanayi (2025)
   - Haftalık üretim fire oranlarını Excel tablolarıyla raporladı.
2. E-Ticaret Satış Analizi Ödevi (Excel & Temel Python)
   - 5.000 satırlık örnek sipariş verisinden kategori bazlı aylık özetler çıkardı.

HEDEFLER
Veri analitiği, ileri SQL ve Python (Pandas) kullanarak Junior Data Analyst rolüne geçiş yapmak istiyorum.""",
        "jd_text": """Junior Data Analyst & Business Intelligence
Aranan Nitelikler:
- İleri düzey SQL (Window functions, CTE, sorgu optimizasyonu, PostgreSQL)
- Python ile veri temizleme ve keşifçi veri analizi (Pandas, NumPy, Matplotlib/Seaborn)
- Power BI veya Tableau ile etkileşimli KPI dashboard tasarımı
- Temel istatistik, A/B testi yorumlama ve iş birimlerine veri hikayeleştirme
- Git ile analiz scriptlerini sürümleme ve dokümantasyon""",
        "plan_mode": "long",
        "time_commitment": "1h",
    },
    {
        "id": "ai-engineer-intern",
        "label": "AI / LLM Application Engineer Intern",
        "target_role": "AI / LLM Application Engineer Intern",
        "cv_text": """SELİN YILMAZ
Bilgisayar Bilimleri 3. Sınıf Öğrencisi — İzmir Yüksek Teknoloji Enstitüsü (İYTE)
İzmir, Türkiye

EĞİTİM
İYTE — Bilgisayar Mühendisliği (2023 – 2027, GPA: 3.60)
İlgili Dersler: Algoritmalar, Yapay Zekaya Giriş, Lineer Cebir, Makine Öğrenmesi Temelleri

TEKNİK YETKİNLİKLER
- Programlama: Python (İleri), C++ (Orta), SQL (Temel)
- Veri & ML: NumPy, Pandas, Scikit-Learn (sınıflandırma/regresyon), Jupyter Notebook
- Web & Araçlar: Git, Linux (Temel), REST API kullanımı (requests)

PROJELER
1. Film Yorumları Duygu Analizi (Python, Scikit-Learn, TF-IDF)
   - Lojistik Regresyon ve Naive Bayes modelleriyle %84 doğruluk elde edildi.
2. Ders Asistanı Basit Chatbot Denemesi (Python)
   - Tek prompt üzerinden ders notlarını özetleyen basit bir CLI script yazıldı.

HEDEFLER
LLM API'leri, RAG mimarisi, tool-calling tabanlı AI agent sistemleri ve FastAPI servisleri geliştiren bir AI Engineer stajı hedefliyorum.""",
        "jd_text": """AI / LLM Application Engineer Intern
Aranan Nitelikler:
- Python ile FastAPI servisleri geliştirme ve asenkron API tasarımı
- LLM API entegrasyonu (Claude / OpenAI), yapılandırılmış çıktı ve tool-calling agent mimarileri
- RAG (Retrieval-Augmented Generation), embedding ve vektör veritabanı temelleri
- Prompt mühendisliği, değerlendirme (evals) ve halüsinasyon azaltma teknikleri
- Docker ile uygulama paketleme ve GitHub iş akışları""",
        "plan_mode": "short",
        "time_commitment": "weekend",
    },
]


@app.get("/api/demo-data", response_model=DemoDataResponse)
def get_demo_data() -> DemoDataResponse:
    return DemoDataResponse(**DEMO_PROFILES[0])


@app.get("/api/demo-profiles", response_model=DemoProfilesResponse)
def get_demo_profiles() -> DemoProfilesResponse:
    return DemoProfilesResponse(
        profiles=[DemoDataResponse(**p) for p in DEMO_PROFILES]
    )


def _strip_html_to_text(raw_html: str) -> str:
    text = re.sub(r"<(br|p|div|li|h[1-6])[^>]*>", "\n", raw_html, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    lines = [re.sub(r"\s+", " ", line).strip() for line in text.splitlines()]
    cleaned = "\n".join(line for line in lines if line)
    return cleaned[:2600]


LIVE_JOB_SOURCES = [
    {
        "name": "Remotive",
        "url": "https://remotive.com",
        "scope": "Global & EMEA Remote teknoloji ilanları",
    },
    {
        "name": "Arbeitnow",
        "url": "https://www.arbeitnow.com",
        "scope": "Avrupa & Remote yazılım/veri ilanları",
    },
    {
        "name": "Jobicy",
        "url": "https://jobicy.com",
        "scope": "EMEA / Türkiye erişimli uzaktan teknoloji ilanları",
    },
    {
        "name": "RemoteOK",
        "url": "https://remoteok.com",
        "scope": "Uluslararası yazılım ve AI ilanları",
    },
    {
        "name": "Himalayas",
        "url": "https://himalayas.app",
        "scope": "Global & EMEA teknoloji ve startup ilanları",
    },
]

TR_EMEA_KEYWORDS = (
    "turkey",
    "türkiye",
    "turkiye",
    "istanbul",
    "ankara",
    "izmir",
    "emea",
    "europe",
    "worldwide",
    "anywhere",
    "global",
)


@app.get("/api/jobs/search")
async def search_live_jobs(
    q: str = Query(..., min_length=2, max_length=80),
    region: str = Query(default="all"),  # all | tr_emea | remote
) -> dict[str, Any]:
    """Search live public tech job postings across 5 open job APIs, prioritizing Turkey/EMEA."""
    query = q.strip()
    raw_tokens = [
        t for t in re.split(r"[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ+#.]+", query.lower()) if len(t) >= 2
    ]
    stop_words = {"junior", "senior", "mid", "intern", "stajyer", "ve", "ile", "and", "the", "for"}
    meaningful_tokens = [t for t in raw_tokens if t not in stop_words] or raw_tokens
    primary_tag = meaningful_tokens[0] if meaningful_tokens else query.lower()
    headers = {"User-Agent": "Mozilla/5.0 (compatible; PathForge/1.0)"}

    def _match_score(text: str) -> int:
        low = text.lower()
        return sum(1 for tok in meaningful_tokens if tok in low)

    async def fetch_remotive(client: httpx.AsyncClient) -> list[dict[str, Any]]:
        try:
            r = await client.get(
                "https://remotive.com/api/remote-jobs",
                params={"search": primary_tag, "limit": 8},
                headers=headers,
            )
            if r.status_code != 200:
                return []
            out = []
            for item in (r.json().get("jobs") or [])[:8]:
                title = str(item.get("title") or "").strip()
                tags = " ".join(item.get("tags") or [])
                if not title or _match_score(f"{title} {tags}") == 0:
                    continue
                out.append(
                    {
                        "id": f"remotive-{item.get('id') or title}",
                        "title": title,
                        "company": str(item.get("company_name") or "").strip(),
                        "location": str(
                            item.get("candidate_required_location") or "Remote"
                        ).strip(),
                        "source": "Remotive",
                        "is_remote": True,
                        "url": str(item.get("url") or ""),
                        "description": _strip_html_to_text(
                            str(item.get("description") or "")
                        ),
                    }
                )
            return out[:4]
        except Exception:
            return []

    async def fetch_arbeitnow(client: httpx.AsyncClient) -> list[dict[str, Any]]:
        try:
            r = await client.get(
                "https://www.arbeitnow.com/api/job-board-api",
                headers=headers,
            )
            if r.status_code != 200:
                return []
            out = []
            for item in r.json().get("data") or []:
                title = str(item.get("title") or "").strip()
                tags = " ".join(item.get("tags") or [])
                if not title or _match_score(f"{title} {tags}") == 0:
                    continue
                out.append(
                    {
                        "id": f"arbeitnow-{item.get('slug') or title}",
                        "title": title,
                        "company": str(item.get("company_name") or "").strip(),
                        "location": str(item.get("location") or "Europe").strip(),
                        "source": "Arbeitnow",
                        "is_remote": bool(item.get("remote")),
                        "url": str(item.get("url") or ""),
                        "description": _strip_html_to_text(
                            str(item.get("description") or "")
                        ),
                    }
                )
                if len(out) >= 4:
                    break
            return out
        except Exception:
            return []

    async def fetch_jobicy(client: httpx.AsyncClient) -> list[dict[str, Any]]:
        try:
            r = await client.get(
                "https://jobicy.com/api/v2/remote-jobs",
                params={"count": 10, "tag": primary_tag},
                headers=headers,
            )
            if r.status_code != 200:
                return []
            out = []
            for item in (r.json().get("jobs") or [])[:10]:
                title = html.unescape(str(item.get("jobTitle") or "")).strip()
                if not title or _match_score(title) == 0:
                    continue
                out.append(
                    {
                        "id": f"jobicy-{item.get('id') or title}",
                        "title": title,
                        "company": html.unescape(
                            str(item.get("companyName") or "")
                        ).strip(),
                        "location": str(item.get("jobGeo") or "Remote").strip(),
                        "source": "Jobicy",
                        "is_remote": True,
                        "url": str(item.get("url") or ""),
                        "description": _strip_html_to_text(
                            str(item.get("jobDescription") or item.get("jobExcerpt") or "")
                        ),
                    }
                )
                if len(out) >= 4:
                    break
            return out
        except Exception:
            return []

    async def fetch_remoteok(client: httpx.AsyncClient) -> list[dict[str, Any]]:
        try:
            r = await client.get("https://remoteok.com/api", headers=headers)
            if r.status_code != 200:
                return []
            out = []
            for item in r.json()[1:]:
                if not isinstance(item, dict):
                    continue
                title = str(item.get("position") or "").strip()
                tags = " ".join(item.get("tags") or [])
                if not title or _match_score(f"{title} {tags}") == 0:
                    continue
                out.append(
                    {
                        "id": f"remoteok-{item.get('id') or title}",
                        "title": title,
                        "company": str(item.get("company") or "").strip(),
                        "location": str(item.get("location") or "Worldwide / Remote").strip(),
                        "source": "RemoteOK",
                        "is_remote": True,
                        "url": str(item.get("url") or ""),
                        "description": _strip_html_to_text(str(item.get("description") or "")),
                    }
                )
                if len(out) >= 4:
                    break
            return out
        except Exception:
            return []

    async def fetch_himalayas(client: httpx.AsyncClient) -> list[dict[str, Any]]:
        try:
            r = await client.get(
                "https://himalayas.app/jobs/api",
                params={"limit": 40},
                headers=headers,
            )
            if r.status_code != 200:
                return []
            out = []
            for item in r.json().get("jobs") or []:
                title = str(item.get("title") or "").strip()
                cats = " ".join(item.get("categories") or [])
                if not title or _match_score(f"{title} {cats}") == 0:
                    continue
                locs = item.get("locationRestrictions") or []
                loc_str = ", ".join(locs[:3]) if locs else "Worldwide / Remote"
                out.append(
                    {
                        "id": f"himalayas-{item.get('guid') or title}",
                        "title": title,
                        "company": str(item.get("companyName") or "").strip(),
                        "location": loc_str,
                        "source": "Himalayas",
                        "is_remote": True,
                        "url": str(item.get("applicationLink") or ""),
                        "description": _strip_html_to_text(
                            str(item.get("description") or item.get("excerpt") or "")
                        ),
                    }
                )
                if len(out) >= 4:
                    break
            return out
        except Exception:
            return []

    async with httpx.AsyncClient(timeout=7.0, follow_redirects=True) as client:
        batches = await asyncio.gather(
            fetch_remotive(client),
            fetch_arbeitnow(client),
            fetch_jobicy(client),
            fetch_remoteok(client),
            fetch_himalayas(client),
        )

    # Interleave across all 5 sources so every responding source is represented fairly
    combined: list[dict[str, Any]] = []
    seen_keys: set[str] = set()
    max_len = max((len(b) for b in batches), default=0)
    for idx in range(max_len):
        for batch in batches:
            if idx < len(batch):
                job = batch[idx]
                key = f"{job['title'].lower()}|{job['company'].lower()}"
                if key not in seen_keys:
                    seen_keys.add(key)
                    loc_low = job["location"].lower()
                    job["is_tr_emea"] = any(k in loc_low for k in TR_EMEA_KEYWORDS)
                    combined.append(job)

    if region == "tr_emea":
        combined = [j for j in combined if j.get("is_tr_emea")]
    elif region == "remote":
        combined = [j for j in combined if j.get("is_remote")]

    # Prioritize Turkey / EMEA / Worldwide jobs while preserving source variety
    combined.sort(key=lambda j: (not j.get("is_tr_emea", False),))

    return {
        "query": query,
        "region": region,
        "sources": LIVE_JOB_SOURCES,
        "jobs": combined[:12],
    }


@app.post("/api/jobs/from-url")
async def fetch_job_from_url(payload: dict[str, Any]) -> dict[str, Any]:
    """Fetch a public job posting URL with strict DNS/redirect SSRF defense and 1 MB stream cap."""
    raw_url = str(payload.get("url") or "").strip()[:2048]
    if not raw_url:
        raise HTTPException(status_code=400, detail="Lütfen geçerli bir ilan linki girin.")
    if not raw_url.startswith(("http://", "https://")):
        raw_url = "https://" + raw_url

    current_url = _validate_public_http_url(raw_url)

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
    }
    raw_bytes = bytearray()
    max_download_bytes = 1024 * 1024  # 1 MB cap prevents memory DoS
    try:
        async with httpx.AsyncClient(timeout=9.0, follow_redirects=False) as client:
            res: httpx.Response | None = None
            for _ in range(4):  # Validate EVERY redirect hop against SSRF
                async with client.stream("GET", current_url, headers=headers) as stream_res:
                    if stream_res.is_redirect and stream_res.headers.get("location"):
                        next_url = urljoin(current_url, stream_res.headers["location"])
                        current_url = _validate_public_http_url(next_url)
                        continue
                    res = stream_res
                    if stream_res.status_code >= 400:
                        raise HTTPException(
                            status_code=422,
                            detail="Bu ilan sayfası doğrudan erişime izin vermiyor (oturum veya koruma gerektirebilir). İlan metnini kopyalayıp kutuya yapıştırabilirsin.",
                        )
                    async for chunk in stream_res.aiter_bytes():
                        raw_bytes.extend(chunk)
                        if len(raw_bytes) >= max_download_bytes:
                            break
                    break
            if res is None:
                raise HTTPException(
                    status_code=422,
                    detail="İlan bağlantısı çok fazla yönlendirme içeriyor.",
                )
    except HTTPException:
        raise
    except Exception:
        logger.warning("Failed fetching public job URL: %s", current_url)
        raise HTTPException(
            status_code=502,
            detail="İlan bağlantısına erişilemedi. İlan metnini kopyalayıp yapıştırabilirsin.",
        )

    raw_html = raw_bytes.decode("utf-8", errors="replace")[:250000]
    title_match = re.search(r"<title[^>]*>(.*?)</title>", raw_html, re.IGNORECASE | re.DOTALL)
    page_title = html.unescape(re.sub(r"\s+", " ", title_match.group(1))).strip() if title_match else ""

    # Strip script/style/nav/footer blocks before extracting readable text
    cleaned_html = re.sub(r"<(script|style|noscript|svg)[^>]*>.*?</\1>", " ", raw_html, flags=re.I | re.S)
    extracted = _strip_html_to_text(cleaned_html)
    if len(extracted) < 60:
        raise HTTPException(
            status_code=422,
            detail="Sayfadan yeterli ilan metni okunamadı (JavaScript korumalı olabilir). İlan metnini kopyalayıp yapıştırabilirsin.",
        )

    final_jd = extracted[:2500]
    cfg = get_settings()
    if cfg.is_llm_configured:
        agent = _get_agent()
        try:
            polished = await asyncio.to_thread(
                agent.tool_polish_text,
                field="jd",
                text=f"Sayfa Başlığı: {page_title}\n\n{extracted[:3500]}",
            )
            final_jd = polished["polished_text"]
        except Exception:
            pass

    return {
        "url": raw_url,
        "title": page_title[:120],
        "jd_text": final_jd,
    }


# =============================================================================
# ENDPOINT 3: POST /api/plans/generate (+ SSE /api/plans/generate-stream)
# =============================================================================


@app.post("/api/plans/generate", response_model=GeneratePlanResponse)
async def generate_plan(
    target_role: str = Form(...),
    cv_text: str | None = Form(default=None),
    jd_text: str | None = Form(default=""),
    github_url: str | None = Form(default=""),
    linkedin_url: str | None = Form(default=""),
    plan_mode: str = Form(default="short"),
    time_commitment: str = Form(default="2h"),
    cv_file: UploadFile | None = File(default=None),
) -> GeneratePlanResponse:
    resolved_cv = await _resolve_cv_text(cv_text, cv_file)
    role, mode, commitment = _validate_plan_inputs(
        target_role, plan_mode, time_commitment
    )
    cleaned_jd = (jd_text or "").strip()[:8000]
    cleaned_github = (github_url or "").strip()[:300]
    cleaned_linkedin = (linkedin_url or "").strip()[:300]

    agent = _get_agent()
    try:
        result = await asyncio.to_thread(
            agent.generate_full_plan,
            cv_text=resolved_cv,
            target_role=role,
            jd_text=cleaned_jd,
            plan_mode=mode,
            time_commitment=commitment,
            github_url=cleaned_github,
            linkedin_url=cleaned_linkedin,
        )
    except Exception as exc:
        raise _handle_agent_exception(exc) from exc

    plan_id = str(uuid.uuid4())
    db.create_plan(
        plan_id=plan_id,
        target_role=role,
        cv_text=resolved_cv,
        jd_text=cleaned_jd,
        plan_mode=mode,
        time_commitment=commitment,
        initial_match_score=result["initial_match_score"],
        skill_gap=result["skill_gap"],
        certificates=result["certificates"],
        target_cv_summary=result["target_cv_summary"],
        days=result["days"],
        agent_trace=result["agent_trace"],
        github_url=cleaned_github,
        linkedin_url=cleaned_linkedin,
        profile_enrichment=result.get("profile_enrichment"),
        job_readiness=result.get("job_readiness"),
    )

    return GeneratePlanResponse(
        plan_id=plan_id,
        target_role=role,
        initial_match_score=result["initial_match_score"],
        total_days=len(result["days"]),
        agent_trace=result["agent_trace"],
    )


@app.post("/api/plans/generate-stream")
async def generate_plan_stream(
    target_role: str = Form(...),
    cv_text: str | None = Form(default=None),
    jd_text: str | None = Form(default=""),
    github_url: str | None = Form(default=""),
    linkedin_url: str | None = Form(default=""),
    plan_mode: str = Form(default="short"),
    time_commitment: str = Form(default="2h"),
    cv_file: UploadFile | None = File(default=None),
) -> StreamingResponse:
    """Real-time SSE stream emitting live agent tool execution progress."""
    resolved_cv = await _resolve_cv_text(cv_text, cv_file)
    role, mode, commitment = _validate_plan_inputs(
        target_role, plan_mode, time_commitment
    )
    cleaned_jd = (jd_text or "").strip()[:8000]
    cleaned_github = (github_url or "").strip()[:300]
    cleaned_linkedin = (linkedin_url or "").strip()[:300]

    loop = asyncio.get_running_loop()
    queue: asyncio.Queue[dict[str, Any] | None] = asyncio.Queue()

    def push_event(event: dict[str, Any]) -> None:
        loop.call_soon_threadsafe(queue.put_nowait, event)

    async def run_pipeline() -> None:
        agent = _get_agent()
        try:
            result = await asyncio.to_thread(
                agent.generate_full_plan,
                cv_text=resolved_cv,
                target_role=role,
                jd_text=cleaned_jd,
                plan_mode=mode,
                time_commitment=commitment,
                github_url=cleaned_github,
                linkedin_url=cleaned_linkedin,
                on_progress=push_event,
            )
            plan_id = str(uuid.uuid4())
            db.create_plan(
                plan_id=plan_id,
                target_role=role,
                cv_text=resolved_cv,
                jd_text=cleaned_jd,
                plan_mode=mode,
                time_commitment=commitment,
                initial_match_score=result["initial_match_score"],
                skill_gap=result["skill_gap"],
                certificates=result["certificates"],
                target_cv_summary=result["target_cv_summary"],
                days=result["days"],
                agent_trace=result["agent_trace"],
                github_url=cleaned_github,
                linkedin_url=cleaned_linkedin,
                profile_enrichment=result.get("profile_enrichment"),
                job_readiness=result.get("job_readiness"),
            )
            push_event(
                {
                    "type": "complete",
                    "plan_id": plan_id,
                    "target_role": role,
                    "initial_match_score": result["initial_match_score"],
                    "total_days": len(result["days"]),
                }
            )
        except Exception as exc:
            http_exc = _handle_agent_exception(exc)
            push_event(
                {
                    "type": "error",
                    "status_code": http_exc.status_code,
                    "detail": http_exc.detail,
                }
            )
        finally:
            loop.call_soon_threadsafe(queue.put_nowait, None)

    async def event_generator() -> AsyncIterator[str]:
        task = asyncio.create_task(run_pipeline())
        try:
            while True:
                item = await queue.get()
                if item is None:
                    break
                yield f"data: {json.dumps(item, ensure_ascii=False)}\n\n"
        finally:
            if not task.done():
                task.cancel()

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/api/plans/analyze-stream")
async def analyze_plan_stream(
    target_role: str = Form(...),
    cv_text: str | None = Form(default=None),
    jd_text: str | None = Form(default=""),
    github_url: str | None = Form(default=""),
    linkedin_url: str | None = Form(default=""),
    linkedin_text: str | None = Form(default=""),
    plan_mode: str = Form(default="short"),
    time_commitment: str = Form(default="2h"),
    target_days: int | None = Form(default=None),
    cv_file: UploadFile | None = File(default=None),
) -> StreamingResponse:
    """Phase 1 fast SSE stream: analyzes CV, GitHub/LinkedIn, skill gap, job readiness, and resources first."""
    resolved_cv = await _resolve_cv_text(cv_text, cv_file)
    role, mode, commitment = _validate_plan_inputs(
        target_role, plan_mode, time_commitment
    )
    resolved_days = (
        max(2, min(45, int(target_days)))
        if target_days is not None
        else (7 if mode == "short" else 30)
    )
    if target_days is not None:
        mode = "short" if resolved_days <= 7 else "long"
    cleaned_jd = (jd_text or "").strip()[:8000]
    cleaned_github = (github_url or "").strip()[:300]
    cleaned_linkedin = (linkedin_url or "").strip()[:300]
    cleaned_linkedin_text = (linkedin_text or "").strip()[:3000]

    loop = asyncio.get_running_loop()
    queue: asyncio.Queue[dict[str, Any] | None] = asyncio.Queue()

    def push_event(event: dict[str, Any]) -> None:
        loop.call_soon_threadsafe(queue.put_nowait, event)

    async def run_phase1() -> None:
        agent = _get_agent()
        try:
            analysis = await asyncio.to_thread(
                agent.analyze_profile_fast,
                cv_text=resolved_cv,
                target_role=role,
                jd_text=cleaned_jd,
                plan_mode=mode,
                github_url=cleaned_github,
                linkedin_url=cleaned_linkedin,
                linkedin_text=cleaned_linkedin_text,
                on_progress=push_event,
            )
            plan_id = str(uuid.uuid4())
            expected_days = resolved_days
            db.create_plan(
                plan_id=plan_id,
                target_role=role,
                cv_text=resolved_cv,
                jd_text=cleaned_jd,
                plan_mode=mode,
                time_commitment=commitment,
                initial_match_score=analysis["initial_match_score"],
                skill_gap=analysis["skill_gap"],
                certificates=analysis["certificates"],
                target_cv_summary={
                    "headline": "",
                    "added_skills": [],
                    "added_certificates": [],
                    "cv_bullets": [],
                },
                days=[],
                agent_trace=analysis["agent_trace"],
                github_url=cleaned_github,
                linkedin_url=cleaned_linkedin,
                profile_enrichment=analysis.get("profile_enrichment"),
                job_readiness=analysis.get("job_readiness"),
                roadmap_status="pending",
                target_days=expected_days,
                experience_level=analysis.get("experience_level", "junior"),
            )
            push_event(
                {
                    "type": "complete",
                    "plan_id": plan_id,
                    "target_role": role,
                    "initial_match_score": analysis["initial_match_score"],
                    "total_days": expected_days,
                }
            )
        except Exception as exc:
            http_exc = _handle_agent_exception(exc)
            push_event(
                {
                    "type": "error",
                    "status_code": http_exc.status_code,
                    "detail": http_exc.detail,
                }
            )
        finally:
            loop.call_soon_threadsafe(queue.put_nowait, None)

    async def event_generator() -> AsyncIterator[str]:
        task = asyncio.create_task(run_phase1())
        try:
            while True:
                item = await queue.get()
                if item is None:
                    break
                yield f"data: {json.dumps(item, ensure_ascii=False)}\n\n"
        finally:
            if not task.done():
                task.cancel()

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post(
    "/api/plans/{plan_id}/roadmap/generate",
    response_model=PlanDetailResponse,
)
async def generate_plan_roadmap_phase2(plan_id: str) -> PlanDetailResponse:
    """Phase 2: generates daily roadmap & Target CV preview for an already-analyzed plan."""
    plan = db.get_plan(plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="Plan bulunamadı.")

    if plan.get("roadmap_status") == "ready" and len(plan.get("days", [])) > 0:
        return PlanDetailResponse(**plan)

    agent = _get_agent()
    try:
        roadmap = await asyncio.to_thread(
            agent.generate_roadmap_for_plan,
            plan=plan,
        )
    except Exception as exc:
        raise _handle_agent_exception(exc) from exc

    updated = db.save_plan_roadmap(
        plan_id=plan_id,
        days=roadmap["days"],
        certificates=roadmap["certificates"],
        target_cv_summary=roadmap["target_cv_summary"],
        agent_trace=roadmap["agent_trace"],
    )
    if updated is None:
        raise HTTPException(status_code=404, detail="Plan güncellenemedi.")
    return PlanDetailResponse(**updated)


# =============================================================================
# ENDPOINT 4: GET /api/plans/{plan_id}
# =============================================================================


@app.get("/api/plans/{plan_id}", response_model=PlanDetailResponse)
def get_plan_detail(plan_id: str) -> PlanDetailResponse:
    plan = db.get_plan(plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="Plan bulunamadı.")
    return PlanDetailResponse(**plan)


# =============================================================================
# ENDPOINT 5: POST /api/plans/{plan_id}/days/{day_number}/complete
# =============================================================================


@app.post(
    "/api/plans/{plan_id}/days/{day_number}/complete",
    response_model=CompleteDayResponse,
)
async def complete_day(
    plan_id: str,
    day_number: int,
    payload: CompleteDayRequest,
) -> CompleteDayResponse:
    plan = db.get_plan(plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="Plan bulunamadı.")

    day = next((d for d in plan["days"] if d["day_number"] == day_number), None)
    if day is None:
        raise HTTPException(status_code=404, detail="Belirtilen gün bulunamadı.")

    level = payload.level or "medium"
    selected_q = next(
        (
            q["question"]
            for q in (day.get("check_questions") or [])
            if q.get("level") == level
        ),
        day["check_question"],
    )

    agent = _get_agent()
    try:
        evaluation = await asyncio.to_thread(
            agent.evaluate_day_check_answer,
            target_role=plan["target_role"],
            topic=day["topic"],
            check_question=selected_q,
            user_answer=payload.answer.strip(),
            level=level,
        )
    except Exception as exc:
        raise _handle_agent_exception(exc) from exc

    updated = db.complete_roadmap_day(
        plan_id=plan_id,
        day_number=day_number,
        user_answer=payload.answer.strip(),
        feedback=evaluation["feedback"],
        passed=evaluation["passed"],
        level=level,
        score=evaluation["score"],
    )
    if updated is None:
        raise HTTPException(status_code=404, detail="Plan veya gün güncellenemedi.")

    return CompleteDayResponse(
        **updated,
        score=evaluation["score"],
    )


# =============================================================================
# ENDPOINT 6: POST /api/plans/{plan_id}/interview/start
# =============================================================================


def _build_interview_response(
    interview: dict[str, Any], plan: dict[str, Any]
) -> InterviewResponse:
    gap = plan.get("skill_gap", {})
    focus_skills = list(
        dict.fromkeys([*gap.get("missing", []), *gap.get("partial", [])])
    )
    return InterviewResponse(
        id=interview["id"],
        plan_id=interview["plan_id"],
        target_role=plan["target_role"],
        focus_skills=focus_skills,
        status=interview["status"],
        current_difficulty=interview["current_difficulty"],
        current_turn=interview["current_turn"],
        max_turns=interview["max_turns"],
        messages=interview["messages"],
        final_score=interview["final_score"],
        final_report=interview["final_report"],
        created_at=interview["created_at"],
    )


@app.post(
    "/api/plans/{plan_id}/interview/start",
    response_model=InterviewResponse,
)
async def start_interview(plan_id: str) -> InterviewResponse:
    plan = db.get_plan(plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="Plan bulunamadı.")

    agent = _get_agent()
    try:
        opening = await asyncio.to_thread(agent.start_interview, plan=plan)
    except Exception as exc:
        raise _handle_agent_exception(exc) from exc

    interview_id = str(uuid.uuid4())
    initial_messages = [
        {
            "role": "assistant",
            "content": opening["question"],
            "skill": opening["skill"],
            "difficulty": opening["difficulty"],
            "turn": 1,
        }
    ]
    interview = db.create_interview(
        interview_id=interview_id,
        plan_id=plan_id,
        current_difficulty=opening["difficulty"],
        max_turns=5,
        messages=initial_messages,
    )
    return _build_interview_response(interview, plan)


# =============================================================================
# ENDPOINT 7: POST /api/interviews/{interview_id}/turn
# =============================================================================


@app.post(
    "/api/interviews/{interview_id}/turn",
    response_model=InterviewTurnResponse,
)
async def submit_interview_turn(
    interview_id: str,
    payload: InterviewTurnRequest,
) -> InterviewTurnResponse:
    interview = db.get_interview(interview_id)
    if interview is None:
        raise HTTPException(status_code=404, detail="Mülakat oturumu bulunamadı.")
    if interview["status"] == "completed":
        raise HTTPException(
            status_code=400, detail="Bu mülakat oturumu zaten tamamlandı."
        )

    plan = db.get_plan(interview["plan_id"])
    if plan is None:
        raise HTTPException(status_code=404, detail="İlişkili plan bulunamadı.")

    agent = _get_agent()
    try:
        evaluation = await asyncio.to_thread(
            agent.tool_evaluate_interview_turn,
            plan=plan,
            interview=interview,
            user_answer=payload.answer.strip(),
        )
    except Exception as exc:
        raise _handle_agent_exception(exc) from exc

    messages: list[dict[str, Any]] = list(interview["messages"])
    last_assistant = next(
        (m for m in reversed(messages) if m.get("role") == "assistant"), {}
    )
    answered_skill = last_assistant.get("skill")
    answered_difficulty = last_assistant.get("difficulty") or interview["current_difficulty"]
    current_turn = int(interview["current_turn"])

    messages.append(
        {
            "role": "user",
            "content": payload.answer.strip(),
            "skill": answered_skill,
            "difficulty": answered_difficulty,
            "score": evaluation["score"],
            "feedback": evaluation["feedback"],
            "next_action": evaluation["next_action"],
            "turn": current_turn,
        }
    )

    is_finished = (
        evaluation["next_action"] == "finish_interview"
        or current_turn >= int(interview["max_turns"])
    )

    final_score: int | None = None
    final_report: dict[str, Any] | None = None
    next_turn = current_turn

    if is_finished:
        if evaluation["next_question"]:
            messages.append(
                {
                    "role": "assistant",
                    "content": evaluation["next_question"],
                    "skill": answered_skill,
                    "difficulty": evaluation["next_difficulty"],
                    "next_action": "finish_interview",
                    "turn": current_turn,
                }
            )
        try:
            final_report = await asyncio.to_thread(
                agent.generate_final_report,
                plan=plan,
                messages=messages,
            )
        except Exception as exc:
            raise _handle_agent_exception(exc) from exc
        final_score = int(final_report["overall_score"])
        new_status = "completed"
    else:
        next_turn = current_turn + 1
        messages.append(
            {
                "role": "assistant",
                "content": evaluation["next_question"],
                "skill": evaluation["next_skill"],
                "difficulty": evaluation["next_difficulty"],
                "next_action": evaluation["next_action"],
                "turn": next_turn,
            }
        )
        new_status = "active"

    updated_interview = db.update_interview(
        interview_id=interview_id,
        status=new_status,
        current_difficulty=evaluation["next_difficulty"],
        current_turn=next_turn,
        messages=messages,
        final_score=final_score,
        final_report=final_report,
    )

    return InterviewTurnResponse(
        interview=_build_interview_response(updated_interview, plan),
        evaluation=evaluation,
    )


# =============================================================================
# ENDPOINT 8: GET /api/interviews/{interview_id}
# =============================================================================


@app.get("/api/interviews/{interview_id}", response_model=InterviewResponse)
def get_interview_detail(interview_id: str) -> InterviewResponse:
    interview = db.get_interview(interview_id)
    if interview is None:
        raise HTTPException(status_code=404, detail="Mülakat oturumu bulunamadı.")
    plan = db.get_plan(interview["plan_id"])
    if plan is None:
        raise HTTPException(status_code=404, detail="İlişkili plan bulunamadı.")
    return _build_interview_response(interview, plan)


# =============================================================================
# HELPER ENDPOINT: POST /api/ai/polish (AI Text Stabilization for CV & Role)
# =============================================================================


@app.post("/api/ai/polish", response_model=PolishTextResponse)
async def polish_text(payload: PolishTextRequest) -> PolishTextResponse:
    cleaned = payload.text.strip()
    if len(cleaned) < 2:
        raise HTTPException(
            status_code=400, detail="Düzenlenecek metin en az 2 karakter olmalıdır."
        )

    agent = _get_agent()
    try:
        result = await asyncio.to_thread(
            agent.tool_polish_text,
            field=payload.field,
            text=cleaned,
        )
    except Exception as exc:
        raise _handle_agent_exception(exc) from exc

    return PolishTextResponse(
        field=payload.field,
        polished_text=result["polished_text"],
        summary=result["summary"],
        missing_questions=result.get("missing_questions", []),
        role_suggestions=result.get("role_suggestions", []),
        suggested_skills=result.get("suggested_skills", []),
    )


@app.post("/api/interviews/{interview_id}/finish", response_model=InterviewResponse)
async def finish_text_interview(interview_id: str) -> InterviewResponse:
    """Allow the candidate to end an active text interview at any time; unanswered questions count as 0."""
    interview = db.get_interview(interview_id)
    if interview is None:
        raise HTTPException(status_code=404, detail="Mülakat oturumu bulunamadı.")
    plan = db.get_plan(interview["plan_id"])
    if plan is None:
        raise HTTPException(status_code=404, detail="Bağlı plan bulunamadı.")
    if interview["status"] == "completed" and interview.get("final_report"):
        return _build_interview_response(interview, plan)

    agent = _get_agent()
    try:
        final_report = await asyncio.to_thread(
            agent.generate_final_report,
            plan=plan,
            messages=interview["messages"],
            max_turns=int(interview.get("max_turns") or 5),
        )
    except Exception as exc:
        raise _handle_agent_exception(exc) from exc

    completed = db.update_interview(
        interview_id=interview_id,
        status="completed",
        current_difficulty=interview["current_difficulty"],
        current_turn=interview["current_turn"],
        messages=interview["messages"],
        final_score=int(final_report["overall_score"]),
        final_report=final_report,
    )
    return _build_interview_response(completed, plan)


# =============================================================================
# REALTIME VOICE INTERVIEW: POST /api/interview/realtime-session & /finish
# =============================================================================


@app.post("/api/interview/realtime-session")
async def create_realtime_interview_session(
    payload: RealtimeSessionRequest,
) -> dict[str, Any]:
    """Create an ephemeral OpenAI Realtime API WebRTC session token without exposing OPENAI_API_KEY."""
    cfg = get_settings()
    api_key = cfg.openai_api_key
    if not api_key or len(api_key) < 10:
        raise HTTPException(
            status_code=503,
            detail="Canlı sesli mülakat için OPENAI_API_KEY yapılandırılmamış. Lütfen backend/.env dosyasına OpenAI API anahtarını ekleyin veya Yazılı Mülakat modunu kullanın.",
        )

    plan = db.get_plan(payload.plan_id)
    target_role = payload.target_role.strip() or (
        plan["target_role"] if plan else "Hedef Pozisyon"
    )
    missing_skills = payload.missing_skills or (
        list(
            dict.fromkeys(
                [
                    *(plan.get("skill_gap", {}).get("missing", []) if plan else []),
                    *(plan.get("skill_gap", {}).get("partial", []) if plan else []),
                ]
            )
        )
    )
    cv_summary = (payload.cv_summary or (plan["cv_text"][:900] if plan else "")).strip()
    skills_str = ", ".join(missing_skills[:6]) if missing_skills else target_role

    instructions = (
        f"Sen PathForge uygulamasının profesyonel, sakin ve yapıcı canlı sesli mülakatçısısın.\n"
        f"- SADECE Türkçe konuş.\n"
        f"- Hedef Pozisyon: {target_role}\n"
        f"- Odaklanılacak Eksik / Geliştirilecek Yetkinlikler: {skills_str}\n"
        f"- Aday CV Özeti: {cv_summary[:900]}\n"
        f"- Alan Kuralı: Sadece '{target_role}' meslek alanına uygun gerçekçi senaryo soruları sor (yazılım dışı bir meslekte asla yazılım/kodlama sorusu sorma).\n"
        f"- Profesyonel, sakin, destekleyici ama ölçülü bir ton kullan.\n"
        f"- Her seferinde TEK ve net bir soru sor; kısa, doğal, konuşma diline uygun cümleler kur (uzun monologlar yapma).\n"
        f"- Aday güçlü ve doğru cevap verirse zorluğu bir kademe artır; zayıf veya eksik cevap verirse kısa bir ipucu verip konuyu pekiştiren nazik bir takip sorusu sor.\n"
        f"- İlk mesajında kısaca hoş geldin deyip doğrudan 1. soruyu sor.\n"
        f"- Toplam 3-4 sorunun ardından mülakatı nazikçe özetleyip bitir ve adaya 'Mülakatı Bitir ve Karneyi Gör' butonuna tıklayabileceğini söyle."
    )

    body = {
        "model": "gpt-4o-realtime-preview",
        "voice": "shimmer",
        "modalities": ["audio", "text"],
        "instructions": instructions,
        "input_audio_transcription": {"model": "whisper-1"},
        "turn_detection": {
            "type": "server_vad",
            "threshold": 0.5,
            "prefix_padding_ms": 300,
            "silence_duration_ms": 700,
        },
    }

    last_status = 502
    last_err = ""
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            for rt_model in ("gpt-4o-realtime-preview", "gpt-4o-mini-realtime-preview"):
                body["model"] = rt_model
                res = await client.post(
                    "https://api.openai.com/v1/realtime/sessions",
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "Content-Type": "application/json",
                    },
                    json=body,
                )
                if res.status_code < 400:
                    return res.json()
                last_status = res.status_code
                last_err = res.text[:300]
                if res.status_code not in (403, 404):
                    break
        logger.warning("OpenAI Realtime session denied (%s)", last_status)
        raise HTTPException(
            status_code=502,
            detail="Canlı sesli oturum şu an başlatılamadı; tarayıcı ses modu otomatik olarak devreye girecektir.",
        )
    except HTTPException:
        raise
    except Exception:
        logger.warning("OpenAI Realtime connection failed")
        raise HTTPException(
            status_code=502,
            detail="Canlı sesli mülakat sunucusuna bağlanılamadı.",
        )


@app.post("/api/interview/tts")
async def synthesize_interview_speech(payload: dict[str, Any]) -> StreamingResponse:
    """Optional OpenAI TTS fallback for voice interview when Realtime API returns 403 RBAC."""
    text = str(payload.get("text") or "").strip()[:1200]
    if not text:
        raise HTTPException(status_code=400, detail="Seslendirilecek metin boş.")
    cfg = get_settings()
    if not cfg.openai_api_key:
        raise HTTPException(status_code=503, detail="OPENAI_API_KEY yapılandırılmamış.")
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            res = await client.post(
                "https://api.openai.com/v1/audio/speech",
                headers={
                    "Authorization": f"Bearer {cfg.openai_api_key}",
                    "Content-Type": "application/json",
                },
                json={"model": "tts-1", "voice": "nova", "input": text},
            )
        if res.status_code >= 400:
            raise HTTPException(status_code=502, detail="TTS erişilemedi.")
        return StreamingResponse(iter([res.content]), media_type="audio/mpeg")
    except HTTPException:
        raise
    except Exception:
        logger.warning("OpenAI TTS synthesis failed")
        raise HTTPException(status_code=502, detail="Ses sentezleme servisine erişilemedi.")


@app.post("/api/interview/finish", response_model=InterviewResponse)
async def finish_realtime_interview(
    payload: RealtimeFinishRequest,
) -> InterviewResponse:
    """Persist collected realtime voice interview transcript and generate the final Interview Scorecard."""
    plan = db.get_plan(payload.plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="Plan bulunamadı.")

    cleaned_entries = [
        {"role": item.role, "text": item.text.strip()}
        for item in payload.transcript
        if item.text and item.text.strip()
    ]

    focus_skills = list(
        dict.fromkeys(
            [
                *plan.get("skill_gap", {}).get("missing", []),
                *plan.get("skill_gap", {}).get("partial", []),
            ]
        )
    )
    default_skill = focus_skills[0] if focus_skills else plan["target_role"]

    messages: list[dict[str, Any]] = []
    turn_counter = 0
    for entry in cleaned_entries:
        if entry["role"] == "assistant":
            turn_counter += 1
        messages.append(
            {
                "role": entry["role"],
                "content": entry["text"],
                "skill": default_skill,
                "difficulty": "medium",
                "turn": max(1, turn_counter),
            }
        )

    agent = _get_agent()
    try:
        final_report = await asyncio.to_thread(
            agent.generate_final_report,
            plan=plan,
            messages=messages,
            max_turns=5,
        )
    except Exception as exc:
        raise _handle_agent_exception(exc) from exc

    interview_id = str(uuid.uuid4())
    db.create_interview(
        interview_id=interview_id,
        plan_id=payload.plan_id,
        current_difficulty="medium",
        max_turns=max(1, turn_counter),
        messages=messages,
    )
    completed = db.update_interview(
        interview_id=interview_id,
        status="completed",
        current_difficulty="medium",
        current_turn=max(1, turn_counter),
        messages=messages,
        final_score=int(final_report["overall_score"]),
        final_report=final_report,
    )
    return _build_interview_response(completed, plan)


@app.post("/api/interview/handoff-text", response_model=InterviewResponse)
async def handoff_realtime_to_text(
    payload: RealtimeFinishRequest,
) -> InterviewResponse:
    """Convert an in-progress voice transcript into an active text interview so user can continue chatting."""
    plan = db.get_plan(payload.plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="Plan bulunamadı.")

    cleaned_entries = [
        {"role": item.role, "text": item.text.strip()}
        for item in payload.transcript
        if item.text and item.text.strip()
    ]
    if not cleaned_entries:
        # No transcript yet -> start a fresh text interview
        return await start_interview(payload.plan_id)

    focus_skills = list(
        dict.fromkeys(
            [
                *plan.get("skill_gap", {}).get("missing", []),
                *plan.get("skill_gap", {}).get("partial", []),
            ]
        )
    )
    default_skill = focus_skills[0] if focus_skills else plan["target_role"]

    messages: list[dict[str, Any]] = []
    turn_counter = 0
    for entry in cleaned_entries:
        if entry["role"] == "assistant":
            turn_counter += 1
        messages.append(
            {
                "role": entry["role"],
                "content": entry["text"],
                "skill": default_skill,
                "difficulty": "medium",
                "turn": max(1, turn_counter),
            }
        )

    interview_id = str(uuid.uuid4())
    max_turns = max(5, turn_counter + 2)
    created = db.create_interview(
        interview_id=interview_id,
        plan_id=payload.plan_id,
        current_difficulty="medium",
        max_turns=max_turns,
        messages=messages,
    )
    updated = db.update_interview(
        interview_id=interview_id,
        status="active",
        current_difficulty="medium",
        current_turn=max(1, turn_counter),
        messages=messages,
    )
    return _build_interview_response(updated or created, plan)

