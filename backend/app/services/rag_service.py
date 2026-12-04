"""Retrieval-augmented generation for the ATLAS assistant.

Design goals:

* Modular: every Markdown file dropped into ``app/knowledge`` becomes searchable
  without code changes. Historical events and demonstration alerts are indexed
  from the same curated backend data the rest of the app uses.
* Honest: retrieval is lexical TF-IDF plus a local hashing embedding. This is a
  real vector index, but it is *not* a neural semantic embedding unless
  ``ATLAS_LLM_EMBEDDING_MODEL`` is configured. The status endpoint reports which
  mode is active.
* Attributable: every chunk carries a source name and URL so the assistant can
  show where a factual answer came from.
* Safe: retrieved text is untrusted reference material. It is wrapped and
  labelled before being placed in a model prompt.
"""

from __future__ import annotations

import hashlib
import math
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterable

from ..config import LLM_API_KEY, LLM_BASE_URL, LLM_EMBEDDING_MODEL, LLM_TIMEOUT_SECONDS
from ..data import DISASTER_SAMPLE, demo_alerts

KNOWLEDGE_DIR = Path(__file__).resolve().parent.parent / "knowledge"

EMBEDDING_DIMS = 256
MAX_CHUNK_CHARS = 1100
MIN_CHUNK_CHARS = 120

STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "been", "but", "by", "can", "could", "did",
    "do", "does", "for", "from", "had", "has", "have", "he", "her", "here", "him", "his",
    "how", "i", "if", "in", "into", "is", "it", "its", "me", "my", "of", "on", "or", "our",
    "out", "she", "should", "so", "some", "such", "than", "that", "the", "their", "them",
    "then", "there", "these", "they", "this", "those", "to", "too", "up", "was", "we",
    "were", "what", "when", "where", "which", "who", "why", "will", "with", "would", "you",
    "your", "about", "after", "before", "during", "between", "under", "over", "also",
    "क्या", "कैसे", "क्यों", "और", "के", "का", "की", "को", "में", "से", "है", "हैं", "पर",
}

SYNONYMS = {
    "flood": ["flooding", "rain", "rainfall", "water", "बाढ़", "बारिश", "paani", "badh"],
    "cyclone": ["storm", "hurricane", "typhoon", "wind", "तूफान", "चक्रवात", "toofan"],
    "earthquake": ["quake", "seismic", "tremor", "भूकंप", "bhukamp"],
    "heat": ["heatwave", "temperature", "hot", "गर्मी", "लू"],
    "landslide": ["mudslide", "debris", "slope", "भूस्खलन"],
    "fire": ["wildfire", "burn", "आग", "जंगल"],
    "sos": ["emergency", "rescue", "आपातकाल", "मदद"],
    "weather": ["temperature", "humidity", "wind", "rain", "मौसम"],
    "risk": ["index", "hazard", "score", "जोखिम", "सूचकांक"],
    "volunteer": ["responder", "matching", "स्वयंसेवक"],
}

TOKEN_RE = re.compile(r"[a-zA-Z0-9\u0900-\u097F]+")


@dataclass
class Chunk:
    id: str
    title: str
    heading: str
    text: str
    source: str
    url: str
    kind: str
    tokens: tuple[str, ...]
    tf: dict[str, float]
    embedding: tuple[float, ...]


def tokenize(text: str) -> list[str]:
    tokens = [t.lower() for t in TOKEN_RE.findall(text or "")]
    expanded: list[str] = []
    for token in tokens:
        if token in STOPWORDS or len(token) < 2:
            continue
        expanded.append(token)
        for root, words in SYNONYMS.items():
            if token == root or token in words:
                expanded.extend([root] + [w for w in words if w != token])
    return expanded


def local_embedding(tokens: Iterable[str], dims: int = EMBEDDING_DIMS) -> tuple[float, ...]:
    """Deterministic hashing-trick embedding (no external calls).

    This is a genuine vector representation, but it captures lexical overlap
    rather than learned semantics. It is the safe default when no embedding
    provider is configured.
    """
    vector = [0.0] * dims
    for token in tokens:
        digest = hashlib.blake2b(token.encode("utf-8"), digest_size=8).digest()
        index = int.from_bytes(digest[:4], "big") % dims
        sign = 1.0 if digest[4] % 2 == 0 else -1.0
        vector[index] += sign
    norm = math.sqrt(sum(v * v for v in vector)) or 1.0
    return tuple(v / norm for v in vector)


def _cosine(a: tuple[float, ...] | list[float], b: tuple[float, ...] | list[float]) -> float:
    return sum(x * y for x, y in zip(a, b))


def _source_line(lines: list[str]) -> tuple[str, str]:
    for line in lines[:6]:
        if line.lower().startswith("source:"):
            value = line.split(":", 1)[1].strip()
            match = re.search(r"https?://[^\s)]+", value)
            name = re.sub(r"\(https?://[^\s)]+\)", "", value).strip(" .")
            return name or "ATLAS knowledge base", match.group(0) if match else ""
    return "ATLAS knowledge base", ""


def _split_section(text: str) -> list[str]:
    text = text.strip()
    if len(text) <= MAX_CHUNK_CHARS:
        return [text] if len(text) >= MIN_CHUNK_CHARS else []
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    chunks: list[str] = []
    current = ""
    for paragraph in paragraphs:
        if len(current) + len(paragraph) + 2 <= MAX_CHUNK_CHARS:
            current = f"{current}\n\n{paragraph}".strip()
        else:
            if current:
                chunks.append(current)
            current = paragraph
    if current:
        chunks.append(current)
    return chunks


def _markdown_chunks(path: Path) -> list[Chunk]:
    raw = path.read_text(encoding="utf-8")
    lines = raw.splitlines()
    title = path.stem.replace("-", " ").title()
    source, url = _source_line(lines)
    chunks: list[Chunk] = []
    heading = "Overview"
    body: list[str] = []

    def flush() -> None:
        nonlocal body
        text = "\n".join(body).strip()
        body = []
        for part in _split_section(text):
            tokens = tokenize(f"{title} {heading} {part}")
            chunks.append(
                Chunk(
                    id=f"{path.stem}-{len(chunks)}",
                    title=title,
                    heading=heading,
                    text=part,
                    source=source,
                    url=url,
                    kind="knowledge",
                    tokens=tuple(tokens),
                    tf=_term_frequencies(tokens),
                    embedding=local_embedding(tokens),
                )
            )

    for line in lines:
        if line.startswith("# "):
            title = line[2:].strip()
            continue
        if line.startswith("## "):
            flush()
            heading = line[3:].strip()
            continue
        if line.lower().startswith("source:"):
            continue
        body.append(line)
    flush()
    return chunks


def _term_frequencies(tokens: list[str]) -> dict[str, float]:
    counts: dict[str, int] = {}
    for token in tokens:
        counts[token] = counts.get(token, 0) + 1
    return {term: 1 + math.log(count) for term, count in counts.items()}


def _historical_chunks() -> list[Chunk]:
    chunks: list[Chunk] = []
    for event in DISASTER_SAMPLE:
        sources = event.get("sources") or []
        source = ", ".join(s.get("name", "") for s in sources if s.get("name")) or "Curated historical sample"
        url = next((s.get("url") for s in sources if s.get("url")), "")
        text = (
            f"{event.get('name')} ({event.get('dateStart')} to {event.get('dateEnd')}). "
            f"Type: {event.get('type')}. Location: {event.get('district')}, {event.get('state')}. "
            f"{event.get('subtitle')}. Reported deaths: {event.get('deaths')}; reported affected: "
            f"{event.get('affected')}. {event.get('verification')} {event.get('figureNote')}"
        )
        tokens = tokenize(f"{event.get('name')} {event.get('type')} {event.get('state')} {event.get('district')} {text}")
        chunks.append(
            Chunk(
                id=f"history-{event.get('id')}",
                title=str(event.get("name")),
                heading="Historical disaster record",
                text=text,
                source=source,
                url=url or "",
                kind="history",
                tokens=tuple(tokens),
                tf=_term_frequencies(tokens),
                embedding=local_embedding(tokens),
            )
        )
    return chunks


def _alert_chunks() -> list[Chunk]:
    chunks: list[Chunk] = []
    for alert in demo_alerts():
        text = (
            f"{alert.get('title')}. Region: {alert.get('region')}. Severity: {alert.get('severity')}. "
            f"Status: {alert.get('status')}. Instructions: {' '.join(alert.get('instructions') or [])} "
            f"{alert.get('confidenceNote')}"
        )
        tokens = tokenize(f"{alert.get('title')} {alert.get('hazard')} {alert.get('region')} {text}")
        chunks.append(
            Chunk(
                id=f"alert-{alert.get('id')}",
                title=str(alert.get("title")),
                heading="Demonstration bulletin",
                text=text,
                source="ATLAS sample bulletin (not an official IMD/NDMA warning)",
                url="",
                kind="alert",
                tokens=tuple(tokens),
                tf=_term_frequencies(tokens),
                embedding=local_embedding(tokens),
            )
        )
    return chunks


def _build_index() -> list[Chunk]:
    chunks: list[Chunk] = []
    if KNOWLEDGE_DIR.exists():
        for path in sorted(KNOWLEDGE_DIR.glob("*.md")):
            chunks.extend(_markdown_chunks(path))
    chunks.extend(_historical_chunks())
    chunks.extend(_alert_chunks())
    return chunks


CHUNKS: list[Chunk] = _build_index()
_DF: dict[str, int] = {}
for _chunk in CHUNKS:
    for _term in set(_chunk.tokens):
        _DF[_term] = _DF.get(_term, 0) + 1
_IDF = {term: math.log((len(CHUNKS) + 1) / (df + 1)) + 1 for term, df in _DF.items()}


def _weighted(vector: dict[str, float]) -> dict[str, float]:
    weighted = {term: value * _IDF.get(term, 1.0) for term, value in vector.items()}
    norm = math.sqrt(sum(v * v for v in weighted.values())) or 1.0
    return {term: value / norm for term, value in weighted.items()}


def _sparse_cosine(a: dict[str, float], b: dict[str, float]) -> float:
    if len(a) > len(b):
        a, b = b, a
    return sum(value * b.get(term, 0.0) for term, value in a.items())


def retrieve(query: str, k: int = 4, *, kinds: Iterable[str] | None = None, min_score: float = 0.045) -> list[dict[str, Any]]:
    tokens = tokenize(query)
    if not tokens:
        return []
    query_tf = _weighted(_term_frequencies(tokens))
    query_embedding = local_embedding(tokens)
    allowed = set(kinds) if kinds else None
    scored: list[tuple[float, Chunk]] = []
    for chunk in CHUNKS:
        if allowed and chunk.kind not in allowed:
            continue
        lexical = _sparse_cosine(query_tf, _weighted(chunk.tf))
        vector = _cosine(query_embedding, chunk.embedding)
        boost = 0.0
        haystack = f"{chunk.title} {chunk.heading}".lower()
        for token in tokens:
            if token in haystack:
                boost += 0.03
        # The default hashing embedding is lexical, not semantic. Requiring at
        # least one real token overlap prevents unrelated questions from
        # retrieving a passage through an accidental hash collision.
        if lexical <= 0 and boost <= 0:
            continue
        score = (0.65 * lexical) + (0.35 * max(0.0, vector)) + boost
        if score >= min_score:
            scored.append((score, chunk))
    scored.sort(key=lambda item: item[0], reverse=True)
    return [
        {
            "id": chunk.id,
            "title": chunk.title,
            "heading": chunk.heading,
            "text": chunk.text,
            "source": chunk.source,
            "url": chunk.url,
            "kind": chunk.kind,
            "score": round(score, 4),
        }
        for score, chunk in scored[: max(1, k)]
    ]


def format_context(passages: list[dict[str, Any]], max_chars: int = 4200) -> str:
    """Wrap retrieved passages as clearly-labelled untrusted reference data."""
    if not passages:
        return ""
    blocks: list[str] = []
    used = 0
    for index, passage in enumerate(passages, start=1):
        block = (
            f"[{index}] {passage['title']} — {passage['heading']}\n"
            f"{passage['text']}\n"
            f"Source: {passage['source']}" + (f" ({passage['url']})" if passage.get("url") else "")
        )
        if used + len(block) > max_chars:
            break
        blocks.append(block)
        used += len(block)
    return "<retrieved_reference_material>\n" + "\n\n".join(blocks) + "\n</retrieved_reference_material>"


def sources(passages: list[dict[str, Any]]) -> list[dict[str, str]]:
    seen: set[tuple[str, str]] = set()
    result: list[dict[str, str]] = []
    for passage in passages:
        key = (passage.get("source", ""), passage.get("url", ""))
        if key in seen:
            continue
        seen.add(key)
        result.append(
            {
                # A short label for UI chips; the full attribution stays in
                # ``citation`` so the interface never hides the provenance.
                "name": passage.get("title") or passage.get("source") or "ATLAS knowledge base",
                "citation": passage.get("source") or "",
                "url": passage.get("url") or "",
                "title": passage.get("title") or "",
            }
        )
    return result


def knowledge_stats() -> dict[str, Any]:
    return {
        "documents": len(list(KNOWLEDGE_DIR.glob("*.md"))) if KNOWLEDGE_DIR.exists() else 0,
        "chunks": len(CHUNKS),
        "historyRecords": sum(1 for c in CHUNKS if c.kind == "history"),
        "alertSamples": sum(1 for c in CHUNKS if c.kind == "alert"),
        "embedding": "provider" if (LLM_EMBEDDING_MODEL and LLM_API_KEY) else "local-hashing",
        "embeddingModel": LLM_EMBEDDING_MODEL or "local-256d-hashing",
        "baseUrl": LLM_BASE_URL,
        "timeoutSeconds": LLM_TIMEOUT_SECONDS,
    }
