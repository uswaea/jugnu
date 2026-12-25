"""check_video. Owner: Laiba."""
from functools import lru_cache
from pathlib import Path

MODEL = Path(__file__).resolve().parents[2] / "models" / "thermal" / "hit_yolo11s_person.pt"
SURE_ENOUGH = 0.4      # ignore anything the model is less than 40% sure about
FRAMES_PER_SECOND = 8  # checking more than this is slower and finds nobody new
FRAMES_NEEDED = 3      # a real person stays in view, a mistake flickers for one frame
DARK = 40              # average brightness from 0 to 255. Below this, a normal video shows too little. Our own guess
FLAT = 3               # a picture with less contrast than this is only one colour, so the camera saw nothing


class TooDark(ValueError):
    """The video shows too little to trust. Search the same part again with a thermal camera."""


class OnlyThermal(ValueError):
    """The video is fine, but our model only knows thermal video. A person must count."""


def steady_count(counts: list[int]) -> int:
    """The most people seen at once in at least FRAMES_NEEDED frames."""
    return sorted(counts, reverse=True)[min(FRAMES_NEEDED, len(counts)) - 1]


@lru_cache(maxsize=1)
def load_model():
    from ultralytics import YOLO  # imported here so the other tools run without this big package

    return YOLO(MODEL)


def check_video(video_path: str, view: str) -> int:
    """Count the people in a drone video. view is "normal" or "thermal".

    People appear in many frames, so do not add the frames up. Use the most people seen at once,
    but only if at least 3 frames agree, so one bad frame cannot invent a person.
    If the video cannot be checked this raises an error. It never returns 0, because 0 means "nobody seen".
    """
    if view != "thermal":
        if _too_dark(video_path):
            raise TooDark("This normal video is too dark.")
        raise OnlyThermal(f"The model only knows thermal video, not {view!r}.")
    if not Path(video_path).is_file():
        raise FileNotFoundError(f"No video at {video_path}")

    import cv2

    video = cv2.VideoCapture(str(video_path))
    every = max(1, round((video.get(cv2.CAP_PROP_FPS) or 0) / FRAMES_PER_SECOND))
    counts, number, shows_something = [], 0, False
    try:
        while video.grab():
            if number % every == 0:
                ok, frame = video.retrieve()
                if ok:
                    shows_something = shows_something or frame.std() >= FLAT
                    result = load_model().predict(frame, conf=SURE_ENOUGH, classes=[0], verbose=False)[0]
                    counts.append(len(result.boxes))
            number += 1
    finally:
        video.release()

    if not counts:
        raise ValueError(f"Could not read any frames from {video_path}")
    if not shows_something:
        raise TooDark("This video is blank.")  # counting 0 here would wrongly lower the part's score
    return steady_count(counts)


def _too_dark(video_path: str) -> bool:
    """True if at least half of the video is too dark. A video that does not open is not called dark."""
    try:
        import cv2
    except ImportError:  # this laptop has no video package, so a person must look anyway
        return False

    video, light, number = cv2.VideoCapture(str(video_path)), [], 0
    try:
        while video.grab():
            if number % 15 == 0:
                ok, frame = video.retrieve()
                if ok:
                    light.append(frame.mean())
            number += 1
    finally:
        video.release()
    return bool(light) and sorted(light)[len(light) // 2] < DARK
