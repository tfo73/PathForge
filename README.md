# PathForge — Potansiyelinden Geleceğine (Otonom Kariyer Yol Haritası & Adaptif Mülakat Agent'ı)

- **Takım Numarası:** Group 10 (Takım 4)
- **Takım Üyeleri:** Bora Fazlı, Caner Bayoldu, Meltem Yegin
- **Canlı Uygulama URL:** https://group10.gdgoncampusyu.com
- **Sunum / Slayt Linki (varsa):** https://docs.google.com/presentation/d/1gPiGlL3R_sO9IServdfJuEcUSoTS4cnF/edit?usp=sharing&ouid=117495591283570135960&rtpof=true&sd=true

## Test / Demo Hesabı

Giriş gerekmiyor.

- Uygulamada sürtünmesiz jüri ön incelemesi için hesap açma ekranı yoktur; oluşturulan her plan benzersiz bir `/plan/{plan_id}` bağlantısıyla saklanır ve tarayıcı `localStorage` üzerinden hatırlanır.
- Ana sayfadaki **"Hemen Başla"** butonu ile `/app` ekranına geçip **"Örnek CV & Hedef Yükle"** tek tıkla demo butonuyla 4 farklı kariyer profilini (Backend, Frontend, Data Analyst, AI Engineer) anında deneyebilirsiniz.

## Problem ve Çözüm

Öğrenciler ve kariyerine yön vermek isteyenler hedefledikleri meslek için tam olarak hangi yetkinliklerde eksik olduklarını göremiyor, dağınık ve güncel olmayan kaynaklar arasında kayboluyor ve mülakat öncesi gerçekçi pratik yapamıyor.

**PathForge**, yalnızca yazılım değil **tüm meslek alanları** (mühendislik, teknikerlik, sanat, öğretmenlik, finans, pazarlama, sağlık, yazılım vb.) için kullanıcının CV'sini (PDF + metin), GitHub profilini ve hedef pozisyon/iş ilanını çok adımlı bir agent mimarisiyle analiz eder:
- **Beceri Boşluğu & İlana Hazırlık Yüzdesi:** Mevcut profil ile hedef pozisyon / yapıştırılan iş ilanı linki veya 5 canlı iş ilanı kaynağından seçilen ilan arasındaki uyumu yüzdesel olarak hesaplar.
- **Kırık Link İçermeyen Gün Gün Yol Haritası:** Kullanıcının seviyesine ve hedef tarihine (7 gün, 30 gün veya özel hedef tarih) göre sürekli ve kademeli günlük görevler, doğrulanmış kaynaklar, 2 aşamalı doğrulama soruları ve **Google Takvim entegrasyonu** (tek gün veya tüm plan `.ics`) sunar.
- **Kesintisiz Sesli / Görüntülü & Yazılı Adaptif Mülakat:** Eksik yetkinliklere odaklanan, aynı oturum içinde sesli ve yazılı modlar arasında geçiş yapabilen 5 soruluk adaptif mülakat ve sonunda dışa aktarılabilir (`.md` / PDF) gerçekçi **Mülakat Karnesi** üretir.

## Agentic Mimari

PathForge tek bir prompt ile metin üreten sohbet botu değildir; gerçek **tool-calling** şemalarıyla çalışan, ara durumları SQLite veritabanında tutan ve kaynak doğrulaması için alan-izole deterministik katalog eşleştirmesi yapan **çok araçlı otonom bir orkestrasyon hattı** çalıştırır.

```text
[Next.js 15 Responsive UI — Landing (/) + App (/app) + Roadmap (/plan/[id]) + Voice/Text Interview]
         │  (REST + Real-Time SSE Progress Stream + HTTPS/Nginx)
         ▼
[FastAPI Backend / PathForge Agent Orchestrator]
         ├── Tool 0: fetch_external_profiles  → Resmi GitHub REST API ile repo & dil analizi
         ├── Tool 1: analyze_profile_and_gap  → CV + profil + ilan analizi, seviye ve hazırlık yüzdesi (%0–100)
         ├── Tool 2: match_verified_resources → Alan-izole, kelime-sınırlı doğrulanmış kaynak & sertifika eşleştirme
         ├── Tool 3: generate_daily_roadmap   → Paralel fazlı, seviye kalibrasyonlu gün gün plan + Hedef CV önizlemesi
         ├── Tool 4: evaluate_day_check       → Gün sonu 2 soruluk doğrulama ve dinamik skor güncelleme
         └── Tool 5: evaluate_interview_turn  → Sesli/Yazılı ortak oturumlu adaptif mülakat + gerçekçi final karne
         │
         ▼
[SQLite Veritabanı (plans, roadmap_days, interviews)]
```

- **Kullanılan LLM Sağlayıcı / Model:** Çoklu sağlayıcı mimarisi — Anthropic Claude API (`LLM_PROVIDER=anthropic`, `claude-sonnet-4-20250514`) ve OpenAI API (`LLM_PROVIDER=openai`, `gpt-4o-mini` + Realtime/TTS sesli mülakat desteği) `.env` üzerinden değiştirilebilir.
- **Agent Araçları & Ek Özellikler:**
  1. `polish_input_text`: Dağınık CV metinlerini hedefleri koruyarak düzenler, eksik alanlar için akıllı soru-cevap kartı ve bölüme özel yetkinlik önerileri üretir.
  2. `fetch_external_profiles` & `fetch_job_from_url`: GitHub profillerini resmi REST API ile okur; 5 canlı kaynaktan (Remotive, Arbeitnow, Jobicy, RemoteOK, Himalayas) iş ilanı arar ve SSRF korumalı ilan linki ayrıştırıcısıyla linkten nitelik çeker.
  3. `match_verified_resources`: Halüsinasyonu ve alan dışı kaynak sızmasını engellemek için 39 yetkinlik / 25 sertifikalık canlı doğrulanmış `resources_catalog.json` kataloğuyla eşleştirme yapar.
  4. `generate_daily_roadmap`: Seçilen süreye (7 / 30 gün veya özel hedef tarih) göre 1. tekil şahıs checklist görevleri ve doğrulama soruları oluşturur.
  5. `evaluate_interview_turn` & `generate_final_report`: Sesli (WebRTC / tarayıcı konuşma tanıma + kadın sesi) ve yazılı mülakatı tek oturumda birleştirir; erken bitirmede boş soruları 0 puan sayarak gerçekçi karne oluşturur.

## Güvenlik Önlemleri

- **HTTPS (Let's Encrypt TLS 1.2/1.3) & Güvenlik Başlıkları:** HSTS, CSP, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `server_tokens off`, `Permissions-Policy: camera=(self), microphone=(self)`.
- **SSRF Savunması:** `/api/jobs/from-url` uç noktasında DNS çözümleme sonrası tüm IP'ler `is_global` kontrolünden geçer, yönlendirmeler adım adım doğrulanır ve 1 MB indirme sınırı uygulanır.
- **Rate Limiting & Girdi Doğrulama:** Hem Nginx hem FastAPI katmanında IP bazlı hız sınırı, PDF magic-byte (`%PDF-`) + 5 MB bellek-sınırlı okuma, parametreli SQL sorguları ve istemci tarafı URL protokol doğrulaması.

## Teknoloji Yığını ve Sunucu Yayını

- **Frontend:** Next.js 15 (App Router), TypeScript, Tailwind CSS, Framer Motion, Lucide React
- **Backend:** FastAPI (Python 3.12+), Pydantic v2, `pypdf`, `httpx`, `anthropic` & `openai` SDK
- **Veritabanı:** SQLite (`pathforge.db`, WAL modu ve foreign key kısıtlarıyla persistent Docker volume)
- **Deploy Yöntemi:** Docker Compose + Nginx Reverse Proxy + Let's Encrypt SSL (Port 80 → 443)
- **Kullanılan Hazır Template / Starter / AI Araçları:** Hazır proje şablonu kullanılmadı; sıfırdan geliştirildi. Açık kaynak kütüphaneler (`Next.js`, `FastAPI`, `Tailwind CSS`, `Framer Motion`, `Lucide`, `pypdf`) ve geliştirme sürecinde AI kodlama asistanı kullanıldı.

## Kurulum ve Çalıştırma (Lokal)

1. Kök dizindeki ve `backend/` içindeki örnek çevre dosyalarını kopyalayıp API anahtarınızı girin:
   - `cp .env.example .env`
   - `cp backend/.env.example backend/.env`
2. Backend bağımlılıklarını yükleyip FastAPI sunucusunu başlatın:
   - `cd backend`
   - `python -m venv .venv` (Windows'ta `py -m venv .venv`)
   - `.venv/bin/pip install -r requirements.txt` (Windows'ta `.venv\Scripts\pip install -r requirements.txt`)
   - `.venv/bin/uvicorn main:app --reload --port 8000`
3. Yeni bir terminalde Frontend bağımlılıklarını yükleyip Next.js uygulamasını başlatın:
   - `cd frontend`
   - `npm install`
   - `npm run dev`
4. Tarayıcıda `http://localhost:3000` adresini açın.

### Sunucuda Docker Compose ile Yayınlama

1. Kök dizinde `.env` dosyasını oluşturup `LLM_PROVIDER`, `LLM_API_KEY` ve ilgili değişkenleri doldurun.
2. `chmod +x deploy/deploy.sh && ./deploy/deploy.sh` (veya `docker compose up -d --build`) komutunu çalıştırın.

## Bilinen Kısıtlar (varsa)

- Yalnızca metin tabanlı PDF CV'ler desteklenir (taranmış görsel PDF'lerde kullanıcıya metin kutusunu kullanması için açık uyarı gösterilir; maksimum dosya boyutu 5 MB'tır).
- Canlı sesli/görüntülü mülakat için tarayıcı mikrofon/kamera erişimi gerekir (HTTPS canlı sunucu ve `localhost` üzerinde aktiftir; izin verilmezse tek tıkla Yazılı Mülakat moduna geçilebilir).
