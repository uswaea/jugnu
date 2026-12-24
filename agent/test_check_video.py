"""Laiba's checks. From the main folder: python -m pytest agent/test_check_video.py
The two clips are on Drive, not GitHub. Without them, those two tests are skipped."""
from pathlib import Path

import pytest

from agent.tools.check_video import check_video, steady_count

VIDEOS = Path(__file__).resolve().parents[1] / "public" / "videos"


@pytest.mark.parametrize("name, people", [("empty-thermal.mp4", 0), ("three-people-thermal.mp4", 3)])
def test_demo_clips(name, people):
    pytest.importorskip("ultralytics")
    if not (VIDEOS / name).exists():
        pytest.skip(f"Put {name} in public/videos")
    assert check_video(str(VIDEOS / name), "thermal") == people


def test_a_missing_video_is_an_error_not_zero():
    with pytest.raises(FileNotFoundError):
        check_video("no-such-video.mp4", "thermal")


def test_a_broken_video_is_an_error_not_zero(tmp_path):
    pytest.importorskip("cv2")
    broken = tmp_path / "broken.mp4"
    broken.write_bytes(b"this is not a video")
    with pytest.raises(ValueError):
        check_video(str(broken), "thermal")


def test_normal_video_is_an_error_not_zero():
    with pytest.raises(ValueError):
        check_video("any.mp4", "normal")


def test_one_bad_frame_does_not_invent_a_person():
    assert steady_count([0, 0, 1, 0, 0]) == 0
    assert steady_count([3, 2, 3, 2, 3, 4]) == 3
    assert steady_count([2]) == 2
