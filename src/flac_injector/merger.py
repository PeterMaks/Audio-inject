import re
from typing import Any

from rapidfuzz import fuzz

from flac_injector.artwork import verify_artwork_candidate
from flac_injector.models import TrackMetadata, resolve_album_name, split_artists

# Below this title or artist similarity a text search result is a different recording.
MIN_FIELD_SIMILARITY = 0.6
MISMATCH_SCORE_CAP = 0.5

# Notes that differ between stores without naming another recording.
_TITLE_NOTE_RE = re.compile(
    r"\s*[(\[](?:feat\.?|ft\.?|featuring|with)\s[^)\]]*[)\]]"
    r"|\s*[(\[][^)\]]*\bremaster(?:ed)?\b[^)\]]*[)\]]"
    r"|\s+-\s+(?:\d{4}\s+)?remaster(?:ed)?\b.*$"
    r"|\s+(?:feat\.|ft\.|featuring)\s.*$",
    flags=re.IGNORECASE,
)


def _title_similarity(left: str, right: str) -> float:
    a = _TITLE_NOTE_RE.sub("", left).strip().lower()
    b = _TITLE_NOTE_RE.sub("", right).strip().lower()
    return fuzz.token_sort_ratio(a, b) / 100.0


def _artist_similarity(candidate: TrackMetadata, artist: str) -> float:
    names = [candidate.artist, *candidate.artists]
    credits = [artist, *split_artists(artist)]
    return max(
        fuzz.token_sort_ratio(name.lower(), credit.lower()) / 100.0
        for name in names
        for credit in credits
    )


def calculate_confidence(
    candidate: TrackMetadata,
    file_duration: float,
    hints: dict[str, Any],
) -> float:
    cand_title_lower = candidate.title.strip().lower()
    cand_artist_lower = candidate.artist.strip().lower()
    if cand_title_lower in ("unknown", "unknown title", "untitled", ""):
        return 0.0
    if cand_artist_lower in ("unknown", "unknown artist", ""):
        return 0.0

    hint_title = str(hints.get("title") or "").strip().lower()
    hint_artist = str(hints.get("artist") or "").strip().lower()
    hint_album = str(hints.get("album") or "").strip().lower()

    # Only a lookup by audio, ISRC or link identifies the recording. An ISRC or MusicBrainz ID on
    # a text search result just describes whatever that search returned.
    is_direct_match = bool(candidate.acoustid_id) or candidate.matched_by != "search"

    if is_direct_match:
        by_audio = bool(candidate.acoustid_id) or candidate.matched_by == "fingerprint"
        base_score = max(0.92 if by_audio else 0.90, candidate.confidence_score)
        # Guard against AcoustID collisions when hints exist.
        if hint_title and hint_artist:
            title_sim = fuzz.token_sort_ratio(candidate.title.lower(), hint_title) / 100.0
            artist_sim = fuzz.token_sort_ratio(candidate.artist.lower(), hint_artist) / 100.0
            if title_sim < 0.15 and artist_sim < 0.15:
                base_score = 0.20
    elif hint_title and hint_artist:
        title_sim = _title_similarity(candidate.title, hint_title)
        artist_sim = _artist_similarity(candidate, hint_artist)
        album_sim = (
            fuzz.token_sort_ratio(candidate.album.lower(), hint_album) / 100.0
            if hint_album
            else 0.8
        )
        base_score = 0.50 * title_sim + 0.35 * artist_sim + 0.15 * album_sim
        if min(title_sim, artist_sim) < MIN_FIELD_SIMILARITY:
            base_score = min(base_score, MISMATCH_SCORE_CAP)
    elif hint_title:
        cand_combined = f"{candidate.artist} {candidate.title}".lower()
        stem_sim = fuzz.token_set_ratio(cand_combined, hint_title) / 100.0
        title_sim = fuzz.token_sort_ratio(candidate.title.lower(), hint_title) / 100.0
        base_score = max(stem_sim, title_sim * 0.9)
    elif hint_artist:
        artist_sim = fuzz.token_sort_ratio(candidate.artist.lower(), hint_artist) / 100.0
        base_score = artist_sim * 0.8
    else:
        base_score = (
            max(0.75, candidate.confidence_score) if candidate.confidence_score > 0 else 0.50
        )

    candidate_dur = hints.get("candidate_duration") or hints.get("duration")
    if candidate_dur and file_duration > 0:
        try:
            delta = abs(float(file_duration) - float(candidate_dur))
            if delta <= 3.0:
                base_score = min(1.0, base_score + 0.05)
            else:
                penalty = min(0.40, (delta - 3.0) / 20.0)
                base_score -= penalty
        except (ValueError, TypeError):
            pass

    return round(min(1.0, max(0.0, base_score)), 3)


def _is_same_recording(left: TrackMetadata, right: TrackMetadata) -> bool:
    if left.isrc and right.isrc and left.isrc.strip().upper() == right.isrc.strip().upper():
        return True
    if left.musicbrainz_trackid and left.musicbrainz_trackid == right.musicbrainz_trackid:
        return True
    return (
        _title_similarity(left.title, right.title) >= MIN_FIELD_SIMILARITY
        and _artist_similarity(left, right.artist) >= MIN_FIELD_SIMILARITY
    )


def _has_better_artists(merged: TrackMetadata, cand: TrackMetadata) -> bool:
    if cand.artists_from_source and not merged.artists_from_source:
        credit = merged.artist.strip().lower()
        # The provider confirms that this credit is one act, such as "Mumford & Sons".
        if any(name.lower() == credit for name in cand.artists):
            return True
    if merged.artists_from_source and not cand.artists_from_source:
        return False
    return len(cand.artists) > len(merged.artists)


def aggregate_candidates(
    candidates: list[TrackMetadata],
    file_duration: float,
    hints: dict[str, Any],
    confidence_threshold: float = 0.70,
) -> TrackMetadata | None:
    if not candidates:
        return None

    scored_candidates: list[tuple[float, TrackMetadata]] = []
    for cand in candidates:
        score = calculate_confidence(cand, file_duration, hints)
        cand.confidence_score = score
        scored_candidates.append((score, cand))

    scored_candidates.sort(key=lambda x: x[0], reverse=True)
    best_score, best_candidate = scored_candidates[0]

    if best_score < confidence_threshold:
        return None

    merged = best_candidate.model_copy(deep=True)

    related = [
        cand
        for score, cand in scored_candidates[1:]
        if score >= confidence_threshold and _is_same_recording(best_candidate, cand)
    ]

    for cand in related:
        if merged.album.strip().lower() in ("unknown album", "unknown", "untitled", ""):
            if cand.album and cand.album.strip().lower() not in (
                "unknown album",
                "unknown",
                "untitled",
                "",
            ):
                merged.album = cand.album
                if cand.album_artist and cand.album_artist.strip().lower() not in (
                    "unknown",
                    "unknown artist",
                    "",
                ):
                    merged.album_artist = cand.album_artist

        if merged.artist.strip().lower() in ("unknown artist", "unknown", ""):
            if cand.artist and cand.artist.strip().lower() not in ("unknown artist", "unknown", ""):
                merged.artist = cand.artist
                merged.artists = cand.artists
                merged.artists_from_source = cand.artists_from_source
        elif cand.artists and _has_better_artists(merged, cand):
            merged.artists = cand.artists
            merged.artists_from_source = cand.artists_from_source

        if not merged.isrc and cand.isrc:
            merged.isrc = cand.isrc

        if merged.bpm is None and cand.bpm is not None:
            merged.bpm = cand.bpm
        if merged.explicit is None and cand.explicit is not None:
            merged.explicit = cand.explicit

        if not merged.genre and cand.genre:
            merged.genre = cand.genre

        if not merged.track_number and cand.track_number:
            merged.track_number = cand.track_number
        if not merged.track_total and cand.track_total:
            merged.track_total = cand.track_total
        if not merged.disc_number and cand.disc_number:
            merged.disc_number = cand.disc_number
        if not merged.disc_total and cand.disc_total:
            merged.disc_total = cand.disc_total

        if not merged.musicbrainz_trackid and cand.musicbrainz_trackid:
            merged.musicbrainz_trackid = cand.musicbrainz_trackid
        if not merged.musicbrainz_albumid and cand.musicbrainz_albumid:
            merged.musicbrainz_albumid = cand.musicbrainz_albumid
        if not merged.musicbrainz_artistid and cand.musicbrainz_artistid:
            merged.musicbrainz_artistid = cand.musicbrainz_artistid
        if not merged.acoustid_id and cand.acoustid_id:
            merged.acoustid_id = cand.acoustid_id

        if not merged.date and cand.date:
            merged.date = cand.date

        if not merged.label and cand.label:
            merged.label = cand.label
        if not merged.barcode and cand.barcode:
            merged.barcode = cand.barcode
        if not merged.composer and cand.composer:
            merged.composer = cand.composer
        if not merged.copyright and cand.copyright:
            merged.copyright = cand.copyright

        for k, v in cand.extra_tags.items():
            if k not in merged.extra_tags:
                merged.extra_tags[k] = v

    if merged.cover_art_url:
        if not verify_artwork_candidate(
            merged,
            candidate_artist=best_candidate.artist,
            candidate_album=best_candidate.album,
            candidate_title=best_candidate.title,
            candidate_isrc=best_candidate.isrc,
        ):
            merged.cover_art_url = None
            merged.cover_art_width = None
            merged.cover_art_height = None

    best_art_url = merged.cover_art_url
    best_res = (merged.cover_art_width or 0) * (merged.cover_art_height or 0)

    for _, cand in scored_candidates:
        if cand.cover_art_url:
            if not verify_artwork_candidate(
                merged,
                candidate_artist=cand.artist,
                candidate_album=cand.album,
                candidate_title=cand.title,
                candidate_isrc=cand.isrc,
            ):
                continue

            cand_res = (cand.cover_art_width or 0) * (cand.cover_art_height or 0)
            if cand_res > best_res or not best_art_url:
                best_art_url = cand.cover_art_url
                best_res = cand_res
                merged.cover_art_url = cand.cover_art_url
                merged.cover_art_width = cand.cover_art_width
                merged.cover_art_height = cand.cover_art_height

    merged.album = resolve_album_name(
        album=merged.album,
        title=merged.title,
        total_tracks=merged.track_total,
    )

    merged.confidence_score = best_score
    return merged
