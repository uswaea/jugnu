from ultralytics import YOLO

if __name__ == "__main__":
    model = YOLO("yolo11s.pt")
    model.train(
        data="training/c2a.yaml",
        epochs=1,
        fraction=0.1,   # 10% of training images
        imgsz=640,
        batch=8,      # use 4 if out of memory
        workers=2,
        amp=False,
        device=0,
        project=r"C:\argus\runs",
        name="c2a_test",
    )
