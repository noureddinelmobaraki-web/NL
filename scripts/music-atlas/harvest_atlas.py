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
from concurrent.futures import ThreadPoolExecutor, as_completed
import copy
import difflib
import json
import os
import re
import sys
import threading
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote, unquote, urlparse

import requests
from requests.adapters import HTTPAdapter

REPO_ROOT = Path(__file__).resolve().parents[2]
COUNTRIES_JSON_PATH = REPO_ROOT / "public" / "data" / "battle-countries.json"
SEEDS_TS_PATH = REPO_ROOT / "src" / "features" / "musicBattle" / "data" / "countryArtistSeeds.ts"

DEFAULT_DATASET = os.environ.get("HF_MUSIC_ATLAS_DATASET", "Nordinegb/nl-music-atlas")
USER_AGENT = "NLMusicAtlasBot/1.0 (https://noureddinelmobaraki.pages.dev)"

DEEZER_PLACEHOLDER_HASH = "d41d8cd98f00b204e9800998ecf8427e"

MAX_ARTISTS_PER_COUNTRY = 500
MAX_TRACKS_PER_COUNTRY = 2000
MAX_ALBUMS_PER_COUNTRY = 750
MAX_GLOBAL_ARTISTS = 1500
MAX_GLOBAL_TRACKS = 5000
MAX_GENRE_ARTISTS = 420
MAX_GENRE_TRACKS = 1600

PROTECTED_V2_IGNORE_PATTERNS: tuple[str, ...] = (
    "index/ranked/**",
    "index/top_global/**",
    "meta/authority_registry.json",
    "meta/battle_countries_171.json",
)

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
    """Thread-safe monotonic rate limiter."""

    def __init__(self, min_interval_sec: float) -> None:
        self.min_interval = min_interval_sec
        self._last = 0.0
        self._lock = threading.Lock()

    def wait(self) -> None:
        with self._lock:
            now = time.monotonic()
            elapsed = now - self._last
            sleep_for = self.min_interval - elapsed if elapsed < self.min_interval else 0.0
            self._last = now + sleep_for
        if sleep_for > 0:
            time.sleep(sleep_for)


PAREN_FEAT_RE = re.compile(
    r"\s*[\(\[](?:feat\.?|ft\.?|featuring|with|prod\.?\s*by)\b[^\)\]]*[\)\]]",
    re.IGNORECASE,
)
PRIMARY_ARTIST_SPLIT_RE = re.compile(
    r"\s*(?:\b(?:featuring|feat\.?|ft\.?|with|prod\.?\s*by)\b|[&,;/×]|\s+[xX]\s+)\s*",
    re.IGNORECASE,
)
COLLAB_SIGNAL_RE = re.compile(
    r"(?:\b(?:feat\.?|ft\.?|featuring|with|vs\.?)\b|\s+[xX×&]\s+|[\(\[]\s*(?:feat\.?|ft\.?|featuring|with)\b)",
    re.IGNORECASE,
)
KNOWN_AMPERSAND_ACTS = {
    "simon & garfunkel",
    "hall & oates",
    "earth, wind & fire",
    "florence + the machine",
    "polo & pan",
    "mumford & sons",
    "tegan and sara",
    "above & beyond",
    "chase & status",
    "brooks & dunn",
    "kool & the gang",
    "salt-n-pepa",
}


def extract_primary_artist_name(raw_name: str) -> str:
    """Canonicalize artist name to solo primary act by stripping guest/collab credits."""
    cleaned = re.sub(r"\s+", " ", str(raw_name or "")).strip()
    if not cleaned:
        return ""
    if cleaned.lower() in KNOWN_AMPERSAND_ACTS:
        return cleaned
    cleaned = PAREN_FEAT_RE.sub("", cleaned).strip()
    parts = [p.strip(" -([{/|,;&") for p in PRIMARY_ARTIST_SPLIT_RE.split(cleaned) if p.strip(" -([{/|,;&")]
    return parts[0] if parts else cleaned


def is_collab_track(title: str, artist_name: str = "") -> bool:
    """Detect whether a track title or credited artist string represents a collaboration."""
    if COLLAB_SIGNAL_RE.search(title or ""):
        return True
    cleaned_artist = (artist_name or "").strip()
    if cleaned_artist and cleaned_artist.lower() not in KNOWN_AMPERSAND_ACTS:
        if COLLAB_SIGNAL_RE.search(cleaned_artist):
            return True
    return False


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


SINGLE_RELEASE_TITLE_RE = re.compile(
    r"(?:\s-\s*single\b|\(\s*single\s*\)|\[\s*single\s*\]|\bsingle\s+version\b)",
    flags=re.IGNORECASE,
)

HIPHOP_EXCLUDED_LABEL_RE = re.compile(
    r"\b(chaabi|shaabi|rai|raï|tarab|arabic\s+pop|khaliji|khaleeji|gnawa|andalusi|mahraganat|folk|traditional|singer[\s-]?songwriter|oud|world|world\s+music|classical|jazz|acoustic|instrumental|amazigh|berber|malhoun|mediterranean|north\s+african)\b",
    flags=re.IGNORECASE,
)

COMPILED_GENRE_KEYWORD_RULES: tuple[tuple[str, tuple[re.Pattern[str], ...]], ...] = tuple(
    (
        canonical,
        tuple(re.compile(rf"(?<!\w){re.escape(kw)}(?!\w)", flags=re.IGNORECASE) for kw in keywords),
    )
    for canonical, keywords in GENRE_KEYWORD_RULES
)


def is_valid_album_or_ep(
    title: str,
    track_count: int | None = None,
    record_type: str | None = None,
) -> bool:
    clean_title = (title or "").strip()
    if not clean_title:
        return False
    clean_type = (record_type or "").strip().lower()
    if clean_type == "single":
        return False
    if SINGLE_RELEASE_TITLE_RE.search(clean_title):
        return False
    if isinstance(track_count, int) and track_count > 0:
        return track_count >= 4
    return clean_type in ("album", "ep")


def is_noise_title(title: str) -> bool:
    return bool(NOISE_TITLE_RE.search(title or ""))


def canonical_album_key(artist_name: str, album_title: str) -> str:
    base = EDITION_SUFFIX_RE.sub("", album_title or "").strip()
    return f"{normalize_text(extract_primary_artist_name(artist_name))}::{normalize_text(base)}"


def canonical_track_key(artist_name: str, track_title: str) -> str:
    clean = PAREN_FEAT_RE.sub("", track_title or "")
    return f"{normalize_text(extract_primary_artist_name(artist_name))}::{normalize_text(clean)}"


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
    for canonical, patterns in COMPILED_GENRE_KEYWORD_RULES:
        for pat in patterns:
            if pat.search(low):
                return canonical
    return None


def fuse_canonical_genres(
    raw_labels: list[str],
    deezer_genre_ids: list[int],
    country_code: str,
) -> list[str]:
    scores: dict[str, int] = {}
    explicit_rap_signal = False
    explicit_non_rap_signal = False
    deezer_rap_hits = 0
    deezer_non_rap_hits = 0

    for gid in deezer_genre_ids:
        mapped = DEEZER_GENRE_ID_MAP.get(gid)
        if mapped:
            scores[mapped] = scores.get(mapped, 0) + 2
            if gid == 116 or mapped == "hiphop_rap":
                explicit_rap_signal = True
                deezer_rap_hits += 1
            else:
                deezer_non_rap_hits += 1
    for label in raw_labels:
        if HIPHOP_EXCLUDED_LABEL_RE.search(label or ""):
            explicit_non_rap_signal = True
        mapped = map_raw_genre_to_canonical(label)
        if mapped:
            scores[mapped] = scores.get(mapped, 0) + 1
            if mapped == "hiphop_rap":
                explicit_rap_signal = True

    deezer_116_is_dominant = deezer_rap_hits > 0 and deezer_rap_hits > deezer_non_rap_hits

    # Strict negative exclusion guard: never assign hiphop_rap when acoustic/oud/world/
    # classical/jazz/traditional/MENA tags are present unless Deezer Genre ID 116 is
    # explicitly the dominant album/track genre.
    if "hiphop_rap" in scores and explicit_non_rap_signal and not deezer_116_is_dominant:
        scores.pop("hiphop_rap", None)
    elif "hiphop_rap" in scores and not explicit_rap_signal:
        scores.pop("hiphop_rap", None)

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


def _extract_country_codes(data: Any) -> list[str]:
    entries: list[Any]
    if isinstance(data, list):
        entries = data
    elif isinstance(data, dict):
        if isinstance(data.get("countries"), list):
            entries = data["countries"]
        elif isinstance(data.get("countries"), dict):
            entries = list(data["countries"].keys())
        else:
            entries = list(data.keys())
    else:
        return []

    codes: list[str] = []
    for entry in entries:
        if isinstance(entry, str):
            code = entry.strip().upper()
        elif isinstance(entry, dict):
            code = str(
                entry.get("code") or entry.get("iso2") or entry.get("cc") or ""
            ).strip().upper()
        else:
            continue
        if len(code) == 2 and code.isalpha() and code != "ALL" and code not in codes:
            codes.append(code)
    return codes


def load_target_countries(out_dir: Path | None = None) -> list[str]:
    if out_dir is not None:
        hf_registry = out_dir / "meta" / "battle_countries_171.json"
        if hf_registry.exists():
            try:
                data = json.loads(hf_registry.read_text(encoding="utf-8"))
                codes = _extract_country_codes(data)
                if codes:
                    return codes
            except (OSError, ValueError):
                pass
    if not COUNTRIES_JSON_PATH.exists():
        raise FileNotFoundError(f"Missing country registry at {COUNTRIES_JSON_PATH}")
    data = json.loads(COUNTRIES_JSON_PATH.read_text(encoding="utf-8"))
    return _extract_country_codes(data)


def _parse_shard_version(shard: dict[str, Any] | None) -> int:
    if not isinstance(shard, dict):
        return 1
    try:
        return int(shard.get("v", 1))
    except (TypeError, ValueError):
        return 1


def is_v2_shard(shard: dict[str, Any] | None) -> bool:
    return _parse_shard_version(shard) >= 2


def _extract_artist_genres(artist: dict[str, Any]) -> list[str]:
    raw_g = artist.get("g")
    if isinstance(raw_g, str):
        cleaned = raw_g.strip()
        return [cleaned] if cleaned else []
    if isinstance(raw_g, list):
        return [str(g).strip() for g in raw_g if str(g).strip()]
    return []


def _primary_artist_genre(artist: dict[str, Any]) -> str | None:
    genres = _extract_artist_genres(artist)
    return genres[0] if genres else None


def _track_matches_genre(tr: dict[str, Any], genre: str) -> bool:
    tg = tr.get("g")
    if isinstance(tg, str):
        return tg.strip() == genre
    if isinstance(tg, list):
        return genre in tg
    return False


def _next_prefixed_seq(keys: Any, prefix: str) -> int:
    max_num = 0
    pat = re.compile(rf"^{re.escape(prefix)}(\d+)$")
    for k in keys:
        m = pat.match(str(k))
        if m:
            num = int(m.group(1))
            if num > max_num:
                max_num = num
    return max_num


def merge_into_v2_shard(
    existing: dict[str, Any],
    harvested: dict[str, Any],
) -> dict[str, Any]:
    """Non-destructively merge newly discovered studio albums & tracks into a v2 shard.

    Preserves every existing artist (exact g, sub, tier, fans, cf, img, cc), album,
    and track, keeps v=2 and updatedAt, and merges only newly discovered studio albums
    and tracks for existing artists (deduplicated by Deezer ID `dz`, ISRC, and
    normalized title, filtered by `NOISE_TITLE_RE`).
    """
    merged: dict[str, Any] = copy.deepcopy(existing)
    merged["v"] = 2
    if "updatedAt" in existing:
        merged["updatedAt"] = existing["updatedAt"]

    existing_artists: dict[str, dict[str, Any]] = merged.setdefault("artists", {})
    existing_albums: dict[str, dict[str, Any]] = merged.setdefault("albums", {})
    existing_tracks: dict[str, dict[str, Any]] = merged.setdefault("tracks", {})

    # Index existing artists without mutating or discarding any v2 artist records
    artist_by_dz: dict[str, str] = {}
    artist_by_it: dict[str, str] = {}
    artist_by_norm: dict[str, str] = {}
    for ex_aid, ex_artist in existing_artists.items():
        if not isinstance(ex_artist, dict):
            continue
        dz = str(ex_artist.get("dz") or "").strip()
        if dz:
            artist_by_dz.setdefault(dz, ex_aid)
        it = str(ex_artist.get("it") or "").strip()
        if it:
            artist_by_it.setdefault(it, ex_aid)
        norm_name = normalize_text(extract_primary_artist_name(ex_artist.get("n") or ""))
        if norm_name:
            artist_by_norm.setdefault(norm_name, ex_aid)

    harvested_to_existing_aid: dict[str, str] = {}
    for h_aid, h_artist in (harvested.get("artists") or {}).items():
        if not isinstance(h_artist, dict):
            continue
        h_dz = str(h_artist.get("dz") or "").strip()
        h_it = str(h_artist.get("it") or "").strip()
        h_norm = normalize_text(extract_primary_artist_name(h_artist.get("n") or ""))
        matched_aid = (
            (artist_by_dz.get(h_dz) if h_dz else None)
            or (artist_by_it.get(h_it) if h_it else None)
            or (artist_by_norm.get(h_norm) if h_norm else None)
        )
        if matched_aid and matched_aid in existing_artists:
            harvested_to_existing_aid[h_aid] = matched_aid

    if not harvested_to_existing_aid:
        return merged

    # Index existing tracks for deduplication by Deezer ID, ISRC, and normalized title
    track_by_dz: dict[str, str] = {}
    track_by_isrc: dict[str, str] = {}
    track_by_norm: dict[str, str] = {}
    artist_existing_tracks: dict[str, list[str]] = {}
    for ex_tid, ex_tr in existing_tracks.items():
        if not isinstance(ex_tr, dict):
            continue
        ex_aid = str(ex_tr.get("a") or "")
        if ex_aid:
            artist_existing_tracks.setdefault(ex_aid, []).append(ex_tid)
        ex_dz = str(ex_tr.get("dz") or "").strip()
        if ex_dz:
            track_by_dz.setdefault(ex_dz, ex_tid)
        ex_isrc = str(ex_tr.get("isrc") or "").strip()
        if ex_isrc:
            track_by_isrc.setdefault(ex_isrc, ex_tid)
        ex_title = (ex_tr.get("t") or "").strip()
        ex_artist_name = (existing_artists.get(ex_aid) or {}).get("n") or ""
        if ex_title:
            ck = canonical_track_key(ex_artist_name, ex_title)
            if ck:
                track_by_norm.setdefault(ck, ex_tid)
            clean_norm = normalize_text(PAREN_FEAT_RE.sub("", ex_title))
            if ex_aid and clean_norm:
                track_by_norm.setdefault(f"{ex_aid}::{clean_norm}", ex_tid)
            raw_norm = normalize_text(ex_title)
            if ex_aid and raw_norm:
                track_by_norm.setdefault(f"{ex_aid}::{raw_norm}", ex_tid)

    # Index existing albums for deduplication by Deezer ID and normalized title
    album_by_dz: set[str] = set()
    album_by_norm: set[str] = set()
    for ex_al in existing_albums.values():
        if not isinstance(ex_al, dict):
            continue
        ex_dz = str(ex_al.get("dz") or "").strip()
        if ex_dz:
            album_by_dz.add(ex_dz)
        ex_aid = str(ex_al.get("a") or "")
        ex_title = (ex_al.get("t") or "").strip()
        ex_artist_name = (existing_artists.get(ex_aid) or {}).get("n") or ""
        if ex_title:
            ck = canonical_album_key(ex_artist_name, ex_title)
            if ck:
                album_by_norm.add(ck)
            base_norm = normalize_text(EDITION_SUFFIX_RE.sub("", ex_title).strip())
            if ex_aid and base_norm:
                album_by_norm.add(f"{ex_aid}::{base_norm}")
            raw_norm = normalize_text(ex_title)
            if ex_aid and raw_norm:
                album_by_norm.add(f"{ex_aid}::{raw_norm}")

    track_seq = _next_prefixed_seq(existing_tracks.keys(), "t_")
    album_seq = _next_prefixed_seq(existing_albums.keys(), "al_")

    # Merge only newly discovered tracks for existing artists
    harvested_to_merged_tid: dict[str, str] = {}
    newly_added_track_h_al: dict[str, str] = {}
    for h_tid, h_tr in (harvested.get("tracks") or {}).items():
        if not isinstance(h_tr, dict):
            continue
        ex_aid = harvested_to_existing_aid.get(str(h_tr.get("a") or ""))
        if not ex_aid:
            continue
        title = (h_tr.get("t") or "").strip()
        if not title or is_noise_title(title):
            continue

        h_dz = str(h_tr.get("dz") or "").strip()
        h_isrc = str(h_tr.get("isrc") or "").strip()
        ex_artist = existing_artists[ex_aid]
        ex_artist_name = ex_artist.get("n") or ""
        ck = canonical_track_key(ex_artist_name, title)
        clean_key = f"{ex_aid}::{normalize_text(PAREN_FEAT_RE.sub('', title))}"
        raw_key = f"{ex_aid}::{normalize_text(title)}"

        matched_tid = (
            (track_by_dz.get(h_dz) if h_dz else None)
            or (track_by_isrc.get(h_isrc) if h_isrc else None)
            or track_by_norm.get(ck)
            or track_by_norm.get(clean_key)
            or track_by_norm.get(raw_key)
        )
        if matched_tid:
            harvested_to_merged_tid[h_tid] = matched_tid
            continue

        track_seq += 1
        new_tid = f"t_{track_seq}"
        while new_tid in existing_tracks:
            track_seq += 1
            new_tid = f"t_{track_seq}"

        new_tr = dict(h_tr)
        new_tr["a"] = ex_aid
        locked_genre = _primary_artist_genre(ex_artist)
        if locked_genre:
            new_tr["g"] = locked_genre
        orig_h_al = new_tr.pop("al", None)

        existing_tracks[new_tid] = new_tr
        harvested_to_merged_tid[h_tid] = new_tid
        artist_existing_tracks.setdefault(ex_aid, []).append(new_tid)
        if orig_h_al:
            newly_added_track_h_al[new_tid] = str(orig_h_al)
        if h_dz:
            track_by_dz[h_dz] = new_tid
        if h_isrc:
            track_by_isrc[h_isrc] = new_tid
        if ck:
            track_by_norm[ck] = new_tid
        track_by_norm[clean_key] = new_tid
        track_by_norm[raw_key] = new_tid

    # Merge only newly discovered studio albums for existing artists
    harvested_to_merged_alid: dict[str, str] = {}
    for h_alid, h_al in (harvested.get("albums") or {}).items():
        if not isinstance(h_al, dict):
            continue
        ex_aid = harvested_to_existing_aid.get(str(h_al.get("a") or ""))
        if not ex_aid:
            continue
        al_title = (h_al.get("t") or "").strip()
        if not al_title or is_noise_title(al_title):
            continue
        if not is_valid_album_or_ep(al_title, h_al.get("tc"), h_al.get("rt")):
            continue

        h_dz = str(h_al.get("dz") or "").strip()
        ex_artist = existing_artists[ex_aid]
        ex_artist_name = ex_artist.get("n") or ""
        ck = canonical_album_key(ex_artist_name, al_title)
        base_key = f"{ex_aid}::{normalize_text(EDITION_SUFFIX_RE.sub('', al_title).strip())}"
        raw_key = f"{ex_aid}::{normalize_text(al_title)}"

        if (
            (h_dz and h_dz in album_by_dz)
            or (ck and ck in album_by_norm)
            or base_key in album_by_norm
            or raw_key in album_by_norm
        ):
            continue

        mapped_aud: list[str] = []
        for h_tid in h_al.get("aud") or []:
            mapped = harvested_to_merged_tid.get(str(h_tid))
            if mapped and mapped in existing_tracks and mapped not in mapped_aud:
                mapped_aud.append(mapped)
        if len(mapped_aud) < 3:
            for fallback_tid in (ex_artist.get("sig") or []) + artist_existing_tracks.get(ex_aid, []):
                if len(mapped_aud) >= 3:
                    break
                if fallback_tid in existing_tracks and fallback_tid not in mapped_aud:
                    mapped_aud.append(fallback_tid)
        if not mapped_aud:
            continue

        album_seq += 1
        new_alid = f"al_{album_seq}"
        while new_alid in existing_albums:
            album_seq += 1
            new_alid = f"al_{album_seq}"

        new_al = dict(h_al)
        new_al["a"] = ex_aid
        locked_genre = _primary_artist_genre(ex_artist)
        if locked_genre:
            new_al["g"] = locked_genre
        new_al["lead"] = mapped_aud[0]
        new_al["aud"] = mapped_aud[:3]

        existing_albums[new_alid] = new_al
        harvested_to_merged_alid[str(h_alid)] = new_alid
        if h_dz:
            album_by_dz.add(h_dz)
        if ck:
            album_by_norm.add(ck)
        album_by_norm.add(base_key)
        album_by_norm.add(raw_key)

    for new_tid, h_alid in newly_added_track_h_al.items():
        merged_alid = harvested_to_merged_alid.get(h_alid)
        if merged_alid and new_tid in existing_tracks:
            existing_tracks[new_tid]["al"] = merged_alid

    return merged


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


HTTP_TIMEOUT: tuple[float, float] = (6.0, 12.0)


class MusicAtlasHarvester:
    def __init__(self, out_dir: Path, dataset_id: str, dry_run: bool = False) -> None:
        self.out_dir = out_dir
        self.dataset_id = dataset_id
        self.dry_run = dry_run
        self.session = requests.Session()
        adapter = HTTPAdapter(pool_connections=16, pool_maxsize=16)
        self.session.mount("https://", adapter)
        self.session.mount("http://", adapter)
        self.session.headers.update({"User-Agent": USER_AGENT, "Accept": "application/json"})

        self.mb_limiter = RateLimiter(1.1)
        self.wd_limiter = RateLimiter(1.1)
        self.dz_limiter = RateLimiter(0.14)  # ~35 req / 5s soft cap across worker threads
        self.it_limiter = RateLimiter(2.4)   # ~25 req / min soft cap
        self.curated_seeds = parse_curated_seeds_from_ts()

    def _get_json(
        self,
        url: str,
        *,
        params: dict[str, Any] | None = None,
        limiter: RateLimiter | None = None,
        timeout: tuple[float, float] = HTTP_TIMEOUT,
        retries: int = 2,
    ) -> dict[str, Any] | None:
        max_attempts = max(1, min(retries, 2))
        for attempt in range(max_attempts):
            if limiter:
                limiter.wait()
            try:
                resp = self.session.get(url, params=params, timeout=timeout)
                if resp.status_code in (429, 503, 502, 504):
                    if attempt + 1 < max_attempts:
                        time.sleep(min(1.5 * (attempt + 1), 3.0))
                    continue
                if resp.status_code != 200:
                    return None
                return resp.json()
            except (requests.RequestException, ValueError):
                if attempt + 1 < max_attempts:
                    time.sleep(1.0)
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
            timeout=HTTP_TIMEOUT,
            retries=2,
        )
        if not data:
            return []
        bindings = data.get("results", {}).get("bindings", [])
        artists: list[dict[str, Any]] = []
        for row in bindings:
            name = extract_primary_artist_name(row.get("artistLabel", {}).get("value") or "")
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
            timeout=HTTP_TIMEOUT,
            retries=2,
        )
        if not data:
            return []
        out: list[dict[str, Any]] = []
        for row in data.get("artists", []):
            name = extract_primary_artist_name(row.get("name") or "")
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

    def expand_morocco_deezer_related(
        self,
        seed_artists: list[dict[str, Any]],
        max_anchors: int = 24,
    ) -> list[dict[str, Any]]:
        """Expand Morocco (MA) coverage using Deezer related-artists from verified Moroccan anchors."""
        anchors = seed_artists[:max_anchors]
        expanded: list[dict[str, Any]] = []

        def fetch_anchor_related(anchor: dict[str, Any]) -> list[dict[str, Any]]:
            dz_artist = self.resolve_deezer_artist(anchor["name"], anchor.get("dz"))
            dz_id = str(dz_artist["id"]) if dz_artist and dz_artist.get("id") else None
            if not dz_id:
                return []
            rel_data = self._get_json(
                f"https://api.deezer.com/artist/{dz_id}/related",
                params={"limit": "15"},
                limiter=self.dz_limiter,
                timeout=HTTP_TIMEOUT,
                retries=1,
            )
            if not rel_data:
                return []
            rows: list[dict[str, Any]] = []
            for row in rel_data.get("data", []):
                rel_name = extract_primary_artist_name(row.get("name") or "")
                rel_id = str(row.get("id") or "").strip()
                if not rel_name or not rel_id or is_noise_title(rel_name):
                    continue
                nb_fan = int(row.get("nb_fan") or 0)
                if nb_fan < 1500:
                    continue
                rows.append(
                    {
                        "name": rel_name,
                        "cc": "MA",
                        "wd": False,
                        "mb": False,
                        "seed": True,
                        "dz": rel_id,
                        "raw_genres": list(anchor.get("raw_genres") or []),
                        "sitelinks": min(28, max(5, nb_fan // 15000)),
                    }
                )
            return rows

        with ThreadPoolExecutor(max_workers=4) as pool:
            futures = [pool.submit(fetch_anchor_related, anchor) for anchor in anchors]
            for fut in as_completed(futures):
                try:
                    expanded.extend(fut.result())
                except Exception:
                    continue
        return expanded

    def discover_verified_artists(self, iso2: str) -> list[dict[str, Any]]:
        merged: dict[str, dict[str, Any]] = {}
        is_morocco = iso2 == "MA"

        def upsert(entry: dict[str, Any]) -> None:
            clean_name = extract_primary_artist_name(entry["name"])
            key = normalize_text(clean_name)
            if not key or is_noise_title(clean_name):
                return
            existing = merged.get(key)
            if not existing:
                merged[key] = {
                    "name": clean_name,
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

        wd_limit = 340 if is_morocco else 180
        for row in self.discover_wikidata_artists(iso2, limit=wd_limit):
            upsert(row)

        if is_morocco or len(merged) < 90:
            for row in self.discover_musicbrainz_artists(iso2, limit=100):
                upsert(row)

        seed_map = self.curated_seeds.get(iso2, {})
        seed_entries_for_expansion: list[dict[str, Any]] = []
        for genre_key, names in seed_map.items():
            for name in names:
                seed_obj = {
                    "name": name,
                    "cc": iso2,
                    "seed": True,
                    "raw_genres": [] if genre_key == "all" else [genre_key],
                    "sitelinks": 45 if is_morocco else 40,
                }
                upsert(seed_obj)
                if is_morocco:
                    seed_entries_for_expansion.append(seed_obj)

        # Deep Morocco-first Deezer related-artists expansion (Rap, Pop, Chaabi, Gnawa, Rai, Amazigh, Indie)
        if is_morocco and len(merged) < 360:
            related_rows = self.expand_morocco_deezer_related(
                seed_entries_for_expansion or list(merged.values()),
                max_anchors=24,
            )
            for row in related_rows:
                upsert(row)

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
                timeout=HTTP_TIMEOUT,
                retries=2,
            )
            if data and data.get("id") and not data.get("error"):
                return data

        data = self._get_json(
            "https://api.deezer.com/search/artist",
            params={"q": name, "limit": "5"},
            limiter=self.dz_limiter,
            timeout=HTTP_TIMEOUT,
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
            timeout=HTTP_TIMEOUT,
            retries=1,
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

    def _fetch_single_artist_bundle(
        self,
        cand: dict[str, Any],
        *,
        allow_itunes_search: bool,
        deadline: float | None,
    ) -> dict[str, Any] | None:
        if deadline is not None and time.monotonic() >= deadline:
            return None

        dz_artist = self.resolve_deezer_artist(cand["name"], cand.get("dz"))
        dz_id = str(dz_artist["id"]) if dz_artist and dz_artist.get("id") else None

        it_id = cand.get("it") if (cand.get("it") and str(cand.get("it")).isdigit()) else None
        if not it_id and allow_itunes_search and (not dz_id or cand["seed"] or cand["sitelinks"] >= 20):
            if deadline is None or time.monotonic() < deadline:
                it_artist = self.resolve_itunes_artist(cand["name"], it_id)
                if it_artist and it_artist.get("artistId"):
                    it_id = str(it_artist["artistId"])

        if not dz_id and not it_id:
            return None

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

        if dz_id and (deadline is None or time.monotonic() < deadline):
            top_res = self._get_json(
                f"https://api.deezer.com/artist/{dz_id}/top",
                params={"limit": "12"},
                limiter=self.dz_limiter,
                timeout=HTTP_TIMEOUT,
                retries=2,
            )
            for tr in (top_res or {}).get("data", []):
                title = (tr.get("title") or "").strip()
                if not title or is_noise_title(title):
                    continue
                raw_tr_artist = (tr.get("artist") or {}).get("name") or cand["name"]
                primary_tr_artist = extract_primary_artist_name(raw_tr_artist)
                if name_similarity(cand["name"], primary_tr_artist) < 0.72:
                    continue
                al_obj = tr.get("album") or {}
                collab_flag = is_collab_track(title, raw_tr_artist)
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
                        "isCollab": collab_flag,
                    }
                )

            if deadline is None or time.monotonic() < deadline:
                alb_res = self._get_json(
                    f"https://api.deezer.com/artist/{dz_id}/albums",
                    params={"limit": "25"},
                    limiter=self.dz_limiter,
                    timeout=HTTP_TIMEOUT,
                    retries=1,
                )
                for al in (alb_res or {}).get("data", []):
                    al_title = (al.get("title") or "").strip()
                    if not al_title or is_noise_title(al_title):
                        continue
                    rec_type = (al.get("record_type") or "").strip().lower()
                    nb_tracks = int(al.get("nb_tracks") or 0)
                    if not is_valid_album_or_ep(al_title, nb_tracks, rec_type):
                        continue
                    gid = al.get("genre_id")
                    al_genre: str | None = None
                    if isinstance(gid, int) and gid > 0:
                        dz_genre_ids.append(gid)
                        al_genre = DEEZER_GENRE_ID_MAP.get(gid)
                    artist_albums_raw.append(
                        {
                            "title": al_title,
                            "y": parse_year(al.get("release_date")),
                            "tc": nb_tracks,
                            "rt": rec_type or None,
                            "g": al_genre,
                            "dz": str(al.get("id") or "") or None,
                            "it": None,
                            "img": extract_deezer_image_token(
                                al.get("cover_xl") or al.get("cover_big"), "cover"
                            ),
                            "pop": min(99, max(40, int((al.get("fans") or 1000) / 500))),
                        }
                    )

        if it_id and (deadline is None or time.monotonic() < deadline):
            it_songs = self._get_json(
                "https://itunes.apple.com/lookup",
                params={"id": it_id, "entity": "song", "limit": "15"},
                limiter=self.it_limiter,
                timeout=HTTP_TIMEOUT,
                retries=1,
            )
            for row in (it_songs or {}).get("results", []):
                if row.get("wrapperType") != "track":
                    continue
                title = (row.get("trackName") or "").strip()
                if not title or is_noise_title(title):
                    continue
                if row.get("primaryGenreName"):
                    raw_genres.append(str(row["primaryGenreName"]))
                raw_it_artist = (row.get("artistName") or cand["name"]).strip()
                collab_flag = is_collab_track(title, raw_it_artist)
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
                        "isCollab": collab_flag,
                    }
                )

            if not artist_albums_raw and (deadline is None or time.monotonic() < deadline):
                it_albums = self._get_json(
                    "https://itunes.apple.com/lookup",
                    params={"id": it_id, "entity": "album", "limit": "15"},
                    limiter=self.it_limiter,
                    timeout=HTTP_TIMEOUT,
                    retries=1,
                )
                for row in (it_albums or {}).get("results", []):
                    if row.get("wrapperType") != "collection":
                        continue
                    al_title = (row.get("collectionName") or "").strip()
                    tc = int(row.get("trackCount") or 0)
                    col_type = (row.get("collectionType") or "").strip().lower()
                    if not al_title or is_noise_title(al_title):
                        continue
                    if not is_valid_album_or_ep(al_title, tc, col_type or "album"):
                        continue
                    al_genre: str | None = None
                    if row.get("primaryGenreName"):
                        raw_genres.append(str(row["primaryGenreName"]))
                        al_genre = map_raw_genre_to_canonical(str(row["primaryGenreName"]))
                    artist_albums_raw.append(
                        {
                            "title": al_title,
                            "y": parse_year(row.get("releaseDate")),
                            "tc": tc,
                            "rt": "ep" if tc < 7 else "album",
                            "g": al_genre,
                            "dz": None,
                            "it": str(row.get("collectionId") or "") or None,
                            "img": extract_itunes_image_token(
                                row.get("artworkUrl100") or row.get("artworkUrl60")
                            ),
                            "pop": 62,
                        }
                    )

        if not artist_tracks_raw:
            return None

        return {
            "cand": cand,
            "dz_artist": dz_artist,
            "dz_id": dz_id,
            "it_id": it_id,
            "portrait_token": portrait_token,
            "raw_genres": raw_genres,
            "dz_genre_ids": dz_genre_ids,
            "tracks": artist_tracks_raw,
            "albums": artist_albums_raw,
        }

    def enrich_country_shard(
        self,
        iso2: str,
        max_enrich_artists: int | None = None,
        per_country_minutes: float = 5.5,
    ) -> dict[str, Any]:
        country_started = time.monotonic()
        deadline = (
            country_started + per_country_minutes * 60.0
            if per_country_minutes > 0
            else None
        )
        discovered = self.discover_verified_artists(iso2)
        target_cap = max_enrich_artists or (320 if iso2 == "MA" else 85)
        batch_candidates = discovered[:target_cap]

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

        # Enrich artists in parallel batches (4 workers) while enforcing hard per-country budget
        itunes_search_cap = 45 if iso2 == "MA" else 28
        enriched_bundles: list[tuple[int, dict[str, Any]]] = []
        chunk_size = 16

        with ThreadPoolExecutor(max_workers=4) as pool:
            for offset in range(0, len(batch_candidates), chunk_size):
                if deadline is not None and time.monotonic() >= deadline:
                    print(
                        f"[atlas] {iso2}: per-country time budget ({per_country_minutes:.1f}m) reached "
                        f"with {len(enriched_bundles)} enriched artists; finalizing shard.",
                        flush=True,
                    )
                    break
                chunk = batch_candidates[offset : offset + chunk_size]
                future_map = {
                    pool.submit(
                        self._fetch_single_artist_bundle,
                        cand,
                        allow_itunes_search=(offset + idx) < itunes_search_cap,
                        deadline=deadline,
                    ): (offset + idx)
                    for idx, cand in enumerate(chunk)
                }
                for fut in as_completed(future_map):
                    order_idx = future_map[fut]
                    try:
                        bundle = fut.result()
                    except Exception:
                        bundle = None
                    if bundle:
                        enriched_bundles.append((order_idx, bundle))

        enriched_bundles.sort(key=lambda item: item[0])

        for _, bundle in enriched_bundles:
            if len(tracks_out) >= MAX_TRACKS_PER_COUNTRY:
                break

            cand = bundle["cand"]
            dz_artist = bundle["dz_artist"]
            dz_id = bundle["dz_id"]
            it_id = bundle["it_id"]
            portrait_token = bundle["portrait_token"]
            raw_genres = bundle["raw_genres"]
            dz_genre_ids = bundle["dz_genre_ids"]
            artist_tracks_raw = bundle["tracks"]
            artist_albums_raw = bundle["albums"]

            # Sort solo tracks ahead of collab tracks so signature picks prioritize pure solo hits
            artist_tracks_raw.sort(
                key=lambda tr: (1 if tr.get("isCollab") else 0, -int(tr.get("pop") or 0))
            )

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
                if raw_tr.get("isCollab"):
                    tr_record["isCollab"] = True

                tracks_out[tid] = tr_record
                track_by_norm[norm_key] = tid
                artist_track_ids.append(tid)
                if raw_tr.get("album"):
                    akey = canonical_album_key(cand["name"], raw_tr["album"])
                    album_to_track_ids.setdefault(akey, []).append(tid)

            if not artist_track_ids:
                continue

            # Order artist tracks so solo signature tracks always lead over collab tracks
            artist_track_ids.sort(
                key=lambda tid: (
                    1 if tracks_out[tid].get("isCollab") else 0,
                    -int(tracks_out[tid].get("pop") or 0),
                )
            )

            # Deduplicate studio albums (keep earliest original release with highest popularity)
            dedup_albums: dict[str, dict[str, Any]] = {}
            for raw_al in artist_albums_raw:
                akey = canonical_album_key(cand["name"], raw_al["title"])
                prev = dedup_albums.get(akey)
                if not prev:
                    dedup_albums[akey] = dict(raw_al)
                else:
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
                if not is_valid_album_or_ep(
                    al_data.get("title", ""),
                    al_data.get("tc"),
                    al_data.get("rt"),
                ):
                    continue
                aud_tracks = list(album_to_track_ids.get(akey, []))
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
                    "g": al_data.get("g") or primary_genre,
                    "pop": al_data["pop"],
                    "lead": aud_tracks[0],
                    "aud": aud_tracks[:3],
                }
                if al_data.get("rt"):
                    al_record["rt"] = al_data["rt"]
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

        manifest_path = self.out_dir / "manifest.json"
        prior_manifest: dict[str, Any] = {}
        if manifest_path.exists():
            try:
                loaded_prior = json.loads(manifest_path.read_text(encoding="utf-8"))
                if isinstance(loaded_prior, dict):
                    prior_manifest = loaded_prior
            except (OSError, ValueError):
                prior_manifest = {}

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
                    "updatedAt": shard.get("updatedAt") or shard.get("generatedAt") or now_iso,
                }

        has_v2_shard = any(is_v2_shard(shard) for shard in all_country_shards)
        manifest_version = 2 if has_v2_shard else version_int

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
                    if genre_filter and genre_filter not in _extract_artist_genres(artist):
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
                    if tr.get("a") == aid and (not genre_filter or _track_matches_genre(tr, genre_filter))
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
                "v": manifest_version,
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

        totals = {
            "countries": len(country_stats),
            "artists": sum(int(stats.get("artists", 0)) for stats in country_stats.values()),
            "albums": sum(int(stats.get("albums", 0)) for stats in country_stats.values()),
            "tracks": sum(int(stats.get("tracks", 0)) for stats in country_stats.values()),
        }

        manifest: dict[str, Any] = {
            "v": manifest_version,
            "dataset": self.dataset_id,
            "generatedAt": now_iso,
            "countries": country_stats,
            "genres": genre_stats,
            "totals": totals,
            "global": {
                "artists": len(global_shard["artists"]),
                "albums": len(global_shard["albums"]),
                "tracks": len(global_shard["tracks"]),
            },
        }
        if "rankedIndex" in prior_manifest and prior_manifest["rankedIndex"] is not None:
            manifest["rankedIndex"] = prior_manifest["rankedIndex"]
        for extra_key in ("topGlobal", "topGlobalIndex", "authorityRegistry", "battleCountries"):
            if extra_key in prior_manifest and extra_key not in manifest:
                manifest[extra_key] = prior_manifest[extra_key]

        manifest_path.write_text(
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
            ignore_patterns=list(PROTECTED_V2_IGNORE_PATTERNS),
            delete_patterns=None,
            commit_message=f"chore(atlas): update {', '.join(harvested_codes)}",
        )
        print(f"[atlas] Uploaded {len(harvested_codes)} country shards to {self.dataset_id}")

    def _is_morocco_missing_or_stale(self, state: dict[str, Any]) -> bool:
        ma_shard = self.out_dir / "shards" / "countries" / "MA.json"
        ma_meta = (state.get("countries") or {}).get("MA") or {}
        if not ma_shard.exists() or int(ma_meta.get("artists") or 0) < 120:
            return True
        updated_raw = str(ma_meta.get("updatedAt") or "").strip()
        if not updated_raw:
            return True
        try:
            updated_dt = datetime.fromisoformat(updated_raw.replace("Z", "+00:00"))
            age_days = (datetime.now(timezone.utc) - updated_dt).total_seconds() / 86400.0
            return age_days >= 7.0
        except ValueError:
            return True

    def run(
        self,
        explicit_countries: list[str] | None,
        batch_size: int,
        max_minutes: float = 42.0,
        per_country_minutes: float = 5.5,
    ) -> None:
        started_at = time.monotonic()
        state = self.pull_existing_state()
        all_codes = load_target_countries(self.out_dir)
        cursor = int(state.get("cursor") or 0) % max(1, len(all_codes))
        prepended_morocco = False

        if explicit_countries:
            batch = [c for c in explicit_countries if len(c) == 2 and c.isalpha()]
        else:
            rotated = all_codes[cursor:] + all_codes[:cursor]
            batch = rotated[: max(1, batch_size)]
            if self._is_morocco_missing_or_stale(state):
                if "MA" in batch:
                    batch.remove("MA")
                else:
                    prepended_morocco = True
                batch.insert(0, "MA")
                batch = batch[: max(1, batch_size)]

        countries_dir = self.out_dir / "shards" / "countries"
        meta_dir = self.out_dir / "meta"
        countries_dir.mkdir(parents=True, exist_ok=True)
        meta_dir.mkdir(parents=True, exist_ok=True)

        harvested: list[str] = []
        rotated_completed = 0
        for iso2 in batch:
            if harvested and max_minutes > 0:
                elapsed_sec = time.monotonic() - started_at
                if elapsed_sec >= max_minutes * 60.0:
                    print(
                        f"[atlas] Soft time budget reached after {elapsed_sec / 60.0:.1f}m; "
                        f"stopping batch gracefully after {len(harvested)} uploaded shards.",
                        flush=True,
                    )
                    break

            print(f"[atlas] Harvesting {iso2} (budget {per_country_minutes:.1f}m)...", flush=True)
            country_t0 = time.monotonic()
            shard = self.enrich_country_shard(
                iso2,
                per_country_minutes=per_country_minutes,
            )
            out_path = countries_dir / f"{iso2}.json"
            existing_shard: dict[str, Any] | None = None
            if out_path.exists():
                try:
                    loaded_existing = json.loads(out_path.read_text(encoding="utf-8"))
                    if isinstance(loaded_existing, dict):
                        existing_shard = loaded_existing
                except (OSError, ValueError):
                    existing_shard = None

            if existing_shard is not None and is_v2_shard(existing_shard):
                prev_albums = len(existing_shard.get("albums", {}))
                prev_tracks = len(existing_shard.get("tracks", {}))
                shard = merge_into_v2_shard(existing_shard, shard)
                added_albums = len(shard.get("albums", {})) - prev_albums
                added_tracks = len(shard.get("tracks", {})) - prev_tracks
                print(
                    f"[atlas] {iso2}: v2 shard preserved "
                    f"(+{added_albums} albums, +{added_tracks} tracks merged)",
                    flush=True,
                )

            out_path.write_text(
                json.dumps(shard, ensure_ascii=False, separators=(",", ":")),
                encoding="utf-8",
            )
            shard_updated_at = (
                shard.get("updatedAt")
                or shard.get("generatedAt")
                or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            )
            state.setdefault("countries", {})[iso2] = {
                "updatedAt": shard_updated_at,
                "artists": len(shard.get("artists", {})),
                "albums": len(shard.get("albums", {})),
                "tracks": len(shard.get("tracks", {})),
            }
            harvested.append(iso2)
            if not explicit_countries and not (prepended_morocco and iso2 == "MA"):
                rotated_completed += 1
                state["cursor"] = (cursor + rotated_completed) % max(1, len(all_codes))

            (meta_dir / "build-state.json").write_text(
                json.dumps(state, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
            manifest = self.rebuild_rollups_and_manifest()
            country_elapsed = time.monotonic() - country_t0
            print(
                f"[atlas] {iso2} done in {country_elapsed:.1f}s: {len(shard['artists'])} artists, "
                f"{len(shard['albums'])} albums, {len(shard['tracks'])} tracks "
                f"(manifest: {len(manifest['countries'])} countries, {manifest['global']['tracks']} global tracks)",
                flush=True,
            )
            self.push_to_huggingface([iso2])


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Harvest NL Music Atlas shards to Hugging Face.")
    parser.add_argument(
        "--batch-size",
        type=int,
        default=6,
        help="Number of countries to process in rotating batch mode (default: 6).",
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
        default=42.0,
        help="Soft time budget in minutes before stopping the batch gracefully (0 disables).",
    )
    parser.add_argument(
        "--per-country-minutes",
        type=float,
        default=5.5,
        help="Hard per-country enrichment budget in minutes before finalizing and uploading (0 disables).",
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
        per_country_minutes=args.per_country_minutes,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
