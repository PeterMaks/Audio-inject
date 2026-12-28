import io
from pathlib import Path
from typing import Any

from mutagen.aiff import AIFF
from mutagen.flac import FLAC, FLACNoHeaderError
from mutagen.id3 import ID3
from mutagen.mp3 import MP3
from mutagen.mp3 import HeaderNotFoundError as MP3HeaderNotFoundError
from mutagen.wave import WAVE
from PIL import Image

from flac_injector.models import PLACEHOLDER_TAG_VALUES, ScanResult, split_artists

CORE_TAGS = {"TITLE", "ARTIST", "ALBUM"}
RECOMMENDED_TAGS = {"TRACKNUMBER", "DATE", "GENRE"}
SUPPORTED_EXTENSIONS = {".flac", ".mp3", ".wav", ".wave", ".aiff", ".aif"}


class AudioScannerError(Exception):
    pass


FLACScannerError = AudioScannerError  # Alias


def inspect_audio(file_path: Path | str) -> ScanResult:
    path = Path(file_path).resolve()
    if not path.is_file():
        raise FileNotFoundError(f"File not found: {path}")

    ext = path.suffix.lower()
    if ext == ".flac":
        return _inspect_flac(path)
    elif ext == ".mp3":
        return _inspect_mp3(path)
    elif ext in {".wav", ".wave", ".aiff", ".aif"}:
        return _inspect_uncompressed(path)
    else:
        return _inspect_flac(path)


def inspect_flac(file_path: Path | str) -> ScanResult:
    return inspect_audio(file_path)


def _inspect_flac(path: Path) -> ScanResult:
    try:
        audio = FLAC(str(path))
    except FLACNoHeaderError as e:
        raise AudioScannerError(f"Not a valid FLAC file: {path} ({e})") from e
    except Exception as e:
        raise AudioScannerError(f"Failed to read FLAC metadata from {path}: {e}") from e

    info = audio.info
    duration = float(getattr(info, "length", 0.0))
    sample_rate = int(getattr(info, "sample_rate", 0))
    channels = int(getattr(info, "channels", 0))
    bits_per_sample = int(getattr(info, "bits_per_sample", 0))

    existing_tags: dict[str, list[str]] = {}
    if audio.tags:
        for k, v in audio.tags.items():
            key_upper = k.upper()
            raw_vals = [str(item).strip() for item in v if str(item).strip()]
            if key_upper == "ARTIST":
                existing_tags["ARTIST"] = _read_artists(raw_vals)
            else:
                existing_tags[key_upper] = raw_vals

    missing_fields = _detect_missing_fields(existing_tags)

    has_cover_art = False
    cover_info: dict[str, Any] | None = None
    if audio.pictures:
        front_pictures = [p for p in audio.pictures if getattr(p, "type", None) == 3]
        target_pic = front_pictures[0] if front_pictures else audio.pictures[0]
        has_cover_art = True
        cover_info = {
            "type": getattr(target_pic, "type", 3),
            "mime": getattr(target_pic, "mime", "unknown"),
            "width": getattr(target_pic, "width", 0),
            "height": getattr(target_pic, "height", 0),
            "depth": getattr(target_pic, "depth", 0),
            "size_bytes": len(getattr(target_pic, "data", b"")),
        }

    is_incomplete = any(tag in missing_fields for tag in CORE_TAGS) or not has_cover_art

    return ScanResult(
        path=path,
        duration_seconds=duration,
        sample_rate=sample_rate,
        channels=channels,
        bits_per_sample=bits_per_sample,
        existing_tags=existing_tags,
        missing_fields=sorted(missing_fields),
        has_cover_art=has_cover_art,
        cover_art_info=cover_info,
        is_incomplete=is_incomplete,
        audio_format="flac",
    )


def _read_artists(values: list[str]) -> list[str]:
    # Several stored values are already separated, so only a single credit needs splitting.
    return values if len(values) > 1 else split_artists(values)


def _extract_id3_tags(tags: Any) -> tuple[dict[str, list[str]], bool, dict[str, Any] | None]:
    existing_tags: dict[str, list[str]] = {}
    has_cover_art = False
    cover_info: dict[str, Any] | None = None

    if not tags:
        return existing_tags, has_cover_art, cover_info

    id3_map = {
        "TIT2": "TITLE",
        "TPE1": "ARTIST",
        "TALB": "ALBUM",
        "TPE2": "ALBUMARTIST",
        "TRCK": "TRACKNUMBER",
        "TPOS": "DISCNUMBER",
        "TDRC": "DATE",
        "TYER": "DATE",
        "TCON": "GENRE",
        "TSRC": "ISRC",
        "TBPM": "BPM",
        "TCOP": "COPYRIGHT",
        "TCOM": "COMPOSER",
        "TPUB": "LABEL",
    }

    for frame_key, frame_obj in tags.items():
        if frame_key.startswith("APIC"):
            data = getattr(frame_obj, "data", b"")
            mime = getattr(frame_obj, "mime", "image/jpeg")
            width, height = 0, 0
            if data:
                try:
                    with Image.open(io.BytesIO(data)) as img:
                        width, height = img.size
                except Exception:
                    pass
            has_cover_art = True
            cover_info = {
                "type": getattr(frame_obj, "type", 3),
                "mime": mime,
                "width": width,
                "height": height,
                "depth": 24,
                "size_bytes": len(data),
            }
            continue

        if frame_key.startswith("TXXX"):
            desc = getattr(frame_obj, "desc", "").lower()
            text = getattr(frame_obj, "text", [])
            val = str(text[0]).strip() if text else ""
            if val:
                if "track id" in desc:
                    existing_tags["MUSICBRAINZ_TRACKID"] = [val]
                elif "album id" in desc:
                    existing_tags["MUSICBRAINZ_ALBUMID"] = [val]
                elif "artist id" in desc:
                    existing_tags["MUSICBRAINZ_ARTISTID"] = [val]
                elif "acoustid" in desc:
                    existing_tags["ACOUSTID_ID"] = [val]
            continue

        prefix = frame_key[:4]
        if prefix in id3_map:
            canonical_name = id3_map[prefix]
            text_vals = getattr(frame_obj, "text", [])
            if isinstance(text_vals, list):
                vals = [str(t).strip() for t in text_vals if str(t).strip()]
            else:
                vals = [str(text_vals).strip()] if str(text_vals).strip() else []
            if vals:
                if canonical_name == "TRACKNUMBER" and "/" in vals[0]:
                    parts = vals[0].split("/", 1)
                    existing_tags["TRACKNUMBER"] = [parts[0].strip()]
                    existing_tags["TRACKTOTAL"] = [parts[1].strip()]
                elif canonical_name == "ARTIST":
                    existing_tags["ARTIST"] = _read_artists(vals)
                else:
                    existing_tags[canonical_name] = vals

    return existing_tags, has_cover_art, cover_info


def _inspect_mp3(path: Path) -> ScanResult:
    try:
        audio = MP3(str(path), ID3=ID3)
    except MP3HeaderNotFoundError as e:
        raise AudioScannerError(f"Not a valid MP3 file: {path} ({e})") from e
    except Exception as e:
        raise AudioScannerError(f"Failed to read MP3 metadata from {path}: {e}") from e

    info = audio.info
    duration = float(getattr(info, "length", 0.0))
    sample_rate = int(getattr(info, "sample_rate", 0))
    channels = int(getattr(info, "channels", 0))
    bits_per_sample = 16

    existing_tags, has_cover_art, cover_info = _extract_id3_tags(audio.tags)
    missing_fields = _detect_missing_fields(existing_tags)
    is_incomplete = any(tag in missing_fields for tag in CORE_TAGS) or not has_cover_art

    return ScanResult(
        path=path,
        duration_seconds=duration,
        sample_rate=sample_rate,
        channels=channels,
        bits_per_sample=bits_per_sample,
        existing_tags=existing_tags,
        missing_fields=sorted(missing_fields),
        has_cover_art=has_cover_art,
        cover_art_info=cover_info,
        is_incomplete=is_incomplete,
        audio_format="mp3",
    )


def _inspect_uncompressed(path: Path) -> ScanResult:
    is_aiff = path.suffix.lower() in {".aiff", ".aif"}
    label = "AIFF" if is_aiff else "WAV"
    try:
        audio = AIFF(str(path)) if is_aiff else WAVE(str(path))
    except Exception as e:
        raise AudioScannerError(f"Failed to read {label} audio header from {path}: {e}") from e

    info = audio.info
    duration = float(getattr(info, "length", 0.0))
    sample_rate = int(getattr(info, "sample_rate", 0))
    channels = int(getattr(info, "channels", 0))
    bits_per_sample = int(getattr(info, "bits_per_sample", 16))

    existing_tags, has_cover_art, cover_info = _extract_id3_tags(audio.tags)
    missing_fields = _detect_missing_fields(existing_tags)
    is_incomplete = any(tag in missing_fields for tag in CORE_TAGS) or not has_cover_art

    return ScanResult(
        path=path,
        duration_seconds=duration,
        sample_rate=sample_rate,
        channels=channels,
        bits_per_sample=bits_per_sample,
        existing_tags=existing_tags,
        missing_fields=sorted(missing_fields),
        has_cover_art=has_cover_art,
        cover_art_info=cover_info,
        is_incomplete=is_incomplete,
        audio_format="aiff" if is_aiff else "wav",
    )


def _detect_missing_fields(existing_tags: dict[str, list[str]]) -> list[str]:
    missing: list[str] = []
    for tag in CORE_TAGS | RECOMMENDED_TAGS:
        if tag not in existing_tags or not existing_tags[tag]:
            if tag == "DATE" and "YEAR" in existing_tags and existing_tags["YEAR"]:
                continue
            missing.append(tag)
        else:
            clean_vals = [
                str(v).strip()
                for v in existing_tags[tag]
                if str(v).strip() and str(v).strip().lower() not in PLACEHOLDER_TAG_VALUES
            ]
            if not clean_vals:
                missing.append(tag)
    return missing


def scan_path(target_path: Path | str, recursive: bool = True) -> list[ScanResult]:
    path = Path(target_path).resolve()
    results: list[ScanResult] = []

    if path.is_file():
        if path.suffix.lower() in SUPPORTED_EXTENSIONS:
            results.append(inspect_audio(path))
        return results

    if path.is_dir():
        pattern = "**/*" if recursive else "*"
        for candidate in sorted(path.glob(pattern)):
            if candidate.is_file() and candidate.suffix.lower() in SUPPORTED_EXTENSIONS:
                try:
                    results.append(inspect_audio(candidate))
                except Exception:
                    continue

    return results
