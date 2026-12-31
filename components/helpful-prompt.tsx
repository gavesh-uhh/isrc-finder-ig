"use client";

import { useEffect, useRef, useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";

import { getClientInfo } from "@/lib/fingerprint";

const PROMPT_KEY = "isrc-finder-helpful-prompt";
const COOLDOWN_KEY = "isrc-finder-helpful-prompt-until";
const SHOW_CHANCE = 0.2;
const SHOWN_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1_000;
const ANSWERED_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1_000;
const SHOW_DELAY_MS = 1500;
const AUTO_HIDE_MS = 20_000;
const FLASH_MS = 1800;

function isOnCooldown(): boolean {
  try {
    return Number(window.localStorage.getItem(COOLDOWN_KEY)) > Date.now();
  } catch {
    return false;
  }
}

function setCooldown(durationMs: number): void {
  try {
    window.localStorage.setItem(COOLDOWN_KEY, String(Date.now() + durationMs));
  } catch {
    // Local storage is optional.
  }
}

type Status = "hidden" | "ask" | "sending" | "thanks" | "error";

export default function HelpfulPrompt({ active }: { active: boolean }) {
  const [status, setStatus] = useState<Status>("hidden");
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!active) return;
    try {
      if (window.sessionStorage.getItem(PROMPT_KEY)) return;
    } catch {
      // Session storage is optional.
    }
    if (isOnCooldown()) return;
    const timer = window.setTimeout(() => {
      try {
        if (window.sessionStorage.getItem(PROMPT_KEY)) return;
      } catch {
        // Session storage is optional.
      }
      if (isOnCooldown()) return;
      try {
        window.sessionStorage.setItem(PROMPT_KEY, "1");
      } catch {
        // Session storage is optional.
      }
      if (Math.random() >= SHOW_CHANCE) return;
      setCooldown(SHOWN_COOLDOWN_MS);
      setStatus("ask");
    }, SHOW_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [active]);

  useEffect(() => {
    if (status !== "ask") return;
    const timer = window.setTimeout(() => setStatus("hidden"), AUTO_HIDE_MS);
    return () => window.clearTimeout(timer);
  }, [status]);

  useEffect(
    () => () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    },
    [],
  );

  async function submit(helpful: boolean) {
    setCooldown(ANSWERED_COOLDOWN_MS);
    setStatus("sending");
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: `Quick feedback: ${helpful ? "Helpful" : "Not really"}`,
          client: getClientInfo(),
        }),
      });
      setStatus(response.ok ? "thanks" : "error");
    } catch {
      setStatus("error");
    }
    flashTimerRef.current = window.setTimeout(() => setStatus("hidden"), FLASH_MS);
  }

  if (status === "hidden") return null;

  const asking = status === "ask" || status === "sending";
  return (
    <div className="helpful-prompt" role="status" aria-live="polite">
      <p>
        {status === "thanks"
          ? "Thanks — noted."
          : status === "error"
            ? "Couldn’t send. No worries."
            : "Found this tool helpful?"}
      </p>
      {asking ? (
        <div className="helpful-prompt-actions">
          <button className="helpful-yes" type="button" disabled={status === "sending"} onClick={() => submit(true)}>
            <ThumbsUp aria-hidden="true" />
            Helpful
          </button>
          <button className="helpful-no" type="button" disabled={status === "sending"} onClick={() => submit(false)}>
            <ThumbsDown aria-hidden="true" />
            Not really
          </button>
        </div>
      ) : null}
    </div>
  );
}
