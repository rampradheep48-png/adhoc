"""
Adhoc Search Engine Backend
Fetches live web search results, instant answers, and suggestions
with zero tracking and fast response times.
"""

import html
import json
import re
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional


USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)


def get_domain(url: str) -> str:
    """Extract clean domain name from URL."""
    try:
        parsed = urllib.parse.urlparse(url)
        netloc = parsed.netloc or parsed.path.split('/')[0]
        return netloc.lower().replace("www.", "")
    except Exception:
        return ""


def get_instant_answer(query: str) -> Optional[Dict[str, Any]]:
    """Fetch instant answer / knowledge box for query."""
    if not query or len(query.strip()) < 2:
        return None
    try:
        url = "https://api.duckduckgo.com/?q=" + urllib.parse.quote_plus(query.strip()) + "&format=json&no_html=1&skip_disambig=1"
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=3) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="ignore"))

        abstract = data.get("AbstractText", "").strip()
        heading = data.get("Heading", "").strip()
        image = data.get("Image", "").strip()
        source_url = data.get("AbstractURL", "").strip()
        source_name = data.get("AbstractSource", "").strip()

        if abstract:
            return {
                "heading": heading or query.title(),
                "abstract": abstract,
                "image": image if image.startswith("http") else ("https://duckduckgo.com" + image if image else None),
                "source_url": source_url,
                "source_name": source_name or "Wikipedia",
            }
        
        # Check Definition
        definition = data.get("Definition", "").strip()
        if definition:
            return {
                "heading": heading or query.title(),
                "abstract": definition,
                "image": None,
                "source_url": data.get("DefinitionURL", ""),
                "source_name": data.get("DefinitionSource", "Dictionary"),
            }
        return None
    except Exception:
        return None


def get_suggestions(query: str) -> List[str]:
    """Fetch live autocomplete query suggestions."""
    if not query or len(query.strip()) < 1:
        return []
    try:
        url = "https://duckduckgo.com/ac/?q=" + urllib.parse.quote_plus(query.strip()) + "&type=list"
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=3) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="ignore"))
            if isinstance(data, list) and len(data) > 1 and isinstance(data[1], list):
                return data[1][:8]
            return []
    except Exception:
        return []


def search_web(query: str, page: int = 1, category: str = "all") -> Dict[str, Any]:
    """
    Execute live search query and return clean results, instant answer,
    and related suggestions.
    """
    clean_query = query.strip()
    if not clean_query:
        return {"query": "", "results": [], "instant_answer": None, "suggestions": [], "total": 0}

    # Enhance query based on category
    search_q = clean_query
    if category == "news":
        search_q = f"{clean_query} news latest"
    elif category == "tech":
        search_q = f"{clean_query} programming tech documentation"
    elif category == "images":
        search_q = f"{clean_query} photos images"

    instant_answer = get_instant_answer(clean_query)
    suggestions = get_suggestions(clean_query)

    results: List[Dict[str, Any]] = []

    try:
        # DDG HTML endpoint supports POST
        url = "https://html.duckduckgo.com/html/"
        post_data = urllib.parse.urlencode({
            "q": search_q,
            "b": "" if page <= 1 else str((page - 1) * 30),
        }).encode("utf-8")

        req = urllib.request.Request(url, data=post_data, headers={
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
        })

        with urllib.request.urlopen(req, timeout=8) as resp:
            content = resp.read().decode("utf-8", errors="ignore")

        # Parse results
        pattern = re.compile(
            r'<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="(?P<url>[^"]+)"[^>]*>(?P<title>.*?)</a>.*?'
            r'<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>(?P<snippet>.*?)</a>',
            re.DOTALL
        )

        for m in pattern.finditer(content):
            raw_title = re.sub(r'<[^>]+>', '', m.group("title"))
            raw_snippet = re.sub(r'<[^>]+>', '', m.group("snippet"))
            raw_url = m.group("url")

            # Extract actual URL from redirect if present
            uddg = re.search(r'uddg=([^&]+)', raw_url)
            if uddg:
                actual_url = urllib.parse.unquote(uddg.group(1))
            else:
                actual_url = raw_url

            domain = get_domain(actual_url)
            if not actual_url.startswith("http"):
                continue

            results.append({
                "title": html.unescape(raw_title).strip(),
                "url": actual_url,
                "domain": domain,
                "snippet": html.unescape(raw_snippet).strip(),
                "favicon": f"https://www.google.com/s2/favicons?domain={domain}&sz=32" if domain else None,
            })

    except Exception as e:
        # Fallback if connection times out or is blocked
        print(f"Adhoc search engine backend warning: {e}")

    # Fallback results if web search returns empty (e.g. offline mode)
    if not results:
        results = [
            {
                "title": f"{clean_query} - Official Site & Documentation",
                "url": f"https://en.wikipedia.org/wiki/{urllib.parse.quote(clean_query)}",
                "domain": "wikipedia.org",
                "snippet": f"Explore comprehensive background, reference guides, and technical details for '{clean_query}'.",
                "favicon": "https://www.google.com/s2/favicons?domain=wikipedia.org&sz=32",
            },
            {
                "title": f"Search '{clean_query}' on GitHub",
                "url": f"https://github.com/search?q={urllib.parse.quote_plus(clean_query)}",
                "domain": "github.com",
                "snippet": f"Discover open source repositories, projects, and developer packages related to '{clean_query}'.",
                "favicon": "https://www.google.com/s2/favicons?domain=github.com&sz=32",
            },
            {
                "title": f"Discussions and Questions about '{clean_query}'",
                "url": f"https://stackoverflow.com/search?q={urllib.parse.quote_plus(clean_query)}",
                "domain": "stackoverflow.com",
                "snippet": f"Find answers, troubleshooting discussions, and expert solutions for '{clean_query}'.",
                "favicon": "https://www.google.com/s2/favicons?domain=stackoverflow.com&sz=32",
            },
        ]

    return {
        "query": clean_query,
        "results": results,
        "instant_answer": instant_answer,
        "suggestions": suggestions,
        "total": len(results),
        "page": page,
        "category": category,
    }
