"""SQLite database initialization and data access helpers for PathForge."""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator

from config import get_settings

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS plans (
    id TEXT PRIMARY KEY,
    target_role TEXT NOT NULL,
    cv_text TEXT NOT NULL,
    jd_text TEXT,
    plan_mode TEXT NOT NULL,
    time_commitment TEXT NOT NULL,
    initial_match_score INTEGER,
    current_match_score INTEGER,
    skill_gap_json TEXT NOT NULL,
    certificates_json TEXT NOT NULL,
    target_cv_summary_json TEXT,
    agent_trace_json TEXT DEFAULT '[]',
    github_url TEXT DEFAULT '',
    linkedin_url TEXT DEFAULT '',
    profile_enrichment_json TEXT DEFAULT '{}',
    job_readiness_json TEXT DEFAULT '{}',
    roadmap_status TEXT DEFAULT 'ready',
    target_days INTEGER DEFAULT 7,
    experience_level TEXT DEFAULT 'junior',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS roadmap_days (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id TEXT NOT NULL,
    day_number INTEGER NOT NULL,
    topic TEXT NOT NULL,
    estimated_minutes INTEGER,
    tasks_json TEXT NOT NULL,
    resources_json TEXT NOT NULL,
    check_question TEXT NOT NULL,
    check_questions_json TEXT DEFAULT '[]',
    check_results_json TEXT DEFAULT '{}',
    user_check_answer TEXT,
    check_feedback TEXT,
    is_completed BOOLEAN DEFAULT 0,
    FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE CASCADE,
    UNIQUE (plan_id, day_number)
);

CREATE TABLE IF NOT EXISTS interviews (
    id TEXT PRIMARY KEY,
    plan_id TEXT NOT NULL,
    status TEXT DEFAULT 'active',
    current_difficulty TEXT DEFAULT 'medium',
    current_turn INTEGER DEFAULT 0,
    max_turns INTEGER DEFAULT 5,
    messages_json TEXT NOT NULL,
    final_score INTEGER,
    final_report_json TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_roadmap_days_plan_id ON roadmap_days(plan_id);
CREATE INDEX IF NOT EXISTS idx_interviews_plan_id ON interviews(plan_id);
"""


def get_db_path() -> Path:
    db_path = get_settings().database_path
    db_path.parent.mkdir(parents=True, exist_ok=True)
    return db_path


@contextmanager
def get_connection(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    path = db_path or get_db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: Path | None = None) -> None:
    with get_connection(db_path) as conn:
        conn.executescript(SCHEMA_SQL)
        # Ensure agent_trace_json column exists if DB was created with minimal schema
        cols = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(plans)").fetchall()
        }
        if "agent_trace_json" not in cols:
            conn.execute(
                "ALTER TABLE plans ADD COLUMN agent_trace_json TEXT DEFAULT '[]'"
            )
        if "github_url" not in cols:
            conn.execute(
                "ALTER TABLE plans ADD COLUMN github_url TEXT DEFAULT ''"
            )
        if "linkedin_url" not in cols:
            conn.execute(
                "ALTER TABLE plans ADD COLUMN linkedin_url TEXT DEFAULT ''"
            )
        if "profile_enrichment_json" not in cols:
            conn.execute(
                "ALTER TABLE plans ADD COLUMN profile_enrichment_json TEXT DEFAULT '{}'"
            )
        if "job_readiness_json" not in cols:
            conn.execute(
                "ALTER TABLE plans ADD COLUMN job_readiness_json TEXT DEFAULT '{}'"
            )
        if "roadmap_status" not in cols:
            conn.execute(
                "ALTER TABLE plans ADD COLUMN roadmap_status TEXT DEFAULT 'ready'"
            )
        if "target_days" not in cols:
            conn.execute(
                "ALTER TABLE plans ADD COLUMN target_days INTEGER DEFAULT 7"
            )
        if "experience_level" not in cols:
            conn.execute(
                "ALTER TABLE plans ADD COLUMN experience_level TEXT DEFAULT 'junior'"
            )
        day_cols = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(roadmap_days)").fetchall()
        }
        if "check_questions_json" not in day_cols:
            conn.execute(
                "ALTER TABLE roadmap_days ADD COLUMN check_questions_json TEXT DEFAULT '[]'"
            )
        if "check_results_json" not in day_cols:
            conn.execute(
                "ALTER TABLE roadmap_days ADD COLUMN check_results_json TEXT DEFAULT '{}'"
            )


def _safe_json_loads(raw: str | None, default: Any) -> Any:
    if not raw:
        return default
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return default


def create_plan(
    *,
    plan_id: str,
    target_role: str,
    cv_text: str,
    jd_text: str | None,
    plan_mode: str,
    time_commitment: str,
    initial_match_score: int,
    skill_gap: dict[str, Any],
    certificates: list[dict[str, Any]],
    target_cv_summary: dict[str, Any],
    days: list[dict[str, Any]],
    agent_trace: list[dict[str, Any]],
    github_url: str = "",
    linkedin_url: str = "",
    profile_enrichment: dict[str, Any] | None = None,
    job_readiness: dict[str, Any] | None = None,
    roadmap_status: str = "ready",
    target_days: int = 7,
    experience_level: str = "junior",
    db_path: Path | None = None,
) -> None:
    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT INTO plans (
                id, target_role, cv_text, jd_text, plan_mode, time_commitment,
                initial_match_score, current_match_score, skill_gap_json,
                certificates_json, target_cv_summary_json, agent_trace_json,
                github_url, linkedin_url, profile_enrichment_json, job_readiness_json,
                roadmap_status, target_days, experience_level
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                plan_id,
                target_role,
                cv_text,
                jd_text or "",
                plan_mode,
                time_commitment,
                initial_match_score,
                initial_match_score,
                json.dumps(skill_gap, ensure_ascii=False),
                json.dumps(certificates, ensure_ascii=False),
                json.dumps(target_cv_summary, ensure_ascii=False),
                json.dumps(agent_trace, ensure_ascii=False),
                github_url or "",
                linkedin_url or "",
                json.dumps(profile_enrichment or {}, ensure_ascii=False),
                json.dumps(job_readiness or {}, ensure_ascii=False),
                roadmap_status,
                int(target_days),
                experience_level or "junior",
            ),
        )
        for day in days:
            conn.execute(
                """
                INSERT INTO roadmap_days (
                    plan_id, day_number, topic, estimated_minutes,
                    tasks_json, resources_json, check_question, check_questions_json, is_completed
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
                """,
                (
                    plan_id,
                    int(day["day_number"]),
                    day["topic"],
                    int(day.get("estimated_minutes", 60)),
                    json.dumps(day.get("tasks", []), ensure_ascii=False),
                    json.dumps(day.get("resources", []), ensure_ascii=False),
                    day["check_question"],
                    json.dumps(day.get("check_questions", []), ensure_ascii=False),
                ),
            )


def get_plan(plan_id: str, db_path: Path | None = None) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM plans WHERE id = ?", (plan_id,)
        ).fetchone()
        if row is None:
            return None

        day_rows = conn.execute(
            """
            SELECT * FROM roadmap_days
            WHERE plan_id = ?
            ORDER BY day_number ASC
            """,
            (plan_id,),
        ).fetchall()

        latest_interview = conn.execute(
            """
            SELECT id, status, final_score, current_turn, max_turns, created_at
            FROM interviews
            WHERE plan_id = ?
            ORDER BY created_at DESC
            LIMIT 1
            """,
            (plan_id,),
        ).fetchone()

    days = []
    for d in day_rows:
        cq_list = _safe_json_loads(d["check_questions_json"], [])
        if not cq_list:
            cq_list = [
                {
                    "level": "easy",
                    "question": f"{d['topic']} konusunun temel amacını ve nerede kullanıldığını kısaca açıkla.",
                },
                {"level": "medium", "question": d["check_question"]},
                {
                    "level": "hard",
                    "question": f"{d['topic']} ile gerçek bir üretim senaryosunda karşılaşabileceğin bir performans veya mimari sorunu nasıl çözersin?",
                },
            ]
        days.append(
            {
                "day_number": d["day_number"],
                "topic": d["topic"],
                "estimated_minutes": d["estimated_minutes"],
                "tasks": _safe_json_loads(d["tasks_json"], []),
                "resources": _safe_json_loads(d["resources_json"], []),
                "check_question": d["check_question"],
                "check_questions": cq_list,
                "check_results": _safe_json_loads(d["check_results_json"], {}),
                "user_check_answer": d["user_check_answer"],
                "check_feedback": d["check_feedback"],
                "is_completed": bool(d["is_completed"]),
            }
        )

    completed_days = sum(1 for d in days if d["is_completed"])
    total_days = len(days)

    return {
        "id": row["id"],
        "target_role": row["target_role"],
        "cv_text": row["cv_text"],
        "jd_text": row["jd_text"] or "",
        "plan_mode": row["plan_mode"],
        "time_commitment": row["time_commitment"],
        "initial_match_score": row["initial_match_score"] or 0,
        "current_match_score": row["current_match_score"] or 0,
        "completed_days": completed_days,
        "total_days": total_days,
        "skill_gap": _safe_json_loads(
            row["skill_gap_json"], {"matched": [], "partial": [], "missing": []}
        ),
        "certificates": _safe_json_loads(row["certificates_json"], []),
        "target_cv_summary": _safe_json_loads(
            row["target_cv_summary_json"],
            {"headline": "", "added_skills": [], "added_certificates": [], "cv_bullets": []},
        ),
        "agent_trace": _safe_json_loads(row["agent_trace_json"], []),
        "github_url": row["github_url"] or "",
        "linkedin_url": row["linkedin_url"] or "",
        "profile_enrichment": _safe_json_loads(row["profile_enrichment_json"], {}),
        "job_readiness": _safe_json_loads(row["job_readiness_json"], None) or None,
        "roadmap_status": row["roadmap_status"] or "ready",
        "target_days": int(row["target_days"] or (7 if row["plan_mode"] == "short" else 30)),
        "experience_level": row["experience_level"] or "junior",
        "days": days,
        "latest_interview": dict(latest_interview) if latest_interview else None,
        "created_at": row["created_at"],
    }


def save_plan_roadmap(
    *,
    plan_id: str,
    days: list[dict[str, Any]],
    certificates: list[dict[str, Any]],
    target_cv_summary: dict[str, Any],
    agent_trace: list[dict[str, Any]],
    db_path: Path | None = None,
) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        exists = conn.execute(
            "SELECT 1 FROM plans WHERE id = ?", (plan_id,)
        ).fetchone()
        if exists is None:
            return None

        conn.execute("DELETE FROM roadmap_days WHERE plan_id = ?", (plan_id,))
        for day in days:
            conn.execute(
                """
                INSERT INTO roadmap_days (
                    plan_id, day_number, topic, estimated_minutes,
                    tasks_json, resources_json, check_question, check_questions_json, is_completed
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
                """,
                (
                    plan_id,
                    int(day["day_number"]),
                    day["topic"],
                    int(day.get("estimated_minutes", 60)),
                    json.dumps(day.get("tasks", []), ensure_ascii=False),
                    json.dumps(day.get("resources", []), ensure_ascii=False),
                    day["check_question"],
                    json.dumps(day.get("check_questions", []), ensure_ascii=False),
                ),
            )

        conn.execute(
            """
            UPDATE plans
            SET certificates_json = ?,
                target_cv_summary_json = ?,
                agent_trace_json = ?,
                roadmap_status = 'ready'
            WHERE id = ?
            """,
            (
                json.dumps(certificates, ensure_ascii=False),
                json.dumps(target_cv_summary, ensure_ascii=False),
                json.dumps(agent_trace, ensure_ascii=False),
                plan_id,
            ),
        )
    return get_plan(plan_id, db_path=db_path)


def complete_roadmap_day(
    *,
    plan_id: str,
    day_number: int,
    user_answer: str,
    feedback: str,
    passed: bool,
    level: str = "medium",
    score: int = 7,
    db_path: Path | None = None,
) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        plan_row = conn.execute(
            "SELECT initial_match_score, current_match_score FROM plans WHERE id = ?",
            (plan_id,),
        ).fetchone()
        if plan_row is None:
            return None

        day_row = conn.execute(
            "SELECT * FROM roadmap_days WHERE plan_id = ? AND day_number = ?",
            (plan_id, day_number),
        ).fetchone()
        if day_row is None:
            return None

        check_results = _safe_json_loads(day_row["check_results_json"], {})
        if not isinstance(check_results, dict):
            check_results = {}
        check_results[level] = {
            "answer": user_answer,
            "score": int(score),
            "passed": bool(passed),
            "feedback": feedback,
        }

        any_passed = any(
            isinstance(v, dict) and v.get("passed") for v in check_results.values()
        )
        new_completed = 1 if (passed or any_passed or bool(day_row["is_completed"])) else 0
        conn.execute(
            """
            UPDATE roadmap_days
            SET user_check_answer = ?, check_feedback = ?, check_results_json = ?, is_completed = ?
            WHERE plan_id = ? AND day_number = ?
            """,
            (
                user_answer,
                feedback,
                json.dumps(check_results, ensure_ascii=False),
                new_completed,
                plan_id,
                day_number,
            ),
        )

        # Recompute current_match_score proportionally toward target (~92-95 max via roadmap)
        counts = conn.execute(
            """
            SELECT COUNT(*) AS total, SUM(CASE WHEN is_completed = 1 THEN 1 ELSE 0 END) AS done
            FROM roadmap_days
            WHERE plan_id = ?
            """,
            (plan_id,),
        ).fetchone()
        total = max(int(counts["total"] or 1), 1)
        done = int(counts["done"] or 0)
        initial = int(plan_row["initial_match_score"] or 40)
        target_cap = min(96, max(initial + 25, 92))
        updated_score = round(initial + (target_cap - initial) * (done / total))
        updated_score = max(initial, min(98, updated_score))

        conn.execute(
            "UPDATE plans SET current_match_score = ? WHERE id = ?",
            (updated_score, plan_id),
        )

    return {
        "plan_id": plan_id,
        "day_number": day_number,
        "level": level,
        "passed": passed,
        "is_completed": bool(new_completed),
        "check_feedback": feedback,
        "check_results": check_results,
        "current_match_score": updated_score,
        "completed_days": done,
        "total_days": total,
    }


def create_interview(
    *,
    interview_id: str,
    plan_id: str,
    current_difficulty: str,
    max_turns: int,
    messages: list[dict[str, Any]],
    db_path: Path | None = None,
) -> dict[str, Any]:
    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT INTO interviews (
                id, plan_id, status, current_difficulty, current_turn,
                max_turns, messages_json
            ) VALUES (?, ?, 'active', ?, 1, ?, ?)
            """,
            (
                interview_id,
                plan_id,
                current_difficulty,
                max_turns,
                json.dumps(messages, ensure_ascii=False),
            ),
        )
    result = get_interview(interview_id, db_path=db_path)
    assert result is not None
    return result


def get_interview(
    interview_id: str, db_path: Path | None = None
) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM interviews WHERE id = ?", (interview_id,)
        ).fetchone()
        if row is None:
            return None

    return {
        "id": row["id"],
        "plan_id": row["plan_id"],
        "status": row["status"],
        "current_difficulty": row["current_difficulty"],
        "current_turn": row["current_turn"],
        "max_turns": row["max_turns"],
        "messages": _safe_json_loads(row["messages_json"], []),
        "final_score": row["final_score"],
        "final_report": _safe_json_loads(row["final_report_json"], None),
        "created_at": row["created_at"],
    }


def update_interview(
    *,
    interview_id: str,
    status: str,
    current_difficulty: str,
    current_turn: int,
    messages: list[dict[str, Any]],
    final_score: int | None = None,
    final_report: dict[str, Any] | None = None,
    db_path: Path | None = None,
) -> dict[str, Any]:
    with get_connection(db_path) as conn:
        conn.execute(
            """
            UPDATE interviews
            SET status = ?,
                current_difficulty = ?,
                current_turn = ?,
                messages_json = ?,
                final_score = ?,
                final_report_json = ?
            WHERE id = ?
            """,
            (
                status,
                current_difficulty,
                current_turn,
                json.dumps(messages, ensure_ascii=False),
                final_score,
                json.dumps(final_report, ensure_ascii=False)
                if final_report is not None
                else None,
                interview_id,
            ),
        )
    result = get_interview(interview_id, db_path=db_path)
    assert result is not None
    return result
