"use client";

import { useEffect, useRef } from "react";
import { BookOpen } from "lucide-react";

import { openGuide } from "@/components/guide-dialog";
import { closeModalDialog, showModalDialog } from "@/lib/dialog";

const STORAGE_KEY = "isrc-finder-onboarding-dismissed";

export default function Onboarding() {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    try {
      if (localStorage.getItem(STORAGE_KEY) === "true") return;
    } catch {
      // Storage may be unavailable; the overlay can still be dismissed.
    }
    showModalDialog(dialog);
    return () => closeModalDialog(dialog);
  }, []);

  function dismiss(focusSearch = true) {
    try {
      localStorage.setItem(STORAGE_KEY, "true");
    } catch {
      // Keep dismissal working even when storage is blocked.
    }
    closeModalDialog(dialogRef.current);
    if (focusSearch) {
      document.getElementById("mainQuery")?.focus();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="onboarding"
      aria-labelledby="onboarding-title"
      aria-describedby="onboarding-description"
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
    >
      <h2 id="onboarding-title">Hello There! 👋</h2>
      <p id="onboarding-description">
        ISRC Finder is built to be as minimal as possible. Find the recording you
        need and copy its unique ISRC code in a few taps.
      </p>
      <ul className="onboarding-features">
        <li>Search a song or artist. Use More to search by artist or browse genres.</li>
        <li>Tap Copy ISRC on a matching result to copy its recording code.</li>
        <li>Star favorites to save them in this browser, or tap Listen on Spotify to open the music.</li>
      </ul>
      <button
        className="onboarding-guide"
        type="button"
        onClick={() => {
          dismiss(false);
          openGuide();
        }}
      >
        <BookOpen className="pill-icon" aria-hidden="true" />
        How to use on Instagram
      </button>
      <button type="button" onClick={() => dismiss()}>Get started</button>
    </dialog>
  );
}
