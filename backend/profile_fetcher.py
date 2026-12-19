"""Safe, public profile enrichment fetcher for GitHub (REST API) and LinkedIn (public metadata)."""

from __future__ import annotations

import html
import re
from typing import Any
from urllib.parse import urlparse

import httpx

GITHUB_USERNAME_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$")
LINKEDIN_SLUG_RE = re.compile(r"^[A-Za-z0-9\-_%]+$")


def extract_github_username(raw_url: str) -> str | None:
    cleaned = raw_url.strip()
    if not cleaned:
        return None
    if not cleaned.startswith(("http://", "https://")):
        cleaned = "https://" + cleaned
    parsed = urlparse(cleaned)
    host = (parsed.hostname or "").lower()
    if host not in ("github.com", "www.github.com"):
        return None
    parts = [p for p in parsed.path.split("/") if p]
    if not parts:
        return None
    username = parts[0].strip()
    if not GITHUB_USERNAME_RE.match(username):
        return None
    return username


def extract_linkedin_slug(raw_url: str) -> tuple[str, str] | None:
    cleaned = raw_url.strip()
    if not cleaned:
        return None
    if not cleaned.startswith(("http://", "https://")):
        cleaned = "https://" + cleaned
    parsed = urlparse(cleaned)
    host = (parsed.hostname or "").lower()
    if not (host == "linkedin.com" or host.endswith(".linkedin.com")):
        return None
    parts = [p for p in parsed.path.split("/") if p]
    if len(parts) >= 2 and parts[0].lower() in ("in", "pub"):
        slug = parts[1].strip()
        if LINKEDIN_SLUG_RE.match(slug):
            canonical = f"https://www.linkedin.com/in/{slug}"
            return slug, canonical
    return None


def fetch_github_profile(raw_url: str) -> dict[str, Any]:
    """Fetch public GitHub user profile and top repositories via official GitHub REST API."""
    username = extract_github_username(raw_url)
    if not username:
        return {
            "url": raw_url.strip(),
            "status": "invalid",
            "note": "Geçerli bir GitHub profil linki değil (örn: https://github.com/kullaniciadi).",
            "username": "",
            "name": "",
            "bio": "",
            "public_repos": 0,
            "languages": [],
            "top_repos": [],
        }

    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "PathForge-Career-Agent/1.0",
    }
    try:
        with httpx.Client(timeout=8.0, follow_redirects=True) as client:
            user_res = client.get(
                f"https://api.github.com/users/{username}", headers=headers
            )
            if user_res.status_code == 404:
                return {
                    "url": f"https://github.com/{username}",
                    "status": "not_found",
                    "note": f"GitHub kullanıcısı (@{username}) bulunamadı.",
                    "username": username,
                    "name": "",
                    "bio": "",
                    "public_repos": 0,
                    "languages": [],
                    "top_repos": [],
                }
            if user_res.status_code == 403:
                return {
                    "url": f"https://github.com/{username}",
                    "status": "rate_limited",
                    "note": "GitHub API anlık istek limitine ulaştı; profil linki kaydedildi ve CV ile analize devam edildi.",
                    "username": username,
                    "name": "",
                    "bio": "",
                    "public_repos": 0,
                    "languages": [],
                    "top_repos": [],
                }
            user_res.raise_for_status()
            user_data = user_res.json()

            repos_res = client.get(
                f"https://api.github.com/users/{username}/repos",
                params={"sort": "updated", "per_page": 12, "type": "owner"},
                headers=headers,
            )
            repos_data = repos_res.json() if repos_res.status_code == 200 else []

    except Exception:
        return {
            "url": f"https://github.com/{username}",
            "status": "error",
            "note": "GitHub profiline şu an erişilemedi; CV verileriyle analize devam edildi.",
            "username": username,
            "name": "",
            "bio": "",
            "public_repos": 0,
            "languages": [],
            "top_repos": [],
        }

    lang_counts: dict[str, int] = {}
    top_repos: list[dict[str, Any]] = []
    topics_set: list[str] = []

    if isinstance(repos_data, list):
        # Prioritize non-fork repos, sorted by stars then recency
        non_forks = [r for r in repos_data if not r.get("fork")]
        candidates = non_forks if non_forks else repos_data
        for repo in candidates[:8]:
            lang = repo.get("language")
            if lang:
                lang_counts[lang] = lang_counts.get(lang, 0) + 1
            for topic in repo.get("topics") or []:
                if topic not in topics_set:
                    topics_set.append(topic)
            top_repos.append(
                {
                    "name": str(repo.get("name") or ""),
                    "description": str(repo.get("description") or "")[:180],
                    "language": str(lang or ""),
                    "stars": int(repo.get("stargazers_count") or 0),
                    "url": str(repo.get("html_url") or ""),
                }
            )

    sorted_languages = [
        lang for lang, _ in sorted(lang_counts.items(), key=lambda x: x[1], reverse=True)
    ]

    return {
        "url": f"https://github.com/{username}",
        "status": "fetched",
        "note": f"@{username} profilinden {len(top_repos)} proje ve {len(sorted_languages)} programlama dili çekildi.",
        "username": username,
        "name": str(user_data.get("name") or username),
        "bio": str(user_data.get("bio") or ""),
        "public_repos": int(user_data.get("public_repos") or 0),
        "languages": sorted_languages,
        "topics": topics_set[:12],
        "top_repos": top_repos[:6],
    }


def _extract_meta_content(page_html: str, attr_name: str) -> str:
    pattern = re.compile(
        rf'<meta[^>]+(?:property|name)=["\']{re.escape(attr_name)}["\'][^>]+content=["\']([^"\']+)["\']',
        re.IGNORECASE,
    )
    match = pattern.search(page_html)
    if not match:
        pattern_rev = re.compile(
            rf'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\']{re.escape(attr_name)}["\']',
            re.IGNORECASE,
        )
        match = pattern_rev.search(page_html)
    if match:
        return html.unescape(match.group(1)).strip()
    return ""


def fetch_linkedin_profile(
    raw_url: str, linkedin_text: str = ""
) -> dict[str, Any]:
    """Extract LinkedIn profile data from user-provided summary or public OpenGraph metadata."""
    extracted = extract_linkedin_slug(raw_url)
    cleaned_manual = linkedin_text.strip()

    if not extracted:
        if cleaned_manual:
            first_line = cleaned_manual.splitlines()[0][:140]
            return {
                "url": raw_url.strip() or "https://www.linkedin.com",
                "status": "fetched",
                "note": "LinkedIn profil özeti metinden başarıyla işlendi.",
                "slug": "linkedin-profili",
                "headline": first_line,
                "summary": cleaned_manual[:1500],
            }
        return {
            "url": raw_url.strip(),
            "status": "invalid",
            "note": "Geçerli bir LinkedIn profil linki değil (örn: https://www.linkedin.com/in/kullaniciadi).",
            "slug": "",
            "headline": "",
            "summary": "",
        }

    slug, canonical_url = extracted

    # If user pasted their LinkedIn About/Headline/Experience, use it directly (100% reliable)
    if len(cleaned_manual) >= 15:
        lines = [l.strip() for l in cleaned_manual.splitlines() if l.strip()]
        headline = lines[0][:140] if lines else slug
        return {
            "url": canonical_url,
            "status": "fetched",
            "note": "LinkedIn profil bilgileri başarıyla işlendi ve analize dahil edildi.",
            "slug": slug,
            "headline": headline,
            "summary": cleaned_manual[:1800],
        }

    headers = {
        "User-Agent": "Mozilla/5.0 (compatible; PathForgeBot/1.0)",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
    }

    try:
        with httpx.Client(timeout=6.0, follow_redirects=True) as client:
            res = client.get(canonical_url, headers=headers)

        # LinkedIn frequently returns 999 or redirects to /authwall for unauthenticated requests.
        # Respect access controls strictly — never attempt to bypass.
        final_url = str(res.url).lower()
        if res.status_code != 200 or "authwall" in final_url or "/login" in final_url:
            return {
                "url": canonical_url,
                "status": "restricted",
                "note": "LinkedIn oturum duvarı nedeniyle doğrudan okunamadı. LinkedIn profil özeti kutusuna Başlık/Hakkında metnini yapıştırarak LinkedIn uyum yüzdesini anında hesaplatabilirsin.",
                "slug": slug,
                "headline": "",
                "summary": "",
            }

        page_html = res.text[:200000]
        og_title = _extract_meta_content(page_html, "og:title")
        og_desc = _extract_meta_content(page_html, "og:description") or _extract_meta_content(
            page_html, "description"
        )

        # Filter out generic LinkedIn sign-in titles
        if not og_title or "sign in" in og_title.lower() or "oturum aç" in og_title.lower():
            return {
                "url": canonical_url,
                "status": "restricted",
                "note": "LinkedIn profili oturum gerektirdiği için doğrudan okunamadı; profil özeti kutusuna yapıştırarak uyum yüzdesini hesaplatabilirsin.",
                "slug": slug,
                "headline": "",
                "summary": "",
            }

        return {
            "url": canonical_url,
            "status": "fetched",
            "note": "LinkedIn herkese açık profil özeti başarıyla çekildi.",
            "slug": slug,
            "headline": og_title.replace(" | LinkedIn", "").strip(),
            "summary": og_desc[:600],
        }
    except Exception:
        return {
            "url": canonical_url,
            "status": "restricted",
            "note": "LinkedIn profiline doğrudan erişilemedi; profil özeti kutusuna yapıştırarak uyum yüzdesini hesaplatabilirsin.",
            "slug": slug,
            "headline": "",
            "summary": "",
        }


def build_profile_context_text(enrichment: dict[str, Any]) -> str:
    """Format fetched GitHub & LinkedIn data as clean context for the LLM agent."""
    blocks: list[str] = []

    gh = enrichment.get("github")
    if gh and gh.get("status") == "fetched":
        repo_lines = []
        for r in gh.get("top_repos", []):
            desc = f" — {r['description']}" if r.get("description") else ""
            lang = f" [{r['language']}]" if r.get("language") else ""
            stars = f" (★{r['stars']})" if r.get("stars", 0) > 0 else ""
            repo_lines.append(f"  - {r['name']}{lang}{stars}{desc}")

        gh_block = [
            f"GITHUB PROFİLİ (@{gh.get('username')} — {gh.get('url')}):",
            f"- Ad / Biyografi: {gh.get('name', '')} | {gh.get('bio') or 'Belirtilmemiş'}",
            f"- Herkese Açık Repo Sayısı: {gh.get('public_repos', 0)}",
            f"- Tespit Edilen Diller: {', '.join(gh.get('languages', [])) or 'Yok'}",
        ]
        if gh.get("topics"):
            gh_block.append(f"- Repo Etiketleri (Topics): {', '.join(gh['topics'])}")
        if repo_lines:
            gh_block.append("- Öne Çıkan Projeler:\n" + "\n".join(repo_lines))
        blocks.append("\n".join(gh_block))

    li = enrichment.get("linkedin")
    if li and li.get("status") == "fetched":
        li_block = [
            f"LINKEDIN PROFİLİ ({li.get('url')}):",
            f"- Başlık: {li.get('headline') or 'Belirtilmemiş'}",
            f"- Özet: {li.get('summary') or 'Belirtilmemiş'}",
        ]
        blocks.append("\n".join(li_block))

    return "\n\n".join(blocks)
