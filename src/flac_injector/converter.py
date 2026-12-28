import os
import re
import shutil
import subprocess
import uuid
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from mutagen.flac import FLAC, FLACNoHeaderError

from flac_injector.subprocess_patch import (
    get_windows_headless_kwargs,
    install_windows_headless_subprocess_patch,
)

install_windows_headless_subprocess_patch()


def run_silent_subprocess(args: list[str], **kwargs: Any) -> subprocess.CompletedProcess:
    headless_kwargs = get_windows_headless_kwargs()
    for k, v in headless_kwargs.items():
        if k not in kwargs:
            kwargs[k] = v
    return subprocess.run(args, **kwargs)


class ConversionError(Exception):
    pass


class DestinationExistsError(ConversionError):
    pass


# FLAC stores at most 24-bit integers here, so these sources cannot round-trip.
_LOSSY_SOURCE_CODEC_RE = re.compile(r"Audio:\s*(pcm_(?:f\d+|s32|u32|s64)\w*)")
_SOURCE_DURATION_RE = re.compile(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)")

MIN_CONVERT_TIMEOUT_SECONDS = 120.0
UNKNOWN_DURATION_TIMEOUT_SECONDS = 3600.0


def find_ffmpeg_binary() -> str:
    env_ffmpeg = os.environ.get("FFMPEG_PATH")
    if env_ffmpeg and (shutil.which(env_ffmpeg) or Path(env_ffmpeg).is_file()):
        return env_ffmpeg

    try:
        from flac_injector.config import get_settings

        cfg_ffmpeg = get_settings().ffmpeg_path
        if cfg_ffmpeg and cfg_ffmpeg != "ffmpeg":
            if shutil.which(cfg_ffmpeg) or Path(cfg_ffmpeg).is_file():
                return cfg_ffmpeg
    except Exception:
        pass

    bin_path = shutil.which("ffmpeg")
    if bin_path:
        return bin_path

    winget_packages = Path.home() / "AppData" / "Local" / "Microsoft" / "WinGet" / "Packages"
    if winget_packages.is_dir():
        for candidate in winget_packages.glob("**/ffmpeg.exe"):
            if candidate.is_file():
                return str(candidate)

    return "ffmpeg"


def _probe_source(ffmpeg_bin: str, src: Path) -> str:
    try:
        # Without an output file ffmpeg prints the stream info and exits.
        proc = run_silent_subprocess(
            [ffmpeg_bin, "-hide_banner", "-i", str(src)],
            capture_output=True,
            encoding="utf-8",
            errors="replace",
            check=False,
            timeout=30,
        )
    except (OSError, subprocess.SubprocessError):
        return ""
    return proc.stderr or ""


def _precision_warning(probe_output: str, name: str) -> str | None:
    match = _LOSSY_SOURCE_CODEC_RE.search(probe_output)
    if not match:
        return None
    return (
        f"{name} is {match.group(1)} audio. FLAC output is limited to 24-bit integers, so this "
        "conversion is not bit exact and peaks above full scale are clipped. "
        "The original file is kept."
    )


def lossless_conversion_warning(input_path: Path | str) -> str | None:
    """Explain why a source cannot be stored in FLAC without losing precision."""
    src = Path(input_path).resolve()
    return _precision_warning(_probe_source(find_ffmpeg_binary(), src), src.name)


def _conversion_timeout(probe_output: str) -> float:
    match = _SOURCE_DURATION_RE.search(probe_output)
    if not match:
        return UNKNOWN_DURATION_TIMEOUT_SECONDS
    hours, minutes, seconds = match.groups()
    duration = int(hours) * 3600 + int(minutes) * 60 + float(seconds)
    return max(MIN_CONVERT_TIMEOUT_SECONDS, duration)


def plan_flac_destinations(
    sources: Sequence[Path], output_dir: Path | None = None
) -> dict[Path, Path]:
    """Give every source its own FLAC path, numbering names that would collide."""
    planned: dict[Path, Path] = {}
    used: set[str] = set()
    for src in sources:
        folder = output_dir if output_dir else src.parent
        dest = folder / f"{src.stem}.flac"
        counter = 2
        # Compare without case, because Windows and macOS treat 01.flac and 01.FLAC as one file.
        while str(dest).casefold() in used:
            dest = folder / f"{src.stem} ({counter}).flac"
            counter += 1
        used.add(str(dest).casefold())
        planned[src] = dest
    return planned


def convert_to_flac(
    input_path: Path | str,
    output_path: Path | str | None = None,
    delete_original: bool = False,
    compression_level: int = 8,
) -> Path:
    src = Path(input_path).resolve()
    if not src.is_file():
        raise FileNotFoundError(f"Input audio file not found: {src}")

    if output_path is None:
        dest = src.with_suffix(".flac")
    else:
        dest = Path(output_path).resolve()
        if dest.is_dir() or not dest.suffix:
            dest = dest / f"{src.stem}.flac"
        elif dest.suffix.lower() != ".flac":
            dest = dest.with_suffix(".flac")

    if dest.exists():
        raise DestinationExistsError(
            f"{dest} already exists and was not overwritten. The source {src.name} was kept."
        )

    dest.parent.mkdir(parents=True, exist_ok=True)
    ffmpeg_bin = find_ffmpeg_binary()
    probe_output = _probe_source(ffmpeg_bin, src)
    tmp_dest = dest.with_name(f".{uuid.uuid4().hex}.tmp.flac")

    cmd = [
        ffmpeg_bin,
        "-y",
        "-i",
        str(src),
        "-c:a",
        "flac",
        "-compression_level",
        str(max(0, min(12, compression_level))),
        str(tmp_dest),
    ]

    try:
        try:
            proc = run_silent_subprocess(
                cmd,
                capture_output=True,
                encoding="utf-8",
                errors="replace",
                check=False,
                timeout=_conversion_timeout(probe_output),
            )
        except FileNotFoundError as e:
            raise ConversionError(
                f"FFmpeg binary '{ffmpeg_bin}' was not found. Please install ffmpeg."
            ) from e
        except Exception as e:
            raise ConversionError(f"Unexpected error during conversion of {src.name}: {e}") from e

        if proc.returncode != 0:
            err_msg = (proc.stderr or "").strip()[-200:]
            raise ConversionError(
                f"FFmpeg conversion failed for {src.name} with code {proc.returncode}: {err_msg}"
            )

        _verify_flac(tmp_dest, dest)

        if dest.exists():
            raise DestinationExistsError(
                f"{dest} already exists and was not overwritten. The source {src.name} was kept."
            )
        os.rename(tmp_dest, dest)
    finally:
        tmp_dest.unlink(missing_ok=True)

    if delete_original and src.exists() and not _precision_warning(probe_output, src.name):
        src.unlink()

    return dest


def _verify_flac(path: Path, dest: Path) -> None:
    if not path.is_file() or path.stat().st_size == 0:
        raise ConversionError(f"Converted FLAC file is missing or empty: {dest}")
    try:
        audio = FLAC(str(path))
    except FLACNoHeaderError as e:
        raise ConversionError(f"Converted file is not a valid FLAC audio file: {dest}") from e
    if getattr(audio.info, "length", 0) <= 0:
        raise ConversionError(f"Converted file has invalid duration: {dest}")
    if getattr(audio.info, "total_samples", 0) <= 0:
        raise ConversionError(f"Converted file has invalid sample count: {dest}")
