"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Download, ExternalLink, Printer, QrCode } from "lucide-react";

interface LibraryQrCardProps {
  slug: string;
  libraryName: string;
  branchName?: string;
}

type QrMode = "PUBLIC" | "ONBOARD" | "JOIN";

export function LibraryQrCard({ slug, libraryName, branchName }: LibraryQrCardProps) {
  const [mode, setMode] = useState<QrMode>("PUBLIC");
  const [origin, setOrigin] = useState("http://localhost:3000");
  const [qrPngUrl, setQrPngUrl] = useState<string>("");
  const [qrSvgMarkup, setQrSvgMarkup] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  const targetPath =
    mode === "PUBLIC"
      ? `/libraries/${slug}`
      : mode === "ONBOARD"
        ? `/libraries/${slug}/onboard`
        : `/libraries/${slug}/join`;

  const fullUrl = `${origin}${targetPath}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(fullUrl, {
      width: 320,
      margin: 2,
      color: { dark: "#142B49", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setQrPngUrl(url);
      })
      .catch(() => undefined);

    QRCode.toString(fullUrl, {
      type: "svg",
      margin: 2,
      color: { dark: "#142B49", light: "#FFFFFF" },
    })
      .then((svg) => {
        if (active) setQrSvgMarkup(svg);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [fullUrl]);

  async function handleCopy() {
    await navigator.clipboard.writeText(fullUrl).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleDownloadPng() {
    if (!qrPngUrl) return;
    const a = document.createElement("a");
    a.href = qrPngUrl;
    a.download = `${slug}-${mode.toLowerCase()}-qr.png`;
    a.click();
  }

  function handleDownloadSvg() {
    if (!qrSvgMarkup) return;
    const blob = new Blob([qrSvgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-${mode.toLowerCase()}-qr.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handlePrintPoster() {
    if (!qrPngUrl) return;
    const w = window.open("", "_blank", "width=540,height=720");
    if (!w) return;
    const esc = (s: string) =>
      s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    const safeLib = esc(libraryName);
    const safeBranch = branchName ? `${esc(branchName)} • ` : "";
    const safeUrl = esc(fullUrl);
    w.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${safeLib} — Scan to Join QR Poster</title>
          <style>
            body { font-family: system-ui, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #f8fafc; }
            .card { background: #fff; border: 2px solid #142B49; border-radius: 24px; padding: 36px; text-align: center; max-width: 380px; box-shadow: 0 12px 30px rgba(0,0,0,0.08); }
            .badge { display: inline-block; background: #16A6A1; color: #fff; padding: 6px 14px; border-radius: 999px; font-size: 12px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
            h1 { color: #142B49; margin: 14px 0 4px; font-size: 24px; }
            p { color: #475569; margin: 0 0 20px; font-size: 14px; }
            img { width: 250px; height: 250px; border: 1px solid #e2e8f0; border-radius: 16px; padding: 8px; }
            .url { margin-top: 16px; font-family: monospace; font-size: 11px; color: #0f172a; word-break: break-all; background: #f1f5f9; padding: 8px 12px; border-radius: 8px; }
          </style>
        </head>
        <body>
          <div class="card">
            <span class="badge">Scan With Phone Camera</span>
            <h1>${safeLib}</h1>
            <p>${safeBranch}View Photos, Seats, Plans &amp; Join</p>
            <img src="${esc(qrPngUrl)}" alt="Library QR Code" />
            <div class="url">${safeUrl}</div>
          </div>
          <script>window.onload = () => setTimeout(() => window.print(), 250);</script>
        </body>
      </html>
    `);
    w.document.close();
  }

  return (
    <div className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 airbnb-card-shadow">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-[11px] font-bold text-[#142B49]">
              <QrCode className="h-3.5 w-3.5 text-[#16A6A1]" />
              Library Desk QR Code &amp; Direct Link
            </span>
            {branchName && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                {branchName}
              </span>
            )}
          </div>

          <div>
            <h3 className="font-heading text-lg font-extrabold text-[#142B49]">
              Scan to Open Library Page &amp; Register Instantly
            </h3>
            <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
              Print this QR standee for your reception desk or gate. Walk-in students scan it with their phone
              camera to inspect room photos, timings, seat plans, submit an enquiry, or self-register.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: "PUBLIC" as QrMode, label: "Library Page (/libraries/slug)" },
              { id: "ONBOARD" as QrMode, label: "Visitor Onboard (/onboard)" },
              { id: "JOIN" as QrMode, label: "Direct Join Form (/join)" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  mode === item.id
                    ? "bg-[#142B49] text-white shadow-2xs"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2">
            <code className="flex-1 text-xs font-mono-code text-[#142B49] truncate">{fullUrl}</code>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#16A6A1] px-4 py-2 text-xs font-bold text-white hover:bg-[#13918d] shadow-2xs"
            >
              <Download className="h-3.5 w-3.5" /> Download PNG
            </button>
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-[#142B49] hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> SVG
            </button>
            <button
              type="button"
              onClick={handlePrintPoster}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-[#142B49] hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" /> Print Desk Poster
            </button>
            <a
              href={targetPath}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#142B49] px-4 py-2 text-xs font-bold text-white hover:bg-[#1b3a61]"
            >
              Open Page <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        <div className="shrink-0 flex flex-col items-center justify-center rounded-2xl border-2 border-[#142B49]/15 bg-slate-50 p-4">
          {qrPngUrl ? (
            <>
              <div className="lw-keep-light rounded-xl p-1.5 shadow-xs border border-slate-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrPngUrl}
                  alt={`QR code for ${fullUrl}`}
                  className="h-40 w-40"
                />
              </div>
              <span className="mt-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Scan to Open
              </span>
            </>
          ) : (
            <div className="h-40 w-40 rounded-xl bg-slate-200 animate-pulse" />
          )}
        </div>
      </div>
    </div>
  );
}
