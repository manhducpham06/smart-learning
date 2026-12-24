export type FacePose = { matrix: number[]; shapes: Record<string, number> };

const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL_URL = process.env.NEXT_PUBLIC_FACE_MODEL_URL
  || "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

/** Nhận diện khuôn mặt (MediaPipe) để điều khiển avatar: góc đầu, nháy mắt, mở miệng, cười... */
export class FaceTracker {
  private constructor(private lm: import("@mediapipe/tasks-vision").FaceLandmarker) {}

  static async create(): Promise<FaceTracker> {
    const vision = await import("@mediapipe/tasks-vision");
    const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
    const make = (delegate: "GPU" | "CPU") => vision.FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: "VIDEO", numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
    });
    try { return new FaceTracker(await make("GPU")); } catch { return new FaceTracker(await make("CPU")); }
  }

  detect(video: HTMLVideoElement): FacePose | null {
    const r = this.lm.detectForVideo(video, performance.now());
    const bs = r.faceBlendshapes?.[0]?.categories;
    const mx = r.facialTransformationMatrixes?.[0]?.data;
    if (!bs || !mx) return null;
    const shapes: Record<string, number> = {};
    for (const c of bs) shapes[c.categoryName] = c.score;
    return { matrix: Array.from(mx), shapes };
  }

  close() { this.lm.close(); }
}
