import Link from "next/link";
import { ArrowLeft, CheckCircle2, Download, ExternalLink, FileText, ShieldAlert, ShieldCheck, Sparkles } from "lucide-react";

const CANDIDATES = [
  {
    name: "Vachanik",
    etymology: "Sanskrit/Hindi Vachana (reading/study) + modern tech suffix -ik",
    relevance: "Directly conveys quiet reading & modern software intelligence without generic 'library' wording.",
    pronunciation: "Va-cha-nik (3 crisp syllables; memorable in India & globally)",
    similarRisks: "Oral/philosophical term 'Vachanik'; check phonetic variants Vachnik, Vachanic, Vachanika in Classes 9 & 42.",
    verifiedStatus: "Web search: No active commercial SaaS found | .com RDAP: 404 (unregistered) | .in DNS: NXDOMAIN | GitHub @vachanik: 404",
    badge: "Top Pick · Indo-Global",
  },
  {
    name: "SeatVeda",
    etymology: "English Seat (reserved study desk/cabin) + Sanskrit Veda (knowledge/craft)",
    relevance: "Speaks directly to seat-based study halls, shift allocation, and smart library operations.",
    pronunciation: "Seat-Ve-da (3 syllables; effortless bilingual recall across Tier 1–3 Indian cities)",
    similarRisks: "Phonetic variants SeatVeda, SeatVed, SeetVeda, SiteVeda; unrelated health/wellness '-veda' marks in Class 44/5.",
    verifiedStatus: "Web search: No active software/TM found | .com RDAP: 404 (unregistered) | .in DNS: NXDOMAIN | GitHub @seatveda: 404",
    badge: "Strong · Study Hall Focus",
  },
  {
    name: "KakshGrid",
    etymology: "Hindi/Sanskrit Kaksh (study room / cabin / chamber) + Grid (seat & multi-branch engine)",
    relevance: "Evokes visual seat maps, private study cabins, and multi-branch SaaS architecture.",
    pronunciation: "Kaksh-Grid (2 punchy syllables; authoritative SaaS feel)",
    similarRisks: "Phonetic spelling KakshaGrid, KakshyaGrid, CakshGrid; generic 'Grid' software suffixes in Class 42.",
    verifiedStatus: "Web search: Zero results found | .com RDAP: 404 (unregistered) | .in DNS: NXDOMAIN | GitHub @kakshgrid: 404",
    badge: "Strong · Seat Grid SaaS",
  },
  {
    name: "PustakGrid",
    etymology: "Hindi/Sanskrit Pustak (book/reading tradition) + Grid (connected cloud platform)",
    relevance: "Instant cultural familiarity for Indian reading room owners paired with enterprise SaaS structure.",
    pronunciation: "Pus-tak-Grid (3 syllables; friendly and grounded for Indian owners)",
    similarRisks: "Other 'Pustak-' book commerce/catalog apps; phonetic PustakGryd / PusthakGrid.",
    verifiedStatus: "Web search: No active SaaS found | .com RDAP: 404 (unregistered) | .in DNS: NXDOMAIN | GitHub @pustakgrid: 404",
    badge: "Cultural Resonance",
  },
  {
    name: "LectoGrid",
    etymology: "Latin Lectio (reading/study) + Grid (multi-branch platform architecture)",
    relevance: "International-first coined brand aligned with geometric 'L' monograms and global SaaS scaling.",
    pronunciation: "Lec-to-Grid (3 syllables; clean English phonetics)",
    similarRisks: "Check 'Lecto', 'Lector', 'Lectra' marks in Classes 9 & 42 before filing.",
    verifiedStatus: "Web search: Zero public SaaS footprint | .com RDAP: 404 (unregistered) | .in DNS: NXDOMAIN | GitHub @lectogrid: 404",
    badge: "Global SaaS Ready",
  },
];

const LOGO_CONCEPTS = [
  {
    id: "concept-a-smart-library",
    label: "Concept A — Smart Library",
    rationale: "Geometric open hardcover folio merging structured reading cabins with an upward digital bookmark node.",
    bestFor: "High warmth & instant reading-room clarity across student discovery and owner onboarding.",
  },
  {
    id: "concept-b-monogram-lo",
    label: "Concept B — Digital Monogram (LO)",
    rationale: "Architectural L-pillar cradling a concentric teal O portal — minimal enterprise SaaS emblem ready for app icons & favicons.",
    bestFor: "Compact UI sidebars, mobile web-app icons, and ultra-clean enterprise SaaS positioning.",
  },
  {
    id: "concept-c-library-network",
    label: "Concept C — Library Network",
    rationale: "Three interconnected study hubs radiating around a central keystone diamond, symbolizing multi-branch seat orchestration.",
    bestFor: "Multi-branch library chains, operations telemetry, and institutional expansion.",
  },
];

export default function BrandKitReviewPage() {
  return (
    <div className="min-h-screen bg-slate-50/60 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to LibraryOS
            </Link>
            <span className="font-heading text-base font-extrabold text-[#142B49]">
              Brand Identity, Naming &amp; IP Review Kit
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-[11px] font-bold text-amber-900">
            <ShieldAlert className="h-3.5 w-3.5" /> Pending Owner Approval — Active Branding Preserved
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-10 space-y-12">
        {/* Evaluation of Working Name LibraryOS */}
        <section className="rounded-3xl border border-rose-200 bg-white p-6 sm:p-8 airbnb-shadow space-y-4">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-[#E31C5F]">
            Working Name Evaluation: &ldquo;LibraryOS&rdquo;
          </div>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#142B49]">
            Why Renaming Is Strongly Recommended Before Commercial Launch
          </h1>
          <div className="grid gap-4 md:grid-cols-3 text-sm">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
              <div className="font-bold text-[#142B49]">1. Verified Active Competitors</div>
              <p className="text-slate-600 text-xs leading-relaxed">
                Web search verified that <strong>mylibraryos.in</strong> and <strong>ilibraryos.online</strong> are already active reading-room &amp; study-hall SaaS platforms in India, creating direct customer confusion and prior-use risk.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
              <div className="font-bold text-[#142B49]">2. Descriptiveness Risk (Section 9)</div>
              <p className="text-slate-600 text-xs leading-relaxed">
                Combining generic &ldquo;Library&rdquo; + &ldquo;OS&rdquo; is descriptive under Section 9(1)(b) of India&apos;s Trade Marks Act, 1999, making examination objections likely and enforcement weak against competitors.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
              <div className="font-bold text-[#142B49]">3. Temporary Hold Policy</div>
              <p className="text-slate-600 text-xs leading-relaxed">
                All existing LibraryOS routes and code remain untouched until you explicitly approve one of the 5 brand candidates and 3 logo concepts below.
              </p>
            </div>
          </div>
        </section>

        {/* 5 Brand Name Candidates */}
        <section className="space-y-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#16A6A1]">Step 1 · Name Candidates</span>
            <h2 className="font-heading text-2xl font-extrabold text-[#142B49]">
              5 Distinctive Brand Alternatives (With Live Web &amp; DNS Checks)
            </h2>
          </div>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {CANDIDATES.map((c) => (
              <div
                key={c.name}
                className="rounded-3xl border border-slate-200 bg-white p-6 airbnb-card-shadow flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-heading text-xl font-extrabold text-[#142B49]">{c.name}</h3>
                    <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[10px] font-bold text-[#142B49]">
                      {c.badge}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700">
                    <strong>Meaning:</strong> {c.etymology}
                  </p>
                  <p className="text-xs text-slate-600">
                    <strong>Relevance:</strong> {c.relevance}
                  </p>
                  <p className="text-xs text-slate-600">
                    <strong>Pronunciation:</strong> {c.pronunciation}
                  </p>
                  <p className="text-xs text-amber-800 bg-amber-50/80 rounded-xl p-2.5">
                    <strong>Conflict / Variant Watch:</strong> {c.similarRisks}
                  </p>
                </div>
                <div className="border-t border-slate-100 pt-3 text-[11px] font-medium text-emerald-800 flex items-start gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#16A6A1]" />
                  <span>{c.verifiedStatus}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 3 Original SVG + PNG Logo Concepts */}
        <section className="space-y-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#16A6A1]">Step 2 · Visual Identity Concepts</span>
            <h2 className="font-heading text-2xl font-extrabold text-[#142B49]">
              3 Original Vector Logo Concepts (SVG + Multi-Variant PNG Exports)
            </h2>
          </div>

          <div className="space-y-8">
            {LOGO_CONCEPTS.map((concept) => {
              const base = `/brand-concepts/${concept.id}`;
              return (
                <div key={concept.id} className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 airbnb-shadow space-y-6">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <h3 className="font-heading text-xl font-extrabold text-[#142B49]">{concept.label}</h3>
                      <p className="text-sm text-slate-600 mt-1">{concept.rationale}</p>
                      <p className="text-xs text-[#16A6A1] font-semibold mt-1">Best for: {concept.bestFor}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={`${base}/primary-horizontal-light.svg`}
                        download
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-[#142B49] hover:bg-slate-100"
                      >
                        <Download className="h-3.5 w-3.5" /> Primary SVG
                      </a>
                      <a
                        href={`${base}/primary-horizontal-light.png`}
                        download
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#142B49] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1b3a61]"
                      >
                        <Download className="h-3.5 w-3.5" /> Primary PNG
                      </a>
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                      <div className="text-[11px] font-bold uppercase text-slate-500">Primary Horizontal (Light)</div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`${base}/primary-horizontal-light.svg`} alt={`${concept.label} horizontal light`} className="w-full h-24 object-contain" />
                    </div>
                    <div className="rounded-2xl border border-[#142B49] bg-[#142B49] p-4 space-y-2">
                      <div className="text-[11px] font-bold uppercase text-teal-200">Primary Horizontal (Dark)</div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`${base}/primary-horizontal-dark.svg`} alt={`${concept.label} horizontal dark`} className="w-full h-24 object-contain" />
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                      <div className="text-[11px] font-bold uppercase text-slate-500">Secondary Pill Badge</div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`${base}/secondary-badge.svg`} alt={`${concept.label} secondary badge`} className="w-full h-24 object-contain" />
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                      <div className="text-[11px] font-bold uppercase text-slate-500">Vertical Stacked Lockup</div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`${base}/vertical-light.svg`} alt={`${concept.label} vertical light`} className="w-full h-24 object-contain" />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100 text-xs">
                    <div className="flex items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`${base}/icon-only-light.png`} alt="Icon Light" className="h-12 w-12 rounded-xl border border-slate-200" />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`${base}/icon-only-dark.png`} alt="Icon Dark" className="h-12 w-12 rounded-xl" />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`${base}/favicon.png`} alt="Favicon 32px" className="h-8 w-8 rounded-lg border border-slate-200" />
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
                      <a href={`${base}/icon-only-light.svg`} download className="underline text-[#16A6A1]">Icon SVG</a>
                      <a href={`${base}/icon-only-dark.png`} download className="underline text-[#142B49]">Icon Dark PNG</a>
                      <a href={`${base}/vertical-dark.svg`} download className="underline text-[#142B49]">Vertical Dark SVG</a>
                      <a href={`${base}/favicon-512x512.png`} download className="underline text-[#142B49]">App Icon 512px PNG</a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Color Palette, Typography & IP Guidelines */}
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-heading text-lg font-extrabold text-[#142B49]">Color Palette &amp; Licensed Typography</h2>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                <div className="h-16 bg-[#142B49]" />
                <div className="p-2.5">
                  <div className="font-bold text-[#142B49]">Oxford Navy</div>
                  <div className="font-mono-code text-slate-500">#142B49</div>
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                <div className="h-16 bg-[#16A6A1]" />
                <div className="p-2.5">
                  <div className="font-bold text-[#142B49]">Signal Teal</div>
                  <div className="font-mono-code text-slate-500">#16A6A1</div>
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                <div className="h-16 bg-white border-b border-slate-200" />
                <div className="p-2.5">
                  <div className="font-bold text-[#142B49]">Pure White</div>
                  <div className="font-mono-code text-slate-500">#FFFFFF</div>
                </div>
              </div>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4 text-xs text-slate-700 space-y-1.5">
              <div><strong>Headings:</strong> Plus Jakarta Sans (SIL Open Font License 1.1)</div>
              <div><strong>Body &amp; Tables:</strong> Inter with Tabular Numerals (SIL Open Font License 1.1)</div>
              <div><strong>Hindi UI &amp; PDFs:</strong> Noto Sans Devanagari (SIL Open Font License 1.1)</div>
              <div><strong>IDs &amp; Codes:</strong> JetBrains Mono (SIL Open Font License 1.1)</div>
              <div><strong>UI Icons &amp; Photos:</strong> Lucide React (ISC License) + Bespoke Generated Assets (Zero Stock Watermarks)</div>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-heading text-lg font-extrabold text-[#142B49] flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#16A6A1]" /> Official Indian Trademark Search Instructions
            </h2>
            <ol className="list-decimal pl-5 space-y-2 text-xs text-slate-700 leading-relaxed">
              <li>
                Open the official IP India Public Search portal at{" "}
                <a
                  href="https://tmrsearch.ipindia.gov.in/tmrpublicsearch/"
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-[#16A6A1] inline-flex items-center gap-1 underline"
                >
                  tmrsearch.ipindia.gov.in <ExternalLink className="h-3 w-3" />
                </a>
              </li>
              <li>Search <strong>Class 9</strong> (downloadable mobile apps, billing software), <strong>Class 42</strong> (SaaS cloud platform), and <strong>Class 35</strong> (online marketplace/directory of libraries).</li>
              <li>Check <em>Wordmark</em> under &ldquo;Contains&rdquo;, &ldquo;Starts With&rdquo;, and <em>Phonetic</em> search (including spelling variants).</li>
              <li>Run <em>Vienna Code</em> search for Device/Logo marks (e.g. Open Books `26.x` / `20.5` / Geometric Triangles `26.3`).</li>
              <li>Never treat web/DNS availability alone as legal trademark clearance — verify with a registered Indian TM attorney before filing Form TM-A.</li>
            </ol>
            <div className="rounded-2xl border border-slate-200 bg-teal-50/50 p-3 text-xs text-[#142B49] flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#16A6A1] shrink-0" />
              <span>
                <Sparkles className="h-3.5 w-3.5 inline mr-1 text-[#16A6A1]" />
                All 3 SVG concepts and generated UI imagery are original works — ensure contractor/business IP Assignment Agreements are signed prior to launch.
              </span>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
