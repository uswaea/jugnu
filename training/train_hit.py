from ultralytics import YOLO

if __name__ == "__main__":
    model = YOLO("yolo11s.pt")
    model.train(
        data="training/hit.yaml",
        classes=[0],   # person only
        epochs=80,
        patience=20,   # stops early if it stops improving
        imgsz=640,
        batch=8,       # use 4 if out of memory
        workers=2,
        amp=False,
        device=0,
        project=r"C:\argus\runs",
        name="hit",
    )
