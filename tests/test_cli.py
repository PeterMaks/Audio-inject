import re
from pathlib import Path

from typer.testing import CliRunner

from flac_injector.cli import app


def test_cli_help_short_flag():
    runner = CliRunner()
    result = runner.invoke(app, ["-h"])
    assert result.exit_code == 0
    assert "Usage:" in result.output
    for command in [
        "scan",
        "inspect",
        "fingerprint",
        "inject",
        "match-spotify",
        "import-spotify",
        "convert",
        "clean-art",
    ]:
        assert command in result.output


def test_cli_help_long_flag():
    runner = CliRunner()
    result = runner.invoke(app, ["--help"])
    assert result.exit_code == 0
    assert "Usage:" in result.output
    assert "scan" in result.output


def test_cli_subcommand_help_short_flag():
    runner = CliRunner()
    result = runner.invoke(app, ["scan", "-h"])
    assert result.exit_code == 0
    assert "target" in result.output
    assert "--recursive" in result.output or "-r" in result.output


def test_cli_inject_no_overwrite_flag(tagged_flac: Path):
    runner = CliRunner()
    result = runner.invoke(app, ["inject", "--help"])
    assert result.exit_code == 0
    clean_output = re.sub(r"\x1b\[[0-9;]*[mK]", "", result.output)
    assert "--overwrite" in clean_output
    assert "--no-overwrite" in clean_output

    exec_result = runner.invoke(app, ["inject", str(tagged_flac), "--no-overwrite", "--dry-run"])
    assert exec_result.exit_code == 0


def test_public_package_exports():
    import flac_injector

    expected = [
        "inspect_audio",
        "scan_path",
        "inject_metadata",
        "convert_to_flac",
        "generate_fingerprint",
        "aggregate_candidates",
        "get_settings",
    ]
    for symbol in expected:
        assert hasattr(flac_injector, symbol)

