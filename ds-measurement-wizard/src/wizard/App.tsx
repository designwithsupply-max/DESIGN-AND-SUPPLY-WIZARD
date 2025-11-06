import React, { useEffect, useRef, useState } from "react";

const Card = ({ children }: { children: React.ReactNode }) => (
  <div className="bg-white/90 backdrop-blur border rounded-2xl shadow-sm p-5 my-4">{children}</div>
);

type Units = "in" | "cm";
interface Project {
  name: string;
  email: string;
  phone?: string;
  postal: string;
}

interface Space {
  id: string;
  name: string;
  units: Units;
  height?: number;
  walls: { label: string; length?: number }[]; // A..F
  photos: string[]; // data URLs
  priorities: ("Hanging" | "Drawers" | "Shelves")[];
}

// Geometry
interface Point { x: number; y: number }
interface Segment { a: Point; b: Point }

function snapAngle(angleDeg: number) {
  const snaps = [0, 45, 90, 135, 180, -45, -90, -135, -180];
  let out = angleDeg, best = 999;
  for (const n of snaps) {
    const d = Math.abs(((angleDeg - n + 540) % 360) - 180);
    if (d < best) { best = d; out = n; }
  }
  return out;
}

function clockwiseSegments(segs: Segment[]): Segment[] {
  if (!segs.length) return segs;
  const pts: Point[] = [segs[0].a, ...segs.map(s => s.b)];
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    area += (pts[j].x - pts[i].x) * (pts[j].y + pts[i].y);
  }
  if (area > 0) return segs.slice().reverse().map(s => ({ a: s.b, b: s.a }));
  return segs;
}

function labelFromLongest(segs: Segment[]): { label: string; seg: Segment; len: number }[] {
  const withLen = segs.map(seg => ({ seg, len: Math.hypot(seg.b.x - seg.a.x, seg.b.y - seg.a.y) }));
  if (!withLen.length) return [];
  let longestIdx = 0;
  for (let i = 1; i < withLen.length; i++) if (withLen[i].len > withLen[longestIdx].len) longestIdx = i;
  const ordered = [...withLen.slice(longestIdx), ...withLen.slice(0, longestIdx)];
  const labels = ["A", "B", "C", "D", "E", "F"];
  return ordered.map((w, idx) => ({ label: labels[idx], seg: w.seg, len: w.len })).slice(0, 6);
}

// --- Canvas Component ---
function DrawCanvas({
  onLabeledShape,
  maxWalls = 6,
}: {
  onLabeledShape: (labels: { label: string; seg: Segment }[]) => void;
  maxWalls?: number;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [current, setCurrent] = useState<Point[]>([]);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    draw();
  }, [current, segments, closed]);

  function draw() {
    const c = ref.current!;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth, h = 360;
    c.width = w * dpr; c.height = h * dpr; c.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // grid
    ctx.strokeStyle = "#eef2f7"; ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 20) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 20) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

    // existing segments
    ctx.strokeStyle = "#111827"; ctx.lineWidth = 3;
    segments.forEach(seg => { ctx.beginPath(); ctx.moveTo(seg.a.x, seg.a.y); ctx.lineTo(seg.b.x, seg.b.y); ctx.stroke(); });

    // current stroke
    if (current.length) { ctx.strokeStyle = "#9ca3af"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(current[0].x, current[0].y); current.slice(1).forEach(p => ctx.lineTo(p.x, p.y)); ctx.stroke(); }

    // labels (always show when segments exist)
    if (segments.length) {
      const labeled = labelFromLongest(closed ? clockwiseSegments(segments) : segments);
      ctx.fillStyle = "#ef4444"; // RED labels for visibility
      ctx.font = "14px ui-sans-serif";
      labeled.forEach(l => { const mx = (l.seg.a.x + l.seg.b.x) / 2, my = (l.seg.a.y + l.seg.b.y) / 2; ctx.fillText(l.label, mx + 6, my - 6); });
    }
  }

  function pointerPos(e: React.PointerEvent) {
    const rect = (e.target as HTMLCanvasElement).getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function onDown(e: React.PointerEvent) { if (closed) return; (e.target as HTMLElement).setPointerCapture(e.pointerId); setCurrent([pointerPos(e)]); }
  function onMove(e: React.PointerEvent) { if (!current.length) return; setCurrent(p => [...p, pointerPos(e)]); }
  function onUp() {
    if (!current.length) return;
    const a = current[0], last = current[current.length - 1];
    const ang = Math.atan2(last.y - a.y, last.x - a.x) * 180 / Math.PI;
    const s = snapAngle(ang);
    const len = Math.hypot(last.x - a.x, last.y - a.y);
    const dir = { x: Math.cos(s * Math.PI / 180), y: Math.sin(s * Math.PI / 180) };
    const b = { x: a.x + dir.x * len, y: a.y + dir.y * len };
    const nextSegs = [...segments, { a, b }].slice(0, maxWalls);
    setSegments(nextSegs);
    setCurrent([]);

    if (nextSegs.length >= 2) {
      const firstStart = nextSegs[0].a;
      if (Math.hypot(b.x - firstStart.x, b.y - firstStart.y) < 24) {
        nextSegs[nextSegs.length - 1] = { a, b: firstStart };
        setSegments(nextSegs);
        setClosed(true);
        const labeled = labelFromLongest(clockwiseSegments(nextSegs));
        onLabeledShape(labeled.map(l => ({ label: l.label, seg: l.seg })));
      } else {
        const labeled = labelFromLongest(nextSegs);
        onLabeledShape(labeled.map(l => ({ label: l.label, seg: l.seg })));
      }
    } else {
      const labeled = labelFromLongest(nextSegs);
      onLabeledShape(labeled.map(l => ({ label: l.label, seg: l.seg })));
    }
  }

  function reset() { setCurrent([]); setSegments([]); setClosed(false); onLabeledShape([]); }

  function quickRect() {
    const w = ref.current!.clientWidth; const h = 360; const pad = 80;
    const left = pad, right = w - pad, top = 60, bottom = h - 60;
    const gap = 120; const mid = (left + right) / 2;
    const segs: Segment[] = [
      { a: { x: left, y: top }, b: { x: right, y: top } },
      { a: { x: right, y: top }, b: { x: right, y: bottom } },
      { a: { x: right, y: bottom }, b: { x: mid + gap / 2, y: bottom } },
      { a: { x: mid - gap / 2, y: bottom }, b: { x: left, y: bottom } },
      { a: { x: left, y: bottom }, b: { x: left, y: top } },
    ];
    setClosed(true);
    setSegments(segs);
  }

  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-lg font-semibold">Draw your space (finger or mouse)</h3>
        <div className="flex gap-2">
          <button className="px-3 py-1.5 border rounded-xl" onClick={quickRect}>Quick rectangle + opening</button>
          <button className="px-3 py-1.5 border rounded-xl" onClick={reset}>Reset</button>
        </div>
      </div>
      <canvas
        ref={ref}
        className="w-full rounded-xl border bg-white touch-pan-y touch-pinch-zoom"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
      />
      {closed ? (
        <div className="mt-3 text-sm text-gray-700">Shape closed — walls labeled A–F. You can Reset to redraw.</div>
      ) : (
        <div className="mt-3 text-sm text-gray-700">Walls placed: {segments.length}.</div>
      )}
    </Card>
  );
}

// --- Main Wizard (3 steps) ---
export default function App() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [project, setProject] = useState<Project>({ name: "", email: "", phone: "", postal: "" });
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [activeSpaceIdx, setActiveSpaceIdx] = useState<number | null>(null);
  const [units, setUnits] = useState<Units>("in");
  const [showJSON, setShowJSON] = useState(false);

  // Runtime-configurable via window or Vite env
  const WEBHOOK_URL = (window as any).DS_WIZARD_WEBHOOK || import.meta.env.VITE_WEBHOOK_URL || "";
  const CAL_URL = (window as any).DS_WIZARD_CAL_URL || import.meta.env.VITE_CAL_URL || "https://cal.com/your-handle";

  function addSpace() {
    const id = Math.random().toString(36).slice(2, 8);
    setSpaces(prev => [...prev, { id, name: `Space ${prev.length + 1}`, units, height: undefined, walls: [], photos: [], priorities: [] }]);
    setActiveSpaceIdx(spaces.length);
  }

  function deleteActiveSpace() {
    if (activeSpaceIdx == null) return;
    const id = spaces[activeSpaceIdx].id;
    setSpaces(prev => prev.filter(s => s.id !== id));
    setActiveSpaceIdx(null);
  }

  function updateActiveSpace(patch: Partial<Space>) {
    if (activeSpaceIdx == null) return;
    setSpaces(prev => prev.map((s, i) => (i === activeSpaceIdx ? { ...s, ...patch } : s)));
  }

  function onLabeledShape(labels: { label: string; seg: Segment }[]) {
    if (activeSpaceIdx == null) return;
    const walls = labels.map(l => ({ label: l.label, length: undefined as number | undefined }));
    updateActiveSpace({ walls });
  }

  function canContinueProject() {
    return Boolean(project.name && project.email && project.postal);
  }

  function submit() {
    const payload = { project, spaces, submittedAt: new Date().toISOString() };
    try {
      if (WEBHOOK_URL) {
        fetch(WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }).catch(() => {});
      }
    } catch {}
    setShowJSON(true);
  }

  function togglePriority(val: "Hanging" | "Drawers" | "Shelves") {
    if (activeSpaceIdx == null) return;
    const s = spaces[activeSpaceIdx];
    if (s.priorities.includes(val)) return;
    updateActiveSpace({ priorities: [...s.priorities, val] });
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 p-4 md:p-8">
      <div className="max-w-5xl mx-auto">
        <h1 className="text-2xl md:text-3xl font-bold">Design & Supply — 3 steps Measurement Wizard</h1>

        <div className="flex gap-2 mt-4">
          {[1, 2, 3].map(i => (
            <div key={i} className={`h-2 rounded-full ${step >= i ? "bg-gray-900" : "bg-gray-300"}`} style={{ width: "33.333%" }} />
          ))}
        </div>

        {step === 1 && (
          <Card>
            <h2 className="text-xl font-semibold mb-3">Tell us about you</h2>
            <div className="grid md:grid-cols-2 gap-3">
              <input className="border rounded-xl px-3 py-2" placeholder="Full name *" value={project.name} onChange={e => setProject({ ...project, name: e.target.value })} />
              <input className="border rounded-xl px-3 py-2" placeholder="Email *" type="email" value={project.email} onChange={e => setProject({ ...project, email: e.target.value })} />
              <input className="border rounded-xl px-3 py-2" placeholder="Phone" value={project.phone} onChange={e => setProject({ ...project, phone: e.target.value })} />
              <input className="border rounded-xl px-3 py-2" placeholder="Postal/ZIP *" value={project.postal} onChange={e => setProject({ ...project, postal: e.target.value })} />
            </div>
            <div className="flex justify-end mt-4">
              <button className="px-4 py-2 rounded-xl border bg-gray-900 text-white disabled:opacity-40" disabled={!canContinueProject()} onClick={() => setStep(2)}>Next</button>
            </div>
          </Card>
        )}

        {step === 2 && (
          <>
            <Card>
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold">Add your spaces</h2>
                <div className="flex items-center gap-3">
                  <label className="text-sm">Units</label>
                  <select className="border rounded-xl px-2 py-1" value={units} onChange={e => setUnits(e.target.value as Units)}>
                    <option>in</option>
                    <option>cm</option>
                  </select>
                  <button className="px-3 py-1.5 border rounded-xl" onClick={addSpace}>+ Add space</button>
                </div>
              </div>
              {spaces.length === 0 && <p className="text-gray-600 mt-2">No spaces yet. Click <b>+ Add space</b> to begin.</p>}
              <div className="grid md:grid-cols-3 gap-3 mt-3">
                {spaces.map((s, i) => (
                  <div key={s.id} className={`border rounded-xl p-3 cursor-pointer ${i === activeSpaceIdx ? "ring-2 ring-gray-900" : ""}`} onClick={() => setActiveSpaceIdx(i)}>
                    <div className="font-medium">{s.name}</div>
                    <div className="text-xs text-gray-500">{s.walls.length ? `${s.walls.length} walls` : "No drawing yet"}</div>
                  </div>
                ))}
              </div>
            </Card>

            {activeSpaceIdx != null && (
              <>
                <Card>
                  <h3 className="text-lg font-semibold mb-3">Space details</h3>
                  <div className="grid md:grid-cols-2 gap-3">
                    <input className="border rounded-xl px-3 py-2" placeholder="Space name (e.g., Primary Walk‑In)" value={spaces[activeSpaceIdx].name} onChange={e => updateActiveSpace({ name: e.target.value })} />
                    <input className="border rounded-xl px-3 py-2" placeholder={`Ceiling height (${units})`} type="number" value={spaces[activeSpaceIdx].height ?? ""} onChange={e => updateActiveSpace({ height: Number(e.target.value) })} />
                  </div>
                  <div className="flex justify-between mt-3">
                    <div className="text-sm text-gray-500">Active space: {spaces[activeSpaceIdx].name}</div>
                    <button className="px-3 py-1.5 border rounded-xl hover:bg-red-600 hover:text-white" onClick={() => {
                      const id = spaces[activeSpaceIdx].id;
                      setSpaces(prev => prev.filter(s => s.id !== id));
                      setActiveSpaceIdx(null);
                    }}>Delete this space</button>
                  </div>
                </Card>

                <DrawCanvas onLabeledShape={onLabeledShape} />

                {spaces[activeSpaceIdx].walls.length > 0 && (
                  <Card>
                    <h3 className="text-lg font-semibold mb-3">Enter wall lengths</h3>
                    <div className="grid md:grid-cols-3 gap-3">
                      {spaces[activeSpaceIdx].walls.map((w, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <div className="w-14 text-sm font-medium">Wall {w.label}</div>
                          <input className="border rounded-xl px-3 py-2 flex-1" type="number" placeholder={`Length (${units})`} value={w.length ?? ""} onChange={e => {
                            const val = Number(e.target.value);
                            const next = spaces[activeSpaceIdx].walls.slice();
                            next[idx] = { ...w, length: isNaN(val) ? undefined : val };
                            updateActiveSpace({ walls: next });
                          }} />
                        </div>
                      ))}
                    </div>
                  </Card>
                )}

                <Card>
                  <h3 className="text-lg font-semibold mb-3">Photos & videos (optional)</h3>
                  <p className="text-sm text-gray-600 mb-2">Photos and videos are optional, but the more info you share, the lower the chance of misfit or design errors.</p>
                  <input type="file" multiple accept="image/*,video/*" onChange={e => {
                    const files = Array.from(e.target.files || []).slice(0, 10);
                    files.forEach(file => {
                      const reader = new FileReader();
                      reader.onload = () => {
                        const next = [...(spaces[activeSpaceIdx!].photos || []), String(reader.result)];
                        updateActiveSpace({ photos: next });
                      };
                      reader.readAsDataURL(file);
                    });
                  }} />
                  {spaces[activeSpaceIdx].photos?.length ? (
                    <div className="flex flex-wrap gap-2 mt-3">{spaces[activeSpaceIdx].photos.map((src, i) => <img key={i} src={src} className="h-20 w-20 object-cover rounded-lg border" />)}</div>
                  ) : null}
                </Card>

                <Card>
                  <h3 className="text-lg font-semibold mb-3">Storage priorities</h3>
                  <p className="text-sm text-gray-600 mb-2">Tap in order of most needed.</p>
                  <div className="flex gap-2 flex-wrap">
                    {["Hanging", "Drawers", "Shelves"].map(p => {
                      const picked = spaces[activeSpaceIdx].priorities.includes(p as any);
                      const order = spaces[activeSpaceIdx].priorities.indexOf(p as any) + 1;
                      return (
                        <button key={p} onClick={() => togglePriority(p as any)} disabled={picked} className={`px-3 py-1.5 border rounded-full ${picked ? "bg-gray-300 text-gray-600 cursor-not-allowed" : "bg-white"}`}>
                          {picked ? `${order}. ${p}` : p}
                        </button>
                      );
                    })}
                  </div>
                </Card>
              </>
            )}

            <div className="flex justify-between items-center mt-4">
              <button className="px-4 py-2 rounded-xl border" onClick={() => setStep(1)}>Back</button>
              <button className="px-4 py-2 rounded-xl border bg-gray-900 text-white" onClick={() => setStep(3)} disabled={spaces.length === 0}>Next</button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <Card>
              <h2 className="text-xl font-semibold">Book a Zoom / Google Meet</h2>
              <p className="text-sm text-gray-600 mb-3">Pick a time. If nothing is available within ~10 minutes, choose the earliest slot; we adapt.</p>
              <div className="w-full h-[600px] border rounded-xl overflow-hidden">
                <iframe title="scheduler" className="w-full h-full" src={`${CAL_URL}?name=${encodeURIComponent(project.name)}&email=${encodeURIComponent(project.email)}`}></iframe>
              </div>
              <div className="flex justify-between mt-4">
                <button className="px-4 py-2 rounded-xl border" onClick={() => setStep(2)}>Back</button>
                <button className="px-4 py-2 rounded-xl border bg-gray-900 text-white" onClick={submit}>Finish</button>
              </div>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-semibold">Submission payload (demo)</h3>
                  <p className="text-sm text-gray-600">In production, this JSON is posted to Airtable/Shopify and notifications fire.</p>
                </div>
                <button className="px-3 py-1.5 border rounded-xl" onClick={() => setShowJSON(v => !v)}>{showJSON ? "Hide" : "Show"} JSON</button>
              </div>
              {showJSON && (
                <pre className="mt-3 text-xs bg-slate-900 text-slate-100 p-3 rounded-xl overflow-auto max-h-96">{JSON.stringify({ project, spaces }, null, 2)}</pre>
              )}
            </Card>
          </>
        )}
      </div>
    </div>
  );
}

// Tiny runtime tests (console)
(function runTinyTests(){
  console.assert(snapAngle(2) === 0, "snapAngle(2) -> 0");
  console.assert(snapAngle(88) === 90, "snapAngle(88) -> 90");
  const segs: Segment[] = [
    { a: {x:0,y:0}, b:{x:100,y:0} },
    { a: {x:100,y:0}, b:{x:100,y:50} },
    { a: {x:100,y:50}, b:{x:0,y:50} },
    { a: {x:0,y:50}, b:{x:0,y:0} },
  ];
  const labeled = labelFromLongest(segs);
  console.assert(labeled.length === 4, "labeled length == 4");
  console.assert(labeled[0].label === "A", "Longest edge gets label A");
})();