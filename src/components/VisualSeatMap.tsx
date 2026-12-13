"use client";

import { Armchair } from "lucide-react";
import { BoySeatIcon, GirlSeatIcon } from "@/components/SeatOccupantAvatar";

export interface SeatItem {
  id: string;
  seatNumber: string;
  floorZone: string | null;
  gridRow?: number | null;
  gridCol?: number | null;
  status: string;
  occupantGender?: "BOY" | "GIRL" | string | null;
  videoTimestampSec?: number | null;
  categoryName: string;
  isReservedType: boolean;
  occupantName?: string | null;
  occupantCode?: string | null;
}

export function VisualSeatMap({
  seats,
  selectedSeatId,
  onSelectSeat,
  hideOccupantDetails = false,
  disableUnavailable = false,
}: {
  seats: SeatItem[];
  selectedSeatId: string | null;
  onSelectSeat: (seat: SeatItem) => void;
  hideOccupantDetails?: boolean;
  disableUnavailable?: boolean;
}) {
  if (seats.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
        No seats configured for this branch yet. Upload a library video or create seats in batches below.
      </div>
    );
  }

  // Group seats by floorZone to render each hall's 2D layout cleanly
  const zoneMap = new Map<string, SeatItem[]>();
  for (const s of seats) {
    const zone = s.floorZone?.trim() || "Main Hall";
    const list = zoneMap.get(zone) ?? [];
    list.push(s);
    zoneMap.set(zone, list);
  }

  const availCount = seats.filter((s) => s.status === "AVAILABLE").length;
  const girlCount = seats.filter((s) => s.status === "OCCUPIED" && s.occupantGender === "GIRL").length;
  const boyCount = seats.filter((s) => s.status === "OCCUPIED" && s.occupantGender === "BOY").length;
  const otherOccCount = seats.filter(
    (s) => s.status !== "AVAILABLE" && s.occupantGender !== "GIRL" && s.occupantGender !== "BOY"
  ).length;

  function renderSeatTile(seat: SeatItem, useGridCoords: boolean) {
    const isAvail = seat.status === "AVAILABLE";
    const isGirl = seat.status === "OCCUPIED" && seat.occupantGender === "GIRL";
    const isBoy = seat.status === "OCCUPIED" && seat.occupantGender === "BOY";
    const disabled = disableUnavailable && !isAvail;
    const isSelected = selectedSeatId === seat.id;

    let styleClasses = "border-slate-200 bg-slate-100 text-slate-700";
    if (isSelected) {
      styleClasses = "border-[#FF385C] bg-[#FF385C] text-white shadow-sm ring-2 ring-[#FF385C]/40";
    } else if (isAvail) {
      styleClasses = "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100";
    } else if (isGirl) {
      styleClasses = disableUnavailable
        ? "border-pink-200 bg-pink-50/90 text-pink-900 cursor-not-allowed"
        : "border-pink-300 bg-pink-50 text-pink-900 hover:bg-pink-100";
    } else if (isBoy) {
      styleClasses = disableUnavailable
        ? "border-blue-200 bg-blue-50/90 text-blue-900 cursor-not-allowed"
        : "border-blue-300 bg-blue-50 text-blue-900 hover:bg-blue-100";
    } else if (seat.status === "BLOCKED") {
      styleClasses = "border-amber-300 bg-amber-50 text-amber-900";
    } else if (seat.status === "MAINTENANCE") {
      styleClasses = "border-rose-300 bg-rose-50 text-rose-900";
    } else if (disableUnavailable) {
      styleClasses = "border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed";
    }

    const occupantSublabel =
      !hideOccupantDetails && seat.occupantName
        ? `${seat.occupantName.split(" ")[0]}${isGirl ? " (Girl)" : isBoy ? " (Boy)" : ""}`
        : isAvail
          ? seat.isReservedType
            ? "Khali"
            : "Open Hall"
          : isGirl
            ? "Girl Seated"
            : isBoy
              ? "Boy Seated"
              : "Booked";

    return (
      <button
        key={seat.id}
        type="button"
        disabled={disabled}
        onClick={() => onSelectSeat(seat)}
        style={
          useGridCoords
            ? {
                gridRowStart: seat.gridRow ?? undefined,
                gridColumnStart: seat.gridCol ?? undefined,
              }
            : undefined
        }
        className={`flex flex-col items-center justify-center rounded-xl border p-2 text-center transition ${styleClasses}`}
        title={
          !hideOccupantDetails && seat.occupantName
            ? `${seat.seatNumber} — ${seat.occupantName} (${seat.occupantCode})`
            : `${seat.seatNumber} — ${seat.categoryName} (${occupantSublabel})`
        }
      >
        {isGirl ? (
          <GirlSeatIcon className="h-5 w-5" />
        ) : isBoy ? (
          <BoySeatIcon className="h-5 w-5" />
        ) : (
          <Armchair className="h-4 w-4" />
        )}
        <span className="mt-1 text-xs font-extrabold">{seat.seatNumber}</span>
        <span className="text-[10px] font-semibold opacity-85 truncate max-w-full">
          {occupantSublabel}
        </span>
      </button>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-emerald-400" /> Available (Khali)
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-pink-800">
            <GirlSeatIcon className="h-4 w-4" /> Reserved (Girl)
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-blue-800">
            <BoySeatIcon className="h-4 w-4" /> Reserved (Boy)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-slate-300" /> Booked
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-800">
            {availCount} Khali
          </span>
          {girlCount > 0 && (
            <span className="rounded-full bg-pink-100 px-2.5 py-0.5 text-pink-800">
              {girlCount} Girl
            </span>
          )}
          {boyCount > 0 && (
            <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-blue-800">
              {boyCount} Boy
            </span>
          )}
          {otherOccCount > 0 && (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
              {otherOccCount} Booked
            </span>
          )}
        </div>
      </div>

      {Array.from(zoneMap.entries()).map(([zoneName, zoneSeats]) => {
        const hasCoords =
          zoneSeats.length > 0 &&
          zoneSeats.every(
            (s) => typeof s.gridRow === "number" && s.gridRow > 0 && typeof s.gridCol === "number" && s.gridCol > 0
          );
        const maxCol = hasCoords ? Math.max(...zoneSeats.map((s) => s.gridCol ?? 1)) : 10;

        return (
          <div key={zoneName} className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#142B49]">
                {zoneName}
              </span>
              <span className="text-[11px] font-semibold text-slate-500">
                {zoneSeats.filter((s) => s.status === "AVAILABLE").length} / {zoneSeats.length} open
              </span>
            </div>

            {hasCoords ? (
              <div className="overflow-x-auto pb-1">
                <div
                  className="grid gap-2.5 min-w-max"
                  style={{ gridTemplateColumns: `repeat(${maxCol}, minmax(70px, 1fr))` }}
                >
                  {zoneSeats.map((seat) => renderSeatTile(seat, true))}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 md:grid-cols-8 lg:grid-cols-10">
                {zoneSeats.map((seat) => renderSeatTile(seat, false))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
