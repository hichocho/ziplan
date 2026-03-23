declare global {
  interface Window {
    cv: any;
    Module: any;
  }
}

let cvLoadPromise: Promise<void> | null = null;

export function loadOpenCV(): Promise<void> {
  if (cvLoadPromise) return cvLoadPromise;

  cvLoadPromise = new Promise<void>((resolve, reject) => {
    if (typeof window.cv !== "undefined" && window.cv.Mat) {
      resolve();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://docs.opencv.org/4.8.0/opencv.js";
    script.async = true;
    script.onload = () => {
      const wait = () => {
        if (window.cv && window.cv.Mat) resolve();
        else setTimeout(wait, 100);
      };
      wait();
    };
    script.onerror = () => reject(new Error("OpenCV.js 로드 실패"));
    document.head.appendChild(script);
  });

  return cvLoadPromise;
}

export interface ExtractedWall {
  x1: number; y1: number; x2: number; y2: number;
}

function lineLength(x1: number, y1: number, x2: number, y2: number): number {
  return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
}

function snapToAxis(x1: number, y1: number, x2: number, y2: number) {
  const dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1);
  const angle = Math.atan2(dy, dx) * (180 / Math.PI);
  if (angle < 15 || angle > 75) {
    return null;
  }
  return { x1, y1, x2, y2 };
}

export async function extractWallsFromImage(
  imageDataUrl: string,
  onProgress?: (msg: string) => void
): Promise<ExtractedWall[]> {
  onProgress?.("OpenCV.js 로딩 중...");
  await loadOpenCV();
  const cv = window.cv;

  onProgress?.("이미지 분석 중...");

  const img = new Image();
  img.src = imageDataUrl;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("이미지 로드 실패"));
  });

  const iw = img.naturalWidth;
  const ih = img.naturalHeight;

  const offscreen = document.createElement("canvas");
  offscreen.width = iw;
  offscreen.height = ih;
  const ctx = offscreen.getContext("2d")!;
  ctx.drawImage(img, 0, 0);

  // Crop margins (dimension text area is ~10% on each side)
  const marginX = Math.floor(iw * 0.06);
  const marginY = Math.floor(ih * 0.06);
  const cropX = marginX, cropY = marginY;
  const cropW = iw - marginX * 2;
  const cropH = ih - marginY * 2;

  const cropped = document.createElement("canvas");
  cropped.width = cropW;
  cropped.height = cropH;
  const cctx = cropped.getContext("2d")!;
  cctx.drawImage(offscreen, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

  onProgress?.("엣지 검출 중...");

  let src: any = null, gray: any = null, blurred: any = null, edges: any = null, lines: any = null;

  try {
    src = cv.imread(cropped);

    gray = new cv.Mat();
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);

    blurred = new cv.Mat();
    const ksize = new cv.Size(3, 3);
    cv.GaussianBlur(gray, blurred, ksize, 0);

    edges = new cv.Mat();
    cv.Canny(blurred, edges, 40, 120, 3, false);

    lines = new cv.Mat();

    const minLen = Math.floor(Math.min(cropW, cropH) * 0.035);
    const maxGap = Math.floor(Math.min(cropW, cropH) * 0.025);

    cv.HoughLinesP(
      edges,
      lines,
      1,
      Math.PI / 360,
      Math.floor(minLen * 0.7),
      minLen,
      maxGap
    );

    onProgress?.("선분 필터링 중...");

    const rawWalls: ExtractedWall[] = [];

    for (let i = 0; i < lines.rows; i++) {
      const x1 = lines.data32S[i * 4];
      const y1 = lines.data32S[i * 4 + 1];
      const x2 = lines.data32S[i * 4 + 2];
      const y2 = lines.data32S[i * 4 + 3];

      const len = lineLength(x1, y1, x2, y2);
      if (len < minLen) continue;

      // Compute angle
      const dx = x2 - x1, dy = y2 - y1;
      const angle = Math.abs(Math.atan2(dy, dx) * (180 / Math.PI));

      // Accept lines close to horizontal (0°, 180°) or vertical (90°)
      const isHorizontal = angle < 15 || angle > 165;
      const isVertical = angle > 75 && angle < 105;

      if (!isHorizontal && !isVertical) continue;

      // Normalize: map back to full image coordinates (0–1)
      rawWalls.push({
        x1: (x1 + cropX) / iw,
        y1: (y1 + cropY) / ih,
        x2: (x2 + cropX) / iw,
        y2: (y2 + cropY) / ih,
      });
    }

    return mergeCollinear(rawWalls, iw, ih);
  } finally {
    src?.delete();
    gray?.delete();
    blurred?.delete();
    edges?.delete();
    lines?.delete();
  }
}

// Merge nearly-overlapping collinear segments
function mergeCollinear(walls: ExtractedWall[], iw: number, ih: number): ExtractedWall[] {
  const eps = 8; // pixels
  const merged: ExtractedWall[] = [];
  const used = new Array(walls.length).fill(false);

  for (let i = 0; i < walls.length; i++) {
    if (used[i]) continue;
    let { x1, y1, x2, y2 } = walls[i];
    let ax1 = x1 * iw, ay1 = y1 * ih, ax2 = x2 * iw, ay2 = y2 * ih;

    const dx = ax2 - ax1, dy = ay2 - ay1;
    const isH = Math.abs(dy) < eps;
    const isV = Math.abs(dx) < eps;
    if (!isH && !isV) { merged.push({ x1, y1, x2, y2 }); used[i] = true; continue; }

    for (let j = i + 1; j < walls.length; j++) {
      if (used[j]) continue;
      const { x1: bx1, y1: by1, x2: bx2, y2: by2 } = walls[j];
      const bax1 = bx1 * iw, bay1 = by1 * ih, bax2 = bx2 * iw, bay2 = by2 * ih;
      const bdx = bax2 - bax1, bdy = bay2 - bay1;
      const bjsH = Math.abs(bdy) < eps;
      const bjsV = Math.abs(bdx) < eps;

      if (isH && bjsH && Math.abs(ay1 - bay1) < eps * 2) {
        const minX = Math.min(ax1, ax2, bax1, bax2);
        const maxX = Math.max(ax1, ax2, bax1, bax2);
        if (maxX - minX < lineLength(ax1, ay1, ax2, ay2) + lineLength(bax1, bay1, bax2, bay2) + eps * 4) {
          ax1 = minX; ax2 = maxX;
          ay1 = (ay1 + bay1) / 2; ay2 = ay1;
          used[j] = true;
        }
      } else if (isV && bjsV && Math.abs(ax1 - bax1) < eps * 2) {
        const minY = Math.min(ay1, ay2, bay1, bay2);
        const maxY = Math.max(ay1, ay2, bay1, bay2);
        if (maxY - minY < lineLength(ax1, ay1, ax2, ay2) + lineLength(bax1, bay1, bax2, bay2) + eps * 4) {
          ay1 = minY; ay2 = maxY;
          ax1 = (ax1 + bax1) / 2; ax2 = ax1;
          used[j] = true;
        }
      }
    }

    used[i] = true;
    merged.push({ x1: ax1 / iw, y1: ay1 / ih, x2: ax2 / iw, y2: ay2 / ih });
  }
  return merged;
}
