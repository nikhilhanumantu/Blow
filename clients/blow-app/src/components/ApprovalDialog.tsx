import { useEffect, useState } from "react";
import { ShieldAlert, Check, X } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { ConfirmPromptPayload } from "../types";
import { isTauriRuntime } from "../store/useBlowStore";

export function ApprovalDialog() {
  const [req, setReq] = useState<ConfirmPromptPayload | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    const unlistenPromise = listen<ConfirmPromptPayload>("blow://confirm-request", (e) => {
      setReq(e.payload);
      setSecondsLeft(Math.max(1, Math.round(e.payload.countdown_s)));
    });
    return () => {
      void unlistenPromise.then((u) => u());
    };
  }, []);

  useEffect(() => {
    if (!req || secondsLeft <= 0) return;
    const t = window.setTimeout(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [req, secondsLeft]);

  const reply = async (approved: boolean) => {
    if (!req) return;
    if (isTauriRuntime()) {
      await invoke("answer_confirm", { confirmId: req.confirm_id, approved });
    }
    setReq(null);
  };

  return (
    <div className="hud-shell">
      <div className="pill-card flex flex-col justify-between p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
              Approve Action {req ? `(${secondsLeft}s)` : ""}
            </div>
            <div
              className="mt-0.5 line-clamp-2 text-xs leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              {req?.summary ?? "Waiting for confirmation details…"}
            </div>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => void reply(false)}
            className="flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition hover:bg-rose-500/10"
            style={{
              borderColor: "rgba(244,63,94,0.35)",
              color: "#e11d48",
            }}
          >
            <X className="h-3.5 w-3.5" />
            Deny
          </button>
          <button
            type="button"
            onClick={() => void reply(true)}
            className="blow-gradient-btn flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold"
          >
            <Check className="h-3.5 w-3.5" />
            Allow
          </button>
        </div>
      </div>
    </div>
  );
}
