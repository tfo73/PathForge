"""End-to-end backend tests covering database, catalog anti-hallucination, PDF validation, and API endpoints."""

from __future__ import annotations

import os
import sys
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import database as db  # noqa: E402
from agent import PathForgeAgent  # noqa: E402
from config import get_settings  # noqa: E402
from main import app  # noqa: E402
from pdf_utils import PDFValidationError, extract_text_from_pdf  # noqa: E402


@pytest.fixture()
def test_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    db_file = tmp_path / "test_pathforge.db"
    monkeypatch.setenv("DATABASE_PATH", str(db_file))
    monkeypatch.setenv("LLM_API_KEY", "")
    get_settings.cache_clear()
    db.init_db(db_file)
    with TestClient(app) as client:
        yield client
    get_settings.cache_clear()


def test_health_and_demo_endpoints(test_client: TestClient) -> None:
    res = test_client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["catalog_skills_count"] >= 20
    assert body["catalog_certificates_count"] >= 10
    assert body["llm_configured"] is False

    demo = test_client.get("/api/demo-data")
    assert demo.status_code == 200
    demo_body = demo.json()
    assert "Junior Backend Developer" in demo_body["target_role"]
    assert len(demo_body["cv_text"]) > 200


def test_pdf_validation_rejects_bad_files() -> None:
    with pytest.raises(PDFValidationError):
        extract_text_from_pdf(b"", filename="empty.pdf")

    with pytest.raises(PDFValidationError):
        extract_text_from_pdf(b"not a pdf", filename="cv.txt")

    with pytest.raises(PDFValidationError):
        extract_text_from_pdf(b"plain text disguised", filename="fake.pdf")

    with pytest.raises(PDFValidationError):
        extract_text_from_pdf(b"%PDF-1.4" + b"a" * (6 * 1024 * 1024), filename="big.pdf", max_size_bytes=5 * 1024 * 1024)


def test_unconfigured_llm_returns_503_not_fake_data(test_client: TestClient) -> None:
    res = test_client.post(
        "/api/plans/generate",
        data={
            "target_role": "Junior Backend Developer",
            "cv_text": "Python, Git ve SQLite bilgisine sahip 2. sınıf bilgisayar mühendisliği öğrencisiyim.",
            "plan_mode": "short",
            "time_commitment": "2h",
        },
    )
    assert res.status_code == 503
    assert "Claude API" in res.json()["detail"]


def test_verified_resource_matcher_zero_hallucination() -> None:
    agent = PathForgeAgent()
    matched = agent.tool_match_verified_resources(
        missing_skills=["FastAPI", "Docker", "PostgreSQL İndeksleme", "JWT Güvenliği", "NicheUnknownTech"],
        partial_skills=["Pytest"],
        target_role="Junior Backend Developer",
        domain_tags=["backend", "python", "docker"],
    )
    assert len(matched["verified_resources"]) >= 4
    assert 2 <= len(matched["certificates"]) <= 4
    for res in matched["verified_resources"]:
        assert res["url"].startswith("https://")
        assert res["verified"] is True


def test_full_agentic_pipeline_and_interview_flow(
    test_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def fake_invoke_tool(self: PathForgeAgent, **kwargs: Any) -> dict[str, Any]:
        tool = kwargs["tool_name"]
        if tool == "parse_cv_and_goal":
            return {
                "current_skills": ["Python", "Git", "SQLite", "Flask"],
                "experience_level": "student",
                "required_skills": ["Python", "FastAPI", "PostgreSQL", "Docker", "JWT", "Pytest"],
                "domain_tags": ["backend", "python", "docker", "sql"],
                "candidate_summary": "Python temeli olan 2. sınıf öğrencisi.",
            }
        if tool == "compute_skill_gap":
            return {
                "matched": ["Python"],
                "partial": ["SQLite / SQL"],
                "missing": ["FastAPI", "PostgreSQL", "Docker", "JWT", "Pytest"],
                "gap_rationale": "Backend üretim araçlarında geliştirme gerekiyor.",
            }
        if tool == "generate_daily_roadmap":
            # Intentionally inject a bogus URL on day 1 to prove anti-hallucination whitelist works!
            return {
                "days": [
                    {
                        "day_number": i,
                        "topic": f"Gün {i}: Backend Odak Konusu",
                        "focus_skill": "FastAPI" if i == 1 else "Docker",
                        "estimated_minutes": 90,
                        "tasks": ["Pratik uygulama geliştir", "Örnek endpoint yaz"],
                        "resource_urls": [
                            "https://fake-hallucinated-url.invalid/404" if i == 1 else "https://docs.docker.com/get-started/"
                        ],
                        "check_question": f"Gün {i} kontrol sorusu nedir?",
                    }
                    for i in range(1, 8)
                ],
                "certificate_reasons": [],
                "target_cv_summary": {
                    "headline": "Python & FastAPI Backend Geliştirici Adayı",
                    "added_skills": ["FastAPI", "Docker", "PostgreSQL", "Pytest"],
                    "added_certificates": ["Postman API Fundamentals Student Expert"],
                    "cv_bullets": [
                        "FastAPI ve PostgreSQL ile dokümante edilmiş REST API geliştirdi.",
                        "Docker Compose ile servisleri konteynerleştirdi.",
                    ],
                },
            }
        if tool == "evaluate_day_check":
            return {
                "passed": True,
                "score": 8,
                "feedback": "Pydantic doğrulama ve bağımlılık enjeksiyonu mantığını doğru açıkladın.",
            }
        if tool == "start_adaptive_interview":
            return {
                "opening_question": "FastAPI'de Pydantic şemaları ile istek doğrulamasını nasıl tasarlarsın?",
                "skill": "FastAPI",
                "difficulty": "medium",
            }
        if tool == "evaluate_interview_turn":
            return {
                "score": 8,
                "feedback": "Güçlü bir başlangıç! Hata yanıt kodlarını da belirtmen harika.",
                "next_action": "increase_difficulty",
                "next_difficulty": "advanced",
                "next_skill": "Docker",
                "next_question": "Multi-stage Dockerfile ile imaj boyutunu nasıl küçültürsün?",
            }
        if tool == "generate_final_report":
            return {
                "overall_score": 82,
                "summary": "Eksik yetkinliklerde güçlü bir kavrayış sergiledin.",
                "strengths": ["Net teknik iletişim", "Doğru API tasarım yaklaşımı"],
                "improvements": ["Docker güvenlik katmanları", "PostgreSQL EXPLAIN ANALYZE"],
                "sample_answers": [
                    {
                        "question": "FastAPI doğrulama sorusu",
                        "skill": "FastAPI",
                        "user_score": 8,
                        "strong_answer": "BaseModel ile alan tipleri ve Field kısıtlamaları tanımlanır.",
                    }
                ],
                "recommended_next_steps": ["Docker multi-stage build pratiği yap."],
            }
        raise AssertionError(f"Unexpected tool: {tool}")

    monkeypatch.setattr(PathForgeAgent, "_invoke_tool", fake_invoke_tool)

    # 1. Generate plan
    gen = test_client.post(
        "/api/plans/generate",
        data={
            "target_role": "Junior Backend Developer",
            "cv_text": "Python, Flask, Git ve SQLite ile projeler geliştiren 2. sınıf öğrencisi.",
            "plan_mode": "short",
            "time_commitment": "2h",
        },
    )
    assert gen.status_code == 200
    plan_id = gen.json()["plan_id"]
    assert gen.json()["total_days"] == 7
    assert len(gen.json()["agent_trace"]) == 4

    # 2. Fetch plan and verify anti-hallucination stripped the fake URL on day 1
    plan_res = test_client.get(f"/api/plans/{plan_id}")
    assert plan_res.status_code == 200
    plan_data = plan_res.json()
    assert len(plan_data["days"]) == 7
    day1_urls = [r["url"] for r in plan_data["days"][0]["resources"]]
    assert all("fake-hallucinated-url.invalid" not in u for u in day1_urls)
    assert all(u.startswith("https://") for u in day1_urls)
    initial_score = plan_data["current_match_score"]

    # 3. Complete Day 1 and verify score increases
    comp = test_client.post(
        f"/api/plans/{plan_id}/days/1/complete",
        json={"answer": "Pydantic BaseModel kullanarak tipleri ve kısıtlamaları otomatik doğrularız."},
    )
    assert comp.status_code == 200
    comp_data = comp.json()
    assert comp_data["is_completed"] is True
    assert comp_data["completed_days"] == 1
    assert comp_data["current_match_score"] > initial_score

    # 4. Start adaptive interview
    iv = test_client.post(f"/api/plans/{plan_id}/interview/start")
    assert iv.status_code == 200
    interview_id = iv.json()["id"]
    assert iv.json()["status"] == "active"
    assert iv.json()["current_turn"] == 1

    # 5. Play 5 turns until completion and final report generation
    for turn in range(1, 6):
        turn_res = test_client.post(
            f"/api/interviews/{interview_id}/turn",
            json={"answer": f"Tur {turn} için detaylı teknik cevabım ve mimari açıklamam."},
        )
        assert turn_res.status_code == 200
        state = turn_res.json()["interview"]
        if turn < 5:
            assert state["status"] == "active"
            assert state["current_turn"] == turn + 1
        else:
            assert state["status"] == "completed"
            assert state["final_score"] == 82
            assert state["final_report"] is not None
            assert len(state["final_report"]["sample_answers"]) >= 1

    # 6. Fetch completed interview
    final_get = test_client.get(f"/api/interviews/{interview_id}")
    assert final_get.status_code == 200
    assert final_get.json()["status"] == "completed"


def test_profile_url_parsing_and_job_readiness(
    test_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    from profile_fetcher import extract_github_username, extract_linkedin_slug

    assert extract_github_username("https://github.com/octocat") == "octocat"
    assert extract_github_username("https://evil.com/octocat") is None
    assert extract_linkedin_slug("https://www.linkedin.com/in/emre-kaya-123/")[0] == "emre-kaya-123"
    assert extract_linkedin_slug("https://evil.com/in/emre") is None

    def fake_invoke_tool(self: PathForgeAgent, **kwargs: Any) -> dict[str, Any]:
        tool = kwargs["tool_name"]
        if tool == "polish_input_text":
            return {
                "polished_text": "Junior Backend Developer (Python)",
                "summary": "Hedef pozisyon standart hale getirildi.",
            }
        if tool == "parse_cv_and_goal":
            return {
                "current_skills": ["Python", "Git", "FastAPI"],
                "experience_level": "student",
                "required_skills": ["Python", "FastAPI", "PostgreSQL", "Docker"],
                "domain_tags": ["backend", "python"],
                "candidate_summary": "Python ve FastAPI bilen aday.",
            }
        if tool == "compute_skill_gap":
            return {
                "matched": ["Python", "FastAPI"],
                "partial": [],
                "missing": ["PostgreSQL", "Docker"],
                "gap_rationale": "Veritabanı ve konteyner eksikleri var.",
                "jd_matched_requirements": ["Python ile REST API", "Git kullanımı"],
                "jd_missing_requirements": ["PostgreSQL indeksleme", "Docker Compose"],
                "jd_readiness_summary": "İlanın temel gereksinimlerinin yarısını karşılıyorsun.",
            }
        if tool == "generate_daily_roadmap":
            return {
                "days": [
                    {
                        "day_number": i,
                        "topic": f"Gün {i}",
                        "focus_skill": "Docker",
                        "estimated_minutes": 60,
                        "tasks": ["Uygulama"],
                        "resource_urls": ["https://docs.docker.com/get-started/"],
                        "check_question": "Soru?",
                    }
                    for i in range(1, 8)
                ],
                "certificate_reasons": [],
                "target_cv_summary": {
                    "headline": "Backend Developer",
                    "added_skills": ["Docker", "PostgreSQL"],
                    "added_certificates": [],
                    "cv_bullets": ["Docker ile deploy yaptı."],
                },
            }
        raise AssertionError(f"Unexpected tool: {tool}")

    monkeypatch.setattr(PathForgeAgent, "_invoke_tool", fake_invoke_tool)

    # Test AI polish endpoint
    pol = test_client.post(
        "/api/ai/polish",
        json={"field": "target_role", "text": "python backendci olmak istiyom"},
    )
    assert pol.status_code == 200
    assert pol.json()["polished_text"] == "Junior Backend Developer (Python)"

    # Test plan generation with JD produces job_readiness percentage
    gen = test_client.post(
        "/api/plans/generate",
        data={
            "target_role": "Junior Backend Developer (Python)",
            "cv_text": "Python, FastAPI ve Git ile projeler geliştiren bilgisayar mühendisliği öğrencisi.",
            "jd_text": "Arananlar: Python ile REST API, Git, PostgreSQL indeksleme ve Docker Compose.",
            "plan_mode": "short",
            "time_commitment": "2h",
        },
    )
    assert gen.status_code == 200
    plan_id = gen.json()["plan_id"]
    detail = test_client.get(f"/api/plans/{plan_id}").json()
    assert detail["job_readiness"] is not None
    assert detail["job_readiness"]["has_job_description"] is True
    assert 0 < detail["job_readiness"]["readiness_score"] < 100
    assert len(detail["job_readiness"]["matched_requirements"]) == 2
    assert len(detail["job_readiness"]["missing_requirements"]) == 2


def test_non_tech_art_teacher_never_gets_tech_certificates() -> None:
    agent = PathForgeAgent()
    matched = agent.tool_match_verified_resources(
        missing_skills=["Pedagoji & Sınıf Yönetimi", "Sanat Tarihi", "Renk Teorisi", "Atölye Yönetimi"],
        partial_skills=["Desen & Perspektif"],
        target_role="Görsel Sanatlar Öğretmeni",
        domain_tags=["art", "teaching", "education"],
        recommended_cert_topics=["Pedagojik Formasyon Sertifikası"],
    )
    assert len(matched["certificates"]) >= 2
    cert_names = " ".join(c["name"].lower() for c in matched["certificates"])
    for forbidden in ("aws", "docker", "kubernetes", "ai agents", "python", "azure", "mongodb"):
        assert forbidden not in cert_names, f"Unexpected tech cert for Art Teacher: {cert_names}"

    res_urls = [r["url"] for r in matched["verified_resources"]]
    assert len(res_urls) >= 2
    assert all("learn.microsoft.com" not in u for u in res_urls)


def test_elevator_technician_never_gets_art_or_software_resources() -> None:
    agent = PathForgeAgent()
    matched = agent.tool_match_verified_resources(
        missing_skills=[
            "EN 81-20 Güvenlik Standartları",
            "Elektronik Kontrol Kartı Arıza Tespiti",
            "Asansör Mekanik Bakım ve Montaj",
            "Hidrolik ve Elektrik Devre Şemaları",
        ],
        partial_skills=["İş Sağlığı ve Güvenliği Eğitimi"],
        target_role="Asansör Teknikeri",
        domain_tags=["elevator", "electrical", "mechanical", "maintenance"],
        recommended_cert_topics=["MYK Asansör Bakım ve Onarımcı (Seviye 4)"],
    )
    all_titles = " ".join(r["title"].lower() for r in matched["verified_resources"])
    all_urls = " ".join(r["url"].lower() for r in matched["verified_resources"])
    for forbidden in ("drawabox", "proko", "smarthistory", "sanat", "resim", "çizim", "git", "github", "docker", "python"):
        assert forbidden not in all_titles, f"Unrelated resource leaked into elevator technician: {all_titles}"
        assert forbidden not in all_urls, f"Unrelated URL leaked into elevator technician: {all_urls}"
    cert_names = " ".join(c["name"].lower() for c in matched["certificates"])
    for forbidden in ("art", "sanat", "moma", "pedagoji", "aws", "docker", "python", "ai"):
        assert forbidden not in cert_names, f"Unrelated cert leaked into elevator technician: {cert_names}"


def test_ssrf_defense_blocks_private_and_internal_urls(test_client: TestClient) -> None:
    blocked_urls = [
        "http://127.0.0.1/api/health",
        "http://localhost:8000/api/health",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.1/admin",
        "http://172.17.0.1:8000/",
        "http://192.168.1.1/",
        "file:///etc/passwd",
        "https://example.com:8080/internal",
    ]
    for bad_url in blocked_urls:
        res = test_client.post("/api/jobs/from-url", json={"url": bad_url})
        assert res.status_code == 400, f"SSRF URL was NOT blocked: {bad_url} -> {res.status_code}"




