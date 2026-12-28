import { useEffect, useRef, useState } from "react";
import { Pause, Play, Wind, Cloud, Footprints } from "lucide-react";
import { createScene, type SceneApi } from "./scene/createScene";
import { cn } from "./utils/cn";

const BREEZE_LABEL = ["still air", "light breeze", "fresh wind"];

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const apiRef = useRef<SceneApi | null>(null);

  const [walking, setWalking] = useState(true);
  const [gazing, setGazing] = useState(false);
  const [breeze, setBreeze] = useState<0 | 1 | 2>(1);

  useEffect(() => {
    if (!canvasRef.current) return;
    const api = createScene(canvasRef.current);
    apiRef.current = api;
    return () => api.dispose();
  }, []);

  const toggleWalk = () => {
    const next = !walking;
    setWalking(next);
    apiRef.current?.setWalking(next);
  };
  const toggleGaze = () => {
    const next = !gazing;
    setGazing(next);
    apiRef.current?.setGaze(next);
  };
  const cycleBreeze = () => {
    const next = ((breeze + 1) % 3) as 0 | 1 | 2;
    setBreeze(next);
    apiRef.current?.setBreeze(next);
  };

  return (
    <div className="relative h-full w-full select-none overflow-hidden bg-[#05070a] text-zinc-200">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing" />

      {/* atmosphere overlays */}
      <div className="vignette pointer-events-none absolute inset-0" />
      <div className="grain pointer-events-none absolute -inset-[12%] opacity-[0.07]" />

      {/* top bar */}
      <header className="rise-in pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between px-6 pt-6 sm:px-10">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.42em] text-zinc-400">
            Stillwater&nbsp;Lane
          </p>
          <p className="mt-1 font-display text-sm italic text-zinc-500">no. 4 — the long way home</p>
        </div>
        <div className="flex items-center gap-2.5 rounded-full border border-white/10 bg-black/35 px-3.5 py-1.5 backdrop-blur-sm">
          <span className="breathe-dot h-1.5 w-1.5 rounded-full bg-amber-200/90" />
          <span className="text-[10px] font-medium uppercase tracking-[0.28em] text-zinc-400">
            {walking ? "strolling" : "standing still"}
          </span>
        </div>
      </header>

      {/* title block */}
      <div className="rise-in pointer-events-none absolute bottom-8 left-6 max-w-md sm:bottom-10 sm:left-10" style={{ animationDelay: "0.25s" }}>
        <div className="mb-3 h-px w-14 bg-gradient-to-r from-amber-200/70 to-transparent" />
        <h1 className="font-display text-4xl font-light leading-[1.04] tracking-tight text-zinc-100 sm:text-5xl">
          The Quiet
          <span className="block italic text-zinc-300">Street</span>
        </h1>
        <p className="mt-3 text-[13px] leading-relaxed text-zinc-400">
          An endless monochrome walk beneath slow cumulus — lamplight breathing,
          leaves turning in a breeze you can almost feel.
        </p>
      </div>

      {/* controls */}
      <div className="rise-in absolute bottom-8 right-6 flex flex-col items-end gap-3 sm:bottom-10 sm:right-10" style={{ animationDelay: "0.4s" }}>
        <p className="text-[10px] uppercase tracking-[0.3em] text-zinc-500">{BREEZE_LABEL[breeze]}</p>
        <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 p-1.5 backdrop-blur-md">
          <ControlButton active={walking} onClick={toggleWalk} label={walking ? "Pause the stroll" : "Resume the stroll"}>
            {walking ? <Pause size={15} strokeWidth={2.2} /> : <Play size={15} strokeWidth={2.2} />}
          </ControlButton>
          <ControlButton active={gazing} onClick={toggleGaze} label="Look up at the clouds">
            <Cloud size={15} strokeWidth={2.2} />
          </ControlButton>
          <ControlButton active={breeze === 2} onClick={cycleBreeze} label="Change the breeze">
            <Wind size={15} strokeWidth={2.2} />
          </ControlButton>
          <div className="mx-1 flex items-center gap-1 pr-1.5">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={cn(
                  "h-1 rounded-full transition-all duration-500",
                  i <= breeze ? "w-3 bg-amber-200/80" : "w-1.5 bg-white/20"
                )}
              />
            ))}
          </div>
        </div>
        <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.28em] text-zinc-500">
          <Footprints size={11} strokeWidth={2.2} /> drag to look around
        </p>
      </div>

      {/* intro curtain */}
      <div className="curtain-out pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#04060a]">
        <p className="text-[10px] font-semibold uppercase tracking-[0.5em] text-zinc-500">Stillwater Lane</p>
        <p className="mt-3 font-display text-3xl font-light italic text-zinc-200">the quiet street</p>
      </div>
    </div>
  );
}

function ControlButton({
  children,
  onClick,
  label,
  active,
}: {
  children: React.ReactNode;
  onClick: () => void;
  label: string;
  active?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn(
        "flex h-9 w-9 items-center justify-center rounded-full transition-all duration-300",
        "hover:bg-white/10 active:scale-90",
        active ? "text-amber-100" : "text-zinc-400 hover:text-zinc-200"
      )}
    >
      {children}
    </button>
  );
}
