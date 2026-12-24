"""check_video. Owner: Laiba."""
from functools import lru_cache
from pathlib import Path

MODEL = Path(__file__).resolve().parents[2] / "models" / "thermal" / "hit_yolo11s_person.pt"
SURE_ENOUGH = 0.4      # ignore anything the model is less than 40% sure about
FRAMES_PER_SECOND = 8  # checking more than this is slower and finds nobody new
FRAMES_NEEDED = 3      # a real person stays in view, a mistake flickers for one frame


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
        raise ValueError(f"The model only knows thermal video, not {view!r}.")
    if not Path(video_path).is_file():
        raise FileNotFoundError(f"No video at {video_path}")

    import cv2

    video = cv2.VideoCapture(str(video_path))
    every = max(1, round((video.get(cv2.CAP_PROP_FPS) or 0) / FRAMES_PER_SECOND))
    counts, number = [], 0
    try:
        while video.grab():
            if number % every == 0:
                ok, frame = video.retrieve()
                if ok:
                    result = load_model().predict(frame, conf=SURE_ENOUGH, classes=[0], verbose=False)[0]
                    counts.append(len(result.boxes))
            number += 1
    finally:
        video.release()

    if not counts:
        raise ValueError(f"Could not read any frames from {video_path}")
    return steady_count(counts)
