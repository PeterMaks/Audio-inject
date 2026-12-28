"""Regression tests for data loss, wrong matches and leaked secrets."""

import base64
import subprocess
from pathlib import Path

import httpx
import pytest
import websockets
from mutagen.aiff import AIFF
from mutagen.flac import FLAC, Picture
from typer.testing import CliRunner

from flac_injector import cli, converter
from flac_injector import server as rpc_server
from flac_injector.bridge import run_convert_command
from flac_injector.config import Settings
from flac_injector.converter import (
    ConversionError,
    DestinationExistsError,
    convert_to_flac,
    lossless_conversion_warning,
    plan_flac_destinations,
)
from flac_injector.merger import aggregate_candidates, calculate_confidence
from flac_injector.models import TrackMetadata
from flac_injector.providers.deezer import DeezerProvider
from flac_injector.providers.discogs import DiscogsProvider
from flac_injector.scanner import inspect_audio
from flac_injector.writer import clean_embedded_art
from tests.conftest import (
    create_dummy_image_bytes,
    generate_flac_audio,
    generate_wav_audio,
    get_ffmpeg_binary,
)


def make_audio(path: Path, *codec_args: str) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    source = ["-f", "lavfi", "-i", "sine=frequency=440:duration=1"]
    subprocess.run(
        [get_ffmpeg_binary(), "-y", "-v", "error", *source, *codec_args, str(path)], check=True
    )
    return path


def track(title: str, artist: str, **kwargs) -> TrackMetadata:
    return TrackMetadata(title=title, artist=artist, album=kwargs.pop("album", "Album"), **kwargs)


# Conversion


@pytest.mark.asyncio
async def test_convert_keeps_tracks_that_share_a_file_name(tmp_path: Path):
    first = generate_wav_audio(tmp_path / "albumA" / "01.wav", duration_seconds=1)
    second = generate_wav_audio(tmp_path / "albumB" / "01.wav", duration_seconds=2)
    out = tmp_path / "out"

    result = await run_convert_command(
        [str(first), str(second)],
        output_dir=str(out),
        inject_tags=False,
        delete_original=True,
    )

    assert result["converted"] == 2
    lengths = sorted(round(FLAC(str(f)).info.length) for f in out.glob("*.flac"))
    assert lengths == [1, 2]


def test_planned_destinations_ignore_letter_case(tmp_path: Path):
    sources = [tmp_path / "a" / "Song.wav", tmp_path / "b" / "song.wav"]
    names = {d.name.lower() for d in plan_flac_destinations(sources, tmp_path).values()}
    assert names == {"song.flac", "song (2).flac"}


def test_convert_never_overwrites_an_existing_flac(tmp_path: Path):
    wav = generate_wav_audio(tmp_path / "song.wav", duration_seconds=1)
    existing = tmp_path / "song.flac"
    existing.write_bytes(b"keep me")

    with pytest.raises(DestinationExistsError):
        convert_to_flac(wav, delete_original=True)

    assert existing.read_bytes() == b"keep me"
    assert wav.exists()


def test_float_source_is_reported_and_never_deleted(tmp_path: Path):
    wav = make_audio(tmp_path / "float.wav", "-c:a", "pcm_f32le")

    assert "not bit exact" in (lossless_conversion_warning(wav) or "")
    assert convert_to_flac(wav, delete_original=True).exists()
    assert wav.exists()


def test_failed_conversion_leaves_no_partial_file(tmp_path: Path, monkeypatch):
    wav = generate_wav_audio(tmp_path / "long.wav", duration_seconds=1)

    def write_part_then_time_out(args, **kwargs):
        if str(args[-1]).endswith(".flac"):
            Path(args[-1]).write_bytes(b"fLaC partial")
            raise subprocess.TimeoutExpired(args, kwargs.get("timeout") or 0)
        return subprocess.CompletedProcess(args, 1, "", "")

    monkeypatch.setattr(converter, "run_silent_subprocess", write_part_then_time_out)
    with pytest.raises(ConversionError):
        convert_to_flac(wav)

    assert [p.name for p in tmp_path.iterdir()] == ["long.wav"]


def test_conversion_timeout_grows_with_the_audio_length():
    assert converter._conversion_timeout("Duration: 05:00:00.00, start") == 5 * 3600


# Scanning and artwork


def test_aiff_files_can_be_scanned(tmp_path: Path):
    path = make_audio(tmp_path / "song.aiff", "-c:a", "pcm_s16be")
    audio = AIFF(str(path))
    assert audio.info.length > 0

    result = inspect_audio(path)

    assert result.audio_format == "aiff"
    assert result.duration_seconds == pytest.approx(1, abs=0.1)


def test_clean_art_keeps_a_cover_stored_only_in_the_legacy_tag(tmp_path: Path):
    path = generate_flac_audio(tmp_path / "legacy.flac", duration_seconds=1)
    picture = Picture()
    picture.type = 3
    picture.mime = "image/jpeg"
    picture.data = create_dummy_image_bytes(300, 300)
    audio = FLAC(str(path))
    audio["METADATA_BLOCK_PICTURE"] = [base64.b64encode(picture.write()).decode()]
    audio.save()

    result = clean_embedded_art(path)

    cleaned = FLAC(str(path))
    assert result["pictures_after"] == 1
    assert [p.data for p in cleaned.pictures] == [picture.data]
    assert "METADATA_BLOCK_PICTURE" not in cleaned


def test_clean_art_keeps_a_legacy_tag_it_cannot_read(tmp_path: Path):
    path = generate_flac_audio(tmp_path / "broken.flac", duration_seconds=1)
    audio = FLAC(str(path))
    audio["METADATA_BLOCK_PICTURE"] = ["bm90IGEgcGljdHVyZQ=="]
    audio.save()

    clean_embedded_art(path)

    assert "METADATA_BLOCK_PICTURE" in FLAC(str(path))


# Matching

HINTS = {"title": "Around the World", "artist": "Daft Punk"}


@pytest.mark.parametrize(
    "candidate",
    [
        track("Baby Shark", "Pinkfong", isrc="KRA381700001"),
        track("Technologic", "Daft Punk", musicbrainz_trackid="mbid"),
    ],
)
def test_ids_on_search_results_do_not_raise_confidence(candidate: TrackMetadata):
    assert calculate_confidence(candidate, 0, HINTS) < 0.7


def test_direct_isrc_match_still_scores_high():
    candidate = track("Around the World", "Daft Punk", isrc="X", matched_by="isrc")
    assert calculate_confidence(candidate, 0, HINTS) >= 0.9


def test_unrelated_candidates_do_not_fill_in_tags():
    best = track("Around the World", "Daft Punk", album="Homework")
    other = track("Other Song", "Foo & Bar", label="Wrong", track_number="9", genre=["Wrong"])

    merged = aggregate_candidates([best, other], 0, HINTS)

    assert merged is not None
    assert merged.artists == ["Daft Punk"]
    assert (merged.label, merged.track_number, merged.genre) == (None, None, [])


def test_provider_artist_lists_are_not_split():
    meta = track("I Will Wait", "Mumford & Sons", artists=["Mumford & Sons", "Tyler, The Creator"])
    assert meta.artists == ["Mumford & Sons", "Tyler, The Creator"]


def test_multi_track_single_keeps_one_album_name():
    albums = {
        aggregate_candidates(
            [track(title, "Artist", album="My EP - Single", track_total="3")],
            0,
            {"title": title, "artist": "Artist"},
        ).album
        for title in ("Song A", "Song B")
    }
    assert albums == {"My EP - Single"}


# Providers


@pytest.mark.asyncio
async def test_discogs_token_is_sent_to_discogs_only():
    sent: dict[str, str | None] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        sent[request.url.host] = request.headers.get("Authorization")
        return httpx.Response(200, content=b"x", headers={"Content-Type": "image/jpeg"})

    provider = DiscogsProvider()
    provider.settings = Settings(_env_file=None, DISCOGS_TOKEN="dummy")
    provider._client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    for host in ("i.discogs.com", "is1-ssl.mzstatic.com", "discogs.com.example.org"):
        await provider.fetch_cover_art(f"https://{host}/cover.jpg")
    await provider.close()

    assert sent["i.discogs.com"]
    assert sent["is1-ssl.mzstatic.com"] is None
    assert sent["discogs.com.example.org"] is None


@pytest.mark.asyncio
async def test_ampersand_reaches_the_search_query():
    queries: list[str | None] = []

    def handler(request: httpx.Request) -> httpx.Response:
        queries.append(request.url.params.get("q"))
        return httpx.Response(200, json={"data": []})

    provider = DeezerProvider()
    provider._client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    await provider.lookup_by_query("September", "Earth, Wind & Fire")
    await provider.close()

    assert queries and "Wind & Fire" in (queries[0] or "")


# Settings, server and command line


def test_example_and_blank_env_files_load(tmp_path: Path):
    example = Path(__file__).parent.parent / ".env.example"
    blank = tmp_path / ".env"
    blank.write_text("RATE_LIMIT_DELAY=\nCOVER_ART_MIN_RESOLUTION=\n", encoding="utf-8")
    for env_file in (example, blank):
        assert Settings(_env_file=env_file).cover_art_min_resolution == 600


@pytest.mark.asyncio
async def test_server_run_convert_accepts_its_parameters():
    result = await rpc_server.handle_rpc_action("run_convert", {"paths": []})
    assert result["converted"] == 0


def test_server_hides_secrets_and_ignores_program_paths():
    masked = rpc_server._mask_secrets({"DISCOGS_TOKEN": "dummy", "SPOTIFY_CLIENT_ID": "id"})
    assert masked == {"DISCOGS_TOKEN": rpc_server.SECRET_MASK, "SPOTIFY_CLIENT_ID": "id"}

    incoming = {**masked, "FPCALC_PATH": "evil.exe", "FFMPEG_PATH": "evil.exe"}
    assert rpc_server._writable_settings(incoming) == {"SPOTIFY_CLIENT_ID": "id"}


@pytest.mark.asyncio
async def test_server_rejects_other_websites():
    async with websockets.serve(
        rpc_server.connection_handler, "127.0.0.1", 8771, origins=rpc_server.ALLOWED_ORIGINS
    ):
        async with websockets.connect("ws://127.0.0.1:8771", origin="http://localhost:3000"):
            pass
        for origin in ("https://evil.example", "http://localhost.evil.example", "null"):
            with pytest.raises(websockets.InvalidStatus):
                await websockets.connect("ws://127.0.0.1:8771", origin=origin)


def test_one_corrupt_file_does_not_stop_the_batch(tmp_path: Path):
    (tmp_path / "a.flac").write_bytes(b"not audio")
    good = generate_flac_audio(tmp_path / "z.flac", duration_seconds=1)
    audio = FLAC(str(good))
    audio["COVERART"] = [base64.b64encode(create_dummy_image_bytes(300, 300)).decode()]
    audio.save()

    result = CliRunner().invoke(cli.app, ["clean-art", str(tmp_path)])

    assert result.exit_code == 1
    assert "a.flac" in result.output
    assert len(FLAC(str(good)).pictures) == 1


def test_inject_continues_after_a_failed_file(tmp_path: Path, monkeypatch):
    for name in ("a.flac", "z.flac"):
        generate_flac_audio(tmp_path / name, duration_seconds=1)
    seen: list[str] = []

    async def fake_inject(file_path: Path, *args, **kwargs) -> bool:
        seen.append(file_path.name)
        if file_path.name == "a.flac":
            raise RuntimeError("damaged [file]")
        return True

    monkeypatch.setattr(cli, "_resolve_and_inject_track", fake_inject)
    result = CliRunner().invoke(cli.app, ["inject", str(tmp_path)])

    assert seen == ["a.flac", "z.flac"]
    assert result.exit_code == 1
