import { ScrollArea } from "@/components/ui/scroll-area";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CommandEntry } from "./backend.d";
import { useAddCommand, useGetRecentCommands } from "./hooks/useQueries";

// ─── Speech Recognition type declarations ───────────────────────────────────
interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
}
interface SpeechRecognitionResultList {
  [index: number]: SpeechRecognitionResult;
  length: number;
}
interface SpeechRecognitionResult {
  [index: number]: SpeechRecognitionAlternative;
  isFinal: boolean;
  length: number;
}
interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}
interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
  onend: (() => void) | null;
}
declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  }
}

// ─── Types ───────────────────────────────────────────────────────────────────
type JarvisStatus = "offline" | "listening" | "processing" | "responding";

interface CommandLog {
  text: string;
  timestamp: number;
  source: "local" | "history";
}

// ─── Utility Functions ───────────────────────────────────────────────────────
function speak(text: string) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.9;
  utterance.pitch = 0.8;
  utterance.volume = 1;
  window.speechSynthesis.speak(utterance);
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

// ─── Sub-Components ──────────────────────────────────────────────────────────

function HudGridBackground() {
  return (
    <div
      className="fixed inset-0 pointer-events-none overflow-hidden"
      style={{ zIndex: 0 }}
    >
      {/* Grid */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `
            linear-gradient(oklch(0.88 0.2 195 / 0.04) 1px, transparent 1px),
            linear-gradient(90deg, oklch(0.88 0.2 195 / 0.04) 1px, transparent 1px)
          `,
          backgroundSize: "60px 60px",
        }}
      />
      {/* Corner arcs */}
      <div
        className="absolute top-0 left-0 w-96 h-96 opacity-10"
        style={{
          background:
            "conic-gradient(from 180deg at 0% 0%, oklch(0.55 0.22 250) 0deg, transparent 90deg)",
        }}
      />
      <div
        className="absolute bottom-0 right-0 w-96 h-96 opacity-10"
        style={{
          background:
            "conic-gradient(from 0deg at 100% 100%, oklch(0.55 0.22 250) 0deg, transparent 90deg)",
        }}
      />
      {/* Horizontal scan beam */}
      <div
        className="absolute top-1/3 left-0 right-0 h-px opacity-20"
        style={{
          background:
            "linear-gradient(90deg, transparent, oklch(0.88 0.2 195), transparent)",
        }}
      />
      {/* Vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 40%, oklch(0 0 0 / 0.6) 100%)",
        }}
      />
    </div>
  );
}

function RotatingRing({ isListening }: { isListening: boolean }) {
  return (
    <div className="absolute inset-0 pointer-events-none">
      {/* Outer dashed ring */}
      <div
        className="absolute inset-[-16px] rounded-full border border-dashed animate-rotate-ring"
        style={{
          borderColor: isListening
            ? "oklch(0.88 0.2 195 / 0.6)"
            : "oklch(0.65 0.26 250 / 0.3)",
          borderWidth: "1px",
        }}
      />
      {/* Mid ring */}
      <div
        className="absolute inset-[-8px] rounded-full border animate-rotate-ring-reverse"
        style={{
          borderColor: isListening
            ? "oklch(0.88 0.2 195 / 0.4)"
            : "oklch(0.65 0.26 250 / 0.2)",
          borderTopColor: isListening
            ? "oklch(0.88 0.2 195 / 0.9)"
            : "oklch(0.65 0.26 250 / 0.7)",
          borderWidth: "1px",
        }}
      />
      {/* Tick marks around outer ring */}
      {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
        <div
          key={`tick-${deg}`}
          className="absolute inset-[-20px] rounded-full"
          style={{
            transform: `rotate(${deg}deg)`,
          }}
        >
          <div
            className="absolute top-0 left-1/2 w-0.5 h-1.5 -translate-x-1/2"
            style={{
              background: isListening
                ? "oklch(0.88 0.2 195 / 0.6)"
                : "oklch(0.65 0.26 250 / 0.4)",
            }}
          />
        </div>
      ))}
    </div>
  );
}

function ActivateButton({
  status,
  onActivate,
}: {
  status: JarvisStatus;
  onActivate: () => void;
}) {
  const isListening = status === "listening";
  const isProcessing = status === "processing";

  return (
    <div className="flex flex-col items-center gap-6">
      {/* Button with rings */}
      <div className="relative flex items-center justify-center">
        <RotatingRing isListening={isListening} />

        <motion.button
          onClick={onActivate}
          disabled={isProcessing}
          className={[
            "relative z-10 w-36 h-36 rounded-full font-mono text-sm font-bold",
            "transition-all duration-300 cursor-pointer select-none",
            "border-2 outline-none focus-visible:outline-none",
            isListening ? "animate-pulse-ring-listening" : "animate-pulse-ring",
          ].join(" ")}
          style={{
            background: isListening
              ? "radial-gradient(circle at 40% 35%, oklch(0.3 0.08 195), oklch(0.1 0.04 195))"
              : "radial-gradient(circle at 40% 35%, oklch(0.4 0.2 250), oklch(0.15 0.1 250))",
            borderColor: isListening
              ? "oklch(0.88 0.2 195 / 0.9)"
              : "oklch(0.65 0.26 250 / 0.8)",
            color: isListening ? "oklch(0.88 0.2 195)" : "oklch(0.85 0.15 220)",
            boxShadow: isListening
              ? "0 0 20px oklch(0.88 0.2 195 / 0.5), 0 0 50px oklch(0.88 0.2 195 / 0.2), inset 0 0 20px oklch(0.88 0.2 195 / 0.1)"
              : "0 0 20px oklch(0.55 0.22 250 / 0.5), 0 0 50px oklch(0.55 0.22 250 / 0.2), inset 0 0 20px oklch(0.55 0.22 250 / 0.1)",
          }}
          whileHover={{ scale: isProcessing ? 1 : 1.05 }}
          whileTap={{ scale: isProcessing ? 1 : 0.97 }}
        >
          <div className="flex flex-col items-center gap-1">
            <span className="text-2xl">{isListening ? "🔴" : "🎤"}</span>
            <span className="text-[10px] leading-tight text-center px-2">
              {isListening
                ? "LISTENING"
                : isProcessing
                  ? "PROCESSING"
                  : "ACTIVATE\nJARVIS"}
            </span>
          </div>
        </motion.button>
      </div>
    </div>
  );
}

function StatusDisplay({
  status,
  lastText,
}: { status: JarvisStatus; lastText: string }) {
  const statusMessages: Record<JarvisStatus, string> = {
    offline: "JARVIS OFFLINE",
    listening: "JARVIS LISTENING...",
    processing: "PROCESSING COMMAND...",
    responding: "EXECUTING...",
  };

  const statusColors: Record<JarvisStatus, string> = {
    offline: "oklch(0.6 0.1 200)",
    listening: "oklch(0.88 0.2 195)",
    processing: "oklch(0.75 0.2 220)",
    responding: "oklch(0.75 0.22 140)",
  };

  return (
    <div className="hud-panel hud-corners p-4 min-w-[280px] max-w-sm w-full">
      {/* Status line */}
      <div className="flex items-center gap-2 mb-2">
        <div
          className="w-2 h-2 rounded-full"
          style={{
            background: statusColors[status],
            boxShadow: `0 0 6px ${statusColors[status]}`,
            animation:
              status !== "offline"
                ? "pulse-glow 1.2s ease-in-out infinite"
                : "none",
          }}
        />
        <span
          className="font-mono text-xs tracking-widest uppercase"
          style={{ color: statusColors[status] }}
        >
          {statusMessages[status]}
        </span>
      </div>

      {/* Last recognized text */}
      <div
        className="font-mono text-sm min-h-[2rem] flex items-center"
        style={{ color: "oklch(0.88 0.2 195 / 0.9)" }}
      >
        {lastText ? (
          <span>
            <span style={{ color: "oklch(0.88 0.2 195 / 0.5)" }}>&gt; </span>
            {lastText}
            {status === "listening" && (
              <span className="animate-blink ml-0.5">█</span>
            )}
          </span>
        ) : (
          <span
            style={{ color: "oklch(0.6 0.1 200 / 0.5)" }}
            className="italic text-xs"
          >
            awaiting voice input...
          </span>
        )}
      </div>
    </div>
  );
}

function LiveClock() {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const timeStr = formatTime(now);
  const dateStr = formatDate(now);

  return (
    <div className="hud-panel p-4 text-center min-w-[240px]">
      <div
        className="font-mono text-3xl md:text-4xl font-bold tracking-wider glow-cyan animate-flicker"
        style={{ letterSpacing: "0.1em" }}
      >
        {timeStr}
      </div>
      <div
        className="font-mono text-xs mt-1 tracking-widest uppercase"
        style={{ color: "oklch(0.7 0.12 200 / 0.8)" }}
      >
        {dateStr}
      </div>
    </div>
  );
}

function CommandHistory({
  commands,
  isLoading,
}: {
  commands: CommandLog[];
  isLoading: boolean;
}) {
  return (
    <div className="hud-panel w-full">
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-2 border-b"
        style={{ borderColor: "oklch(0.88 0.2 195 / 0.15)" }}
      >
        <span className="font-mono text-xs tracking-widest uppercase glow-cyan">
          COMMAND LOG
        </span>
        <span
          className="font-mono text-xs"
          style={{ color: "oklch(0.7 0.12 200 / 0.6)" }}
        >
          [{commands.length} entries]
        </span>
      </div>

      <ScrollArea className="h-48">
        <div className="p-3 space-y-2">
          {isLoading ? (
            <div className="text-center py-4">
              <div
                className="font-mono text-xs animate-blink"
                style={{ color: "oklch(0.7 0.12 200 / 0.5)" }}
              >
                LOADING COMMAND HISTORY...
              </div>
            </div>
          ) : commands.length === 0 ? (
            <div
              className="text-center py-4 font-mono text-xs italic"
              style={{ color: "oklch(0.6 0.1 200 / 0.4)" }}
            >
              No commands logged yet. Activate Jarvis to begin.
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {commands
                .slice()
                .reverse()
                .map((cmd, idx) => (
                  <motion.div
                    key={`${cmd.timestamp}-${idx}`}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className="flex items-start gap-3 p-2 rounded"
                    style={{
                      background:
                        idx === 0
                          ? "oklch(0.88 0.2 195 / 0.04)"
                          : "transparent",
                      borderLeft:
                        idx === 0
                          ? "2px solid oklch(0.88 0.2 195 / 0.4)"
                          : "2px solid transparent",
                    }}
                  >
                    <span
                      className="font-mono text-xs shrink-0 mt-0.5"
                      style={{ color: "oklch(0.55 0.22 250 / 0.7)" }}
                    >
                      {new Date(cmd.timestamp).toLocaleTimeString("en-US", {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                        hour12: false,
                      })}
                    </span>
                    <span
                      className="font-mono text-xs"
                      style={{ color: "oklch(0.88 0.2 195 / 0.9)" }}
                    >
                      <span style={{ color: "oklch(0.65 0.26 250 / 0.7)" }}>
                        &gt;{" "}
                      </span>
                      {cmd.text}
                    </span>
                  </motion.div>
                ))}
            </AnimatePresence>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

function DataScroller() {
  const dataItems = [
    "NEURAL LINK ACTIVE",
    "VOICE MODULE READY",
    "CMD PARSER ONLINE",
    "SPEECH SYNTHESIS ACTIVE",
    "API CONNECTED",
    "SYSTEM STATUS: NOMINAL",
    "SENSORS ONLINE",
    "THREAT LEVEL: NONE",
    "POWER: 100%",
  ];

  return (
    <div
      className="overflow-hidden border-t border-b py-1.5"
      style={{ borderColor: "oklch(0.88 0.2 195 / 0.1)" }}
    >
      <div className="flex animate-data-scroll whitespace-nowrap">
        {[...dataItems, ...dataItems, ...dataItems].map((item, i) => (
          <span
            key={`data-${i}-${item}`}
            className="inline-flex items-center gap-4 mx-4"
          >
            <span
              className="font-mono text-xs tracking-widest"
              style={{ color: "oklch(0.65 0.2 195 / 0.5)" }}
            >
              {item}
            </span>
            <span style={{ color: "oklch(0.55 0.15 200 / 0.3)" }}>◆</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function SystemMetrics() {
  const metrics = [
    { label: "CPU", value: 23 },
    { label: "MEM", value: 67 },
    { label: "NET", value: 89 },
  ];

  return (
    <div className="hud-panel p-3 space-y-2 min-w-[140px]">
      <div
        className="font-mono text-xs tracking-widest uppercase mb-2"
        style={{ color: "oklch(0.65 0.26 250 / 0.8)" }}
      >
        SYS METRICS
      </div>
      {metrics.map((m) => (
        <div key={m.label} className="space-y-1">
          <div className="flex justify-between">
            <span
              className="font-mono text-xs"
              style={{ color: "oklch(0.7 0.12 200 / 0.7)" }}
            >
              {m.label}
            </span>
            <span className="font-mono text-xs glow-cyan">{m.value}%</span>
          </div>
          <div
            className="h-1 rounded-full overflow-hidden"
            style={{ background: "oklch(0.15 0.03 210)" }}
          >
            <motion.div
              className="h-full rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${m.value}%` }}
              transition={{ duration: 1.5, delay: 0.5, ease: "easeOut" }}
              style={{
                background:
                  "linear-gradient(90deg, oklch(0.55 0.22 250), oklch(0.88 0.2 195))",
                boxShadow: "0 0 4px oklch(0.88 0.2 195 / 0.6)",
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Main App ────────────────────────────────────────────────────────────────
export default function App() {
  const [status, setStatus] = useState<JarvisStatus>("offline");
  const [lastText, setLastText] = useState("");
  const [localCommands, setLocalCommands] = useState<CommandLog[]>([]);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const torchStreamRef = useRef<MediaStream | null>(null);

  const { data: historyData, isLoading: historyLoading } =
    useGetRecentCommands();
  const { mutate: addCommand } = useAddCommand();

  // Merge backend history with local commands
  const allCommands: CommandLog[] = [
    ...(historyData || []).map((entry: CommandEntry) => ({
      text: entry.text,
      timestamp: Number(entry.timestamp) / 1_000_000, // ns -> ms
      source: "history" as const,
    })),
    ...localCommands,
  ].sort((a, b) => a.timestamp - b.timestamp);

  const processCommand = useCallback(
    (text: string) => {
      const lower = text.toLowerCase().trim();
      setLastText(text);
      setStatus("processing");

      const ts = BigInt(Date.now()) * 1_000_000n; // ms -> ns
      addCommand({ text, timestamp: ts });

      const newEntry: CommandLog = {
        text,
        timestamp: Date.now(),
        source: "local",
      };
      setLocalCommands((prev) => [...prev.slice(-29), newEntry]);

      setTimeout(() => {
        setStatus("responding");

        if (lower.includes("youtube")) {
          window.open("https://www.youtube.com", "_blank");
          speak("Opening YouTube, sir.");
        } else if (lower.includes("instagram")) {
          window.open("https://www.instagram.com", "_blank");
          speak("Opening Instagram, sir.");
        } else if (
          lower.includes("torch on") ||
          lower.includes("flashlight on")
        ) {
          speak("Attempting to activate flashlight.");
          navigator.mediaDevices
            .getUserMedia({ video: { facingMode: "environment" } })
            .then((stream) => {
              torchStreamRef.current = stream;
              const track = stream.getVideoTracks()[0];
              const capabilities =
                track.getCapabilities() as MediaTrackCapabilities & {
                  torch?: boolean;
                };
              if (capabilities.torch) {
                track.applyConstraints({
                  advanced: [{ torch: true } as MediaTrackConstraintSet],
                });
                speak("Flashlight activated.");
              } else {
                speak("Flashlight not supported on this device.");
              }
            })
            .catch(() => {
              speak("Camera access denied. Cannot activate flashlight.");
            });
        } else if (
          lower.includes("torch off") ||
          lower.includes("flashlight off")
        ) {
          if (torchStreamRef.current) {
            for (const t of torchStreamRef.current.getTracks()) t.stop();
            torchStreamRef.current = null;
          }
          speak("Flashlight deactivated.");
        } else if (lower.includes("time")) {
          const timeStr = new Date().toLocaleTimeString();
          speak(`The time is ${timeStr}`);
        } else if (lower.includes("date")) {
          const dateStr = new Date().toLocaleDateString("en-US", {
            weekday: "long",
            year: "numeric",
            month: "long",
            day: "numeric",
          });
          speak(`Today is ${dateStr}`);
        } else if (lower.includes("hello") || lower.includes("hi jarvis")) {
          speak(
            "Hello. I am JARVIS, your virtual assistant. How may I assist you today?",
          );
        } else if (lower.includes("who are you")) {
          speak(
            "I am J.A.R.V.I.S. — Just A Rather Very Intelligent System. At your service.",
          );
        } else {
          speak("Command not recognized. Please try again.");
        }

        setTimeout(() => setStatus("offline"), 2000);
      }, 500);
    },
    [addCommand],
  );

  const activateJarvis = useCallback(() => {
    if (status === "listening") {
      recognitionRef.current?.stop();
      setStatus("offline");
      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setLastText("Speech recognition not supported in this browser.");
      speak(
        "Speech recognition is not supported in your browser. Please use Google Chrome.",
      );
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognitionRef.current = recognition;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const transcript = event.results[0][0].transcript;
      processCommand(transcript);
    };

    recognition.onerror = () => {
      setStatus("offline");
      setLastText("Could not recognize speech. Please try again.");
    };

    recognition.onend = () => {
      setStatus((prev) => (prev === "listening" ? "offline" : prev));
    };

    setStatus("listening");
    setLastText("");
    recognition.start();
    speak("JARVIS online. Awaiting your command.");
  }, [status, processCommand]);

  // Cleanup torch on unmount
  useEffect(() => {
    return () => {
      const tracks = torchStreamRef.current?.getTracks() ?? [];
      for (const t of tracks) t.stop();
    };
  }, []);

  return (
    <div
      className="jarvis-scanlines min-h-screen relative overflow-hidden"
      style={{ background: "oklch(0.05 0.005 240)" }}
    >
      <HudGridBackground />

      {/* Main content */}
      <div className="relative z-10 flex flex-col min-h-screen">
        {/* ─── Header ─────────────────────────────────────────────────── */}
        <motion.header
          className="flex items-center justify-between px-6 py-4"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          style={{ borderBottom: "1px solid oklch(0.88 0.2 195 / 0.1)" }}
        >
          {/* Left: Version badge */}
          <div className="hidden md:flex flex-col">
            <span
              className="font-mono text-xs tracking-widest"
              style={{ color: "oklch(0.6 0.12 200 / 0.6)" }}
            >
              SYSTEM v7.3.1
            </span>
            <span
              className="font-mono text-xs"
              style={{ color: "oklch(0.5 0.1 200 / 0.4)" }}
            >
              STARK INDUSTRIES
            </span>
          </div>

          {/* Center: Title */}
          <div className="flex-1 text-center">
            <h1
              className="font-mono text-3xl md:text-5xl font-bold tracking-[0.3em] glow-cyan animate-flicker"
              style={{ letterSpacing: "0.3em" }}
            >
              J.A.R.V.I.S
            </h1>
            <p
              className="font-mono text-xs tracking-widest mt-1 hidden sm:block"
              style={{ color: "oklch(0.7 0.12 200 / 0.6)" }}
            >
              JUST A RATHER VERY INTELLIGENT SYSTEM
            </p>
          </div>

          {/* Right: Clock mini + status */}
          <div className="hidden md:flex flex-col items-end">
            <span className="font-mono text-xs glow-cyan" id="mini-clock">
              <MiniClock />
            </span>
            <span
              className="font-mono text-xs mt-1"
              style={{ color: "oklch(0.6 0.12 200 / 0.5)" }}
            >
              MARK 50 ONLINE
            </span>
          </div>
        </motion.header>

        <DataScroller />

        {/* ─── Main Grid ──────────────────────────────────────────────── */}
        <main className="flex-1 flex flex-col items-center justify-start px-4 py-6 gap-6">
          {/* Top row: Clock + Metrics */}
          <motion.div
            className="flex flex-col sm:flex-row gap-4 w-full max-w-4xl justify-center"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
          >
            <LiveClock />
            <SystemMetrics />
            <div className="hud-panel p-3 flex-1 min-w-[180px] max-w-xs">
              <div
                className="font-mono text-xs tracking-widest uppercase mb-2"
                style={{ color: "oklch(0.65 0.26 250 / 0.8)" }}
              >
                QUICK COMMANDS
              </div>
              <div className="space-y-1">
                {["youtube", "instagram", "time", "torch on"].map((cmd) => (
                  <div
                    key={cmd}
                    className="font-mono text-xs flex items-center gap-2"
                    style={{ color: "oklch(0.7 0.12 200 / 0.7)" }}
                  >
                    <span style={{ color: "oklch(0.65 0.26 250 / 0.5)" }}>
                      ◆
                    </span>
                    Say "{cmd}"
                  </div>
                ))}
              </div>
            </div>
          </motion.div>

          {/* Center: Activate button + Status */}
          <motion.div
            className="flex flex-col items-center gap-6 w-full"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.4 }}
          >
            <ActivateButton status={status} onActivate={activateJarvis} />
            <StatusDisplay status={status} lastText={lastText} />
          </motion.div>

          {/* Command History */}
          <motion.div
            className="w-full max-w-2xl"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.6 }}
          >
            <CommandHistory commands={allCommands} isLoading={historyLoading} />
          </motion.div>
        </main>

        {/* ─── Footer ─────────────────────────────────────────────────── */}
        <footer
          className="px-6 py-3 text-center"
          style={{ borderTop: "1px solid oklch(0.88 0.2 195 / 0.08)" }}
        >
          <p
            className="font-mono text-xs"
            style={{ color: "oklch(0.5 0.08 200 / 0.5)" }}
          >
            © {new Date().getFullYear()}.{" "}
            <a
              href={`https://caffeine.ai?utm_source=caffeine-footer&utm_medium=referral&utm_content=${encodeURIComponent(window.location.hostname)}`}
              target="_blank"
              rel="noreferrer"
              style={{ color: "oklch(0.65 0.15 200 / 0.7)" }}
              className="hover:underline"
            >
              Built with ♥ using caffeine.ai
            </a>
          </p>
        </footer>
      </div>
    </div>
  );
}

// Mini clock helper
function MiniClock() {
  const [time, setTime] = useState(() => new Date().toLocaleTimeString());
  useEffect(() => {
    const id = setInterval(
      () => setTime(new Date().toLocaleTimeString()),
      1000,
    );
    return () => clearInterval(id);
  }, []);
  return <>{time}</>;
}
