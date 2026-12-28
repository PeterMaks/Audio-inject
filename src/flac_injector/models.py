import re
from pathlib import Path
from typing import Any

from pydantic import BaseModel, Field, model_validator

PLACEHOLDER_TAG_VALUES: set[str] = {
    "unknown",
    "unknown album",
    "unknown artist",
    "unknown title",
    "untitled",
    "none",
    "null",
    "no album",
    "no artist",
    "placeholder",
}

COMPOUND_ARTISTS: list[str] = sorted(
    [
        "crosby, stills, nash & young",
        "crosby, stills & nash",
        "earth, wind & fire",
        "tyler, the creator",
        "blood, sweat & tears",
        "emerson, lake & palmer",
        "huey lewis and the news",
        "huey lewis & the news",
        "tom petty and the heartbreakers",
        "tom petty & the heartbreakers",
        "bob marley & the wailers",
        "bob marley and the wailers",
        "florence + the machine",
        "florence and the machine",
        "marina and the diamonds",
        "kc and the sunshine band",
        "kc & the sunshine band",
        "joan jett & the blackhearts",
        "joan jett and the blackhearts",
        "sly & the family stone",
        "sly and the family stone",
        "gladys knight & the pips",
        "gladys knight and the pips",
        "echo & the bunnymen",
        "echo and the bunnymen",
        "siouxsie and the banshees",
        "siouxsie & the banshees",
        "captain & tennille",
        "peaches & herb",
        "brooks & dunn",
        "dan + shay",
        "king gizzard & the lizard wizard",
        "king gizzard and the lizard wizard",
        "above & beyond",
        "simon & garfunkel",
        "hall & oates",
        "kool & the gang",
        "ac/dc",
    ],
    key=len,
    reverse=True,
)

_SPLIT_ARTISTS_RE = re.compile(
    r";\s*|"
    r"\s+/\s+|"
    r"\s*,\s*|"
    r"\s+(?:feat\.|ft\.|featuring|with|&(?!\s+(?:sons|co|company|friends|his|her)\b)|\+|vs\.?|[xX])\s+",
    flags=re.IGNORECASE,
)


def _dedupe_names(names: list[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for name in names:
        clean = str(name).strip()
        if clean and clean.lower() not in seen:
            seen.add(clean.lower())
            result.append(clean)
    return result


def split_artists(raw: str | list[str] | None) -> list[str]:
    if not raw:
        return []

    if isinstance(raw, list):
        results: list[str] = []
        for item in raw:
            results.extend(split_artists(item))
        seen: set[str] = set()
        deduped: list[str] = []
        for r in results:
            if r.lower() not in seen:
                seen.add(r.lower())
                deduped.append(r)
        return deduped

    text = str(raw).strip()
    if not text:
        return []

    # Placeholder tokens protect compound band names during splitting.
    placeholders: dict[str, str] = {}
    for i, compound in enumerate(COMPOUND_ARTISTS):
        pattern = re.compile(re.escape(compound), re.IGNORECASE)
        match = pattern.search(text)
        if match:
            token = f"__COMPOUND_{i}__"
            placeholders[token] = match.group(0)
            text = pattern.sub(token, text)

    parts = [p.strip() for p in _SPLIT_ARTISTS_RE.split(text) if p.strip()]
    if not parts:
        return [str(raw).strip()]

    restored: list[str] = []
    for p in parts:
        for token, orig in placeholders.items():
            p = p.replace(token, orig)
        if p.strip():
            restored.append(p.strip())

    seen: set[str] = set()
    deduped: list[str] = []
    for p in restored:
        if p.lower() not in seen:
            seen.add(p.lower())
            deduped.append(p)
    return deduped


def resolve_album_name(
    album: str | None,
    title: str | None = None,
    is_single: bool = False,
    total_tracks: int | str | None = None,
) -> str:
    clean_album = str(album).strip() if album is not None else ""
    clean_title = str(title).strip() if title is not None else ""

    album_lower = clean_album.lower().strip("\"'")
    title_lower = clean_title.lower().strip("\"'")

    is_placeholder = not album_lower or album_lower in PLACEHOLDER_TAG_VALUES
    is_single_marker = album_lower in ("single", "the single", "(single)", "- single", "[single]")

    is_single_by_tracks = False
    if total_tracks is not None:
        try:
            is_single_by_tracks = int(str(total_tracks).split("/")[0].strip()) == 1
        except (ValueError, TypeError):
            pass

    has_valid_title = bool(clean_title) and title_lower not in PLACEHOLDER_TAG_VALUES
    has_valid_album = bool(clean_album) and not is_placeholder and not is_single_marker

    if has_valid_album:
        already_marked = album_lower.endswith((" - single", " (single)"))
        is_title_track_single = (is_single or is_single_by_tracks) and album_lower == title_lower
        if is_title_track_single and not already_marked:
            return f"{clean_album} - Single"
        return clean_album

    if has_valid_title:
        if title_lower.endswith((" - single", " (single)")):
            return clean_title
        return f"{clean_title} - Single"

    return "Unknown Album"


class TrackMetadata(BaseModel):
    title: str
    artist: str
    artists: list[str] = Field(default_factory=list)
    album: str = Field(default="Unknown Album")
    album_artist: str | None = None
    track_number: str | None = None
    track_total: str | None = None
    disc_number: str | None = None
    disc_total: str | None = None
    date: str | None = None
    year: str | None = None
    genre: list[str] = Field(default_factory=list)
    isrc: str | None = None
    barcode: str | None = None
    label: str | None = None
    copyright: str | None = None
    composer: str | None = None
    bpm: float | None = None
    explicit: bool | None = None

    acoustid_id: str | None = None
    musicbrainz_trackid: str | None = None
    musicbrainz_albumid: str | None = None
    musicbrainz_artistid: str | None = None

    cover_art_url: str | None = None
    cover_art_bytes: bytes | None = None
    cover_art_mime: str | None = None
    cover_art_width: int | None = None
    cover_art_height: int | None = None

    confidence_score: float = Field(default=0.0, ge=0.0, le=1.0)
    source_provider: str = "unknown"
    # How the candidate was found: "search", "fingerprint", "isrc" or "link".
    matched_by: str = "search"
    # True when the provider listed the artists separately instead of as one credit.
    artists_from_source: bool = False
    extra_tags: dict[str, str] = Field(default_factory=dict)

    @model_validator(mode="after")
    def _normalize_artists(self) -> "TrackMetadata":
        if self.artists:
            self.artists = _dedupe_names(self.artists)
            self.artists_from_source = True
        elif self.artist:
            self.artists = split_artists(self.artist)
        if self.artists and (
            not self.artist or self.artist.strip().lower() in PLACEHOLDER_TAG_VALUES
        ):
            self.artist = ", ".join(self.artists)
        return self

    def get_artists(self) -> list[str]:
        return self.artists if self.artists else split_artists(self.artist)

    def to_vorbis_comments(self) -> dict[str, list[str]]:
        comments: dict[str, list[str]] = {}

        def add_tag(key: str, val: str | None) -> None:
            if val is not None and str(val).strip():
                comments[key.upper()] = [str(val).strip()]

        def add_multi_tag(key: str, vals: list[str]) -> None:
            seen: set[str] = set()
            clean_vals: list[str] = []
            for v in vals:
                if v and str(v).strip():
                    stripped = str(v).strip()
                    if stripped.lower() not in seen:
                        seen.add(stripped.lower())
                        clean_vals.append(stripped)
            if clean_vals:
                comments[key.upper()] = clean_vals

        artist_list = self.get_artists() or ([self.artist] if self.artist else [])
        primary_artist = artist_list[0] if artist_list else self.artist

        add_tag("TITLE", self.title)
        add_multi_tag("ARTIST", artist_list)
        add_tag("ALBUM", self.album)
        add_tag("ALBUMARTIST", self.album_artist or primary_artist)

        if self.track_number:
            add_tag("TRACKNUMBER", self.track_number)
        if self.track_total:
            add_tag("TRACKTOTAL", self.track_total)
        if self.disc_number:
            add_tag("DISCNUMBER", self.disc_number)
        if self.disc_total:
            add_tag("DISCTOTAL", self.disc_total)

        if self.date:
            add_tag("DATE", self.date)
            if len(self.date) >= 4 and self.date[:4].isdigit():
                add_tag("YEAR", self.date[:4])
        elif self.year:
            add_tag("DATE", self.year)
            add_tag("YEAR", self.year)

        add_multi_tag("GENRE", self.genre)

        add_tag("ISRC", self.isrc)
        add_tag("BARCODE", self.barcode)
        add_tag("ORGANIZATION", self.label)
        add_tag("LABEL", self.label)
        add_tag("COPYRIGHT", self.copyright)
        add_tag("COMPOSER", self.composer)

        if self.bpm is not None:
            formatted_bpm = f"{self.bpm:.1f}" if self.bpm % 1 != 0 else f"{int(self.bpm)}"
            add_tag("BPM", formatted_bpm)

        if self.explicit is not None:
            # 1 = explicit, 2 = clean, 0 = unknown.
            add_tag("ITUNESADVISORY", "1" if self.explicit else "2")

        add_tag("ACOUSTID_ID", self.acoustid_id)
        add_tag("MUSICBRAINZ_TRACKID", self.musicbrainz_trackid)
        add_tag("MUSICBRAINZ_ALBUMID", self.musicbrainz_albumid)
        add_tag("MUSICBRAINZ_ARTISTID", self.musicbrainz_artistid)

        for k, v in self.extra_tags.items():
            if k.upper() not in comments and v.strip():
                comments[k.upper()] = [v.strip()]

        return comments

    def to_id3_dict(self) -> dict[str, Any]:
        frames: dict[str, Any] = {}

        artist_list = self.get_artists() or ([self.artist] if self.artist else [])
        primary_artist = artist_list[0] if artist_list else self.artist

        frames["TIT2"] = self.title
        frames["TPE1"] = artist_list
        frames["TALB"] = self.album
        frames["TPE2"] = self.album_artist or primary_artist

        if self.track_number:
            frames["TRCK"] = (
                f"{self.track_number}/{self.track_total}"
                if self.track_total
                else str(self.track_number)
            )
        if self.disc_number:
            frames["TPOS"] = (
                f"{self.disc_number}/{self.disc_total}"
                if self.disc_total
                else str(self.disc_number)
            )

        if self.date:
            frames["TDRC"] = str(self.date)
        elif self.year:
            frames["TDRC"] = str(self.year)

        if self.genre:
            seen_genres: set[str] = set()
            clean_genres: list[str] = []
            for g in self.genre:
                if g and str(g).strip():
                    g_strip = str(g).strip()
                    if g_strip.lower() not in seen_genres:
                        seen_genres.add(g_strip.lower())
                        clean_genres.append(g_strip)
            frames["TCON"] = clean_genres

        if self.isrc:
            frames["TSRC"] = str(self.isrc)
        if self.copyright:
            frames["TCOP"] = str(self.copyright)
        if self.composer:
            frames["TCOM"] = str(self.composer)
        if self.label:
            frames["TPUB"] = str(self.label)

        if self.bpm is not None:
            bpm_str = f"{self.bpm:.1f}" if self.bpm % 1 != 0 else f"{int(self.bpm)}"
            frames["TBPM"] = bpm_str

        txxx: dict[str, str] = {}
        if self.musicbrainz_trackid:
            txxx["MusicBrainz Track Id"] = self.musicbrainz_trackid
        if self.musicbrainz_albumid:
            txxx["MusicBrainz Album Id"] = self.musicbrainz_albumid
        if self.musicbrainz_artistid:
            txxx["MusicBrainz Artist Id"] = self.musicbrainz_artistid
        if self.acoustid_id:
            txxx["Acoustid Id"] = self.acoustid_id
        if self.barcode:
            txxx["BARCODE"] = self.barcode
        if self.explicit is not None:
            txxx["ITUNESADVISORY"] = "1" if self.explicit else "2"

        frames["TXXX"] = txxx
        return frames


class ScanResult(BaseModel):
    path: Path
    duration_seconds: float
    sample_rate: int
    channels: int
    bits_per_sample: int
    existing_tags: dict[str, list[str]]
    missing_fields: list[str]
    has_cover_art: bool
    cover_art_info: dict[str, Any] | None = None
    is_incomplete: bool
    audio_format: str = "flac"


class FingerprintResult(BaseModel):
    fingerprint: str
    duration: float
