"use client";

import { useRef, useState } from "react";
import { Armchair, Eye, EyeOff, Play, Sparkles, Video } from "lucide-react";
import { BoySeatIcon, GirlSeatIcon } from "@/components/SeatOccupantAvatar";
import type { SeatItem } from "@/components/VisualSeatMap";

interface Props {
  videoUrl: string | null;
  seats: SeatItem[];
  branchName?: string;
  selectedSeatId?: string | null;
  onSelectSeat?: (seat: SeatItem) => void;
}

export function VisualVideoTour({
  videoUrl,
  seats,
  branchName,
  selectedSeatId = null,
  onSelectSeat,
}: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showOverlay, setShowOverlay] = useState(true);

  if (!videoUrl) return null;

  const availCount = seats.filter((s) => s.status === "AVAILABLE").length;
  const girlCount = seats.filter((s) => s.status === "OCCUPIED" && s.occupantGender === "GIRL").length;
  const boyCount = seats.filter((s) => s.status === "OCCUPIED" && s.occupantGender === "BOY").length;

  const hasTimestamps = seats.some((s) => typeof s.videoTimestampSec === "number");

  function jumpToTime(sec: number) {
    if (!videoRef.current) return;
    videoRef.current.currentTime = Math.max(0, sec);
    videoRef.current.play().catch(() => undefined);
  }

  return (
    <div className="rounded-3xl border border-slate-200 bg-slate-950 text-white overflow-hidden shadow-lg">
      {/* Top Visual Tour Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#142B49] via-[#1B3A61] to-[#142B49] px-5 py-3 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#16A6A1] text-white">
            <Video className="h-4 w-4" />
          </span>
          <div>
            <div className="text-xs sm:text-sm font-extrabold flex items-center gap-1.5">
              <span>Interactive Visual Library Walkthrough</span>
              {branchName && (
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-[#9EE5E1]">
                  {branchName}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-300">
              Watch the real library hall &amp; inspect live Khali vs Reserved (Boy / Girl) seats directly in the visual tour.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
          <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-1 text-emerald-200">
            {availCount} Khali
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-pink-500/20 border border-pink-400/40 px-2.5 py-1 text-pink-200">
            <GirlSeatIcon className="h-3.5 w-3.5" /> {girlCount} Girl
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/20 border border-blue-400/40 px-2.5 py-1 text-blue-200">
            <BoySeatIcon className="h-3.5 w-3.5" /> {boyCount} Boy
          </span>
          <button
            type="button"
            onClick={() => setShowOverlay((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/20 px-3 py-1 text-white transition"
          >
            {showOverlay ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showOverlay ? "Hide Seat Overlay" : "Show Seat Overlay"}
          </button>
        </div>
      </div>

      {/* Video Stage + Synchronized Interactive Seat Overlay */}
      <div className="relative bg-black">
        <video
          ref={videoRef}
          src={videoUrl}
          controls
          playsInline
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          className="w-full max-h-[420px] object-contain mx-auto"
        />

        {showOverlay && seats.length > 0 && (
          <div className="bg-slate-950/90 backdrop-blur-md border-t border-white/10 px-4 py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#9EE5E1]">
                <Sparkles className="h-3.5 w-3.5 text-[#16A6A1]" />
                Visual Video Seat Overlay — Tap any Khali seat to jump &amp; choose
              </span>
              {duration > 0 && (
                <div className="flex items-center gap-1.5">
                  {[
                    { label: "Entrance", t: 0 },
                    { label: "Mid Hall", t: duration * 0.45 },
                    { label: "Back Zone", t: duration * 0.8 },
                  ].map((ch) => (
                    <button
                      key={ch.label}
                      type="button"
                      onClick={() => jumpToTime(ch.t)}
                      className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/20 px-2.5 py-0.5 text-[10px] font-semibold text-slate-200"
                    >
                      <Play className="h-2.5 w-2.5" /> {ch.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1">
              {seats.map((seat) => {
                const isAvail = seat.status === "AVAILABLE";
                const isGirl = seat.status === "OCCUPIED" && seat.occupantGender === "GIRL";
                const isBoy = seat.status === "OCCUPIED" && seat.occupantGender === "BOY";
                const isSelected = selectedSeatId === seat.id;
                const isInVideoFocus =
                  hasTimestamps &&
                  typeof seat.videoTimestampSec === "number" &&
                  Math.abs(seat.videoTimestampSec - currentTime) <= 2.5;

                return (
                  <button
                    key={seat.id}
                    type="button"
                    onClick={() => {
                      if (typeof seat.videoTimestampSec === "number") {
                        jumpToTime(seat.videoTimestampSec);
                      }
                      if (isAvail && onSelectSeat) {
                        onSelectSeat(seat);
                      }
                    }}
                    className={`shrink-0 flex flex-col items-center justify-center rounded-xl border px-3 py-2 min-w-[74px] transition ${
                      isSelected
                        ? "border-[#FF385C] bg-[#FF385C] text-white ring-2 ring-white/60"
                        : isAvail
                          ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/35"
                          : isGirl
                            ? "border-pink-400/60 bg-pink-500/20 text-pink-100"
                            : isBoy
                              ? "border-blue-400/60 bg-blue-500/20 text-blue-100"
                              : "border-white/15 bg-white/5 text-slate-300"
                    } ${isInVideoFocus ? "ring-2 ring-[#16A6A1] scale-105" : ""}`}
                    title={
                      isGirl
                        ? `${seat.seatNumber} — Reserved (Girl)`
                        : isBoy
                          ? `${seat.seatNumber} — Reserved (Boy)`
                          : isAvail
                            ? `${seat.seatNumber} — Khali (Click to select)`
                            : `${seat.seatNumber} — Booked`
                    }
                  >
                    {isGirl ? (
                      <GirlSeatIcon className="h-5 w-5" />
                    ) : isBoy ? (
                      <BoySeatIcon className="h-5 w-5" />
                    ) : (
                      <Armchair className="h-4 w-4" />
                    )}
                    <span className="mt-1 text-[11px] font-extrabold">{seat.seatNumber}</span>
                    <span className="text-[9px] font-semibold opacity-90">
                      {isAvail ? "Khali" : isGirl ? "Girl" : isBoy ? "Boy" : "Booked"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
