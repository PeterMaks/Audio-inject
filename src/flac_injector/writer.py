import base64
import io
from pathlib import Path
from typing import Any

from mutagen.flac import FLAC, FLACNoHeaderError, Picture
from mutagen.id3 import (
    APIC,
    ID3,
    TALB,
    TBPM,
    TCOM,
    TCON,
    TCOP,
    TDRC,
    TIT2,
    TPE1,
    TPE2,
    TPOS,
    TPUB,
    TRCK,
    TSRC,
    TXXX,
)
from mutagen.mp3 import MP3
from mutagen.mp3 import HeaderNotFoundError as MP3HeaderNotFoundError
from mutagen.wave import WAVE
from PIL import Image

from flac_injector.models import PLACEHOLDER_TAG_VALUES, TrackMetadata, resolve_album_name


class InjectionError(Exception):
    pass


def inject_metadata(
    file_path: Path | str,
    metadata: TrackMetadata,
    cover_art_bytes: bytes | None = None,
    cover_art_mime: str | None = None,
    overwrite_existing: bool = False,
    overwrite_art: bool = False,
    overwrite_tags: list[str] | set[str] | None = None,
) -> dict[str, Any]:
    path = Path(file_path).resolve()
    if not path.is_file():
        raise FileNotFoundError(f"Target audio file not found: {path}")

    metadata.album = resolve_album_name(
        album=metadata.album,
        title=metadata.title,
        total_tracks=metadata.track_total,
    )

    ext = path.suffix.lower()
    if ext == ".flac":
        return _inject_flac(
            path,
            metadata,
            cover_art_bytes,
            cover_art_mime,
            overwrite_existing,
            overwrite_art,
            overwrite_tags,
        )
    elif ext == ".mp3":
        return _inject_mp3(
            path,
            metadata,
            cover_art_bytes,
            cover_art_mime,
            overwrite_existing,
            overwrite_art,
            overwrite_tags,
        )
    elif ext in {".wav", ".wave", ".aiff", ".aif"}:
        raise InjectionError(
            f"Cannot inject tags directly into uncompressed audio '{path.name}'. "
            "Please convert to FLAC first using 'flac-meta-injector convert'."
        )
    else:
        return _inject_flac(
            path,
            metadata,
            cover_art_bytes,
            cover_art_mime,
            overwrite_existing,
            overwrite_art,
            overwrite_tags,
        )


def _inject_flac(
    path: Path,
    metadata: TrackMetadata,
    cover_art_bytes: bytes | None,
    cover_art_mime: str | None,
    overwrite_existing: bool,
    overwrite_art: bool = False,
    overwrite_tags: list[str] | set[str] | None = None,
) -> dict[str, Any]:
    try:
        audio = FLAC(str(path))
    except FLACNoHeaderError as e:
        raise InjectionError(f"File is not a valid FLAC audio file: {path}") from e
    except Exception as e:
        raise InjectionError(f"Failed to open FLAC file for writing: {path} ({e})") from e

    vorbis_dict = metadata.to_vorbis_comments()
    tags_injected: list[str] = []
    clean_overwrite_tags = {t.upper() for t in overwrite_tags} if overwrite_tags else set()

    if audio.tags is None:
        audio.add_tags()

    tag_aliases = {
        "ALBUMARTIST": ["ALBUM ARTIST", "ALBUM_ARTIST", "BAND"],
        "TRACKNUMBER": ["TRACK"],
        "TRACKTOTAL": ["TOTALTRACKS"],
        "DISCNUMBER": ["DISC"],
        "DISCTOTAL": ["TOTALDISCS"],
    }

    for key, values in vorbis_dict.items():
        key_upper = key.upper()
        force_ow = overwrite_existing or (key_upper in clean_overwrite_tags)
        if not force_ow and key_upper in audio and audio[key_upper]:
            existing_vals = audio[key_upper]
            clean_existing = [
                str(v).strip()
                for v in existing_vals
                if str(v).strip()
                and str(v).strip().lower().strip("\"'") not in PLACEHOLDER_TAG_VALUES
            ]
            if clean_existing:
                seen_items: set[str] = set()
                deduped: list[str] = []
                for item in existing_vals:
                    s = str(item).strip()
                    if s.lower() not in seen_items:
                        seen_items.add(s.lower())
                        deduped.append(s)
                if len(deduped) != len(existing_vals):
                    audio[key_upper] = deduped
                continue

        audio[key_upper] = values
        tags_injected.append(key_upper)

        for alias in tag_aliases.get(key_upper, []):
            if alias in audio:
                del audio[alias]

    art_data = cover_art_bytes or metadata.cover_art_bytes
    art_injected = False
    art_info: dict[str, Any] = {}

    if art_data and not overwrite_existing and not overwrite_art:
        from flac_injector.config import get_settings

        min_res = get_settings().cover_art_min_resolution
        has_valid_cover = any(
            getattr(p, "type", None) == 3
            and (getattr(p, "width", 0) or 0) >= min_res
            and (getattr(p, "height", 0) or 0) >= min_res
            for p in (audio.pictures or [])
        )
        if has_valid_cover:
            art_data = None

    if art_data:
        try:
            with Image.open(io.BytesIO(art_data)) as img:
                width, height = img.size
                img_format = (img.format or "JPEG").upper()
                mime = cover_art_mime or metadata.cover_art_mime or f"image/{img_format.lower()}"
                if mime == "image/jpg":
                    mime = "image/jpeg"

                mode_to_depth = {
                    "1": 1,
                    "L": 8,
                    "P": 8,
                    "RGB": 24,
                    "RGBA": 32,
                    "CMYK": 32,
                    "YCbCr": 24,
                }
                depth = mode_to_depth.get(img.mode, 24)

            pic = Picture()
            pic.type = 3  # Front cover
            pic.mime = mime
            pic.desc = "Front Cover"
            pic.width = width
            pic.height = height
            pic.depth = depth
            pic.data = art_data

            audio.clear_pictures()
            audio.add_picture(pic)
            art_injected = True

            # Clear legacy picture tags to avoid duplicate art.
            for legacy_pic in ("METADATA_BLOCK_PICTURE", "COVERART", "COVERARTMIME"):
                if legacy_pic in audio:
                    del audio[legacy_pic]
            art_info = {
                "mime": mime,
                "width": width,
                "height": height,
                "depth": depth,
                "bytes": len(art_data),
            }
        except Exception as e:
            raise InjectionError(f"Failed to process and embed cover art into {path}: {e}") from e

    try:
        audio.save()
    except Exception as e:
        raise InjectionError(f"Failed to save FLAC metadata to disk: {path} ({e})") from e

    try:
        verify_audio = FLAC(str(path))
        verified_tags = (
            {k.upper(): v for k, v in verify_audio.tags.items()} if verify_audio.tags else {}
        )
        verified_has_cover = any(getattr(p, "type", None) == 3 for p in verify_audio.pictures)

        for tag in tags_injected:
            if tag not in verified_tags:
                raise InjectionError(f"Verification failed: Tag {tag} not found after write!")

        if art_injected and not verified_has_cover:
            raise InjectionError(
                "Verification failed: Cover art Picture block not found after write!"
            )

    except Exception as e:
        raise InjectionError(f"Post-injection readback verification failed for {path}: {e}") from e

    return {
        "path": str(path),
        "format": "flac",
        "tags_injected": tags_injected,
        "cover_art_injected": art_injected,
        "cover_art_info": art_info,
        "status": "success",
    }


def _apply_id3_tags(
    tags: Any,
    metadata: TrackMetadata,
    path: Path,
    cover_art_bytes: bytes | None,
    cover_art_mime: str | None,
    overwrite_existing: bool,
    overwrite_art: bool,
    overwrite_tags: list[str] | set[str] | None = None,
) -> tuple[list[str], bool, dict[str, Any]]:
    id3_dict = metadata.to_id3_dict()
    tags_injected: list[str] = []
    clean_overwrite_tags = {t.upper() for t in overwrite_tags} if overwrite_tags else set()

    frame_to_canonical = {
        "TIT2": "TITLE",
        "TPE1": "ARTIST",
        "TALB": "ALBUM",
        "TPE2": "ALBUMARTIST",
        "TRCK": "TRACKNUMBER",
        "TPOS": "DISCNUMBER",
        "TDRC": "DATE",
        "TCON": "GENRE",
        "TSRC": "ISRC",
        "TBPM": "BPM",
        "TCOP": "COPYRIGHT",
        "TCOM": "COMPOSER",
        "TPUB": "LABEL",
    }

    def set_frame(frame_cls: Any, frame_id: str, value: Any) -> None:
        if value is None:
            return
        canonical = frame_to_canonical.get(frame_id, frame_id)
        force_ow = (
            overwrite_existing
            or (frame_id in clean_overwrite_tags)
            or (canonical in clean_overwrite_tags)
        )
        if not force_ow and frame_id in tags:
            curr_text = getattr(tags[frame_id], "text", [])
            clean_curr = [
                str(t).strip()
                for t in curr_text
                if str(t).strip()
                and str(t).strip().lower().strip("\"'") not in PLACEHOLDER_TAG_VALUES
            ]
            if clean_curr:
                return
        if isinstance(value, list):
            seen_items: set[str] = set()
            dedup_val: list[str] = []
            for item in value:
                s = str(item).strip()
                if s.lower() not in seen_items:
                    seen_items.add(s.lower())
                    dedup_val.append(s)
            tags.add(frame_cls(encoding=3, text=dedup_val))
        else:
            tags.add(frame_cls(encoding=3, text=[str(value)]))
        tags_injected.append(frame_id)

    set_frame(TIT2, "TIT2", id3_dict.get("TIT2"))
    set_frame(TPE1, "TPE1", id3_dict.get("TPE1"))
    set_frame(TALB, "TALB", id3_dict.get("TALB"))
    set_frame(TPE2, "TPE2", id3_dict.get("TPE2"))
    set_frame(TRCK, "TRCK", id3_dict.get("TRCK"))
    set_frame(TPOS, "TPOS", id3_dict.get("TPOS"))
    set_frame(TDRC, "TDRC", id3_dict.get("TDRC"))
    set_frame(TCON, "TCON", id3_dict.get("TCON"))
    set_frame(TSRC, "TSRC", id3_dict.get("TSRC"))
    set_frame(TBPM, "TBPM", id3_dict.get("TBPM"))
    set_frame(TCOP, "TCOP", id3_dict.get("TCOP"))
    set_frame(TCOM, "TCOM", id3_dict.get("TCOM"))
    set_frame(TPUB, "TPUB", id3_dict.get("TPUB"))

    for desc, val in id3_dict.get("TXXX", {}).items():
        frame_id = f"TXXX:{desc}"
        force_ow = (
            overwrite_existing
            or (frame_id in clean_overwrite_tags)
            or ("TXXX" in clean_overwrite_tags)
        )
        if not force_ow and frame_id in tags:
            continue
        tags.add(TXXX(encoding=3, desc=desc, text=[str(val)]))
        tags_injected.append(frame_id)

    art_data = cover_art_bytes or metadata.cover_art_bytes
    art_injected = False
    art_info: dict[str, Any] = {}

    if art_data and not overwrite_existing and not overwrite_art:
        from flac_injector.config import get_settings

        min_res = get_settings().cover_art_min_resolution
        apic_frames = tags.getall("APIC") if hasattr(tags, "getall") else []
        has_valid_cover = False
        for apic in apic_frames:
            if getattr(apic, "type", 3) == 3:
                try:
                    with Image.open(io.BytesIO(apic.data)) as img:
                        w, h = img.size
                        if w >= min_res and h >= min_res:
                            has_valid_cover = True
                            break
                except Exception:
                    pass
        if has_valid_cover:
            art_data = None

    if art_data:
        try:
            with Image.open(io.BytesIO(art_data)) as img:
                width, height = img.size
                img_format = (img.format or "JPEG").upper()
                mime = cover_art_mime or metadata.cover_art_mime or f"image/{img_format.lower()}"
                if mime == "image/jpg":
                    mime = "image/jpeg"

            try:
                tags.delall("APIC")
            except Exception:
                pass
            apic_keys = [k for k in list(tags.keys()) if k.startswith("APIC")]
            for k in apic_keys:
                del tags[k]

            tags.add(
                APIC(
                    encoding=3,
                    mime=mime,
                    type=3,  # Front cover
                    desc="Front Cover",
                    data=art_data,
                )
            )
            art_injected = True
            art_info = {
                "mime": mime,
                "width": width,
                "height": height,
                "depth": 24,
                "bytes": len(art_data),
            }
        except Exception as e:
            raise InjectionError(f"Failed to embed APIC cover art into {path}: {e}") from e

    return tags_injected, art_injected, art_info


def _inject_mp3(
    path: Path,
    metadata: TrackMetadata,
    cover_art_bytes: bytes | None,
    cover_art_mime: str | None,
    overwrite_existing: bool,
    overwrite_art: bool = False,
    overwrite_tags: list[str] | set[str] | None = None,
) -> dict[str, Any]:
    try:
        audio = MP3(str(path), ID3=ID3)
    except MP3HeaderNotFoundError as e:
        raise InjectionError(f"File is not a valid MP3 audio file: {path}") from e
    except Exception as e:
        raise InjectionError(f"Failed to open MP3 file for writing: {path} ({e})") from e

    if audio.tags is None:
        try:
            audio.add_tags()
        except Exception:
            audio.tags = ID3()

    tags_injected, art_injected, art_info = _apply_id3_tags(
        audio.tags,
        metadata,
        path,
        cover_art_bytes,
        cover_art_mime,
        overwrite_existing,
        overwrite_art,
        overwrite_tags,
    )

    try:
        audio.save(v2_version=4)
    except Exception as e:
        raise InjectionError(f"Failed to save MP3 ID3 tags to disk: {path} ({e})") from e

    try:
        verify_audio = MP3(str(path), ID3=ID3)
        vtags = verify_audio.tags or {}
        for tag_id in ["TIT2", "TPE1", "TALB"]:
            if tag_id in tags_injected and tag_id not in vtags:
                raise InjectionError(
                    f"Verification failed: MP3 Frame {tag_id} missing after write!"
                )

        if art_injected:
            has_apic = any(k.startswith("APIC") for k in vtags.keys())
            if not has_apic:
                raise InjectionError(
                    "Verification failed: APIC cover art missing in MP3 after write!"
                )
    except Exception as e:
        raise InjectionError(
            f"Post-injection readback verification failed for MP3 {path}: {e}"
        ) from e

    return {
        "path": str(path),
        "format": "mp3",
        "tags_injected": tags_injected,
        "cover_art_injected": art_injected,
        "cover_art_info": art_info,
        "status": "success",
    }


def _inject_wav(
    path: Path,
    metadata: TrackMetadata,
    cover_art_bytes: bytes | None,
    cover_art_mime: str | None,
    overwrite_existing: bool,
    overwrite_art: bool = False,
) -> dict[str, Any]:
    try:
        audio = WAVE(str(path))
    except Exception as e:
        raise InjectionError(f"File is not a valid WAV audio file: {path}") from e

    if audio.tags is None:
        try:
            audio.add_tags()
        except Exception:
            pass

    if audio.tags is None:
        raise InjectionError(f"Failed to initialize ID3 tags for WAV file: {path}")

    tags_injected, art_injected, art_info = _apply_id3_tags(
        audio.tags,
        metadata,
        path,
        cover_art_bytes,
        cover_art_mime,
        overwrite_existing,
        overwrite_art,
    )

    try:
        audio.save(v2_version=4)
    except Exception as e:
        raise InjectionError(f"Failed to save WAV ID3 tags to disk: {path} ({e})") from e

    try:
        verify_audio = WAVE(str(path))
        vtags = verify_audio.tags or {}
        for tag_id in ["TIT2", "TPE1", "TALB"]:
            if tag_id in tags_injected and tag_id not in vtags:
                raise InjectionError(
                    f"Verification failed: WAV Frame {tag_id} missing after write!"
                )
    except Exception as e:
        raise InjectionError(
            f"Post-injection readback verification failed for WAV {path}: {e}"
        ) from e

    return {
        "path": str(path),
        "format": "wav",
        "tags_injected": tags_injected,
        "cover_art_injected": art_injected,
        "cover_art_info": art_info,
        "status": "success",
    }


def _decode_legacy_pictures(audio: FLAC) -> list[Picture] | None:
    """Read covers stored in text tags, or return None if one of them cannot be read."""
    pictures: list[Picture] = []
    try:
        for value in audio.get("METADATA_BLOCK_PICTURE", []):
            pictures.append(Picture(base64.b64decode(value)))
        for value in audio.get("COVERART", []):
            data = base64.b64decode(value)
            with Image.open(io.BytesIO(data)) as img:
                pic = Picture()
                pic.type = 3
                pic.mime = f"image/{(img.format or 'JPEG').lower()}"
                pic.width, pic.height = img.size
                pic.depth = 24
                pic.data = data
            pictures.append(pic)
    except Exception:
        return None
    return [p for p in pictures if p.data]


def clean_embedded_art(file_path: Path | str, dry_run: bool = False) -> dict[str, Any]:
    path = Path(file_path).resolve()
    if not path.is_file():
        raise FileNotFoundError(f"Target audio file not found: {path}")

    ext = path.suffix.lower()
    if ext == ".flac":
        try:
            audio = FLAC(str(path))
        except Exception as e:
            raise InjectionError(f"Cannot open FLAC file {path}: {e}") from e

        pics_before = len(audio.pictures) if audio.pictures else 0
        pics_after = 1 if pics_before > 0 else 0
        legacy_removed = []
        modified = False

        can_remove_legacy = pics_before > 0
        if not pics_before and audio.tags:
            # The text tag may hold the only cover, so move it to a picture block first.
            legacy_pics = _decode_legacy_pictures(audio)
            can_remove_legacy = legacy_pics is not None
            if legacy_pics:
                front = [p for p in legacy_pics if p.type == 3]
                pics_after = 1
                if not dry_run:
                    audio.add_picture(max(front or legacy_pics, key=lambda p: len(p.data)))

        if audio.tags and can_remove_legacy:
            for tag in ["METADATA_BLOCK_PICTURE", "COVERART", "COVERARTMIME"]:
                if tag in audio:
                    legacy_removed.append(tag)
                    if not dry_run:
                        del audio[tag]
                    modified = True

        if pics_before > 1:
            front_pics = [p for p in audio.pictures if getattr(p, "type", None) == 3]
            best_pic = front_pics[0] if front_pics else audio.pictures[0]
            if front_pics:
                best_pic = max(front_pics, key=lambda p: len(getattr(p, "data", b"")))

            if not dry_run:
                audio.clear_pictures()
                audio.add_picture(best_pic)
            modified = True

        if modified and not dry_run:
            audio.save()

        return {
            "path": str(path),
            "format": "flac",
            "pictures_before": pics_before,
            "pictures_after": pics_after,
            "legacy_tags_removed": legacy_removed,
            "modified": modified,
        }

    elif ext in {".mp3", ".wav", ".wave"}:
        try:
            if ext == ".mp3":
                audio = MP3(str(path), ID3=ID3)
            else:
                audio = WAVE(str(path))
        except Exception as e:
            raise InjectionError(f"Cannot open {ext.upper()} file {path}: {e}") from e

        tags = audio.tags or {}
        apic_keys = [k for k in tags.keys() if k.startswith("APIC")]
        pics_before = len(apic_keys)
        modified = False

        if pics_before > 1:
            front_apics = [tags[k] for k in apic_keys if getattr(tags[k], "type", None) == 3]
            best_apic = front_apics[0] if front_apics else tags[apic_keys[0]]

            if not dry_run:
                for k in apic_keys:
                    del tags[k]
                tags.add(best_apic)
                audio.save(v2_version=4)
            modified = True

        return {
            "path": str(path),
            "format": ext.lstrip("."),
            "pictures_before": pics_before,
            "pictures_after": 1 if pics_before > 1 else pics_before,
            "legacy_tags_removed": [],
            "modified": modified,
        }

    return {
        "path": str(path),
        "format": ext.lstrip("."),
        "pictures_before": 0,
        "pictures_after": 0,
        "legacy_tags_removed": [],
        "modified": False,
    }
