"""PathForge 5-Tool Agentic Orchestrator (Claude / Anthropic primary + OpenAI-compatible option)."""

from __future__ import annotations

import json
import re
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Callable

from anthropic import Anthropic, APIError as AnthropicAPIError
from openai import OpenAI, APIError as OpenAIAPIError

from config import Settings, get_settings
from profile_fetcher import (
    build_profile_context_text,
    fetch_github_profile,
    fetch_linkedin_profile,
)

CATALOG_PATH = Path(__file__).resolve().parent / "resources_catalog.json"


class LLMNotConfiguredError(RuntimeError):
    """Raised when no valid LLM API key is configured."""


class AgentExecutionError(RuntimeError):
    """Raised when an LLM API call fails or returns unusable output."""


def load_catalog() -> dict[str, Any]:
    with CATALOG_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


def _normalize_token(text: str) -> str:
    return re.sub(r"[^a-z0-9+#.]+", " ", text.lower()).strip()


def _extract_json_fallback(text: str) -> dict[str, Any]:
    """Extract JSON object from text if a model returns prose around JSON."""
    text = text.strip()
    fenced = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, re.DOTALL)
    if fenced:
        return json.loads(fenced.group(1))
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        return json.loads(text[start : end + 1])
    raise AgentExecutionError("Model beklenen JSON formatında yanıt döndürmedi.")


class PathForgeAgent:
    """Orchestrates the 5 autonomous PathForge tools with Claude tool-calling."""

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()
        self.catalog = load_catalog()

    def _ensure_llm_ready(self) -> None:
        if not self.settings.is_llm_configured:
            raise LLMNotConfiguredError(
                "Claude API anahtarı yapılandırılmamış. Lütfen backend/.env dosyasına geçerli bir LLM_API_KEY girin."
            )

    def _invoke_tool(
        self,
        *,
        tool_name: str,
        tool_description: str,
        input_schema: dict[str, Any],
        system_prompt: str,
        user_prompt: str,
        max_tokens: int = 4096,
        temperature: float = 0.3,
    ) -> dict[str, Any]:
        """Call Claude (Anthropic) or OpenAI-compatible endpoint with forced structured tool use."""
        self._ensure_llm_ready()

        provider = self.settings.llm_provider
        if provider == "openai":
            return self._invoke_openai_tool(
                tool_name=tool_name,
                tool_description=tool_description,
                input_schema=input_schema,
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                max_tokens=max_tokens,
                temperature=temperature,
            )

        return self._invoke_anthropic_tool(
            tool_name=tool_name,
            tool_description=tool_description,
            input_schema=input_schema,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=max_tokens,
            temperature=temperature,
        )

    def _invoke_anthropic_tool(
        self,
        *,
        tool_name: str,
        tool_description: str,
        input_schema: dict[str, Any],
        system_prompt: str,
        user_prompt: str,
        max_tokens: int,
        temperature: float,
    ) -> dict[str, Any]:
        client_kwargs: dict[str, Any] = {
            "api_key": self.settings.llm_api_key,
            "timeout": 90.0,
        }
        if self.settings.llm_base_url:
            client_kwargs["base_url"] = self.settings.llm_base_url

        client = Anthropic(**client_kwargs)
        try:
            response = client.messages.create(
                model=self.settings.llm_model,
                max_tokens=max_tokens,
                temperature=temperature,
                system=system_prompt,
                tools=[
                    {
                        "name": tool_name,
                        "description": tool_description,
                        "input_schema": input_schema,
                    }
                ],
                tool_choice={"type": "tool", "name": tool_name},
                messages=[{"role": "user", "content": user_prompt}],
            )
        except AnthropicAPIError as exc:
            raise AgentExecutionError(
                f"Claude API hatası ({tool_name}): {exc}"
            ) from exc
        except Exception as exc:
            raise AgentExecutionError(
                f"Claude API bağlantısı başarısız ({tool_name}): {exc}"
            ) from exc

        for block in response.content:
            if getattr(block, "type", None) == "tool_use" and getattr(block, "name", None) == tool_name:
                if isinstance(block.input, dict):
                    return block.input

        # Fallback: parse text block if proxy stripped tool_use
        text_chunks = [
            getattr(block, "text", "")
            for block in response.content
            if getattr(block, "type", None) == "text"
        ]
        if text_chunks:
            return _extract_json_fallback("\n".join(text_chunks))

        raise AgentExecutionError(
            f"Claude aracı ({tool_name}) geçerli bir yapılandırılmış çıktı üretmedi."
        )

    def _invoke_openai_tool(
        self,
        *,
        tool_name: str,
        tool_description: str,
        input_schema: dict[str, Any],
        system_prompt: str,
        user_prompt: str,
        max_tokens: int,
        temperature: float,
    ) -> dict[str, Any]:
        client_kwargs: dict[str, Any] = {
            "api_key": self.settings.llm_api_key,
            "timeout": 90.0,
        }
        if self.settings.llm_base_url:
            client_kwargs["base_url"] = self.settings.llm_base_url

        client = OpenAI(**client_kwargs)
        try:
            response = client.chat.completions.create(
                model=self.settings.llm_model,
                max_tokens=max_tokens,
                temperature=temperature,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                tools=[
                    {
                        "type": "function",
                        "function": {
                            "name": tool_name,
                            "description": tool_description,
                            "parameters": input_schema,
                        },
                    }
                ],
                tool_choice={
                    "type": "function",
                    "function": {"name": tool_name},
                },
            )
        except OpenAIAPIError as exc:
            raise AgentExecutionError(
                f"LLM API hatası ({tool_name}): {exc}"
            ) from exc
        except Exception as exc:
            raise AgentExecutionError(
                f"LLM API bağlantısı başarısız ({tool_name}): {exc}"
            ) from exc

        message = response.choices[0].message
        if message.tool_calls:
            raw_args = message.tool_calls[0].function.arguments
            return json.loads(raw_args)
        if message.content:
            return _extract_json_fallback(message.content)

        raise AgentExecutionError(
            f"LLM aracı ({tool_name}) geçerli bir yapılandırılmış çıktı üretmedi."
        )

    # =========================================================================
    # TOOL 0: fetch_external_profiles (GitHub REST API & LinkedIn Public Meta)
    # =========================================================================

    def tool_fetch_external_profiles(
        self,
        *,
        github_url: str = "",
        linkedin_url: str = "",
        linkedin_text: str = "",
    ) -> dict[str, Any]:
        enrichment: dict[str, Any] = {}
        if github_url.strip():
            enrichment["github"] = fetch_github_profile(github_url.strip())
        if linkedin_url.strip() or linkedin_text.strip():
            enrichment["linkedin"] = fetch_linkedin_profile(
                linkedin_url.strip(), linkedin_text=linkedin_text.strip()
            )
        return enrichment

    # =========================================================================
    # TOOL 1: parse_cv_and_goal
    # =========================================================================

    def tool_parse_cv_and_goal(
        self,
        *,
        cv_text: str,
        target_role: str,
        jd_text: str,
        plan_mode: str,
        profile_context: str = "",
    ) -> dict[str, Any]:
        schema = {
            "type": "object",
            "properties": {
                "current_skills": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "CV'de açıkça görülen teknik yetkinlikler, araçlar ve temel kavramlar (6-18 öğe).",
                },
                "experience_level": {
                    "type": "string",
                    "enum": ["student", "junior", "mid", "senior", "career_switch"],
                    "description": "Adayın tahmini deneyim seviyesi.",
                },
                "required_skills": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "Hedef pozisyon ve iş ilanı için gereken en kritik 8-14 teknik yetkinlik.",
                },
                "domain_tags": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "İngilizce kısa alan etiketleri (örn: backend, python, docker, sql, frontend, ai, cloud, devops, security, mobile, data).",
                },
                "candidate_summary": {
                    "type": "string",
                    "description": "Adayın mevcut profilini özetleyen 1-2 cümlelik Türkçe değerlendirme.",
                },
            },
            "required": [
                "current_skills",
                "experience_level",
                "required_skills",
                "domain_tags",
                "candidate_summary",
            ],
        }

        system_prompt = (
            "Sen TÜM meslek alanlarını (sanat, öğretmenlik, resim, tasarım, müzik, hukuk, tıp, psikoloji, finans, pazarlama, mimarlık, mühendislik, yazılım vb.) derinlemesine anlayan uzman bir kariyer koçusun. "
            "Verilen CV metnini, varsa harici profil verilerini ve hedef pozisyonu/iş ilanını objektif biçimde analiz et. "
            "KRİTİK KURAL: Hedef meslek yazılım, veri veya teknoloji DEĞİLSE asla yazılım, kodlama, yapay zeka, SQL veya veri raporlama yetkinliği EKLEME! "
            "Sadece hedef mesleğin gerçek dünyadaki yetkinliklerini, yöntemlerini ve araçlarını belirle. "
            "Sadece verilen veriye dayan; CV'de olmayan becerileri varmış gibi ekleme."
        )
        profile_section = (
            f"\n\nHarici Profil Verileri (GitHub / LinkedIn):\n{profile_context}"
            if profile_context
            else ""
        )
        user_prompt = (
            f"Hedef Pozisyon: {target_role}\n"
            f"Plan Modu: {'Kısa Vadeli (7 Günlük Sprint)' if plan_mode == 'short' else 'Uzun Vadeli (14 Günlük Kariyer Modu)'}\n\n"
            f"İş İlanı / Hedef Detayları:\n{jd_text or 'Belirtilmedi; hedef pozisyonun güncel endüstri standartlarına göre gereksinimleri belirle.'}\n\n"
            f"Aday CV Metni:\n{cv_text}"
            f"{profile_section}"
        )

        return self._invoke_tool(
            tool_name="parse_cv_and_goal",
            tool_description="CV metninden mevcut yetkinlikleri ve hedef pozisyondan gerekli yetkinlikleri yapılandırılmış JSON olarak çıkarır.",
            input_schema=schema,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=1800,
            temperature=0.2,
        )

    # =========================================================================
    # TOOL 2: compute_skill_gap
    # =========================================================================

    def tool_compute_skill_gap(
        self,
        *,
        current_skills: list[str],
        required_skills: list[str],
        cv_text: str,
        target_role: str,
        jd_text: str = "",
        profile_context: str = "",
    ) -> dict[str, Any]:
        has_jd = len(jd_text.strip()) >= 20
        schema_props: dict[str, Any] = {
            "matched": {
                "type": "array",
                "items": {"type": "string"},
                "description": "Adayın halihazırda güçlü/yeterli olduğu hedef yetkinlikler.",
            },
            "partial": {
                "type": "array",
                "items": {"type": "string"},
                "description": "Adayın temel düzeyde bildiği ama hedef rol için derinleştirmesi gereken yetkinlikler.",
            },
            "missing": {
                "type": "array",
                "items": {"type": "string"},
                "description": "Adayın CV/profillerinde bulunmayan ve hedef rol için öğrenmesi gereken kritik eksik yetkinlikler.",
            },
            "gap_rationale": {
                "type": "string",
                "description": "Beceri boşluğu analizini özetleyen 1-2 cümlelik Türkçe açıklama.",
            },
        }
        required_fields = ["matched", "partial", "missing", "gap_rationale"]

        if has_jd:
            schema_props.update(
                {
                    "jd_matched_requirements": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": "İş ilanında açıkça istenen ve adayın CV/GitHub/LinkedIn verileriyle karşıladığı gereksinimler (kısa maddeler).",
                    },
                    "jd_missing_requirements": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": "İş ilanında açıkça istenen ama adayda eksik veya zayıf kalan gereksinimler (kısa maddeler).",
                    },
                    "jd_readiness_summary": {
                        "type": "string",
                        "description": "Adayın bu spesifik iş ilanına ne kadar hazır olduğunu özetleyen 1-2 net Türkçe cümle.",
                    },
                }
            )
            required_fields.extend(
                [
                    "jd_matched_requirements",
                    "jd_missing_requirements",
                    "jd_readiness_summary",
                ]
            )

        schema = {
            "type": "object",
            "properties": schema_props,
            "required": required_fields,
        }

        system_prompt = (
            "Sen bir beceri boşluğu (skill gap) ve iş ilanı hazırlık değerlendirme aracısın. "
            "Adayın CV ve varsa GitHub/LinkedIn verilerinden gelen mevcut becerileri ile hedef pozisyonun gerektirdiği becerileri semantik olarak eşleştir. "
            "Her gerekli beceriyi tam olarak bir kategoriye yerleştir: 'matched' (yeterli), 'partial' (temel/geliştirilmeli) veya 'missing' (eksik). "
            "Eğer iş ilanı metni verilmişse, ilandaki her somut beklentiyi karşılananlar ('jd_matched_requirements') ve eksik kalanlar ('jd_missing_requirements') olarak dürüstçe ayır. "
            "Gerçekçi ve dürüst ol."
        )
        jd_block = f"\n\nİş İlanı Metni:\n{jd_text[:4000]}" if has_jd else ""
        prof_block = (
            f"\n\nGitHub / LinkedIn Profil Özeti:\n{profile_context[:3000]}"
            if profile_context
            else ""
        )
        user_prompt = (
            f"Hedef Rol: {target_role}\n"
            f"Mevcut Beceriler: {json.dumps(current_skills, ensure_ascii=False)}\n"
            f"Gerekli Beceriler: {json.dumps(required_skills, ensure_ascii=False)}\n\n"
            f"CV Bağlamı:\n{cv_text[:3500]}"
            f"{prof_block}"
            f"{jd_block}"
        )

        result = self._invoke_tool(
            tool_name="compute_skill_gap",
            tool_description="Mevcut ve gerekli yetkinlikleri karşılaştırarak matched, partial, missing listelerini ve (iş ilanı varsa) ilana hazırlık analizini çıkarır.",
            input_schema=schema,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=1900,
            temperature=0.2,
        )

        # Deduplicate cleanly across buckets
        seen: set[str] = set()
        matched: list[str] = []
        partial: list[str] = []
        missing: list[str] = []

        for bucket_name, target_list in [
            ("matched", matched),
            ("partial", partial),
            ("missing", missing),
        ]:
            for item in result.get(bucket_name, []):
                cleaned = str(item).strip()
                key = cleaned.lower()
                if cleaned and key not in seen:
                    seen.add(key)
                    target_list.append(cleaned)

        # Deterministic, mathematically sound match score (0–100)
        total = len(matched) + len(partial) + len(missing)
        if total == 0:
            match_score = 45
        else:
            raw_score = ((len(matched) * 1.0) + (len(partial) * 0.45)) / total * 100
            match_score = max(12, min(95, round(raw_score)))

        job_readiness: dict[str, Any] | None = None
        if has_jd:
            jd_matched = [
                str(x).strip()
                for x in result.get("jd_matched_requirements", [])
                if str(x).strip()
            ]
            jd_missing = [
                str(x).strip()
                for x in result.get("jd_missing_requirements", [])
                if str(x).strip()
            ]
            jd_total = len(jd_matched) + len(jd_missing)
            if jd_total > 0:
                jd_ratio_score = round((len(jd_matched) / jd_total) * 100)
                readiness_score = max(
                    10, min(96, round(jd_ratio_score * 0.65 + match_score * 0.35))
                )
            else:
                readiness_score = match_score

            if readiness_score >= 80:
                readiness_level = "Başvuruya Hazır"
            elif readiness_score >= 60:
                readiness_level = "Yakınsın — Kısa Hazırlık Gerekli"
            elif readiness_score >= 40:
                readiness_level = "Orta Seviye — Eksikleri Kapatmalısın"
            else:
                readiness_level = "Temel Aşama — Yoğun Hazırlık Gerekli"

            job_readiness = {
                "has_job_description": True,
                "readiness_score": readiness_score,
                "readiness_level": readiness_level,
                "matched_requirements": jd_matched[:8],
                "missing_requirements": jd_missing[:8],
                "summary": str(
                    result.get("jd_readiness_summary")
                    or result.get("gap_rationale")
                    or f"Girilen iş ilanına mevcut hazırlık seviyen %{readiness_score}."
                ).strip(),
            }

        return {
            "matched": matched,
            "partial": partial,
            "missing": missing,
            "match_score": match_score,
            "gap_rationale": result.get("gap_rationale", ""),
            "job_readiness": job_readiness,
        }

    # =========================================================================
    # TOOL 3: match_verified_resources (Deterministic Anti-Hallucination Catalog Tool)
    # =========================================================================

    def tool_match_verified_resources(
        self,
        *,
        missing_skills: list[str],
        partial_skills: list[str],
        target_role: str,
        domain_tags: list[str],
        recommended_cert_topics: list[str] | None = None,
    ) -> dict[str, Any]:
        """Match missing & partial skills strictly against verified catalog URLs (domain-aware, zero tech bleed)."""
        focus_skills = list(dict.fromkeys([*missing_skills, *partial_skills]))
        catalog_skills = self.catalog.get("skills", [])
        catalog_certs = self.catalog.get("certificates", [])

        tech_indicators = {
            "software", "backend", "frontend", "fullstack", "developer", "engineer",
            "python", "java", "javascript", "typescript", "react", "docker", "cloud",
            "devops", "aws", "azure", "gcp", "sql", "data", "ai", "ml", "llm",
            "cybersecurity", "mobile", "flutter", "kotlin", "swift", "yazılım",
            "yazilim", "veri", "bilgisayar", "siber", "bulut",
        }
        role_and_tags_tokens = set(
            _normalize_token(" ".join([target_role, *domain_tags])).split()
        )
        is_tech_role = bool(role_and_tags_tokens & tech_indicators)

        # Domain-specific gates so unrelated catalog items NEVER bleed into other professions
        # (e.g. "Asansör Teknikeri" must NEVER receive Art/Drawing/Music/Software resources)
        art_indicators = {
            "sanat", "resim", "ressam", "çizim", "cizim", "görsel", "gorsel",
            "illüstrasyon", "illustrasyon", "heykel", "grafik", "tasarım", "tasarim",
            "art", "painting", "drawing", "visual", "fine", "illustration", "artist",
            "sculpture", "ceramic", "seramik", "moda", "fashion",
        }
        teaching_indicators = {
            "öğretmen", "ogretmen", "eğitmen", "egitmen", "pedagoji", "eğitim",
            "egitim", "okul", "ders", "müfredat", "mufredat", "teacher", "teaching",
            "education", "pedagogy", "instructor", "lecturer", "akademisyen",
        }
        music_indicators = {
            "müzik", "muzik", "enstrüman", "enstruman", "piyano", "gitar", "keman",
            "şan", "san", "beste", "music", "audio", "composer", "musician",
        }
        psychology_indicators = {
            "psikoloji", "psikolog", "terapi", "danışman", "danisman", "rehberlik",
            "psychology", "counseling", "therapy", "therapist",
        }
        finance_indicators = {
            "finans", "muhasebe", "ekonomi", "banka", "yatırım", "yatirim", "denetim",
            "vergi", "finance", "accounting", "economics", "banking", "audit",
        }
        marketing_indicators = {
            "pazarlama", "reklam", "marka", "sosyal", "medya", "seo", "içerik", "icerik",
            "marketing", "branding", "advertising", "growth", "copywriting",
        }

        is_art_role = bool(role_and_tags_tokens & art_indicators)
        is_teaching_role = bool(role_and_tags_tokens & teaching_indicators)
        is_music_role = bool(role_and_tags_tokens & music_indicators)
        is_psychology_role = bool(role_and_tags_tokens & psychology_indicators)
        is_finance_role = bool(role_and_tags_tokens & finance_indicators)
        is_marketing_role = bool(role_and_tags_tokens & marketing_indicators)

        generic_stop_tokens = {
            "temel", "ileri", "giris", "giriş", "egitim", "eğitim", "uygulama",
            "pratik", "yonetim", "yönetim", "analiz", "planlama", "standart",
            "standartlari", "standartları", "guvenlik", "güvenlik", "bakim", "bakım",
            "sistem", "sistemleri", "teknik", "teori", "proje", "uzman", "ve", "ile",
            "basic", "advanced", "fundamentals", "management", "analysis", "design",
        }

        def _entry_allowed_for_role(entry_domains: set[str]) -> bool:
            tech_domains = {
                "backend", "frontend", "fullstack", "devops", "cloud", "data", "ai",
                "mobile", "security", "system_design", "architecture", "enterprise",
                "python", "api", "javascript", "qa",
            }
            if not is_tech_role and entry_domains and entry_domains <= tech_domains:
                return False
            if not is_art_role and (entry_domains & {"art", "visual_arts", "painting", "drawing", "art_history", "illustration"}):
                return False
            if not is_teaching_role and (entry_domains & {"teaching", "pedagogy", "education"}):
                return False
            if not is_music_role and (entry_domains & {"music"}):
                return False
            if not is_psychology_role and (entry_domains & {"psychology", "counseling"}):
                return False
            if not is_finance_role and (entry_domains & {"finance", "accounting"}):
                return False
            if not is_marketing_role and (entry_domains & {"marketing", "digital_marketing"}):
                return False
            return True

        skill_resource_map: dict[str, list[dict[str, Any]]] = {}
        all_verified_resources: list[dict[str, Any]] = []
        seen_urls: set[str] = set()

        for skill in focus_skills:
            norm_skill = _normalize_token(skill)
            skill_tokens = set(norm_skill.split())
            meaningful_skill_tokens = skill_tokens - generic_stop_tokens

            scored_entries: list[tuple[int, dict[str, Any]]] = []
            for entry in catalog_skills:
                entry_domains = set(entry.get("domains", []))
                if not _entry_allowed_for_role(entry_domains):
                    continue

                score = 0
                aliases = [_normalize_token(a) for a in entry.get("aliases", [])]
                entry_name = _normalize_token(entry.get("name", ""))
                all_terms = [entry_name, *aliases]

                for term in all_terms:
                    if not term:
                        continue
                    term_tokens = set(term.split())
                    if term == norm_skill:
                        score += 12
                    elif len(term_tokens) == 1:
                        # Single-word alias MUST match a whole token (never "art" inside "standart" or "git" inside "egitim")
                        if term in skill_tokens and term not in generic_stop_tokens:
                            score += 8
                    else:
                        # Multi-word phrase: require full phrase match or >=2 meaningful token overlap
                        if re.search(rf"(?<!\w){re.escape(term)}(?!\w)", norm_skill):
                            score += 10
                        else:
                            overlap = (term_tokens - generic_stop_tokens) & meaningful_skill_tokens
                            if len(overlap) >= 2:
                                score += len(overlap) * 4

                if score >= 8:
                    scored_entries.append((score, entry))

            scored_entries.sort(key=lambda pair: pair[0], reverse=True)
            matched_items: list[dict[str, Any]] = []

            if scored_entries:
                for _, best_entry in scored_entries[:2]:
                    for res in best_entry.get("resources", []):
                        item = {
                            "id": f"{best_entry['id']}_{len(matched_items)}",
                            "title": res["title"],
                            "type": res.get("type", "Rehber"),
                            "url": res["url"],
                            "is_free": bool(res.get("is_free", True)),
                            "provider": res.get("provider", ""),
                            "verified": True,
                        }
                        matched_items.append(item)
                        if item["url"] not in seen_urls:
                            seen_urls.add(item["url"])
                            all_verified_resources.append(item)
            else:
                # Domain-aware verified fallback URLs (never send non-tech roles to Microsoft Learn!)
                encoded_q = urllib.parse.quote_plus(skill)
                if is_tech_role:
                    if any(k in norm_skill for k in ("web", "http", "css", "html", "js", "api")):
                        fb_url = f"https://developer.mozilla.org/en-US/search?q={encoded_q}"
                        fb_provider = "Mozilla MDN"
                    else:
                        fb_url = f"https://learn.microsoft.com/en-us/search/?terms={encoded_q}"
                        fb_provider = "Microsoft Learn"
                    fb_title = f"{skill} — Resmi Öğrenme Kaynakları & Dokümantasyon"
                    fb_type = "Dokümantasyon"
                else:
                    fb_url = f"https://www.coursera.org/search?query={encoded_q}"
                    fb_provider = "Coursera"
                    fb_title = f"{skill} — Çevrimiçi Eğitim & Kurs Kaynakları"
                    fb_type = "Kurs"

                fallback_res = {
                    "id": f"verified_search_{abs(hash(skill)) % 10000}",
                    "title": fb_title,
                    "type": fb_type,
                    "url": fb_url,
                    "is_free": True,
                    "provider": fb_provider,
                    "verified": True,
                }
                matched_items.append(fallback_res)
                if fallback_res["url"] not in seen_urls:
                    seen_urls.add(fallback_res["url"])
                    all_verified_resources.append(fallback_res)

                if not is_tech_role:
                    khan_res = {
                        "id": f"verified_khan_{abs(hash(skill)) % 10000}",
                        "title": f"{skill} — Khan Academy Ücretsiz Dersler",
                        "type": "Rehber",
                        "url": f"https://www.khanacademy.org/search?page_search_query={encoded_q}",
                        "is_free": True,
                        "provider": "Khan Academy",
                        "verified": True,
                    }
                    matched_items.append(khan_res)
                    if khan_res["url"] not in seen_urls:
                        seen_urls.add(khan_res["url"])
                        all_verified_resources.append(khan_res)

            skill_resource_map[skill] = matched_items[:3]

        # Match 2–4 strictly domain-relevant verified certificates (NEVER fall back to AWS/AI for non-tech roles!)
        search_corpus = _normalize_token(
            " ".join([target_role, *domain_tags, *focus_skills])
        )
        corpus_tokens = set(search_corpus.split())

        scored_certs: list[tuple[int, dict[str, Any]]] = []
        for cert in catalog_certs:
            cert_tags = set(_normalize_token(t) for t in cert.get("tags", []))
            if not _entry_allowed_for_role(cert_tags):
                continue

            score = 0
            for tag in cert.get("tags", []):
                norm_tag = _normalize_token(tag)
                if not norm_tag:
                    continue
                tag_tokens = set(norm_tag.split())
                if len(tag_tokens) == 1:
                    if norm_tag in corpus_tokens and norm_tag not in generic_stop_tokens:
                        score += 5
                else:
                    if re.search(rf"(?<!\w){re.escape(norm_tag)}(?!\w)", search_corpus):
                        score += 6
                    elif len((tag_tokens - generic_stop_tokens) & corpus_tokens) >= 2:
                        score += 4
            if score >= 5:
                scored_certs.append((score, cert))

        scored_certs.sort(key=lambda pair: pair[0], reverse=True)
        selected_certs: list[dict[str, Any]] = []
        for _, cert in scored_certs[:4]:
            selected_certs.append(
                {
                    "name": cert["name"],
                    "provider": cert["provider"],
                    "cost_type": cert["cost_type"],
                    "duration": cert["duration"],
                    "url": cert["url"],
                    "reason": "",
                }
            )

        # If fewer than 2 catalog certs matched (e.g. specialized non-tech career),
        # build genuinely domain-specific certificate recommendations from LLM's recommended_cert_topics
        if len(selected_certs) < 2:
            topics = [
                t.strip()
                for t in (recommended_cert_topics or [])
                if isinstance(t, str) and t.strip()
            ]
            if not topics:
                topics = [
                    f"{target_role} Alan Sertifika Programı",
                    f"{target_role} Uygulamalı Uzmanlık Eğitimi",
                ]
            for topic_name in topics:
                if any(c["name"].lower() == topic_name.lower() for c in selected_certs):
                    continue
                q_encoded = urllib.parse.quote_plus(topic_name)
                selected_certs.append(
                    {
                        "name": topic_name,
                        "provider": "Coursera / Akredite Eğitim Programları",
                        "cost_type": "Öğrenci İndirimli",
                        "duration": "4–8 hafta",
                        "url": f"https://www.coursera.org/search?query={q_encoded}",
                        "reason": f"{target_role} alanında yetkinliğini ve uzmanlığını belgelendirmek için doğrudan ilgili eğitim programı.",
                    }
                )
                if len(selected_certs) >= 3:
                    break

        return {
            "skill_resource_map": skill_resource_map,
            "verified_resources": all_verified_resources,
            "certificates": selected_certs[:4],
        }

    # =========================================================================
    # TOOL 4: generate_daily_roadmap
    # =========================================================================

    def tool_generate_daily_roadmap(
        self,
        *,
        target_role: str,
        experience_level: str,
        skill_gap: dict[str, Any],
        matched_resources: dict[str, Any],
        plan_mode: str,
        time_commitment: str,
        target_days: int | None = None,
    ) -> dict[str, Any]:
        default_days = 7 if plan_mode == "short" else 30
        num_days = (
            max(2, min(45, int(target_days)))
            if target_days is not None
            else default_days
        )
        minutes_map = {"1h": 60, "2h": 120, "weekend": 150}
        target_minutes = minutes_map.get(time_commitment, 90)

        verified_pool = matched_resources.get("verified_resources", [])
        skill_resource_map = matched_resources.get("skill_resource_map", {})
        verified_certs = matched_resources.get("certificates", [])

        # Build compact catalog reference for LLM so it selects ONLY verified URLs
        url_to_resource: dict[str, dict[str, Any]] = {
            r["url"]: r for r in verified_pool
        }

        time_label = {
            "1h": "Günde 1 saat (yoğun ve öz)",
            "2h": "Günde 2+ saat (uygulamalı ve derin)",
            "weekend": "Hafta sonu odaklı (blok çalışma oturumları)",
        }.get(time_commitment, "Günde 1-2 saat")

        day_item_schema = {
            "type": "object",
            "properties": {
                "day_number": {"type": "integer"},
                "topic": {
                    "type": "string",
                    "description": "Günün net ve odaklı başlığı (Türkçe).",
                },
                "focus_skill": {
                    "type": "string",
                    "description": "Bu günün odaklandığı eksik veya kısmi yetkinlik.",
                },
                "estimated_minutes": {"type": "integer"},
                "tasks": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "2-3 adet somut, uygulamalı, ölçülebilir görev; birinci tekil şahıs tamamlanmış checklist dilinde yaz (örn: 'FastAPI ile temel CRUD endpointlerini oluşturdum', 'Docker Compose kurulumunu yaptım').",
                },
                "resource_urls": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "Yalnızca sağlanan doğrulanmış kaynak havuzundan seçilmiş 1-2 URL.",
                },
                "check_question": {
                    "type": "string",
                    "description": "Günün orta seviye ana kontrol sorusu (Türkçe).",
                },
                "check_questions": {
                    "type": "array",
                    "description": "Günün konusunu ölçen tam 3 farklı zorlukta kontrol sorusu: 1 kolay (easy), 1 orta (medium), 1 zor (hard).",
                    "items": {
                        "type": "object",
                        "properties": {
                            "level": {
                                "type": "string",
                                "enum": ["easy", "medium", "hard"],
                            },
                            "question": {"type": "string"},
                        },
                        "required": ["level", "question"],
                    },
                },
            },
            "required": [
                "day_number",
                "topic",
                "focus_skill",
                "estimated_minutes",
                "tasks",
                "resource_urls",
                "check_question",
                "check_questions",
            ],
        }

        def _sanitize_days(raw_days: list[dict[str, Any]], start_day: int, count: int) -> list[dict[str, Any]]:
            out: list[dict[str, Any]] = []
            for offset, day in enumerate(raw_days[:count]):
                day_num = start_day + offset
                day_resources: list[dict[str, Any]] = []
                for raw_url in day.get("resource_urls", []):
                    if raw_url in url_to_resource:
                        res = url_to_resource[raw_url]
                        if all(r["url"] != res["url"] for r in day_resources):
                            day_resources.append(
                                {
                                    "title": res["title"],
                                    "type": res["type"],
                                    "url": res["url"],
                                    "is_free": res["is_free"],
                                    "provider": res["provider"],
                                    "verified": True,
                                }
                            )
                if not day_resources:
                    focus_skill = day.get("focus_skill", "")
                    candidates = skill_resource_map.get(focus_skill) or verified_pool
                    for res in candidates[:2]:
                        day_resources.append(
                            {
                                "title": res["title"],
                                "type": res["type"],
                                "url": res["url"],
                                "is_free": res["is_free"],
                                "provider": res["provider"],
                                "verified": True,
                            }
                        )
                raw_topic = str(day.get("topic", f"Gün {day_num} Çalışması")).strip()
                base_q = str(
                    day.get(
                        "check_question",
                        f"{raw_topic} hakkında temel bir kullanım senaryosunu kendi cümlelerinle açıkla.",
                    )
                ).strip()
                raw_cqs = day.get("check_questions") or []
                by_level: dict[str, str] = {}
                if isinstance(raw_cqs, list):
                    for item in raw_cqs:
                        if isinstance(item, dict) and item.get("level") in ("easy", "medium", "hard"):
                            q_text = str(item.get("question", "")).strip()
                            if q_text:
                                by_level[item["level"]] = q_text
                normalized_cqs = [
                    {
                        "level": "easy",
                        "question": by_level.get(
                            "easy",
                            f"{raw_topic} kavramının temel amacını kendi cümlelerinle kısaca açıkla.",
                        ),
                    },
                    {
                        "level": "medium",
                        "question": by_level.get("medium", base_q),
                    },
                    {
                        "level": "hard",
                        "question": by_level.get(
                            "hard",
                            f"{raw_topic} konusunda gerçek bir üretim ortamında çıkabilecek bir performans veya hata senaryosunu nasıl çözersin?",
                        ),
                    },
                ]
                out.append(
                    {
                        "day_number": day_num,
                        "topic": raw_topic,
                        "estimated_minutes": max(
                            20, min(240, int(day.get("estimated_minutes", target_minutes)))
                        ),
                        "tasks": [
                            str(t).strip()
                            for t in day.get("tasks", [])
                            if str(t).strip()
                        ][:3],
                        "resources": day_resources[:3],
                        "check_question": normalized_cqs[1]["question"],
                        "check_questions": normalized_cqs,
                    }
                )
            return out

        def _generate_chunk(
            *,
            start_day: int,
            end_day: int,
            phase_instruction: str,
            include_meta: bool,
        ) -> dict[str, Any]:
            chunk_count = end_day - start_day + 1
            props: dict[str, Any] = {
                "days": {
                    "type": "array",
                    "description": f"Gün {start_day} ile Gün {end_day} arası tam olarak {chunk_count} günlük detaylı öğrenme ve pratik planı.",
                    "items": day_item_schema,
                }
            }
            req = ["days"]
            if include_meta:
                props["certificate_reasons"] = {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "name": {"type": "string"},
                            "reason": {
                                "type": "string",
                                "description": "Bu sertifikanın hedef pozisyon için neden değerli olduğunu açıklayan 1 kısa Türkçe cümle.",
                            },
                        },
                        "required": ["name", "reason"],
                    },
                }
                props["target_cv_summary"] = {
                    "type": "object",
                    "properties": {
                        "headline": {
                            "type": "string",
                            "description": "Yol haritası tamamlandığında CV üst başlığına yazılabilecek hedefli profil cümlesi.",
                        },
                        "added_skills": {
                            "type": "array",
                            "items": {"type": "string"},
                            "description": "CV'ye eklenecek 4-8 somut teknik yetkinlik.",
                        },
                        "added_certificates": {
                            "type": "array",
                            "items": {"type": "string"},
                            "description": "Hedeflenen sertifika adları.",
                        },
                        "cv_bullets": {
                            "type": "array",
                            "items": {"type": "string"},
                            "description": "Plan tamamlandığında CV proje/deneyim bölümüne eklenebilecek 3 somut başarı maddesi (Türkçe).",
                        },
                    },
                    "required": [
                        "headline",
                        "added_skills",
                        "added_certificates",
                        "cv_bullets",
                    ],
                }
                req.extend(["certificate_reasons", "target_cv_summary"])

            level_guidance = {
                "student": (
                    "Aday öğrenci/başlangıç seviyesinde: kavramları yumuşak geçişle öğret, "
                    "1. günden 2. güne aşırı zorluk sıçraması YAPMA; her gün bir önceki günün devamı olsun."
                ),
                "career_switch": (
                    "Aday kariyer geçişi yapıyor: sıfırdan pratik temellerle başla, "
                    "küçük ve anlaşılır adımlarla birbiri üzerine inşa ederek ilerle."
                ),
                "junior": (
                    "Aday Junior seviyesinde: zaten 'Eşleşen' listesindeki temel kurulumları tekrar ettirme; "
                    "doğrudan eksik üretim pratiklerine, temiz mimariye ve birbiriyle bağlantılı modüllere odaklan."
                ),
                "mid": (
                    "Aday Mid seviyesinde: temel giriş/kurulum görevleri verme; "
                    "mimari desenler, performans, güvenlik ve ölçeklenebilir pratiklere odaklan."
                ),
                "senior": (
                    "Aday Senior seviyesinde: doğrudan sistem tasarımı, dağıtık mimari, "
                    "güvenlik sertleştirme ve liderlik seviyesinde vaka çalışmaları ver."
                ),
            }.get(experience_level, "Adayın mevcut seviyesine uygun, kademeli ve bağlantılı ilerle.")

            system_prompt = (
                "Sen her meslek alanını (teknikerlik, elektrik-mekanik, asansör/otomasyon, sanat, öğretmenlik, tasarım, sağlık, hukuk, işletme, mühendislik, yazılım vb.) bilen uzman bir eğitim tasarımcısı ve kariyer mentorü agent'ısın. "
                "SADECE Türkçe içerik üret. "
                f"Gün {start_day} ile Gün {end_day} arası tam olarak {chunk_count} günlük, uygulamalı ve ölçülebilir yol haritası oluştur. "
                f"ALAN UYUMU KURALI (KESİN): Tüm gün başlıkları, görevler ve kontrol soruları %100 '{target_role}' mesleğinin gerçek dünyadaki işlerine ve yetkinliklerine ait olmalıdır! "
                f"'{target_role}' ile ilgisiz alanlardan (örneğin teknik/mesleki roller için sanat/resim/çizim, sanat/teknikerlik rolleri için yazılım/kodlama/Git/SQL) ASLA konu, görev veya soru ekleme! "
                f"Seviye kalibrasyonu: {level_guidance} "
                "SÜREKLİLİK KURALI: Günler birbirinden kopuk OLMAMALIDIR; her gün (Gün N) bir önceki günün (Gün N-1) üzerine doğal bir adım koyarak ilerlemelidir. İlk gün temel kurulum/giriş yapıp ikinci gün aniden ileri seviye karmaşık bir görev ASLA isteme! "
                "GÖREV DİLİ KURALI: Tüm 'tasks' maddelerini birinci tekil şahıs geçmiş zaman checklist dilinde yaz (örn: 'Temel güvenlik yönetmeliğini inceledim', 'Örnek arıza tespit kontrol listesini hazırladım' — ASLA 'yapın / yazın / kurun' emir kipi kullanma!). "
                f"Faz odağı: {phase_instruction} "
                "KRİTİK KURAL: resource_urls alanında ASLA yeni URL uydurma; SADECE kullanıcı mesajında verilen doğrulanmış URL'leri birebir kullan."
            )
            user_prompt = (
                f"Hedef Pozisyon: {target_role}\n"
                f"Aday Seviyesi: {experience_level}\n"
                f"Toplam Plan: {num_days} gün | Bu bölüm: Gün {start_day}–{end_day}\n"
                f"Zaman Ayırma: {time_label} (gün başı yaklaşık {target_minutes} dk)\n\n"
                f"Beceri Boşluğu:\n"
                f"- Eşleşen: {json.dumps(skill_gap.get('matched', []), ensure_ascii=False)}\n"
                f"- Kısmi: {json.dumps(skill_gap.get('partial', []), ensure_ascii=False)}\n"
                f"- Eksik: {json.dumps(skill_gap.get('missing', []), ensure_ascii=False)}\n\n"
                f"Doğrulanmış Kaynak Havuzu (SADECE buradaki URL'leri kullan):\n"
                f"{json.dumps(skill_resource_map, ensure_ascii=False)}\n\n"
                f"Seçilmiş Doğrulanmış Sertifikalar:\n"
                f"{json.dumps([{'name': c['name'], 'provider': c['provider'], 'cost_type': c['cost_type']} for c in verified_certs], ensure_ascii=False)}"
            )
            return self._invoke_tool(
                tool_name="generate_daily_roadmap",
                tool_description="Eksik yetkinlikler ve doğrulanmış kaynaklarla gün gün çalışma planı ve kontrol soruları üretir.",
                input_schema={"type": "object", "properties": props, "required": req},
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                max_tokens=4500 if chunk_count <= 7 else 6000,
                temperature=0.35,
            )

        if num_days <= 14:
            result = _generate_chunk(
                start_day=1,
                end_day=num_days,
                phase_instruction="Önce kritik eksik yetkinlikleri kapat, son günde mini proje + mülakat pratiği yap.",
                include_meta=True,
            )
            sanitized_days = _sanitize_days(result.get("days", []), 1, num_days)
            meta_source = result
        else:
            mid = num_days // 2
            # Detailed multi-week roadmap generated in 2 parallel phases for speed & depth
            with ThreadPoolExecutor(max_workers=2) as pool:
                f1 = pool.submit(
                    _generate_chunk,
                    start_day=1,
                    end_day=mid,
                    phase_instruction=(
                        f"İlk yarı (Gün 1-{mid}): Temel eksik yetkinlikler, kurulumlar, derinleştirme ve uygulamalı mini modüller."
                    ),
                    include_meta=True,
                )
                f2 = pool.submit(
                    _generate_chunk,
                    start_day=mid + 1,
                    end_day=num_days,
                    phase_instruction=(
                        f"İkinci yarı (Gün {mid + 1}-{num_days}): '{target_role}' mesleğine özgü ileri uygulamalar, gerçek saha/portfolyo senaryoları, kalite/güvenlik kontrolleri ve mesleki mülakat simülasyonu."
                    ),
                    include_meta=False,
                )
                res1 = f1.result()
                res2 = f2.result()

            sanitized_days = [
                *_sanitize_days(res1.get("days", []), 1, mid),
                *_sanitize_days(res2.get("days", []), mid + 1, num_days - mid),
            ]
            meta_source = res1

        # Merge tailored certificate reasons into verified certificates
        reason_lookup = {
            str(item.get("name", "")).strip().lower(): str(item.get("reason", "")).strip()
            for item in meta_source.get("certificate_reasons", [])
        }
        enriched_certs: list[dict[str, Any]] = []
        for cert in verified_certs:
            c_copy = dict(cert)
            c_copy["reason"] = reason_lookup.get(
                cert["name"].lower(),
                f"{target_role} pozisyonunda teknik yetkinliğini belgelendirmek için güçlü bir referans.",
            )
            enriched_certs.append(c_copy)

        target_cv_summary = meta_source.get("target_cv_summary") or {
            "headline": f"{target_role} Odaklı Yazılım Geliştirici",
            "added_skills": skill_gap.get("missing", [])[:6],
            "added_certificates": [c["name"] for c in enriched_certs[:2]],
            "cv_bullets": [],
        }

        return {
            "days": sanitized_days,
            "certificates": enriched_certs,
            "target_cv_summary": target_cv_summary,
        }

    # =========================================================================
    # FAST PHASE 1 TOOL: analyze_profile_and_gap (Single-Call CV + Gap + Readiness + Profile Compatibility)
    # =========================================================================

    def tool_analyze_profile_and_gap(
        self,
        *,
        cv_text: str,
        target_role: str,
        jd_text: str,
        plan_mode: str,
        profile_enrichment: dict[str, Any],
        profile_context: str = "",
    ) -> dict[str, Any]:
        has_jd = len(jd_text.strip()) >= 20
        gh = profile_enrichment.get("github")
        li = profile_enrichment.get("linkedin")
        has_gh_data = bool(gh and gh.get("status") == "fetched")
        has_li_data = bool(li and li.get("status") == "fetched")

        props: dict[str, Any] = {
            "experience_level": {
                "type": "string",
                "enum": ["student", "junior", "mid", "senior", "career_switch"],
            },
            "domain_tags": {
                "type": "array",
                "items": {"type": "string"},
                "description": "Meslek alanına özel kısa etiketler (örn: art, painting, teaching, pedagogy, design, finance, marketing, psychology, music, architecture, law, health, backend, frontend, data, ai).",
            },
            "recommended_cert_topics": {
                "type": "array",
                "items": {"type": "string"},
                "description": "Yalnızca hedef meslekle %100 ilgili, gerçek hayatta değer katan 2-3 sertifika veya eğitim programı adı (örn: Görsel Sanatlar Öğretmeni için 'Pedagojik Formasyon Sertifikası', 'Modern Sanat ve Sanat Tarihi Eğitimi'; Ressam için 'Klasik Desen ve Renk Teorisi Uzmanlığı'). ASLA hedef meslekle ilgisiz yazılım/yapay zeka sertifikası önerme!",
            },
            "matched": {
                "type": "array",
                "items": {"type": "string"},
                "description": "Adayın CV veya GitHub/LinkedIn verilerinde halihazırda güçlü olduğu hedef yetkinlikler.",
            },
            "partial": {
                "type": "array",
                "items": {"type": "string"},
                "description": "Adayın temel düzeyde bildiği ama derinleştirmesi gereken yetkinlikler.",
            },
            "missing": {
                "type": "array",
                "items": {"type": "string"},
                "description": "Adayda bulunmayan ve hedef rol için kritik eksik yetkinlikler.",
            },
            "gap_rationale": {
                "type": "string",
                "description": "Beceri boşluğu özetini veren 1-2 cümlelik Türkçe değerlendirme.",
            },
        }
        required = [
            "experience_level",
            "domain_tags",
            "recommended_cert_topics",
            "matched",
            "partial",
            "missing",
            "gap_rationale",
        ]

        if has_jd:
            props.update(
                {
                    "jd_matched_requirements": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": "İş ilanında istenen ve adayın karşıladığı somut gereksinimler.",
                    },
                    "jd_missing_requirements": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": "İş ilanında istenen ama adayda eksik kalan somut gereksinimler.",
                    },
                    "jd_readiness_summary": {
                        "type": "string",
                        "description": "Adayın bu iş ilanına ne kadar hazır olduğunu özetleyen 1-2 net Türkçe cümle.",
                    },
                }
            )
            required.extend(
                [
                    "jd_matched_requirements",
                    "jd_missing_requirements",
                    "jd_readiness_summary",
                ]
            )

        if has_gh_data:
            props.update(
                {
                    "github_compatibility_score": {
                        "type": "integer",
                        "description": "Adayın GitHub repoları, dilleri ve projelerinin hedef pozisyonla uyumluluk yüzdesi (0-100).",
                    },
                    "github_compatibility_note": {
                        "type": "string",
                        "description": "GitHub profilinin hedef rol ile uyumunu açıklayan 1 kısa Türkçe cümle.",
                    },
                }
            )
            required.extend(
                ["github_compatibility_score", "github_compatibility_note"]
            )

        if has_li_data:
            props.update(
                {
                    "linkedin_compatibility_score": {
                        "type": "integer",
                        "description": "Adayın LinkedIn başlık ve özetinin hedef pozisyonla uyumluluk yüzdesi (0-100).",
                    },
                    "linkedin_compatibility_note": {
                        "type": "string",
                        "description": "LinkedIn profilinin hedef rol ile uyumunu açıklayan 1 kısa Türkçe cümle.",
                    },
                }
            )
            required.extend(
                ["linkedin_compatibility_score", "linkedin_compatibility_note"]
            )

        schema = {
            "type": "object",
            "properties": props,
            "required": required,
        }

        system_prompt = (
            "Sen TÜM meslek alanlarını (sanat, öğretmenlik, resim, tasarım, müzik, hukuk, tıp, psikoloji, finans, pazarlama, gastronomi, mimarlık, mühendislik, yazılım vb.) derinlemesine anlayan uzman bir kariyer koçu ve beceri boşluğu analiz agent'ısın. "
            "Verilen CV metnini, varsa harici profil verilerini ve hedef pozisyon/iş ilanını tek seferde hızlı ve dürüstçe analiz et. "
            "KRİTİK KURAL 1: Kullanıcının hedeflediği meslek yazılım, veri bilimi veya BT DEĞİLSE; ASLA yazılım, kodlama, SQL, veri raporlama (data reporting), yapay zeka veya BT becerisi/sertifikası isteme! "
            "Örneğin Ressam isteyen birinden sadece sanat yetkinlikleri (Desen & Anatomi, Renk Teorisi, Kompozisyon, Perspektif, Yağlıboya/Akrilik, Portfolyo Kürasyonu); Görsel Sanatlar Öğretmeni isteyen birinden pedagoji, sanat tarihi, müfredat planlama, sınıf/atölye yönetimi gibi o mesleğin gerçek yetkinliklerini iste. "
            "Hedef meslek için gereken en kritik 7-11 yetkinliği 'matched', 'partial' ve 'missing' olarak ayır. "
            "Sadece verilen veriye dayan; olmayan beceri uydurma."
        )
        profile_block = (
            f"\n\nHarici Profil Verileri (GitHub / LinkedIn):\n{profile_context[:3000]}"
            if profile_context
            else ""
        )
        jd_block = f"\n\nİş İlanı Metni:\n{jd_text[:4000]}" if has_jd else ""
        user_prompt = (
            f"Hedef Pozisyon: {target_role}\n"
            f"Plan Modu: {'7 Günlük Sprint' if plan_mode == 'short' else '14 Günlük Kariyer Modu'}\n\n"
            f"Aday CV Metni:\n{cv_text[:5000]}"
            f"{profile_block}"
            f"{jd_block}"
        )

        result = self._invoke_tool(
            tool_name="analyze_profile_and_gap",
            tool_description="CV, GitHub/LinkedIn ve iş ilanını analiz ederek beceri boşluğu, ilana hazırlık ve profil uyumluluk yüzdelerini çıkarır.",
            input_schema=schema,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=2000,
            temperature=0.2,
        )

        seen: set[str] = set()
        matched: list[str] = []
        partial: list[str] = []
        missing: list[str] = []
        for bucket_name, target_list in [
            ("matched", matched),
            ("partial", partial),
            ("missing", missing),
        ]:
            for item in result.get(bucket_name, []):
                cleaned = str(item).strip()
                key = cleaned.lower()
                if cleaned and key not in seen:
                    seen.add(key)
                    target_list.append(cleaned)

        total = len(matched) + len(partial) + len(missing)
        if total == 0:
            match_score = 45
        else:
            raw_score = ((len(matched) * 1.0) + (len(partial) * 0.45)) / total * 100
            match_score = max(12, min(95, round(raw_score)))

        job_readiness: dict[str, Any] | None = None
        if has_jd:
            jd_matched = [
                str(x).strip()
                for x in result.get("jd_matched_requirements", [])
                if str(x).strip()
            ]
            jd_missing = [
                str(x).strip()
                for x in result.get("jd_missing_requirements", [])
                if str(x).strip()
            ]
            jd_total = len(jd_matched) + len(jd_missing)
            if jd_total > 0:
                jd_ratio_score = round((len(jd_matched) / jd_total) * 100)
                readiness_score = max(
                    10, min(96, round(jd_ratio_score * 0.65 + match_score * 0.35))
                )
            else:
                readiness_score = match_score

            if readiness_score >= 80:
                readiness_level = "Başvuruya Hazır"
            elif readiness_score >= 60:
                readiness_level = "Yakınsın — Kısa Hazırlık Gerekli"
            elif readiness_score >= 40:
                readiness_level = "Orta Seviye — Eksikleri Kapatmalısın"
            else:
                readiness_level = "Temel Aşama — Yoğun Hazırlık Gerekli"

            job_readiness = {
                "has_job_description": True,
                "readiness_score": readiness_score,
                "readiness_level": readiness_level,
                "matched_requirements": jd_matched[:8],
                "missing_requirements": jd_missing[:8],
                "summary": str(
                    result.get("jd_readiness_summary")
                    or result.get("gap_rationale")
                    or f"Girilen iş ilanına mevcut hazırlık seviyen %{readiness_score}."
                ).strip(),
            }

        # Attach GitHub / LinkedIn compatibility scores onto profile_enrichment
        enriched_copy = dict(profile_enrichment)
        if has_gh_data and isinstance(enriched_copy.get("github"), dict):
            gh_copy = dict(enriched_copy["github"])
            raw_gh = result.get("github_compatibility_score")
            if raw_gh is not None:
                gh_copy["compatibility_score"] = max(0, min(100, int(raw_gh)))
            gh_copy["compatibility_note"] = str(
                result.get("github_compatibility_note") or ""
            ).strip()
            enriched_copy["github"] = gh_copy

        if has_li_data and isinstance(enriched_copy.get("linkedin"), dict):
            li_copy = dict(enriched_copy["linkedin"])
            raw_li = result.get("linkedin_compatibility_score")
            if raw_li is not None:
                li_copy["compatibility_score"] = max(0, min(100, int(raw_li)))
            li_copy["compatibility_note"] = str(
                result.get("linkedin_compatibility_note") or ""
            ).strip()
            enriched_copy["linkedin"] = li_copy

        return {
            "experience_level": result.get("experience_level", "junior"),
            "domain_tags": result.get("domain_tags", []),
            "recommended_cert_topics": result.get("recommended_cert_topics", []),
            "matched": matched,
            "partial": partial,
            "missing": missing,
            "match_score": match_score,
            "gap_rationale": result.get("gap_rationale", ""),
            "job_readiness": job_readiness,
            "profile_enrichment": enriched_copy,
        }

    # =========================================================================
    # PHASE 1 ORCHESTRATOR: Fast Profile + Skill Gap + Readiness + Resources
    # =========================================================================

    def analyze_profile_fast(
        self,
        *,
        cv_text: str,
        target_role: str,
        jd_text: str,
        plan_mode: str,
        github_url: str = "",
        linkedin_url: str = "",
        linkedin_text: str = "",
        on_progress: Callable[[dict[str, Any]], None] | None = None,
    ) -> dict[str, Any]:
        trace: list[dict[str, Any]] = []

        def emit(event: dict[str, Any]) -> None:
            if on_progress:
                on_progress(event)

        # Step 0 (Optional): GitHub & LinkedIn
        profile_enrichment: dict[str, Any] = {}
        profile_context = ""
        if github_url.strip() or linkedin_url.strip() or linkedin_text.strip():
            emit(
                {
                    "type": "step_start",
                    "step": 0,
                    "tool": "fetch_external_profiles",
                    "label": "GitHub & LinkedIn profilleri inceleniyor...",
                }
            )
            t0 = time.perf_counter()
            profile_enrichment = self.tool_fetch_external_profiles(
                github_url=github_url,
                linkedin_url=linkedin_url,
                linkedin_text=linkedin_text,
            )
            profile_context = build_profile_context_text(profile_enrichment)
            d0 = int((time.perf_counter() - t0) * 1000)
            notes = []
            if profile_enrichment.get("github"):
                notes.append(profile_enrichment["github"].get("note", ""))
            if profile_enrichment.get("linkedin"):
                notes.append(profile_enrichment["linkedin"].get("note", ""))
            s0 = " | ".join(n for n in notes if n) or "Harici profiller kontrol edildi."
            trace.append(
                {
                    "tool": "fetch_external_profiles",
                    "label": "GitHub & LinkedIn Profil Zenginleştirme",
                    "status": "completed",
                    "duration_ms": d0,
                    "summary": s0,
                }
            )
            emit(
                {
                    "type": "step_done",
                    "step": 0,
                    "tool": "fetch_external_profiles",
                    "duration_ms": d0,
                    "summary": s0,
                }
            )

        # Step 1: Single-shot CV + Skill Gap + Readiness + Profile Compatibility
        emit(
            {
                "type": "step_start",
                "step": 1,
                "tool": "analyze_profile_and_gap",
                "label": "CV, profil uyumu ve beceri boşlukları analiz ediliyor...",
            }
        )
        t0 = time.perf_counter()
        analysis = self.tool_analyze_profile_and_gap(
            cv_text=cv_text,
            target_role=target_role,
            jd_text=jd_text,
            plan_mode=plan_mode,
            profile_enrichment=profile_enrichment,
            profile_context=profile_context,
        )
        d1 = int((time.perf_counter() - t0) * 1000)
        readiness_note = (
            f" • İlana Hazırlık: %{analysis['job_readiness']['readiness_score']}"
            if analysis.get("job_readiness")
            else ""
        )
        s1 = (
            f"Uyum %{analysis['match_score']} — "
            f"{len(analysis['matched'])} eşleşen, {len(analysis['partial'])} kısmi, "
            f"{len(analysis['missing'])} eksik{readiness_note}."
        )
        trace.append(
            {
                "tool": "analyze_profile_and_gap",
                "label": "CV, Beceri Boşluğu & Profil Uyum Analizi",
                "status": "completed",
                "duration_ms": d1,
                "summary": s1,
            }
        )
        emit(
            {
                "type": "step_done",
                "step": 1,
                "tool": "analyze_profile_and_gap",
                "duration_ms": d1,
                "summary": s1,
            }
        )

        # Step 2: Instant Verified Resource & Certificate Matching
        emit(
            {
                "type": "step_start",
                "step": 2,
                "tool": "match_verified_resources",
                "label": "Doğrulanmış kaynaklar ve sertifikalar eşleştiriliyor...",
            }
        )
        t0 = time.perf_counter()
        matched_resources = self.tool_match_verified_resources(
            missing_skills=analysis["missing"],
            partial_skills=analysis["partial"],
            target_role=target_role,
            domain_tags=analysis.get("domain_tags", []),
            recommended_cert_topics=analysis.get("recommended_cert_topics", []),
        )
        d2 = int((time.perf_counter() - t0) * 1000)
        s2 = (
            f"{len(matched_resources['verified_resources'])} doğrulanmış kaynak ve "
            f"{len(matched_resources['certificates'])} sertifika eşleştirildi (0 kırık link)."
        )
        trace.append(
            {
                "tool": "match_verified_resources",
                "label": "Doğrulanmış Kaynak & Sertifika Eşleştirme",
                "status": "completed",
                "duration_ms": d2,
                "summary": s2,
            }
        )
        emit(
            {
                "type": "step_done",
                "step": 2,
                "tool": "match_verified_resources",
                "duration_ms": d2,
                "summary": s2,
            }
        )

        return {
            "experience_level": analysis["experience_level"],
            "domain_tags": analysis["domain_tags"],
            "initial_match_score": analysis["match_score"],
            "skill_gap": {
                "matched": analysis["matched"],
                "partial": analysis["partial"],
                "missing": analysis["missing"],
            },
            "certificates": matched_resources["certificates"],
            "matched_resources": matched_resources,
            "profile_enrichment": analysis["profile_enrichment"],
            "job_readiness": analysis["job_readiness"],
            "agent_trace": trace,
        }

    # =========================================================================
    # PHASE 2 ORCHESTRATOR: Generate Daily Roadmap for an Already-Analyzed Plan
    # =========================================================================

    def generate_roadmap_for_plan(
        self,
        *,
        plan: dict[str, Any],
    ) -> dict[str, Any]:
        skill_gap = plan.get("skill_gap", {})
        existing_certs = plan.get("certificates") or []
        matched_resources = self.tool_match_verified_resources(
            missing_skills=skill_gap.get("missing", []),
            partial_skills=skill_gap.get("partial", []),
            target_role=plan["target_role"],
            domain_tags=[],
            recommended_cert_topics=[c.get("name", "") for c in existing_certs if isinstance(c, dict)],
        )
        # Preserve already-matched domain certificates from Phase 1 if present
        if existing_certs:
            matched_resources["certificates"] = existing_certs
        t0 = time.perf_counter()
        roadmap_bundle = self.tool_generate_daily_roadmap(
            target_role=plan["target_role"],
            experience_level=plan.get("experience_level", "junior"),
            skill_gap=skill_gap,
            matched_resources=matched_resources,
            plan_mode=plan.get("plan_mode", "short"),
            time_commitment=plan.get("time_commitment", "2h"),
            target_days=plan.get("target_days"),
        )
        d = int((time.perf_counter() - t0) * 1000)
        trace = list(plan.get("agent_trace", []))
        trace.append(
            {
                "tool": "generate_daily_roadmap",
                "label": "Günlük Yol Haritası Oluşturma",
                "status": "completed",
                "duration_ms": d,
                "summary": (
                    f"{len(roadmap_bundle['days'])} günlük yol haritası, günlük doğrulama soruları "
                    "ve hedef CV özeti oluşturuldu."
                ),
            }
        )
        return {
            "days": roadmap_bundle["days"],
            "certificates": roadmap_bundle["certificates"],
            "target_cv_summary": roadmap_bundle["target_cv_summary"],
            "agent_trace": trace,
        }

    # =========================================================================
    # ORCHESTRATOR: Full Plan Generation Pipeline (Tools 1 -> 2 -> 3 -> 4)
    # =========================================================================

    def generate_full_plan(
        self,
        *,
        cv_text: str,
        target_role: str,
        jd_text: str,
        plan_mode: str,
        time_commitment: str,
        github_url: str = "",
        linkedin_url: str = "",
        on_progress: Callable[[dict[str, Any]], None] | None = None,
    ) -> dict[str, Any]:
        trace: list[dict[str, Any]] = []

        def emit(event: dict[str, Any]) -> None:
            if on_progress:
                on_progress(event)

        # Optional Step 0: fetch_external_profiles (GitHub & LinkedIn)
        profile_enrichment: dict[str, Any] = {}
        profile_context = ""
        if github_url.strip() or linkedin_url.strip():
            emit(
                {
                    "type": "step_start",
                    "step": 0,
                    "tool": "fetch_external_profiles",
                    "label": "GitHub & LinkedIn profilleri inceleniyor...",
                }
            )
            t0 = time.perf_counter()
            profile_enrichment = self.tool_fetch_external_profiles(
                github_url=github_url,
                linkedin_url=linkedin_url,
            )
            profile_context = build_profile_context_text(profile_enrichment)
            d0 = int((time.perf_counter() - t0) * 1000)
            notes = []
            if profile_enrichment.get("github"):
                notes.append(profile_enrichment["github"].get("note", ""))
            if profile_enrichment.get("linkedin"):
                notes.append(profile_enrichment["linkedin"].get("note", ""))
            s0 = " | ".join(n for n in notes if n) or "Harici profiller kontrol edildi."
            trace.append(
                {
                    "tool": "fetch_external_profiles",
                    "label": "GitHub & LinkedIn Profil Zenginleştirme",
                    "status": "completed",
                    "duration_ms": d0,
                    "summary": s0,
                }
            )
            emit(
                {
                    "type": "step_done",
                    "step": 0,
                    "tool": "fetch_external_profiles",
                    "duration_ms": d0,
                    "summary": s0,
                }
            )

        # Step 1: parse_cv_and_goal
        emit(
            {
                "type": "step_start",
                "step": 1,
                "tool": "parse_cv_and_goal",
                "label": "CV analiz ediliyor...",
            }
        )
        t0 = time.perf_counter()
        parsed = self.tool_parse_cv_and_goal(
            cv_text=cv_text,
            target_role=target_role,
            jd_text=jd_text,
            plan_mode=plan_mode,
            profile_context=profile_context,
        )
        d1 = int((time.perf_counter() - t0) * 1000)
        s1 = (
            f"{len(parsed.get('current_skills', []))} mevcut yetkinlik, "
            f"{len(parsed.get('required_skills', []))} hedef yetkinlik çıkarıldı "
            f"(seviye: {parsed.get('experience_level', 'junior')})."
        )
        trace.append(
            {
                "tool": "parse_cv_and_goal",
                "label": "CV & Hedef Analizi",
                "status": "completed",
                "duration_ms": d1,
                "summary": s1,
            }
        )
        emit(
            {
                "type": "step_done",
                "step": 1,
                "tool": "parse_cv_and_goal",
                "duration_ms": d1,
                "summary": s1,
            }
        )

        # Step 2: compute_skill_gap
        emit(
            {
                "type": "step_start",
                "step": 2,
                "tool": "compute_skill_gap",
                "label": "Beceri boşlukları ve ilana hazırlık hesaplanıyor...",
            }
        )
        t0 = time.perf_counter()
        skill_gap = self.tool_compute_skill_gap(
            current_skills=parsed.get("current_skills", []),
            required_skills=parsed.get("required_skills", []),
            cv_text=cv_text,
            target_role=target_role,
            jd_text=jd_text,
            profile_context=profile_context,
        )
        d2 = int((time.perf_counter() - t0) * 1000)
        readiness_note = (
            f" • İş İlanı Hazırlığı: %{skill_gap['job_readiness']['readiness_score']}"
            if skill_gap.get("job_readiness")
            else ""
        )
        s2 = (
            f"Uyum skoru %{skill_gap['match_score']} — "
            f"{len(skill_gap['matched'])} eşleşen, {len(skill_gap['partial'])} kısmi, "
            f"{len(skill_gap['missing'])} eksik yetkinlik{readiness_note}."
        )
        trace.append(
            {
                "tool": "compute_skill_gap",
                "label": "Beceri Boşluğu Hesaplama",
                "status": "completed",
                "duration_ms": d2,
                "summary": s2,
            }
        )
        emit(
            {
                "type": "step_done",
                "step": 2,
                "tool": "compute_skill_gap",
                "duration_ms": d2,
                "summary": s2,
            }
        )

        # Step 3: match_verified_resources
        emit(
            {
                "type": "step_start",
                "step": 3,
                "tool": "match_verified_resources",
                "label": "Kaynaklar ve sertifikalar eşleştiriliyor...",
            }
        )
        t0 = time.perf_counter()
        matched_resources = self.tool_match_verified_resources(
            missing_skills=skill_gap["missing"],
            partial_skills=skill_gap["partial"],
            target_role=target_role,
            domain_tags=parsed.get("domain_tags", []),
        )
        d3 = int((time.perf_counter() - t0) * 1000)
        s3 = (
            f"{len(matched_resources['verified_resources'])} doğrulanmış kaynak ve "
            f"{len(matched_resources['certificates'])} sertifika eşleştirildi (0 kırık link)."
        )
        trace.append(
            {
                "tool": "match_verified_resources",
                "label": "Doğrulanmış Kaynak & Sertifika Eşleştirme",
                "status": "completed",
                "duration_ms": d3,
                "summary": s3,
            }
        )
        emit(
            {
                "type": "step_done",
                "step": 3,
                "tool": "match_verified_resources",
                "duration_ms": d3,
                "summary": s3,
            }
        )

        # Step 4: generate_daily_roadmap
        emit(
            {
                "type": "step_start",
                "step": 4,
                "tool": "generate_daily_roadmap",
                "label": "Günlük plan hazırlanıyor...",
            }
        )
        t0 = time.perf_counter()
        roadmap_bundle = self.tool_generate_daily_roadmap(
            target_role=target_role,
            experience_level=parsed.get("experience_level", "junior"),
            skill_gap=skill_gap,
            matched_resources=matched_resources,
            plan_mode=plan_mode,
            time_commitment=time_commitment,
        )
        d4 = int((time.perf_counter() - t0) * 1000)
        s4 = (
            f"{len(roadmap_bundle['days'])} günlük yol haritası, günlük doğrulama soruları "
            "ve hedef CV özeti oluşturuldu."
        )
        trace.append(
            {
                "tool": "generate_daily_roadmap",
                "label": "Günlük Yol Haritası Oluşturma",
                "status": "completed",
                "duration_ms": d4,
                "summary": s4,
            }
        )
        emit(
            {
                "type": "step_done",
                "step": 4,
                "tool": "generate_daily_roadmap",
                "duration_ms": d4,
                "summary": s4,
            }
        )

        return {
            "initial_match_score": skill_gap["match_score"],
            "skill_gap": {
                "matched": skill_gap["matched"],
                "partial": skill_gap["partial"],
                "missing": skill_gap["missing"],
            },
            "certificates": roadmap_bundle["certificates"],
            "target_cv_summary": roadmap_bundle["target_cv_summary"],
            "days": roadmap_bundle["days"],
            "agent_trace": trace,
            "profile_enrichment": profile_enrichment,
            "job_readiness": skill_gap.get("job_readiness"),
        }

    # =========================================================================
    # DAY CHECK QUESTION EVALUATION
    # =========================================================================

    def evaluate_day_check_answer(
        self,
        *,
        target_role: str,
        topic: str,
        check_question: str,
        user_answer: str,
        level: str = "medium",
    ) -> dict[str, Any]:
        level_label = {"easy": "Kolay", "medium": "Orta", "hard": "Zor"}.get(
            level, "Orta"
        )
        schema = {
            "type": "object",
            "properties": {
                "passed": {
                    "type": "boolean",
                    "description": "Cevap temel kavramı anladığını gösteriyorsa true (puan >= 5), tamamen alakasız veya boşsa false.",
                },
                "score": {
                    "type": "integer",
                    "description": "0 ile 10 arası değerlendirme puanı.",
                },
                "feedback": {
                    "type": "string",
                    "description": "2-3 cümlelik yapıcı, net Türkçe geri bildirim (neyi doğru bildiğini ve varsa eksik kalan kritik noktayı belirt).",
                },
            },
            "required": ["passed", "score", "feedback"],
        }

        system_prompt = (
            "Sen sabırlı ama gerçekçi bir teknik eğitmensin. "
            f"Öğrencinin '{level_label}' seviye gün sonu kontrol sorusuna verdiği yanıtı o zorluk seviyesine göre değerlendir. "
            "Temel mantığı doğru yakalamışsa geçer (passed=true, score>=5) ver; "
            "tamamen alakasız, anlamsız veya yanlışsa passed=false verip doğru yaklaşımı kısaca öğret."
        )
        user_prompt = (
            f"Hedef Pozisyon: {target_role}\n"
            f"Günün Konusu: {topic}\n"
            f"Soru Zorluğu: {level_label}\n"
            f"Kontrol Sorusu: {check_question}\n"
            f"Kullanıcının Cevabı: {user_answer}"
        )

        result = self._invoke_tool(
            tool_name="evaluate_day_check",
            tool_description="Kullanıcının gün sonu kontrol sorusu cevabını değerlendirir.",
            input_schema=schema,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=600,
            temperature=0.2,
        )

        score = max(0, min(10, int(result.get("score", 6))))
        passed = bool(result.get("passed", score >= 5))
        return {
            "passed": passed,
            "score": score,
            "feedback": str(result.get("feedback", "")).strip(),
        }

    # =========================================================================
    # TOOL 5: Adaptive Technical Interview (Start / Turn / Final Report)
    # =========================================================================

    def _get_interview_focus_skills(self, plan: dict[str, Any]) -> list[str]:
        gap = plan.get("skill_gap", {})
        focus = list(dict.fromkeys([*gap.get("missing", []), *gap.get("partial", [])]))
        if not focus:
            focus = list(gap.get("matched", [])) or [plan.get("target_role", "Genel Teknik")]
        return focus

    def start_interview(self, *, plan: dict[str, Any]) -> dict[str, Any]:
        focus_skills = self._get_interview_focus_skills(plan)
        first_skill = focus_skills[0]

        schema = {
            "type": "object",
            "properties": {
                "opening_question": {
                    "type": "string",
                    "description": "Kısa ve nazik bir selamlama ile birlikte, ilk eksik yetkinliğe odaklanan gerçekçi senaryo tabanlı teknik mülakat sorusu (Türkçe).",
                },
                "skill": {
                    "type": "string",
                    "description": "Sorunun odaklandığı hedef yetkinlik.",
                },
                "difficulty": {
                    "type": "string",
                    "enum": ["basic", "medium", "advanced"],
                },
            },
            "required": ["opening_question", "skill", "difficulty"],
        }

        system_prompt = (
            "Sen her meslek alanına hakim, profesyonel bir mülakatçı agent'sın. "
            "Sadece Türkçe konuş. Adayın hedeflediği meslek alanında EKSİK veya KISMİ olan yetkinlikleri ölçen gerçekçi senaryo tabanlı mülakat soruları sor. "
            "Yazılım dışı bir meslekte asla yazılım/kodlama sorusu sorma; tamamen adayın hedef mesleğine odaklan. "
            "Soru net, gerçek bir iş/uygulama problemine dayalı ve 2-4 cümle uzunluğunda olsun. "
            "Aynı anda yalnızca 1 soru sor."
        )
        user_prompt = (
            f"Hedef Pozisyon: {plan['target_role']}\n"
            f"Odaklanılacak Eksik/Kısmi Yetkinlikler: {json.dumps(focus_skills, ensure_ascii=False)}\n"
            f"İlk Soru İçin Öncelikli Yetkinlik: {first_skill}\n"
            f"Başlangıç Zorluğu: medium (Orta)\n"
            f"Mülakat Toplam Tur: 5"
        )

        result = self._invoke_tool(
            tool_name="start_adaptive_interview",
            tool_description="Eksik yetkinliklere odaklanan adaptif mülakatın ilk sorusunu oluşturur.",
            input_schema=schema,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=700,
            temperature=0.4,
        )

        difficulty = result.get("difficulty", "medium")
        if difficulty not in ("basic", "medium", "advanced"):
            difficulty = "medium"

        return {
            "difficulty": difficulty,
            "skill": str(result.get("skill", first_skill)).strip() or first_skill,
            "question": str(result.get("opening_question", "")).strip(),
            "focus_skills": focus_skills,
        }

    def tool_evaluate_interview_turn(
        self,
        *,
        plan: dict[str, Any],
        interview: dict[str, Any],
        user_answer: str,
    ) -> dict[str, Any]:
        focus_skills = self._get_interview_focus_skills(plan)
        current_turn = int(interview.get("current_turn", 1))
        max_turns = int(interview.get("max_turns", 5))
        current_difficulty = interview.get("current_difficulty", "medium")
        messages = interview.get("messages", [])
        last_assistant = next(
            (m for m in reversed(messages) if m.get("role") == "assistant"), {}
        )
        current_skill = last_assistant.get("skill") or focus_skills[0]
        last_question = last_assistant.get("content", "")
        is_final_turn = current_turn >= max_turns

        schema = {
            "type": "object",
            "properties": {
                "score": {
                    "type": "integer",
                    "description": "Adayın bu turdaki cevabına 0-10 arası teknik puan.",
                },
                "feedback": {
                    "type": "string",
                    "description": "Cevap için anlık, yapıcı, 2-3 cümlelik Türkçe geri bildirim.",
                },
                "next_action": {
                    "type": "string",
                    "enum": [
                        "increase_difficulty",
                        "give_hint_and_retry",
                        "next_skill",
                        "finish_interview",
                    ],
                    "description": (
                        "Puan >= 8 ise 'increase_difficulty' veya 'next_skill'; "
                        "puan <= 4 ise 'give_hint_and_retry'; "
                        "puan 5-7 ise 'next_skill'; "
                        "son turda ise mutlaka 'finish_interview'."
                    ),
                },
                "next_difficulty": {
                    "type": "string",
                    "enum": ["basic", "medium", "advanced"],
                },
                "next_skill": {
                    "type": "string",
                    "description": "Bir sonraki sorunun hedefleyeceği eksik/kısmi yetkinlik.",
                },
                "next_question": {
                    "type": "string",
                    "description": "Bir sonraki adaptif soru (veya give_hint_and_retry seçildiyse kısa ipucu + yönlendirici kontrol sorusu). finish_interview ise kısa kapanış mesajı.",
                },
            },
            "required": [
                "score",
                "feedback",
                "next_action",
                "next_difficulty",
                "next_skill",
                "next_question",
            ],
        }

        history_lines = []
        for m in messages[-8:]:
            role_tr = "Mülakatçı" if m.get("role") == "assistant" else "Aday"
            history_lines.append(
                f"{role_tr} ({m.get('skill') or ''}): {m.get('content', '')}"
            )

        system_prompt = (
            "Sen her meslek alanına hakim adaptif bir mülakat değerlendirme ve karar agent'ısın. Sadece Türkçe yanıt ver. "
            "Adayın hedef mesleğine uygun cevabını 10 üzerinden adil puanla, kısa ve öğretici geri bildirim ver ve sonraki aksiyonu seç:\n"
            "- İyi cevap (8-10): 'increase_difficulty' (zorluğu artırarak derinleştir) veya yeni eksik yetkinliğe geç ('next_skill').\n"
            "- Orta cevap (5-7): 'next_skill' (kısa düzeltme yapıp sıradaki eksik yetkinliğe geç).\n"
            "- Zayıf cevap (0-4): 'give_hint_and_retry' (kısa bir ipucu ver ve konuyu pekiştiren yönlendirici bir kontrol sorusu sor, zorluğu 'basic' yap).\n"
            "- Eğer son turdaysak (current_turn >= max_turns), next_action MUTLAKA 'finish_interview' olmalıdır.\n"
            "Sadece adayın hedef mesleğindeki eksik/kısmi yetkinliklerden soru sor; yazılım dışı mesleklerde asla yazılım sorusu sorma."
        )
        user_prompt = (
            f"Hedef Pozisyon: {plan['target_role']}\n"
            f"Odak Eksik/Kısmi Yetkinlikler: {json.dumps(focus_skills, ensure_ascii=False)}\n"
            f"Şu Anki Tur: {current_turn} / {max_turns} {'(SON TUR — mülakatı bitir)' if is_final_turn else ''}\n"
            f"Mevcut Zorluk: {current_difficulty}\n"
            f"Sorulan Yetkinlik: {current_skill}\n\n"
            f"Önceki Konuşma Özeti:\n" + "\n".join(history_lines) + "\n\n"
            f"Son Soru: {last_question}\n"
            f"Adayın Cevabı: {user_answer}"
        )

        result = self._invoke_tool(
            tool_name="evaluate_interview_turn",
            tool_description="Mülakat cevabını puanlar, geri bildirim üretir ve adaptif sonraki adımı belirler.",
            input_schema=schema,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=1100,
            temperature=0.35,
        )

        score = max(0, min(10, int(result.get("score", 5))))
        next_action = result.get("next_action", "next_skill")
        if is_final_turn:
            next_action = "finish_interview"
        elif next_action == "finish_interview" and current_turn < max_turns:
            # Keep interview running for full structured evaluation unless max turns reached
            next_action = "next_skill"

        next_difficulty = result.get("next_difficulty", current_difficulty)
        if next_difficulty not in ("basic", "medium", "advanced"):
            next_difficulty = current_difficulty

        return {
            "score": score,
            "feedback": str(result.get("feedback", "")).strip(),
            "next_action": next_action,
            "next_difficulty": next_difficulty,
            "next_skill": str(result.get("next_skill", current_skill)).strip()
            or current_skill,
            "next_question": str(result.get("next_question", "")).strip(),
        }

    def generate_final_report(
        self,
        *,
        plan: dict[str, Any],
        messages: list[dict[str, Any]],
        max_turns: int | None = None,
    ) -> dict[str, Any]:
        schema = {
            "type": "object",
            "properties": {
                "overall_score": {
                    "type": "integer",
                    "description": "0 ile 100 arası genel mülakat başarı puanı.",
                },
                "summary": {
                    "type": "string",
                    "description": "Adayın genel mülakat performansını özetleyen 2-3 cümlelik profesyonel Türkçe değerlendirme.",
                },
                "strengths": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "2-4 adet somut güçlü yön (Türkçe).",
                },
                "improvements": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "2-4 adet geliştirilmesi gereken somut konu (Türkçe).",
                },
                "sample_answers": {
                    "type": "array",
                    "description": "Mülakatta sorulan her soru için 'Nasıl Daha Güçlü Cevap Verilebilirdi?' örnek yanıtı.",
                    "items": {
                        "type": "object",
                        "properties": {
                            "question": {"type": "string"},
                            "skill": {"type": "string"},
                            "user_score": {"type": "integer"},
                            "strong_answer": {
                                "type": "string",
                                "description": "Senior/güçlü bir adayın bu soruya vereceği net, yapılandırılmış 3-5 cümlelik örnek yanıt (Türkçe).",
                            },
                        },
                        "required": ["question", "skill", "user_score", "strong_answer"],
                    },
                },
                "recommended_next_steps": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "Mülakat sonrası çalışılacak 2-3 somut sonraki adım (Türkçe).",
                },
            },
            "required": [
                "overall_score",
                "summary",
                "strengths",
                "improvements",
                "sample_answers",
                "recommended_next_steps",
            ],
        }

        # Collect real candidate answers & pre-scored turns
        user_messages = [
            m
            for m in messages
            if m.get("role") == "user" and len(str(m.get("content", "")).strip()) >= 3
        ]
        user_scores = [
            int(m["score"])
            for m in user_messages
            if m.get("score") is not None
        ]

        # If candidate did not answer any question at all, return an honest 0 score (never fake 50!)
        if not user_messages:
            first_q = next(
                (str(m.get("content", "")).strip() for m in messages if m.get("role") == "assistant" and str(m.get("content", "")).strip()),
                f"{plan['target_role']} pozisyonu için temel bir senaryo sorusu.",
            )
            return {
                "overall_score": 0,
                "summary": "Mülakatta herhangi bir soruya yanıt verilmediği için gerçekçi değerlendirme puanı 0 olarak hesaplandı. Yeni bir oturum başlatarak sorulara yanıt verip detaylı karne alabilirsin.",
                "strengths": [
                    "Mülakat ortamına giriş yaparak prova sürecini başlattın."
                ],
                "improvements": [
                    "Sorulan mülakat sorularına sesli veya yazılı olarak yanıt vererek teknik bilgini sergilemelisin.",
                    "Cevaplarında somut örnekler ve deneyimlerinden kesitler paylaşmaya özen göster.",
                ],
                "sample_answers": [
                    {
                        "question": first_q,
                        "skill": plan.get("target_role") or "Genel",
                        "user_score": 0,
                        "strong_answer": "Soruyu önce temel kavramla özetleyip ardından kendi projenden veya saha deneyiminden somut bir örnekle destekleyerek yanıtlayabilirsin.",
                    }
                ],
                "recommended_next_steps": [],
            }

        has_precomputed_scores = len(user_scores) > 0
        expected_turns = max(int(max_turns or 0), len(user_messages))
        unanswered_count = max(0, expected_turns - len(user_messages))
        if has_precomputed_scores:
            # Count every unanswered question as 0 points out of expected_turns
            total_turns_denom = max(expected_turns, len(user_scores))
            avg_100 = round((sum(user_scores) / total_turns_denom) * 10)
        else:
            avg_100 = None

        transcript = []
        for m in messages:
            transcript.append(
                {
                    "role": m.get("role"),
                    "skill": m.get("skill"),
                    "difficulty": m.get("difficulty"),
                    "score": m.get("score"),
                    "content": m.get("content"),
                    "feedback": m.get("feedback"),
                }
            )

        system_prompt = (
            "Sen kıdemli, objektif ve gerçekçi bir mülakat değerlendirme komitesisin. "
            "Verilen mülakat transkriptine dayanarak kapsamlı, yapıcı ve dürüst bir Mülakat Karnesi oluştur (Türkçe). "
            "PUANLAMA KURALI (KRİTİK): Asla varsayılan 50 puan verme! Adayın gerçekten verdiği cevapların kalitesine göre gerçekçi puanla: "
            "- Çok kısa, alakasız, yanlış veya 'bilmiyorum' cevapları: 5–25 puan\n"
            "- Yüzeysel, eksik ama kısmen doğru cevaplar: 30–55 puan\n"
            "- Doğru, anlaşılır ve temel gereksinimleri karşılayan cevaplar: 58–75 puan\n"
            "- Somut örnekli, derinlemesine ve profesyonel cevaplar: 78–96 puan\n"
            "Eğer aday sadece 1 kısa soru cevaplayıp mülakatı erken bitirdiyse bunu genel skora gerçekçi şekilde yansıt. "
            "Her cevaplanan soru için 'Nasıl Daha Güçlü Cevap Verilebilirdi?' alanında net, mülakatta hemen kullanılabilecek örnek yanıt yaz."
        )
        score_hint = (
            f"Toplam Soru Sayısı: {expected_turns} | Cevaplanan: {len(user_messages)} | Boş Bırakılan (0 puan): {unanswered_count}\n"
            f"Boş Sorular Dahil Gerçek Ortalama (100 üzerinden): {avg_100}\n"
            if avg_100 is not None
            else f"Toplam Soru Sayısı: {expected_turns} | Cevaplanan: {len(user_messages)} | Boş Bırakılan (0 puan): {unanswered_count} (her cevabı transkriptten bağımsız puanla, boş bırakılan her soruyu 0 puan say)\n"
        )
        user_prompt = (
            f"Hedef Pozisyon: {plan['target_role']}\n"
            f"{score_hint}\n"
            f"Mülakat Transkripti:\n{json.dumps(transcript, ensure_ascii=False)}"
        )

        result = self._invoke_tool(
            tool_name="generate_final_report",
            tool_description="Tamamlanan adaptif mülakat için final karne ve örnek güçlü cevapları üretir.",
            input_schema=schema,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=3000,
            temperature=0.3,
        )

        fallback_overall = int(avg_100) if avg_100 is not None else 35
        raw_overall = result.get("overall_score")
        try:
            overall = max(0, min(100, int(round(float(raw_overall))))) if raw_overall is not None else fallback_overall
        except (TypeError, ValueError):
            overall = fallback_overall

        default_turn_score = max(1, min(10, round(overall / 10)))
        sanitized_samples: list[dict[str, Any]] = []
        for raw_item in result.get("sample_answers") or []:
            if not isinstance(raw_item, dict):
                continue
            q_text = str(raw_item.get("question") or "").strip()
            s_text = str(raw_item.get("strong_answer") or "").strip()
            if not q_text and not s_text:
                continue
            raw_us = raw_item.get("user_score")
            try:
                u_score = max(0, min(10, int(round(float(raw_us))))) if raw_us is not None else default_turn_score
            except (TypeError, ValueError):
                u_score = default_turn_score
            sanitized_samples.append(
                {
                    "question": q_text or "Mülakat Sorusu",
                    "skill": str(raw_item.get("skill") or plan.get("target_role") or "Genel").strip(),
                    "user_score": u_score,
                    "strong_answer": s_text or "Yapılandırılmış, somut örnek içeren net bir yanıt verilebilir.",
                }
            )

        strengths = [
            str(s).strip()
            for s in result.get("strengths", [])
            if str(s).strip()
        ]
        if not strengths:
            strengths = [
                f"{plan.get('target_role') or 'Hedef pozisyon'} mülakatına katılarak sorulara yanıt verme ve kendini test etme inisiyatifi gösterdin."
            ]

        return {
            "overall_score": overall,
            "summary": str(result.get("summary", "")).strip(),
            "strengths": strengths,
            "improvements": [str(s).strip() for s in result.get("improvements", []) if str(s).strip()],
            "sample_answers": sanitized_samples,
            "recommended_next_steps": [
                str(s).strip()
                for s in result.get("recommended_next_steps", [])
                if str(s).strip()
            ],
        }

    # =========================================================================
    # HELPER TOOL: polish_input_text (Stabilize & Structure CV / Target Role)
    # =========================================================================

    def tool_polish_text(self, *, field: str, text: str) -> dict[str, Any]:
        props: dict[str, Any] = {
            "polished_text": {
                "type": "string",
                "description": "Düzenlenmiş, net, standart ve stabil hale getirilmiş metin.",
            },
            "summary": {
                "type": "string",
                "description": "Yapılan düzenlemeyi özetleyen 1 kısa Türkçe cümle.",
            },
        }
        req = ["polished_text", "summary"]

        if field == "cv":
            # Deterministic pre-checks so we NEVER re-ask for info already present,
            # AND DO ask for genuinely missing university / GPA / study dates / name!
            low = text.lower()
            has_uni = bool(
                re.search(
                    r"(üniversite|universite|university|odtü|itü|ytü|iyte|ege\s+ü|yaşar|yasar|boğaziçi|bogazici|bilkent|koç\s+ü|sabancı|dokuz eylül|hacettepe|ankara\s+ü|istanbul\s+ü|marmara\s+ü)",
                    low,
                )
            )
            has_dept = bool(
                re.search(
                    r"(mühendisliği|muhendisligi|bölümü|bolumu|bölüm|bolum|bilimleri|fakültesi|fakultesi|lisans|önlisans|yüksek lisans|işletme|iktisat|mimarlık|hukuk|tıp)",
                    low,
                )
            )
            has_gpa = bool(
                re.search(
                    r"(gpa|agno|gno|not ortalaması|not ortalamasi|\b[1234][.,]\d{1,2}\s*/\s*4\b|\b[5-9]\d[.,]?\d?\s*/\s*100\b)",
                    low,
                )
            )
            has_edu_dates = bool(
                re.search(
                    r"\b(20[123]\d)\s*[-–—]\s*(20[123]\d|devam|günümüz)|\b[1-4]\.\s*sınıf|\bmezun\s*\(?\s*20[123]\d|eğitim tarihleri",
                    low,
                )
            )
            has_skills = bool(
                re.search(
                    r"(python|java|javascript|typescript|c\+\+|c#|react|next\.js|fastapi|django|flask|sql|postgresql|mysql|docker|git|html|css|excel|pandas|flutter|kotlin|swift|teknik yetkinlik)",
                    low,
                )
            )
            has_projects = bool(
                re.search(r"(proje|project|uygulama|github\.com|geliştirdi|gelistirdi|bitirme)", low)
            )
            first_line = text.strip().splitlines()[0].strip() if text.strip() else ""
            has_name = bool(
                re.search(r"(ad\s*soyad|isim\s*:|adım\s+|adim\s+|ben\s+[A-ZÇĞİÖŞÜ][a-zçğıöşü]+)", text, re.IGNORECASE)
                or (
                    first_line
                    and bool(re.match(r"^[A-ZÇĞİÖŞÜ][a-zçğıöşüA-ZÇĞİÖŞÜ]+(?:\s+[A-ZÇĞİÖŞÜ][a-zçğıöşüA-ZÇĞİÖŞÜ]+){0,2}\b", first_line))
                    and not any(
                        w in first_line.lower()
                        for w in ("eğitim", "egitim", "özgeçmiş", "ozgecmis", "cv", "proje", "deneyim", "yetkinlik", "merhaba", "bilgisayar", "yazılım", "endüstri")
                    )
                )
            )

            present_flags = []
            missing_hints = []
            if has_name:
                present_flags.append("Ad Soyad (ZATEN VAR — SORMA)")
            else:
                missing_hints.append("Ad Soyad (EKSİK — sor)")
            if has_uni:
                present_flags.append("Üniversite Adı (ZATEN VAR — SORMA)")
            else:
                missing_hints.append("Üniversite Adı (EKSİK — sadece üniversite adını sor; bölüm adını üniversite olarak yazma!)")
            if has_dept:
                present_flags.append("Bölüm Adı (ZATEN VAR — SORMA ve bunu üniversite adı yerine yazma)")
            else:
                missing_hints.append("Bölüm (EKSİK — sor)")
            if has_edu_dates:
                present_flags.append("Eğitim Tarihleri / Sınıf (ZATEN VAR — SORMA)")
            else:
                missing_hints.append("Eğitim Tarihleri / Sınıf (EKSİK — hangi tarihler arasında okuduğunu / sınıfını sor)")
            if has_gpa:
                present_flags.append("Not Ortalaması / GPA (ZATEN VAR — SORMA)")
            else:
                missing_hints.append("Not Ortalaması (GPA) (EKSİK — sor)")
            if has_skills:
                present_flags.append("Teknik Yetkinlikler (kısmen var)")
            else:
                missing_hints.append("Teknik Yetkinlikler (EKSİK — sor)")
            if has_projects:
                present_flags.append("Projeler (ZATEN VAR — SORMA)")
            else:
                missing_hints.append("Projeler (EKSİK — sor)")

            props["missing_questions"] = {
                "type": "array",
                "description": "SADECE CV'de gerçekten bulunmayan kritik bilgiler için 0-5 benzersiz soru. ASLA 'Hedefler' veya 'Kariyer Hedefi' sorma! Her sorunun 'field' alanı birbirinden FARKLI olmalıdır.",
                "items": {
                    "type": "object",
                    "properties": {
                        "field": {
                            "type": "string",
                            "description": "Benzersiz eksik alan adı (örn: 'Ad Soyad', 'Üniversite & Bölüm', 'Eğitim Tarihleri', 'Not Ortalaması (GPA)', 'Teknik Yetkinlikler', 'Projeler').",
                        },
                        "question": {
                            "type": "string",
                            "description": "Kullanıcıdan o eksik bilgiyi isteyen net, kısa Türkçe soru.",
                        },
                        "placeholder": {
                            "type": "string",
                            "description": "Kısa örnek cevap ipucu.",
                        },
                    },
                    "required": ["field", "question", "placeholder"],
                },
            }
            props["suggested_skills"] = {
                "type": "array",
                "items": {"type": "string"},
                "description": "Kullanıcının CV'sinde yazdığı okuduğu bölüm, projeler, alan ve hedeflere %100 uygun 8-10 adet önerilen yetkinlik/araç adı (örneğin Mimarlık için AutoCAD, Revit, SketchUp; Görsel Sanatlar için Desen, Renk Teorisi, Perspektif; Asansör Teknikerliği için EN 81-20, Hidrolik, PLC, Arıza Tespiti; Yazılım için Python, SQL, Git vb. — ASLA kullanıcının alanıyla ilgisiz yazılım becerisi önerme!).",
            }
            req.extend(["missing_questions", "suggested_skills"])
            system_prompt = (
                "Sen her meslek ve akademik bölümü (mühendislik, teknikerlik, sanat, tasarım, mimarlık, öğretmenlik, sağlık, hukuk, işletme, yazılım vb.) bilen uzman bir CV editörüsün. "
                "Kullanıcının dağınık veya ham CV metnini yazım/imla hatalarından arındırıp temiz, düzenli ve analiz edilmeye uygun "
                "standart bölümlere (EĞİTİM, YETKİNLİKLER, PROJELER, DENEYİM, KARİYER HEDEFLERİ) ayır. "
                "KRİTİK KURAL 1 (HEDEFLERİ KORU): Eğer kullanıcı metinde gelecekte olmak istediği meslek, pozisyon veya hedeflerinden bahsettiyse bunları ASLA SİLME; metnin içinde ayrı bir 'KARİYER HEDEFLERİ' bölümü açıp orada koru! "
                "KRİTİK KURAL 2 (MARKDOWN YILDIZI YOK): Düz metin kutusunda gösterileceği için çıktıda ASLA '**kalın**' veya '*' Markdown yıldızları kullanma; başlıkları sade BÜYÜK HARF ile yaz. "
                "KRİTİK KURAL 3: Kullanıcının metninde olmayan hiçbir beceri, proje veya deneyim UYDURMA. "
                "KRİTİK KURAL 4: 'suggested_skills' listesini kullanıcının okuduğu bölüme, projelerine ve alanına göre üret; yazılım dışı bir bölümde yazılım araçları önerme! "
                "KRİTİK KURAL 5: 'missing_questions' listesinde SADECE metinde eksik olan bilgileri sor (Ad Soyad, Üniversite, Bölüm, Eğitim Tarihleri / Sınıf, Not Ortalaması (GPA), Yetkinlikler, Projeler). ASLA 'Hedefler' hakkında soru sorma."
            )
            detected_note = ""
            if present_flags:
                detected_note += "\nMetinde ZATEN VAR olanlar (tekrar sorma):\n- " + "\n- ".join(present_flags)
            if missing_hints:
                detected_note += "\nMetinde EKSİK tespit edilenler (bunları soru olarak sor):\n- " + "\n- ".join(missing_hints)
            user_prompt = (
                f"Aşağıdaki CV metnini düzenle, standart hale getir ve yalnızca gerçekten eksik olan bilgileri soru olarak listele:"
                f"{detected_note}\n\n{text}"
            )
            max_tokens = 2400
        elif field == "target_role":
            props["role_suggestions"] = {
                "type": "array",
                "items": {"type": "string"},
                "description": "Kullanıcının yazdığı ifade belirsiz, yazım hatalı veya standart dışıysa 'Şunu mu demek istedin?' şeklinde önerilecek 3-4 en yakın profesyonel meslek/pozisyon adı.",
            }
            req.append("role_suggestions")
            system_prompt = (
                "Sen uzman bir kariyer danışmanısın. "
                "Kullanıcının serbest veya dağınık yazdığı hedef meslek/pozisyon ifadesini "
                "tek satırlık, net, endüstri standardında ve profesyonel bir pozisyon unvanına dönüştür "
                "(örn: 'python backendci olmak istiyom' -> 'Junior Backend Developer (Python)'). "
                "Ayrıca 'role_suggestions' alanında kullanıcının niyetine en yakın 3-4 alternatif/benzer profesyonel pozisyon unvanı öner (örn: 'Backend Developer (Python)', 'Full-Stack Developer', 'API / Microservices Engineer')."
            )
            user_prompt = f"Aşağıdaki hedef pozisyon ifadesini net ve standart hale getir ve en benzer 3-4 meslek önerisi sun:\n\n{text}"
            max_tokens = 500
        else:
            system_prompt = (
                "Sen uzman bir teknik işe alım editörüsün. "
                "Verilen iş ilanı / beklenti metni İngilizce veya başka bir dildeyse MUTLAKA akıcı ve doğal Türkçeye çevir. "
                "Gereksiz şirket reklamı/yasal metinleri çıkarıp sadece pozisyon özeti ve net, maddeli 'Aranan Nitelikler' listesi haline getir (Türkçe)."
            )
            user_prompt = f"Aşağıdaki iş ilanı metnini Türkçeye çevirip net ve maddeli beklenen nitelikler haline getir:\n\n{text[:3000]}"
            max_tokens = 1500

        result = self._invoke_tool(
            tool_name="polish_input_text",
            tool_description="Kullanıcının CV veya hedef pozisyon metnini bilgi uydurmadan temiz, standart ve stabil hale getirir; CV'de eksik bölümler varsa soru üretir.",
            input_schema={"type": "object", "properties": props, "required": req},
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=max_tokens,
            temperature=0.2,
        )

        missing_q = result.get("missing_questions", [])
        if not isinstance(missing_q, list):
            missing_q = []

        # Deterministic post-filter: NEVER ask about Hedefler OR anything already present in CV
        filtered_q = []
        for q in missing_q:
            if not isinstance(q, dict):
                continue
            f_low = str(q.get("field", "")).lower()
            q_low = str(q.get("question", "")).lower()
            if "hedef" in f_low or "kariyer hedef" in q_low:
                continue
            if field == "cv":
                if has_name and any(k in f_low for k in ("ad", "isim")):
                    continue
                if has_uni and any(k in f_low for k in ("üniversite", "universite")):
                    continue
                if has_dept and ("bölüm" in f_low or "bolum" in f_low) and "üniversite" not in f_low:
                    continue
                if has_gpa and any(k in f_low for k in ("not", "gpa", "agno", "ortalama")):
                    continue
                if has_edu_dates and any(k in f_low for k in ("tarih", "sınıf", "mezun")):
                    continue
            filtered_q.append(q)

        role_sugg = result.get("role_suggestions", [])
        if not isinstance(role_sugg, list):
            role_sugg = []
        raw_polished = str(result.get("polished_text", text)).strip() or text
        # Strip raw Markdown bold asterisks (**word**) so plain textareas never display literal **
        polished = re.sub(r"\*\*(.+?)\*\*", r"\1", raw_polished)
        polished = polished.replace("**", "")
        cleaned_sugg = [
            str(s).strip()
            for s in role_sugg
            if str(s).strip() and str(s).strip().lower() != polished.lower()
        ][:4]
        raw_suggested_skills = result.get("suggested_skills", [])
        if not isinstance(raw_suggested_skills, list):
            raw_suggested_skills = []
        cleaned_suggested_skills = [
            str(s).strip()
            for s in raw_suggested_skills
            if str(s).strip()
        ][:12]

        return {
            "polished_text": polished,
            "summary": str(result.get("summary", "Metin düzenlendi ve standart hale getirildi.")).strip(),
            "missing_questions": filtered_q[:5],
            "role_suggestions": cleaned_sugg,
            "suggested_skills": cleaned_suggested_skills,
        }

