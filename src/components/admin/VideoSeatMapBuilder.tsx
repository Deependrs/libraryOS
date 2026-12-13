"use client";

import { useEffect, useRef, useState } from "react";
import {
  Armchair,
  Camera,
  CheckCircle2,
  Film,
  Grid3X3,
  Loader2,
  Save,
  Sparkles,
  StopCircle,
  Upload,
  Video,
} from "lucide-react";
import { BoySeatIcon, GirlSeatIcon } from "@/components/SeatOccupantAvatar";

export interface SeatCategoryOption {
  id: string;
  name: string;
  isReservedType?: boolean;
}

interface GeneratedCell {
  gridRow: number;
  gridCol: number;
  isSeat: boolean;
  seatNumber: string;
  status: "AVAILABLE" | "OCCUPIED";
  occupantGender: "BOY" | "GIRL" | null;
  videoTimestampSec: number | null;
}

interface Props {
  branchId: string;
  categories: SeatCategoryOption[];
  existingVideoUrl?: string | null;
  onSaved: (summary: { createdCount: number; updatedCount: number; archivedCount: number; videoUploaded: boolean }) => void;
  onError: (msg: string) => void;
}

type ClickTool = "CYCLE" | "AVAILABLE" | "GIRL" | "BOY" | "AISLE";

function renumberGrid(cells: GeneratedCell[], prefix: string, startNum = 1): GeneratedCell[] {
  let num = startNum;
  const sorted = [...cells].sort((a, b) =>
    a.gridRow !== b.gridRow ? a.gridRow - b.gridRow : a.gridCol - b.gridCol
  );
  const numberMap = new Map<string, string>();
  for (const c of sorted) {
    if (c.isSeat) {
      numberMap.set(`${c.gridRow}-${c.gridCol}`, `${prefix}${String(num).padStart(2, "0")}`);
      num += 1;
    }
  }
  return cells.map((c) => ({
    ...c,
    seatNumber: numberMap.get(`${c.gridRow}-${c.gridCol}`) ?? c.seatNumber,
  }));
}

export function VideoSeatMapBuilder({
  branchId,
  categories,
  existingVideoUrl = null,
  onSaved,
  onError,
}: Props) {
  const [videoUrl, setVideoUrl] = useState<string | null>(existingVideoUrl);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoName, setVideoName] = useState<string>(existingVideoUrl ? "Saved Library Video" : "");
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [cameraOpen, setCameraOpen] = useState(false);

  const [floorZone, setFloorZone] = useState("Main Hall");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [prefix, setPrefix] = useState("S");
  const [rowsCount, setRowsCount] = useState(4);
  const [colsCount, setColsCount] = useState(6);
  const [replaceUnallocated, setReplaceUnallocated] = useState(true);

  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [keyframes, setKeyframes] = useState<string[]>([]);
  const [cells, setCells] = useState<GeneratedCell[]>([]);
  const [clickTool, setClickTool] = useState<ClickTool>("CYCLE");

  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (!videoFile) {
      setVideoUrl(existingVideoUrl);
      setVideoName(existingVideoUrl ? "Saved Library Walkthrough Video" : "");
    }
  }, [existingVideoUrl, videoFile]);

  useEffect(() => {
    if (categories.length > 0 && !categories.some((c) => c.id === categoryId)) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
      }
      if (videoUrl && videoUrl.startsWith("blob:")) URL.revokeObjectURL(videoUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function stopCameraStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
    setRecording(false);
  }

  async function handleStartCameraRecording() {
    onError("");
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      onError("Camera recording is not supported in this browser. Please upload a library video file instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = stream;
          liveVideoRef.current.play().catch(() => undefined);
        }
      }, 50);

      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const mimeType = recorder.mimeType || "video/webm";
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const fileName = `library-walkthrough-${new Date().toISOString().slice(11, 19).replace(/:/g, "")}.webm`;
        const recordedFile = new File([blob], fileName, { type: mimeType });
        const nextUrl = URL.createObjectURL(blob);
        setVideoUrl((prev) => {
          if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
          return nextUrl;
        });
        setVideoFile(recordedFile);
        setVideoName(fileName);
        setKeyframes([]);
        setCells([]);
        stopCameraStream();
      };
      setRecordSeconds(0);
      recorder.start();
      setRecording(true);
    } catch {
      stopCameraStream();
      onError("Could not access camera. Please allow camera permission or upload a recorded video file.");
    }
  }

  function handleStopRecording() {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    } else {
      stopCameraStream();
    }
  }

  function handleUploadVideoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCameraStream();
    const nextUrl = URL.createObjectURL(file);
    setVideoUrl((prev) => {
      if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    setVideoFile(file);
    setVideoName(file.name);
    setKeyframes([]);
    setCells([]);
  }

  async function handleConvertVideoToSeatMap() {
    if (!videoUrl) {
      onError("Please upload or record a library video first.");
      return;
    }
    onError("");
    setAnalyzing(true);
    try {
      const videoEl = document.createElement("video");
      videoEl.src = videoUrl;
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.preload = "auto";

      await new Promise<void>((resolve, reject) => {
        videoEl.onloadeddata = () => resolve();
        videoEl.onerror = () => reject(new Error("Could not decode video file. Try MP4 or WebM."));
      });

      const duration = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : 6;
      const sampleCount = 6;
      const w = 160;
      const h = 90;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");

      const capturedThumbs: string[] = [];
      const frameImages: ImageData[] = [];

      for (let i = 0; i < sampleCount; i++) {
        const targetTime = Math.min(duration - 0.05, Math.max(0, duration * ((i + 0.5) / sampleCount)));
        await new Promise<void>((resolve) => {
          const onSeeked = () => {
            videoEl.removeEventListener("seeked", onSeeked);
            resolve();
          };
          videoEl.addEventListener("seeked", onSeeked);
          videoEl.currentTime = targetTime;
        });
        ctx.drawImage(videoEl, 0, 0, w, h);
        frameImages.push(ctx.getImageData(0, 0, w, h));
        capturedThumbs.push(canvas.toDataURL("image/jpeg", 0.7));
      }

      setKeyframes(capturedThumbs);

      const targetRows = Math.max(2, Math.min(12, rowsCount));
      const targetCols = Math.max(2, Math.min(12, colsCount));
      const cellWidth = w / targetCols;
      const cellHeight = h / targetRows;

      const cellScores: Array<{
        r: number;
        c: number;
        edgeDensity: number;
        temporalDiff: number;
        warmHueRatio: number;
      }> = [];

      for (let r = 0; r < targetRows; r++) {
        for (let c = 0; c < targetCols; c++) {
          const x0 = Math.floor(c * cellWidth);
          const x1 = Math.floor((c + 1) * cellWidth);
          const y0 = Math.floor(r * cellHeight);
          const y1 = Math.floor((r + 1) * cellHeight);

          let edgeSum = 0;
          let temporalSum = 0;
          let warmCount = 0;
          let pxCount = 0;

          for (let f = 0; f < frameImages.length; f++) {
            const data = frameImages[f].data;
            const prevData = f > 0 ? frameImages[f - 1].data : null;

            for (let y = y0; y < y1 - 1; y += 2) {
              for (let x = x0; x < x1 - 1; x += 2) {
                const idx = (y * w + x) * 4;
                const red = data[idx];
                const green = data[idx + 1];
                const blue = data[idx + 2];
                const lum = 0.299 * red + 0.587 * green + 0.114 * blue;

                if (red > blue + 24 && red > green + 10) warmCount += 1;

                const rightIdx = (y * w + (x + 1)) * 4;
                const downIdx = ((y + 1) * w + x) * 4;
                const lumR =
                  0.299 * data[rightIdx] + 0.587 * data[rightIdx + 1] + 0.114 * data[rightIdx + 2];
                const lumD =
                  0.299 * data[downIdx] + 0.587 * data[downIdx + 1] + 0.114 * data[downIdx + 2];

                edgeSum += Math.abs(lum - lumR) + Math.abs(lum - lumD);
                if (prevData) {
                  const prevLum =
                    0.299 * prevData[idx] + 0.587 * prevData[idx + 1] + 0.114 * prevData[idx + 2];
                  temporalSum += Math.abs(lum - prevLum);
                }
                pxCount += 1;
              }
            }
          }

          cellScores.push({
            r,
            c,
            edgeDensity: pxCount > 0 ? edgeSum / pxCount : 0,
            temporalDiff: pxCount > 0 ? temporalSum / pxCount : 0,
            warmHueRatio: pxCount > 0 ? warmCount / pxCount : 0,
          });
        }
      }

      let aisleCol = -1;
      if (targetCols >= 5) {
        let minColEnergy = Infinity;
        for (let c = 1; c < targetCols - 1; c++) {
          const colCells = cellScores.filter((x) => x.c === c);
          const avg = colCells.reduce((s, x) => s + x.edgeDensity, 0) / Math.max(1, colCells.length);
          if (avg < minColEnergy) {
            minColEnergy = avg;
            aisleCol = c;
          }
        }
        const overallAvg =
          cellScores.reduce((s, x) => s + x.edgeDensity, 0) / Math.max(1, cellScores.length);
        if (minColEnergy > overallAvg * 0.88) {
          aisleCol = -1;
        }
      }

      const avgTemporal =
        cellScores.reduce((s, x) => s + x.temporalDiff, 0) / Math.max(1, cellScores.length);

      const totalCells = targetRows * targetCols;
      const rawCells: GeneratedCell[] = cellScores.map((cs, idx) => {
        const isAisle = cs.c === aisleCol;
        const looksOccupied = !isAisle && cs.temporalDiff > avgTemporal * 1.28 && cs.edgeDensity > 18;
        const guessedGender: "BOY" | "GIRL" | null = looksOccupied
          ? cs.warmHueRatio > 0.18
            ? "GIRL"
            : "BOY"
          : null;
        const tsSec = Math.round(((idx + 0.5) / Math.max(1, totalCells)) * duration);

        return {
          gridRow: cs.r + 1,
          gridCol: cs.c + 1,
          isSeat: !isAisle,
          seatNumber: "",
          status: looksOccupied ? "OCCUPIED" : "AVAILABLE",
          occupantGender: guessedGender,
          videoTimestampSec: tsSec,
        };
      });

      setCells(renumberGrid(rawCells, prefix.trim().toUpperCase() || "S", 1));
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to convert video into seat map");
    } finally {
      setAnalyzing(false);
    }
  }

  function handleCellClick(gridRow: number, gridCol: number) {
    setCells((prev) => {
      const updated = prev.map((c) => {
        if (c.gridRow !== gridRow || c.gridCol !== gridCol) return c;
        if (clickTool === "AVAILABLE") {
          return { ...c, isSeat: true, status: "AVAILABLE" as const, occupantGender: null };
        }
        if (clickTool === "GIRL") {
          return { ...c, isSeat: true, status: "OCCUPIED" as const, occupantGender: "GIRL" as const };
        }
        if (clickTool === "BOY") {
          return { ...c, isSeat: true, status: "OCCUPIED" as const, occupantGender: "BOY" as const };
        }
        if (clickTool === "AISLE") {
          return { ...c, isSeat: false, occupantGender: null };
        }

        // CYCLE: AVAILABLE -> GIRL -> BOY -> AISLE -> AVAILABLE
        if (!c.isSeat) {
          return { ...c, isSeat: true, status: "AVAILABLE" as const, occupantGender: null };
        }
        if (c.status === "AVAILABLE") {
          return { ...c, status: "OCCUPIED" as const, occupantGender: "GIRL" as const };
        }
        if (c.status === "OCCUPIED" && c.occupantGender === "GIRL") {
          return { ...c, status: "OCCUPIED" as const, occupantGender: "BOY" as const };
        }
        return { ...c, isSeat: false, occupantGender: null };
      });
      return renumberGrid(updated, prefix.trim().toUpperCase() || "S", 1);
    });
  }

  function handleBuildManualGrid() {
    const targetRows = Math.max(2, Math.min(12, rowsCount));
    const targetCols = Math.max(2, Math.min(12, colsCount));
    const generated: GeneratedCell[] = [];
    for (let r = 1; r <= targetRows; r++) {
      for (let c = 1; c <= targetCols; c++) {
        generated.push({
          gridRow: r,
          gridCol: c,
          isSeat: true,
          seatNumber: "",
          status: "AVAILABLE",
          occupantGender: null,
          videoTimestampSec: null,
        });
      }
    }
    setCells(renumberGrid(generated, prefix.trim().toUpperCase() || "S", 1));
  }

  async function handleSaveVisualMap() {
    const activeSeats = cells.filter((c) => c.isSeat);
    if (activeSeats.length === 0) {
      onError("At least 1 seat must be present in the visual seat map.");
      return;
    }
    if (!categoryId) {
      onError("Please select a seat category.");
      return;
    }

    onError("");
    setSaving(true);
    try {
      let videoUploaded = false;
      if (videoFile) {
        const fd = new FormData();
        fd.append("file", videoFile);
        const vRes = await fetch(`/api/branches/${branchId}/video`, {
          method: "POST",
          body: fd,
        });
        const vJson = await vRes.json();
        if (!vJson.success) {
          onError(vJson.error?.message || "Failed to upload walkthrough video");
          return;
        }
        videoUploaded = true;
        setVideoFile(null);
      }

      const res = await fetch("/api/seats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync_visual_map",
          branchId,
          floorZone: floorZone.trim() || "Main Hall",
          replaceUnallocated,
          seats: activeSeats.map((s) => ({
            seatNumber: s.seatNumber,
            gridRow: s.gridRow,
            gridCol: s.gridCol,
            categoryId,
            status: s.status,
            occupantGender: s.status === "OCCUPIED" ? s.occupantGender : null,
            videoTimestampSec: s.videoTimestampSec,
            floorZone: floorZone.trim() || "Main Hall",
          })),
        }),
      });
      const json = await res.json();
      if (!json.success) {
        onError(json.error?.message || "Failed to save visual seat map");
        return;
      }
      onSaved({ ...json.data, videoUploaded });
    } finally {
      setSaving(false);
    }
  }

  const activeSeatCells = cells.filter((c) => c.isSeat);
  const availCount = activeSeatCells.filter((c) => c.status === "AVAILABLE").length;
  const girlCount = activeSeatCells.filter(
    (c) => c.status === "OCCUPIED" && c.occupantGender === "GIRL"
  ).length;
  const boyCount = activeSeatCells.filter(
    (c) => c.status === "OCCUPIED" && c.occupantGender === "BOY"
  ).length;

  return (
    <div className="card-3d border border-slate-200/90 bg-gradient-to-br from-white via-white to-teal-50/40 p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="icon-3d flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#142B49] to-[#16A6A1] text-white">
            <Video className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-heading text-base font-extrabold text-[#142B49]">
              Library Video → Visual Walkthrough &amp; Seat Map Converter
            </h2>
            <p className="text-xs text-slate-500">
              Upload or record a library video so students get a real visual walkthrough experience and
              see Khali seats vs Reserved seats (with Girl / Boy sitting visuals) before joining.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-[11px] font-bold text-teal-800">
          <Sparkles className="h-3.5 w-3.5 text-[#16A6A1]" /> Visual Video + Girl/Boy Seats
        </span>
      </div>

      {/* Step 1: Record or Upload Video */}
      <div className="grid gap-4 lg:grid-cols-12 items-start">
        <div className="lg:col-span-5 space-y-3">
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#142B49] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#1c3b63] transition">
              <Upload className="h-3.5 w-3.5" />
              Upload Library Video
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/ogg,video/*"
                onChange={handleUploadVideoFile}
                className="hidden"
              />
            </label>

            {!cameraOpen ? (
              <button
                type="button"
                onClick={handleStartCameraRecording}
                className="inline-flex items-center gap-2 rounded-xl border border-[#16A6A1] bg-teal-50 px-4 py-2 text-xs font-bold text-[#142B49] hover:bg-teal-100 transition"
              >
                <Camera className="h-3.5 w-3.5 text-[#16A6A1]" />
                Record Live Video
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopRecording}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 animate-pulse"
              >
                <StopCircle className="h-3.5 w-3.5" />
                Stop Recording ({recordSeconds}s)
              </button>
            )}
          </div>

          {cameraOpen && (
            <div className="overflow-hidden rounded-2xl border-2 border-rose-400 bg-slate-950">
              <video ref={liveVideoRef} muted playsInline className="w-full max-h-56 object-cover" />
              <div className="bg-rose-600 px-3 py-1 text-[11px] font-bold text-white flex items-center justify-between">
                <span>Recording Library Hall...</span>
                <span>{recordSeconds}s</span>
              </div>
            </div>
          )}

          {videoUrl && !cameraOpen && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
              <video src={videoUrl} controls playsInline className="w-full max-h-56" />
              <div className="bg-slate-900 px-3 py-1.5 text-[11px] text-slate-300 flex items-center justify-between">
                <span className="truncate flex items-center gap-1.5">
                  <Film className="h-3.5 w-3.5 text-[#16A6A1]" />
                  {videoName}
                </span>
                <span className="text-emerald-400 font-semibold">
                  {videoFile ? "Ready to Upload & Save" : "Saved"}
                </span>
              </div>
            </div>
          )}

          {!videoUrl && !cameraOpen && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
              Upload a short library walkthrough video (MP4, WebM, MOV, up to 50 MB) or tap{" "}
              <strong>Record Live Video</strong>. Students will watch this visual video tour when joining!
            </div>
          )}
        </div>

        {/* Step 2: Layout Parameters & Convert Button */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600">Hall / Floor Zone</label>
              <input
                value={floorZone}
                onChange={(e) => setFloorZone(e.target.value)}
                placeholder="Main Hall"
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600">Seat Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600">Seat Prefix</label>
              <input
                value={prefix}
                maxLength={6}
                onChange={(e) => {
                  const p = e.target.value.toUpperCase();
                  setPrefix(p);
                  if (cells.length > 0) {
                    setCells((prev) => renumberGrid(prev, p || "S", 1));
                  }
                }}
                placeholder="S"
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm uppercase"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600">Rows (2–12)</label>
              <input
                type="number"
                min={2}
                max={12}
                value={rowsCount}
                onChange={(e) => setRowsCount(Math.max(2, Math.min(12, Number(e.target.value) || 2)))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600">Columns (2–12)</label>
              <input
                type="number"
                min={2}
                max={12}
                value={colsCount}
                onChange={(e) => setColsCount(Math.max(2, Math.min(12, Number(e.target.value) || 2)))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={handleBuildManualGrid}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <Grid3X3 className="h-3.5 w-3.5" />
                Reset Grid
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={replaceUnallocated}
                onChange={(e) => setReplaceUnallocated(e.target.checked)}
              />
              Replace unallocated seats in this branch with converted map
            </label>

            <button
              type="button"
              disabled={!videoUrl || analyzing}
              onClick={handleConvertVideoToSeatMap}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#16A6A1] to-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:opacity-95 disabled:opacity-50 transition"
            >
              {analyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Converting Video to Visual Map...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Convert Video to Visual Seat Map
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Extracted Video Keyframes Preview */}
      {keyframes.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Scanned Frames from Library Video ({keyframes.length} snapshots synced to seat map)
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {keyframes.map((src, idx) => (
              <div key={idx} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={`Video frame ${idx + 1}`} className="h-16 w-full object-cover" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Step 3: Interactive Converted 2D Seat Map Editor with Girl/Boy visuals */}
      {cells.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-[#142B49]">
                Visual Seat Map Preview — {floorZone || "Main Hall"}
              </h3>
              <p className="text-xs text-slate-500">
                Click any seat cell to mark Available (Khali), Reserved (Girl), Reserved (Boy), or Walkway Gap.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-800">
                {availCount} Khali
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-pink-100 px-3 py-1 text-pink-800">
                <GirlSeatIcon className="h-3.5 w-3.5" /> {girlCount} Girl
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-3 py-1 text-blue-800">
                <BoySeatIcon className="h-3.5 w-3.5" /> {boyCount} Boy
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-600">Click Tool:</span>
            {[
              { id: "CYCLE" as ClickTool, label: "Cycle (Khali → Girl → Boy → Gap)" },
              { id: "AVAILABLE" as ClickTool, label: "Mark Khali" },
              { id: "GIRL" as ClickTool, label: "Girl Sitting" },
              { id: "BOY" as ClickTool, label: "Boy Sitting" },
              { id: "AISLE" as ClickTool, label: "Walkway Gap" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setClickTool(t.id)}
                className={`rounded-full px-3 py-1 font-semibold transition ${
                  clickTool === t.id
                    ? "bg-[#142B49] text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto pb-2">
            <div
              className="grid gap-2 min-w-max"
              style={{
                gridTemplateColumns: `repeat(${colsCount}, minmax(70px, 1fr))`,
              }}
            >
              {cells
                .slice()
                .sort((a, b) =>
                  a.gridRow !== b.gridRow ? a.gridRow - b.gridRow : a.gridCol - b.gridCol
                )
                .map((cell) => {
                  const isGirl = cell.isSeat && cell.status === "OCCUPIED" && cell.occupantGender === "GIRL";
                  const isBoy = cell.isSeat && cell.status === "OCCUPIED" && cell.occupantGender === "BOY";
                  return (
                    <button
                      key={`${cell.gridRow}-${cell.gridCol}`}
                      type="button"
                      onClick={() => handleCellClick(cell.gridRow, cell.gridCol)}
                      className={`flex flex-col items-center justify-center rounded-xl border p-2.5 text-center transition ${
                        !cell.isSeat
                          ? "border-dashed border-slate-200 bg-slate-50/70 text-slate-400 hover:border-slate-300"
                          : cell.status === "AVAILABLE"
                            ? "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 shadow-2xs"
                            : isGirl
                              ? "border-pink-300 bg-pink-50 text-pink-900 hover:bg-pink-100 shadow-2xs"
                              : "border-blue-300 bg-blue-50 text-blue-900 hover:bg-blue-100 shadow-2xs"
                      }`}
                    >
                      {!cell.isSeat ? (
                        <span className="text-[10px] font-medium py-2">Aisle</span>
                      ) : isGirl ? (
                        <>
                          <GirlSeatIcon className="h-5 w-5" />
                          <span className="mt-1 text-xs font-extrabold">{cell.seatNumber}</span>
                          <span className="text-[10px] font-semibold">Girl</span>
                        </>
                      ) : isBoy ? (
                        <>
                          <BoySeatIcon className="h-5 w-5" />
                          <span className="mt-1 text-xs font-extrabold">{cell.seatNumber}</span>
                          <span className="text-[10px] font-semibold">Boy</span>
                        </>
                      ) : (
                        <>
                          <Armchair className="h-4 w-4" />
                          <span className="mt-1 text-xs font-extrabold">{cell.seatNumber}</span>
                          <span className="text-[10px] font-semibold">Khali</span>
                        </>
                      )}
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-3">
            <button
              type="button"
              disabled={saving || activeSeatCells.length === 0}
              onClick={handleSaveVisualMap}
              className="inline-flex items-center gap-2 rounded-xl bg-[#142B49] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#1c3b63] disabled:opacity-50 transition"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving Video &amp; Seat Map...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Save Visual Video &amp; Seat Map ({activeSeatCells.length} Seats)
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
