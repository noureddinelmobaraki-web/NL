#!/usr/bin/env python3
"""NL Music Atlas — Authoritative Sharded Music Knowledge-Graph Harvester.

Discovers verified artist nationalities via Wikidata SPARQL + MusicBrainz WS/2 +
curated NL seeds (never storefront charts), enriches with Deezer & iTunes IDs,
real high-res artist portraits, canonical studio albums, and deduplicated tracks
(without storing perishable Deezer preview URLs), then emits compact relational
JSON shards and uploads atomically to Hugging Face Dataset `Nordinegb/nl-music-atlas`.
"""

from __future__ import annotations

import argparse
import difflib
import json
import os
import re
import sys
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote, unquote, urlparse

import requests

REPO_ROOT = Path(__file__).resolve().parents[2]
COUNTRIES_JSON_PATH = REPO_ROOT / "public" / "data" / "battle-countries.json"
SEEDS_TS_PATH = REPO_ROOT / "src" / "features" / "musicBattle" / "data" / "countryArtistSeeds.ts"

DEFAULT_DATASET = os.environ.get("HF_MUSIC_ATLAS_DATASET", "Nordinegb/nl-music-atlas")
USER_AGENT = "NLMusicAtlasBot/1.0 (https://noureddinelmobaraki.pages.dev)"

DEEZER_PLACEHOLDER_HASH = "d41d8cd98f00b204e9800998ecf8427e"

MAX_ARTISTS_PER_COUNTRY = 500
MAX_TRACKS_PER_COUNTRY = 2000
MAX_ALBUMS_PER_COUNTRY = 750
MAX_GLOBAL_ARTISTS = 480
MAX_GLOBAL_TRACKS = 1800
MAX_GENRE_ARTISTS = 420
MAX_GENRE_TRACKS = 1600

CANONICAL_GENRES = (
    "hiphop_rap",
    "pop",
    "rock_alt",
    "rnb_soul",
    "electronic",
    "arab_oriental",
    "afrobeats",
    "latin",
    "anime_ost",
)

NOISE_TITLE_RE = re.compile(
    r"\b(karaoke|slowed|reverb|8d\s+audio|nightcore|instrumental\s+version|"
    r"tribute|lofi\s+beat|lo-fi\s+beat|sped\s+up|ringtone|kids\s+bop|lullaby)\b",
    re.IGNORECASE,
)

EDITION_SUFFIX_RE = re.compile(
    r"\s*[\(\[](?:deluxe|super\s+deluxe|expanded|remaster(?:ed)?(?:\s+\d{4})?|"
    r"explicit|clean|bonus\s+track(?:s)?|collector'?s|anniversary|special\s+edition|"
    r"complete\s+edition|international\s+edition|platinum\s+edition|standard\s+edition)"
    r"[^\)\]]*[\)\]]",
    re.IGNORECASE,
)

DEEZER_GENRE_ID_MAP: dict[int, str] = {
    116: "hiphop_rap",
    132: "pop",
    152: "rock_alt",
    85: "rock_alt",
    464: "rock_alt",
    165: "rnb_soul",
    169: "rnb_soul",
    106: "electronic",
    113: "electronic",
    111: "electronic",
    197: "latin",
    129: "rnb_soul",
    2: "afrobeats",
    16: "pop",
    173: "anime_ost",
    122: "latin",
    144: "afrobeats",
    466: "arab_oriental",
}

GENRE_KEYWORD_RULES: tuple[tuple[str, tuple[str, ...]], ...] = (
    (
        "anime_ost",
        (
            "anime",
            "anison",
            "soundtrack",
            "film score",
            "video game music",
            "ost",
            "j-anime",
        ),
    ),
    (
        "hiphop_rap",
        (
            "hip hop",
            "hip-hop",
            "rap",
            "trap",
            "drill",
            "grime",
            "boom bap",
            "conscious hip hop",
            "darija rap",
            "french rap",
            "uk rap",
        ),
    ),
    (
        "afrobeats",
        (
            "afrobeat",
            "afrobeats",
            "amapiano",
            "afropop",
            "afro-pop",
            "afro fusion",
            "highlife",
            "bongo flava",
            "gqom",
            "dancehall",
        ),
    ),
    (
        "arab_oriental",
        (
            "arabic",
            "arab",
            "rai",
            "raï",
            "chaabi",
            "tarab",
            "khaliji",
            "khaleeji",
            "mahraganat",
            "dabke",
            "gnawa",
            "oriental",
            "maghreb",
            "levant",
            "shaabi",
            "andalusi",
        ),
    ),
    (
        "latin",
        (
            "reggaeton",
            "latin",
            "urbano",
            "bachata",
            "salsa",
            "cumbia",
            "corrido",
            "baile funk",
            "funk carioca",
            "mpb",
            "bossa nova",
            "sertanejo",
            "merengue",
            "flamenco",
            "dembow",
        ),
    ),
    (
        "electronic",
        (
            "electronic",
            "house",
            "techno",
            "trance",
            "edm",
            "dubstep",
            "drum and bass",
            "synthwave",
            "ambient",
            "electro",
            "uk garage",
            "club",
            "dance",
            "french touch",
        ),
    ),
    (
        "rnb_soul",
        (
            "r&b",
            "rnb",
            "soul",
            "neo soul",
            "neo-soul",
            "funk",
            "motown",
            "gospel",
            "quiet storm",
            "contemporary r&b",
        ),
    ),
    (
        "rock_alt",
        (
            "rock",
            "metal",
            "punk",
            "indie",
            "alternative",
            "grunge",
            "shoegaze",
            "post-punk",
            "britpop",
            "psychedelic",
            "hardcore",
            "emo",
        ),
    ),
    (
        "pop",
        (
            "pop",
            "k-pop",
            "j-pop",
            "synth-pop",
            "electropop",
            "chanson",
            "schlager",
            "cantopop",
            "mandopop",
            "disco",
            "singer-songwriter",
        ),
    ),
)

MENA_COUNTRY_CODES = {
    "MA", "EG", "SA", "DZ", "TN", "LB", "AE", "IQ", "JO", "KW", "QA", "OM",
    "BH", "LY", "SY", "YE", "SD", "PS",
}


class RateLimiter:
    """Simple monotonic rate limiter."""

    def __init__(self, min_interval_sec: float) -> None:
        self.min_interval = min_interval_sec
        self._last = 0.0

    def wait(self) -> None:
        now = time.monotonic()
        elapsed = now - self._last
        if elapsed < self.min_interval:
            time.sleep(self.min_interval - elapsed)
        self._last = time.monotonic()


def normalize_text(value: str) -> str:
    text = unicodedata.normalize("NFKD", str(value or ""))
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    text = text.lower()
    text = re.sub(r"[^\w\s]", " ", text, flags=re.UNICODE)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def name_similarity(a: str, b: str) -> float:
    na = normalize_text(a)
    nb = normalize_text(b)
    if not na or not nb:
        return 0.0
    if na == nb:
        return 1.0
    return difflib.SequenceMatcher(None, na, nb).ratio()


def is_noise_title(title: str) -> bool:
    return bool(NOISE_TITLE_RE.search(title or ""))


def canonical_album_key(artist_name: str, album_title: str) -> str:
    base = EDITION_SUFFIX_RE.sub("", album_title or "").strip()
    return f"{normalize_text(artist_name)}::{normalize_text(base)}"


def canonical_track_key(artist_name: str, track_title: str) -> str:
    clean = re.sub(r"\s*[\(\[](?:feat\.?|ft\.?|with)\b[^\)\]]*[\)\]]", "", track_title or "", flags=re.I)
    return f"{normalize_text(artist_name)}::{normalize_text(clean)}"


def parse_year(raw: Any) -> int | None:
    if isinstance(raw, int):
        return raw if 1900 <= raw <= 2100 else None
    text = str(raw or "").strip()
    if len(text) >= 4 and text[:4].isdigit():
        yr = int(text[:4])
        if 1900 <= yr <= 2100:
            return yr
    return None


def map_raw_genre_to_canonical(raw_label: str) -> str | None:
    low = (raw_label or "").strip().lower()
    if not low:
        return None
    if low in CANONICAL_GENRES:
        return low
    for canonical, keywords in GENRE_KEYWORD_RULES:
        for kw in keywords:
            if kw in low:
                return canonical
    return None


def fuse_canonical_genres(
    raw_labels: list[str],
    deezer_genre_ids: list[int],
    country_code: str,
) -> list[str]:
    scores: dict[str, int] = {}
    for gid in deezer_genre_ids:
        mapped = DEEZER_GENRE_ID_MAP.get(gid)
        if mapped:
            scores[mapped] = scores.get(mapped, 0) + 2
    for label in raw_labels:
        mapped = map_raw_genre_to_canonical(label)
        if mapped:
            scores[mapped] = scores.get(mapped, 0) + 1
    if not scores:
        if country_code in MENA_COUNTRY_CODES:
            return ["arab_oriental"]
        return ["pop"]
    ordered = sorted(scores.items(), key=lambda kv: (-kv[1], kv[0]))
    return [g for g, _ in ordered[:3]]


def extract_deezer_image_token(url: str | None, kind: str) -> str | None:
    """Compact Deezer picture_xl / cover_xl into `d:<md5_hash>` rejecting grey placeholder."""
    if not url or not isinstance(url, str):
        return None
    m = re.search(rf"/images/{kind}/([a-f0-9]{{32}})/", url, flags=re.IGNORECASE)
    if not m:
        return None
    digest = m.group(1).lower()
    if digest == DEEZER_PLACEHOLDER_HASH:
        return None
    return f"d:{digest}"


def extract_itunes_image_token(url: str | None) -> str | None:
    """Compact mzstatic artwork URL into `i:<path_without_size>`."""
    if not url or not isinstance(url, str):
        return None
    parsed = urlparse(url.strip())
    if not parsed.hostname or not parsed.hostname.endswith("mzstatic.com"):
        return None
    marker = "/image/thumb/"
    idx = parsed.path.find(marker)
    if idx < 0:
        return None
    rel = parsed.path[idx + len(marker) :]
    rel = re.sub(r"/\d+x\d+bb\.[a-zA-Z0-9]+$", "", rel)
    return f"i:{rel}" if rel else None


def extract_wikidata_p18_token(raw_val: str | None) -> str | None:
    if not raw_val or not isinstance(raw_val, str):
        return None
    val = raw_val.strip()
    if "Special:FilePath/" in val:
        filename = unquote(val.split("Special:FilePath/", 1)[1])
    elif "/" in val:
        filename = unquote(val.rsplit("/", 1)[-1])
    else:
        filename = val
    filename = filename.strip().replace(" ", "_")
    if not filename or len(filename) > 180:
        return None
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in {"jpg", "jpeg", "png", "webp"}:
        return None
    return f"w:{filename}"


def load_target_countries() -> list[str]:
    if not COUNTRIES_JSON_PATH.exists():
        raise FileNotFoundError(f"Missing country registry at {COUNTRIES_JSON_PATH}")
    data = json.loads(COUNTRIES_JSON_PATH.read_text(encoding="utf-8"))
    codes: list[str] = []
    for entry in data:
        code = str(entry.get("code", "")).strip().upper()
        if len(code) == 2 and code.isalpha() and code != "ALL" and code not in codes:
            codes.append(code)
    return codes


def parse_curated_seeds_from_ts() -> dict[str, dict[str, list[str]]]:
    """Parse COUNTRY_GENRE_ARTIST_SEEDS from countryArtistSeeds.ts using safe regex extraction."""
    if not SEEDS_TS_PATH.exists():
        return {}
    text = SEEDS_TS_PATH.read_text(encoding="utf-8")
    start_idx = text.find("export const COUNTRY_GENRE_ARTIST_SEEDS")
    if start_idx < 0:
        return {}
    end_idx = text.find("};", start_idx)
    if end_idx < 0:
        return {}
    block = text[start_idx : end_idx + 1]

    result: dict[str, dict[str, list[str]]] = {}
    country_re = re.compile(r"\b([A-Z]{2})\s*:\s*\{(.*?)\n  \},", re.DOTALL)
    genre_re = re.compile(r"\b([a-z_]+)\s*:\s*\[(.*?)\]", re.DOTALL)
    str_re = re.compile(r"'((?:\\'|[^'])*)'")

    for cm in country_re.finditer(block):
        cc = cm.group(1)
        body = cm.group(2)
        genre_map: dict[str, list[str]] = {}
        for gm in genre_re.finditer(body):
            gid = gm.group(1)
            names = [m.group(1).replace("\\'", "'").strip() for m in str_re.finditer(gm.group(2))]
            names = [n for n in names if n]
            if names:
                genre_map[gid] = names
        if genre_map:
            result[cc] = genre_map
    return result


class MusicAtlasHarvester:
    def __init__(self, out_dir: Path, dataset_id: str, dry_run: bool = False) -> None:
        self.out_dir = out_dir
        self.dataset_id = dataset_id
        self.dry_run = dry_run
        self.session = requests.Session()
        self.session.headers.update({"User-Agent": USER_AGENT, "Accept": "application/json"})

        self.mb_limiter = RateLimiter(1.15)
        self.wd_limiter = RateLimiter(1.2)
        self.dz_limiter = RateLimiter(0.16)  # ~31 req / 5s soft cap
        self.it_limiter = RateLimiter(3.4)   # ~17.6 req / min soft cap
        self.curated_seeds = parse_curated_seeds_from_ts()

    def _get_json(
        self,
        url: str,
        *,
        params: dict[str, Any] | None = None,
        limiter: RateLimiter | None = None,
        timeout: float = 20.0,
        retries: int = 3,
    ) -> dict[str, Any] | None:
        backoff = 2.0
        for attempt in range(retries):
            if limiter:
                limiter.wait()
            try:
                resp = self.session.get(url, params=params, timeout=timeout)
                if resp.status_code in (429, 503, 502, 504, 403):
                    wait_sec = backoff * (2 ** attempt)
                    time.sleep(min(wait_sec, 20.0))
                    continue
                if resp.status_code != 200:
                    return None
                return resp.json()
            except (requests.RequestException, ValueError):
                time.sleep(min(backoff * (attempt + 1), 10.0))
        return None

    # ── Stage A: Authoritative Artist Nationality Discovery ──────────────────

    def discover_wikidata_artists(self, iso2: str, limit: int = 180) -> list[dict[str, Any]]:
        sparql = f"""
SELECT ?artist ?artistLabel ?sitelinks
       (SAMPLE(?mbid) AS ?mb)
       (SAMPLE(?dzid) AS ?dz)
       (SAMPLE(?amid) AS ?am)
       (SAMPLE(?img) AS ?portrait)
       (GROUP_CONCAT(DISTINCT ?genreLabel; separator="|") AS ?genres)
WHERE {{
  ?country wdt:P297 "{iso2}" .
  {{ ?artist wdt:P27 ?country . }} UNION {{ ?artist wdt:P495 ?country . }}
  {{ ?artist wdt:P2722 ?dzid . }} UNION {{ ?artist wdt:P2850 ?amid . }} UNION {{ ?artist wdt:P434 ?mbid . }}
  OPTIONAL {{ ?artist wdt:P2722 ?dzid . }}
  OPTIONAL {{ ?artist wdt:P2850 ?amid . }}
  OPTIONAL {{ ?artist wdt:P434 ?mbid . }}
  OPTIONAL {{ ?artist wdt:P18 ?img . }}
  OPTIONAL {{
    ?artist wdt:P136 ?genre .
    ?genre rdfs:label ?genreLabel .
    FILTER(LANG(?genreLabel) = "en")
  }}
  ?artist wikibase:sitelinks ?sitelinks .
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en,ar,fr". }}
}}
GROUP BY ?artist ?artistLabel ?sitelinks
ORDER BY DESC(?sitelinks)
LIMIT {limit}
""".strip()
        data = self._get_json(
            "https://query.wikidata.org/sparql",
            params={"query": sparql, "format": "json"},
            limiter=self.wd_limiter,
            timeout=30.0,
            retries=2,
        )
        if not data:
            return []
        bindings = data.get("results", {}).get("bindings", [])
        artists: list[dict[str, Any]] = []
        for row in bindings:
            name = (row.get("artistLabel", {}).get("value") or "").strip()
            if not name or re.fullmatch(r"Q\d+", name):
                continue
            sitelinks = int(row.get("sitelinks", {}).get("value") or 0)
            raw_genres = [
                g.strip()
                for g in (row.get("genres", {}).get("value") or "").split("|")
                if g.strip()
            ]
            artists.append(
                {
                    "name": name,
                    "cc": iso2,
                    "wd": True,
                    "mb": False,
                    "seed": False,
                    "mbid": (row.get("mb", {}).get("value") or "").strip() or None,
                    "dz": (row.get("dz", {}).get("value") or "").strip() or None,
                    "it": (row.get("am", {}).get("value") or "").strip() or None,
                    "wd_img": extract_wikidata_p18_token(row.get("portrait", {}).get("value")),
                    "raw_genres": raw_genres,
                    "sitelinks": sitelinks,
                }
            )
        return artists

    def discover_musicbrainz_artists(self, iso2: str, limit: int = 100) -> list[dict[str, Any]]:
        data = self._get_json(
            "https://musicbrainz.org/ws/2/artist/",
            params={"query": f"country:{iso2}", "fmt": "json", "limit": str(limit)},
            limiter=self.mb_limiter,
            timeout=20.0,
            retries=3,
        )
        if not data:
            return []
        out: list[dict[str, Any]] = []
        for row in data.get("artists", []):
            name = (row.get("name") or "").strip()
            if not name:
                continue
            tags = [
                str(t.get("name", "")).strip()
                for t in row.get("tags", [])
                if isinstance(t, dict) and t.get("name")
            ]
            life_begin = parse_year((row.get("life-span") or {}).get("begin"))
            out.append(
                {
                    "name": name,
                    "cc": iso2,
                    "wd": False,
                    "mb": True,
                    "seed": False,
                    "mbid": (row.get("id") or "").strip() or None,
                    "dz": None,
                    "it": None,
                    "wd_img": None,
                    "raw_genres": tags,
                    "y0": life_begin,
                    "sitelinks": int(row.get("score") or 0) // 10,
                }
            )
        return out

    def discover_verified_artists(self, iso2: str) -> list[dict[str, Any]]:
        merged: dict[str, dict[str, Any]] = {}

        def upsert(entry: dict[str, Any]) -> None:
            key = normalize_text(entry["name"])
            if not key or is_noise_title(entry["name"]):
                return
            existing = merged.get(key)
            if not existing:
                merged[key] = {
                    "name": entry["name"],
                    "cc": iso2,
                    "wd": bool(entry.get("wd")),
                    "mb": bool(entry.get("mb")),
                    "seed": bool(entry.get("seed")),
                    "mbid": entry.get("mbid"),
                    "dz": entry.get("dz"),
                    "it": entry.get("it"),
                    "wd_img": entry.get("wd_img"),
                    "raw_genres": list(entry.get("raw_genres") or []),
                    "y0": entry.get("y0"),
                    "sitelinks": int(entry.get("sitelinks") or 0),
                }
                return
            existing["wd"] = existing["wd"] or bool(entry.get("wd"))
            existing["mb"] = existing["mb"] or bool(entry.get("mb"))
            existing["seed"] = existing["seed"] or bool(entry.get("seed"))
            existing["mbid"] = existing["mbid"] or entry.get("mbid")
            existing["dz"] = existing["dz"] or entry.get("dz")
            existing["it"] = existing["it"] or entry.get("it")
            existing["wd_img"] = existing["wd_img"] or entry.get("wd_img")
            existing["y0"] = existing["y0"] or entry.get("y0")
            existing["sitelinks"] = max(existing["sitelinks"], int(entry.get("sitelinks") or 0))
            for g in entry.get("raw_genres") or []:
                if g not in existing["raw_genres"]:
                    existing["raw_genres"].append(g)

        for row in self.discover_wikidata_artists(iso2):
            upsert(row)

        if len(merged) < 90:
            for row in self.discover_musicbrainz_artists(iso2):
                upsert(row)

        seed_map = self.curated_seeds.get(iso2, {})
        for genre_key, names in seed_map.items():
            for name in names:
                upsert(
                    {
                        "name": name,
                        "cc": iso2,
                        "seed": True,
                        "raw_genres": [] if genre_key == "all" else [genre_key],
                        "sitelinks": 40,
                    }
                )

        # Compute strict nationality confidence (cf):
        # 1.0 when Wikidata & MusicBrainz agree, 0.85 for single WD/MB, 0.75 for curated seeds.
        candidates: list[dict[str, Any]] = []
        for item in merged.values():
            if item["wd"] and item["mb"]:
                item["cf"] = 1.0
            elif item["wd"] or item["mb"]:
                item["cf"] = 0.85
            elif item["seed"]:
                item["cf"] = 0.75
            else:
                continue
            candidates.append(item)

        candidates.sort(
            key=lambda a: (
                -a["cf"],
                -(1 if a["seed"] else 0),
                -a["sitelinks"],
                a["name"].lower(),
            )
        )
        return candidates[:MAX_ARTISTS_PER_COUNTRY]

    # ── Stage B: Deezer & iTunes Enrichment + Real Artist Portraits ──────────

    def resolve_deezer_artist(self, name: str, known_id: str | None) -> dict[str, Any] | None:
        if known_id and known_id.isdigit():
            data = self._get_json(
                f"https://api.deezer.com/artist/{known_id}",
                limiter=self.dz_limiter,
                timeout=12.0,
                retries=2,
            )
            if data and data.get("id") and not data.get("error"):
                return data

        data = self._get_json(
            "https://api.deezer.com/search/artist",
            params={"q": name, "limit": "5"},
            limiter=self.dz_limiter,
            timeout=12.0,
            retries=2,
        )
        if not data:
            return None
        best = None
        best_sim = 0.0
        for row in data.get("data", []):
            sim = name_similarity(name, row.get("name", ""))
            if sim >= 0.88 and sim > best_sim:
                best = row
                best_sim = sim
        return best

    def resolve_itunes_artist(self, name: str, known_id: str | None) -> dict[str, Any] | None:
        if known_id and known_id.isdigit():
            return {"artistId": int(known_id), "artistName": name}
        data = self._get_json(
            "https://itunes.apple.com/search",
            params={"term": name, "entity": "musicArtist", "limit": "5"},
            limiter=self.it_limiter,
            timeout=12.0,
            retries=2,
        )
        if not data:
            return None
        best = None
        best_sim = 0.0
        for row in data.get("results", []):
            sim = name_similarity(name, row.get("artistName", ""))
            if sim >= 0.88 and sim > best_sim:
                best = row
                best_sim = sim
        return best

    def enrich_country_shard(self, iso2: str, max_enrich_artists: int = 85) -> dict[str, Any]:
        discovered = self.discover_verified_artists(iso2)
        now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        version_int = int(datetime.now(timezone.utc).strftime("%Y%m%d"))

        artists_out: dict[str, dict[str, Any]] = {}
        albums_out: dict[str, dict[str, Any]] = {}
        tracks_out: dict[str, dict[str, Any]] = {}

        track_by_isrc: dict[str, str] = {}
        track_by_norm: dict[str, str] = {}
        album_by_norm: dict[str, str] = {}

        artist_seq = 0
        album_seq = 0
        track_seq = 0

        for cand in discovered[:max_enrich_artists]:
            if len(tracks_out) >= MAX_TRACKS_PER_COUNTRY:
                break

            dz_artist = self.resolve_deezer_artist(cand["name"], cand.get("dz"))
            dz_id = str(dz_artist["id"]) if dz_artist and dz_artist.get("id") else None

            it_id = cand.get("it") if (cand.get("it") and str(cand.get("it")).isdigit()) else None
            if not it_id and (not dz_id or cand["seed"] or cand["sitelinks"] >= 15):
                it_artist = self.resolve_itunes_artist(cand["name"], it_id)
                if it_artist and it_artist.get("artistId"):
                    it_id = str(it_artist["artistId"])

            if not dz_id and not it_id:
                continue

            # Artist Portrait Priority Cascade: Deezer picture_xl (reject grey placeholder) -> Wikidata P18
            portrait_token = (
                extract_deezer_image_token(
                    (dz_artist or {}).get("picture_xl") or (dz_artist or {}).get("picture_big"),
                    "artist",
                )
                or cand.get("wd_img")
            )

            raw_genres = list(cand.get("raw_genres") or [])
            dz_genre_ids: list[int] = []
            artist_tracks_raw: list[dict[str, Any]] = []
            artist_albums_raw: list[dict[str, Any]] = []

            if dz_id:
                top_res = self._get_json(
                    f"https://api.deezer.com/artist/{dz_id}/top",
                    params={"limit": "12"},
                    limiter=self.dz_limiter,
                    timeout=12.0,
                    retries=2,
                )
                for tr in (top_res or {}).get("data", []):
                    title = (tr.get("title") or "").strip()
                    if not title or is_noise_title(title):
                        continue
                    tr_artist = (tr.get("artist") or {}).get("name") or cand["name"]
                    if name_similarity(cand["name"], tr_artist) < 0.72:
                        continue
                    al_obj = tr.get("album") or {}
                    artist_tracks_raw.append(
                        {
                            "title": title,
                            "artist": cand["name"],
                            "album": (al_obj.get("title") or "").strip() or None,
                            "dz": str(tr.get("id") or "") or None,
                            "it": None,
                            "isrc": (tr.get("isrc") or "").strip() or None,
                            "y": parse_year(tr.get("release_date")),
                            "img": extract_deezer_image_token(
                                al_obj.get("cover_xl") or al_obj.get("cover_big"), "cover"
                            ),
                            "pop": min(99, max(40, int((tr.get("rank") or 300000) / 10000))),
                            "exp": bool(tr.get("explicit_lyrics")),
                        }
                    )

                alb_res = self._get_json(
                    f"https://api.deezer.com/artist/{dz_id}/albums",
                    params={"limit": "30"},
                    limiter=self.dz_limiter,
                    timeout=12.0,
                    retries=2,
                )
                for al in (alb_res or {}).get("data", []):
                    al_title = (al.get("title") or "").strip()
                    if not al_title or is_noise_title(al_title):
                        continue
                    rec_type = (al.get("record_type") or "").lower()
                    nb_tracks = int(al.get("nb_tracks") or 0)
                    if rec_type != "album" and nb_tracks < 5:
                        continue
                    gid = al.get("genre_id")
                    if isinstance(gid, int) and gid > 0:
                        dz_genre_ids.append(gid)
                    artist_albums_raw.append(
                        {
                            "title": al_title,
                            "y": parse_year(al.get("release_date")),
                            "tc": max(nb_tracks, 5),
                            "dz": str(al.get("id") or "") or None,
                            "it": None,
                            "img": extract_deezer_image_token(
                                al.get("cover_xl") or al.get("cover_big"), "cover"
                            ),
                            "pop": min(99, max(40, int((al.get("fans") or 1000) / 500))),
                        }
                    )

            if it_id:
                it_songs = self._get_json(
                    "https://itunes.apple.com/lookup",
                    params={"id": it_id, "entity": "song", "limit": "15"},
                    limiter=self.it_limiter,
                    timeout=12.0,
                    retries=2,
                )
                for row in (it_songs or {}).get("results", []):
                    if row.get("wrapperType") != "track":
                        continue
                    title = (row.get("trackName") or "").strip()
                    if not title or is_noise_title(title):
                        continue
                    if row.get("primaryGenreName"):
                        raw_genres.append(str(row["primaryGenreName"]))
                    artist_tracks_raw.append(
                        {
                            "title": title,
                            "artist": cand["name"],
                            "album": (row.get("collectionName") or "").strip() or None,
                            "dz": None,
                            "it": str(row.get("trackId") or "") or None,
                            "isrc": None,
                            "y": parse_year(row.get("releaseDate")),
                            "img": extract_itunes_image_token(
                                row.get("artworkUrl100") or row.get("artworkUrl60")
                            ),
                            "pop": 65,
                            "exp": row.get("trackExplicitness") == "explicit",
                        }
                    )

                it_albums = self._get_json(
                    "https://itunes.apple.com/lookup",
                    params={"id": it_id, "entity": "album", "limit": "20"},
                    limiter=self.it_limiter,
                    timeout=12.0,
                    retries=2,
                )
                for row in (it_albums or {}).get("results", []):
                    if row.get("wrapperType") != "collection":
                        continue
                    al_title = (row.get("collectionName") or "").strip()
                    tc = int(row.get("trackCount") or 0)
                    if not al_title or tc < 5 or is_noise_title(al_title):
                        continue
                    if row.get("primaryGenreName"):
                        raw_genres.append(str(row["primaryGenreName"]))
                    artist_albums_raw.append(
                        {
                            "title": al_title,
                            "y": parse_year(row.get("releaseDate")),
                            "tc": tc,
                            "dz": None,
                            "it": str(row.get("collectionId") or "") or None,
                            "img": extract_itunes_image_token(
                                row.get("artworkUrl100") or row.get("artworkUrl60")
                            ),
                            "pop": 62,
                        }
                    )

            if not artist_tracks_raw:
                continue

            artist_seq += 1
            aid = f"a_{artist_seq}"
            canonical_genres = fuse_canonical_genres(raw_genres, dz_genre_ids, iso2)
            primary_genre = canonical_genres[0]

            # Deduplicate tracks for this artist (ISRC first, then normalized key)
            artist_track_ids: list[str] = []
            album_to_track_ids: dict[str, list[str]] = {}
            years_seen: list[int] = []

            for raw_tr in artist_tracks_raw:
                if len(tracks_out) >= MAX_TRACKS_PER_COUNTRY:
                    break
                isrc = raw_tr.get("isrc")
                norm_key = canonical_track_key(cand["name"], raw_tr["title"])
                existing_tid = (
                    track_by_isrc.get(isrc) if isrc else None
                ) or track_by_norm.get(norm_key)

                if existing_tid and existing_tid in tracks_out:
                    existing = tracks_out[existing_tid]
                    if raw_tr["dz"] and not existing.get("dz"):
                        existing["dz"] = raw_tr["dz"]
                    if raw_tr["it"] and not existing.get("it"):
                        existing["it"] = raw_tr["it"]
                    if raw_tr["img"] and not existing.get("img"):
                        existing["img"] = raw_tr["img"]
                    if raw_tr["y"] and not existing.get("y"):
                        existing["y"] = raw_tr["y"]
                    if raw_tr["pop"] > existing.get("pop", 0):
                        existing["pop"] = raw_tr["pop"]
                    if existing_tid not in artist_track_ids:
                        artist_track_ids.append(existing_tid)
                    continue

                track_seq += 1
                tid = f"t_{track_seq}"
                tr_record: dict[str, Any] = {
                    "t": raw_tr["title"],
                    "a": aid,
                    "g": primary_genre,
                    "pop": raw_tr["pop"],
                }
                if raw_tr["y"]:
                    tr_record["y"] = raw_tr["y"]
                    years_seen.append(raw_tr["y"])
                if raw_tr["dz"]:
                    tr_record["dz"] = raw_tr["dz"]
                if raw_tr["it"]:
                    tr_record["it"] = raw_tr["it"]
                if raw_tr["img"]:
                    tr_record["img"] = raw_tr["img"]
                if raw_tr["isrc"]:
                    tr_record["isrc"] = raw_tr["isrc"]
                    track_by_isrc[raw_tr["isrc"]] = tid
                if raw_tr["exp"]:
                    tr_record["exp"] = True

                tracks_out[tid] = tr_record
                track_by_norm[norm_key] = tid
                artist_track_ids.append(tid)
                if raw_tr.get("album"):
                    akey = canonical_album_key(cand["name"], raw_tr["album"])
                    album_to_track_ids.setdefault(akey, []).append(tid)

            if not artist_track_ids:
                continue

            # Deduplicate studio albums (keep earliest original release with highest popularity)
            dedup_albums: dict[str, dict[str, Any]] = {}
            for raw_al in artist_albums_raw:
                akey = canonical_album_key(cand["name"], raw_al["title"])
                prev = dedup_albums.get(akey)
                if not prev:
                    dedup_albums[akey] = dict(raw_al)
                else:
                    # Merge IDs & keep earliest release year / highest popularity
                    if raw_al["dz"] and not prev["dz"]:
                        prev["dz"] = raw_al["dz"]
                    if raw_al["it"] and not prev["it"]:
                        prev["it"] = raw_al["it"]
                    if raw_al["img"] and not prev["img"]:
                        prev["img"] = raw_al["img"]
                    prev_y = prev.get("y") or 9999
                    cur_y = raw_al.get("y") or 9999
                    if cur_y < prev_y:
                        prev["y"] = raw_al["y"]
                        prev["title"] = EDITION_SUFFIX_RE.sub("", raw_al["title"]).strip() or raw_al["title"]
                    if raw_al["pop"] > prev["pop"]:
                        prev["pop"] = raw_al["pop"]
                    prev["tc"] = max(prev["tc"], raw_al["tc"])

            for akey, al_data in sorted(
                dedup_albums.items(), key=lambda kv: (-kv[1]["pop"], kv[1].get("y") or 9999)
            )[:6]:
                if len(albums_out) >= MAX_ALBUMS_PER_COUNTRY:
                    break
                if akey in album_by_norm:
                    continue
                aud_tracks = list(album_to_track_ids.get(akey, []))
                # Ensure every studio album has a lead + up to 3 audition tracks
                for fallback_tid in artist_track_ids:
                    if len(aud_tracks) >= 3:
                        break
                    if fallback_tid not in aud_tracks:
                        aud_tracks.append(fallback_tid)
                if not aud_tracks:
                    continue

                album_seq += 1
                alid = f"al_{album_seq}"
                al_record: dict[str, Any] = {
                    "t": al_data["title"],
                    "a": aid,
                    "tc": al_data["tc"],
                    "g": primary_genre,
                    "pop": al_data["pop"],
                    "lead": aud_tracks[0],
                    "aud": aud_tracks[:3],
                }
                if al_data.get("y"):
                    al_record["y"] = al_data["y"]
                    years_seen.append(al_data["y"])
                if al_data.get("dz"):
                    al_record["dz"] = al_data["dz"]
                if al_data.get("it"):
                    al_record["it"] = al_data["it"]
                if al_data.get("img"):
                    al_record["img"] = al_data["img"]

                albums_out[alid] = al_record
                album_by_norm[akey] = alid
                for tid in album_to_track_ids.get(akey, []):
                    if tid in tracks_out and "al" not in tracks_out[tid]:
                        tracks_out[tid]["al"] = alid

            debut_year = cand.get("y0") or (min(years_seen) if years_seen else None)
            nb_fan = int((dz_artist or {}).get("nb_fan") or 0)
            artist_pop = min(99, max(45, int(45 + min(35, cand["sitelinks"] // 2) + min(19, nb_fan // 25000))))

            artist_record: dict[str, Any] = {
                "n": cand["name"],
                "cc": iso2,
                "cf": cand["cf"],
                "g": canonical_genres,
                "pop": artist_pop,
                "sig": artist_track_ids[:3],
            }
            if dz_id:
                artist_record["dz"] = dz_id
            if it_id:
                artist_record["it"] = it_id
            if portrait_token:
                artist_record["img"] = portrait_token
            if debut_year:
                artist_record["y0"] = debut_year
            artists_out[aid] = artist_record

        return {
            "v": version_int,
            "scope": "country",
            "key": iso2,
            "generatedAt": now_iso,
            "artists": artists_out,
            "albums": albums_out,
            "tracks": tracks_out,
        }

    # ── Stage C: Cross-Shard Rollups (Genres, Global, Manifest) ──────────────

    def rebuild_rollups_and_manifest(self) -> dict[str, Any]:
        countries_dir = self.out_dir / "shards" / "countries"
        genres_dir = self.out_dir / "shards" / "genres"
        global_dir = self.out_dir / "shards" / "global"
        genres_dir.mkdir(parents=True, exist_ok=True)
        global_dir.mkdir(parents=True, exist_ok=True)

        now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        version_int = int(datetime.now(timezone.utc).strftime("%Y%m%d"))

        country_stats: dict[str, dict[str, Any]] = {}
        all_country_shards: list[dict[str, Any]] = []

        if countries_dir.exists():
            for shard_file in sorted(countries_dir.glob("*.json")):
                try:
                    shard = json.loads(shard_file.read_text(encoding="utf-8"))
                except (OSError, ValueError):
                    continue
                cc = str(shard.get("key") or shard_file.stem).upper()
                all_country_shards.append(shard)
                country_stats[cc] = {
                    "artists": len(shard.get("artists", {})),
                    "albums": len(shard.get("albums", {})),
                    "tracks": len(shard.get("tracks", {})),
                    "updatedAt": shard.get("generatedAt", now_iso),
                }

        def build_rollup(
            scope: str,
            key: str,
            genre_filter: str | None,
            max_artists: int,
            max_tracks: int,
        ) -> dict[str, Any]:
            r_artists: dict[str, dict[str, Any]] = {}
            r_albums: dict[str, dict[str, Any]] = {}
            r_tracks: dict[str, dict[str, Any]] = {}

            scored_artists: list[tuple[int, str, str, dict[str, Any], dict[str, Any]]] = []
            for shard in all_country_shards:
                cc = str(shard.get("key") or "ALL").upper()
                for aid, artist in shard.get("artists", {}).items():
                    if genre_filter and genre_filter not in (artist.get("g") or []):
                        continue
                    scored_artists.append((int(artist.get("pop") or 50), cc, aid, artist, shard))

            scored_artists.sort(key=lambda item: (-item[0], item[1], item[2]))

            for _, cc, aid, artist, shard in scored_artists[:max_artists]:
                if len(r_tracks) >= max_tracks:
                    break
                new_aid = f"{cc}_{aid}"
                shard_tracks = shard.get("tracks", {})
                shard_albums = shard.get("albums", {})

                copied_track_map: dict[str, str] = {}
                artist_tids = [
                    tid
                    for tid, tr in shard_tracks.items()
                    if tr.get("a") == aid and (not genre_filter or tr.get("g") == genre_filter)
                ]
                artist_tids.sort(key=lambda tid: -int(shard_tracks[tid].get("pop") or 0))

                for tid in artist_tids[:6]:
                    if len(r_tracks) >= max_tracks:
                        break
                    new_tid = f"{cc}_{tid}"
                    tr_copy = dict(shard_tracks[tid])
                    tr_copy["a"] = new_aid
                    tr_copy.pop("al", None)
                    r_tracks[new_tid] = tr_copy
                    copied_track_map[tid] = new_tid

                if not copied_track_map:
                    continue

                for alid, al in shard_albums.items():
                    if al.get("a") != aid:
                        continue
                    mapped_aud = [copied_track_map[t] for t in (al.get("aud") or []) if t in copied_track_map]
                    if not mapped_aud:
                        continue
                    new_alid = f"{cc}_{alid}"
                    al_copy = dict(al)
                    al_copy["a"] = new_aid
                    al_copy["lead"] = mapped_aud[0]
                    al_copy["aud"] = mapped_aud[:3]
                    r_albums[new_alid] = al_copy

                a_copy = dict(artist)
                a_copy["sig"] = [copied_track_map[t] for t in (artist.get("sig") or []) if t in copied_track_map] or list(copied_track_map.values())[:3]
                r_artists[new_aid] = a_copy

            return {
                "v": version_int,
                "scope": scope,
                "key": key,
                "generatedAt": now_iso,
                "artists": r_artists,
                "albums": r_albums,
                "tracks": r_tracks,
            }

        genre_stats: dict[str, dict[str, int]] = {}
        for gid in CANONICAL_GENRES:
            g_shard = build_rollup("genre", gid, gid, MAX_GENRE_ARTISTS, MAX_GENRE_TRACKS)
            (genres_dir / f"{gid}.json").write_text(
                json.dumps(g_shard, ensure_ascii=False, separators=(",", ":")),
                encoding="utf-8",
            )
            genre_stats[gid] = {
                "artists": len(g_shard["artists"]),
                "albums": len(g_shard["albums"]),
                "tracks": len(g_shard["tracks"]),
            }

        global_shard = build_rollup("global", "all", None, MAX_GLOBAL_ARTISTS, MAX_GLOBAL_TRACKS)
        (global_dir / "all.json").write_text(
            json.dumps(global_shard, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

        manifest = {
            "v": version_int,
            "dataset": self.dataset_id,
            "generatedAt": now_iso,
            "countries": country_stats,
            "genres": genre_stats,
            "global": {
                "artists": len(global_shard["artists"]),
                "albums": len(global_shard["albums"]),
                "tracks": len(global_shard["tracks"]),
            },
        }
        (self.out_dir / "manifest.json").write_text(
            json.dumps(manifest, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        return manifest

    def pull_existing_state(self) -> dict[str, Any]:
        meta_file = self.out_dir / "meta" / "build-state.json"
        if not self.dry_run:
            try:
                from huggingface_hub import snapshot_download  # type: ignore

                snapshot_download(
                    repo_id=self.dataset_id,
                    repo_type="dataset",
                    local_dir=str(self.out_dir),
                    allow_patterns=["manifest.json", "meta/*", "shards/countries/*.json"],
                    token=os.environ.get("HF_TOKEN") or None,
                )
            except Exception as exc:
                print(f"[atlas] Skipping initial HF pull (new repo or offline): {exc}", file=sys.stderr)

        if meta_file.exists():
            try:
                return json.loads(meta_file.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                pass
        return {"cursor": 0, "countries": {}}

    def push_to_huggingface(self, harvested_codes: list[str]) -> None:
        if self.dry_run:
            print(f"[atlas] Dry-run complete. Shards written to {self.out_dir}")
            return
        token = (os.environ.get("HF_TOKEN") or "").strip()
        if not token:
            print("[atlas] HF_TOKEN not set; skipping Hugging Face upload.", file=sys.stderr)
            return
        from huggingface_hub import HfApi  # type: ignore

        api = HfApi(token=token)
        api.create_repo(
            repo_id=self.dataset_id,
            repo_type="dataset",
            private=False,
            exist_ok=True,
        )
        api.upload_folder(
            folder_path=str(self.out_dir),
            repo_id=self.dataset_id,
            repo_type="dataset",
            commit_message=f"chore(atlas): update {', '.join(harvested_codes)}",
        )
        print(f"[atlas] Uploaded {len(harvested_codes)} country shards to {self.dataset_id}")

    def run(
        self,
        explicit_countries: list[str] | None,
        batch_size: int,
        max_minutes: float = 45.0,
    ) -> None:
        started_at = time.monotonic()
        all_codes = load_target_countries()
        state = self.pull_existing_state()
        cursor = 0

        if explicit_countries:
            batch = [c for c in explicit_countries if len(c) == 2 and c.isalpha()]
        else:
            cursor = int(state.get("cursor") or 0) % max(1, len(all_codes))
            rotated = all_codes[cursor:] + all_codes[:cursor]
            batch = rotated[: max(1, batch_size)]

        countries_dir = self.out_dir / "shards" / "countries"
        meta_dir = self.out_dir / "meta"
        countries_dir.mkdir(parents=True, exist_ok=True)
        meta_dir.mkdir(parents=True, exist_ok=True)

        harvested: list[str] = []
        for iso2 in batch:
            if harvested and max_minutes > 0:
                elapsed_sec = time.monotonic() - started_at
                if elapsed_sec >= max_minutes * 60.0:
                    print(
                        f"[atlas] Soft time budget reached after {elapsed_sec / 60.0:.1f}m; "
                        f"stopping batch early to upload {len(harvested)} completed shards.",
                        flush=True,
                    )
                    break

            print(f"[atlas] Harvesting {iso2}...", flush=True)
            shard = self.enrich_country_shard(iso2)
            out_path = countries_dir / f"{iso2}.json"
            out_path.write_text(
                json.dumps(shard, ensure_ascii=False, separators=(",", ":")),
                encoding="utf-8",
            )
            state.setdefault("countries", {})[iso2] = {
                "updatedAt": shard["generatedAt"],
                "artists": len(shard["artists"]),
                "albums": len(shard["albums"]),
                "tracks": len(shard["tracks"]),
            }
            harvested.append(iso2)
            print(
                f"[atlas] {iso2}: {len(shard['artists'])} artists, "
                f"{len(shard['albums'])} albums, {len(shard['tracks'])} tracks",
                flush=True,
            )

        if not explicit_countries:
            state["cursor"] = (cursor + len(harvested)) % max(1, len(all_codes))

        if harvested:
            (meta_dir / "build-state.json").write_text(
                json.dumps(state, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
            manifest = self.rebuild_rollups_and_manifest()
            print(
                f"[atlas] Manifest built: {len(manifest['countries'])} countries, "
                f"{manifest['global']['tracks']} global tracks.",
                flush=True,
            )
            self.push_to_huggingface(harvested)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Harvest NL Music Atlas shards to Hugging Face.")
    parser.add_argument(
        "--batch-size",
        type=int,
        default=10,
        help="Number of countries to process in rotating batch mode (default: 10).",
    )
    parser.add_argument(
        "--countries",
        type=str,
        default="",
        help="Comma-separated ISO-2 country codes (e.g. MA,LY,EG,JP). Overrides rotating mode.",
    )
    parser.add_argument(
        "--max-minutes",
        type=float,
        default=45.0,
        help="Soft time budget in minutes before stopping the batch and uploading completed shards (0 disables).",
    )
    parser.add_argument(
        "--out-dir",
        type=str,
        default=".cache/nl-music-atlas",
        help="Local staging directory for emitted shards.",
    )
    parser.add_argument(
        "--dataset",
        type=str,
        default=DEFAULT_DATASET,
        help="Target Hugging Face dataset repository ID.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Generate shards locally without uploading to Hugging Face.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    explicit = [
        c.strip().upper()
        for c in (args.countries or "").split(",")
        if c.strip()
    ] or None
    harvester = MusicAtlasHarvester(
        out_dir=Path(args.out_dir).resolve(),
        dataset_id=args.dataset,
        dry_run=args.dry_run,
    )
    harvester.run(
        explicit_countries=explicit,
        batch_size=args.batch_size,
        max_minutes=args.max_minutes,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
