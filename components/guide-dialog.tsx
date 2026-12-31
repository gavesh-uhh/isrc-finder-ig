"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  BookOpen,
  ClipboardPaste,
  Disc3,
  LayoutGrid,
  Lock,
  MoreVertical,
  Music,
  Play,
  PlusSquare,
  Search,
  Share,
  Smartphone,
  X,
} from "lucide-react";

import {
  CloseIcon,
  CopyIcon,
  InstallIcon,
  SearchIcon,
  StarIcon,
} from "@/components/icons";
import { closeModalDialog, showModalDialog } from "@/lib/dialog";
import { useInstallPrompt } from "@/lib/use-install-prompt";

const TOTAL_STEPS = 4;
const DEMO_TRACK = "Song Name";
const DEMO_ARTIST = "Artist Name";
const DEMO_QUERY = `${DEMO_TRACK} ${DEMO_ARTIST}`;
const DEMO_ISRC_PRIMARY = "XX0002600001";
const DEMO_ISRC_ALT = "XX0002600002";
const DEMO_PASTE_VALUE = `isrc:${DEMO_ISRC_PRIMARY}`;

const STEP_LABELS = ["Copy", "Paste", "Backup", "Install"] as const;

type Platform = "ios" | "android";

const listeners = new Set<() => void>();

export function openGuide(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function GuideButton() {
  return (
    <button
      className="pill-link guide-trigger"
      type="button"
      onClick={openGuide}
    >
      <BookOpen className="pill-icon" aria-hidden="true" />
      <span>Guide</span>
    </button>
  );
}

function detectPlatform(): Platform {
  if (typeof navigator === "undefined") return "ios";
  return /Android/i.test(navigator.userAgent) ? "android" : "ios";
}

function GenericCover({ className }: { className?: string }) {
  return (
    <div
      className={`guide-cover guide-cover--generic${className ? ` ${className}` : ""}`}
      aria-hidden="true"
    >
      <Disc3 size={22} strokeWidth={1.6} />
    </div>
  );
}

function IgGenericCover() {
  return (
    <div className="guide-cover guide-cover--ig" aria-hidden="true">
      <Music size={20} strokeWidth={1.8} />
    </div>
  );
}

function SpotifyLogo() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 0a12 12 0 1 0 0 24 12 12 0 0 0 0-24Zm5.5 17.3a.75.75 0 0 1-1.03.25c-2.82-1.72-6.37-2.11-10.55-1.15a.75.75 0 0 1-.34-1.46c4.58-1.05 8.5-.6 11.67 1.33a.75.75 0 0 1 .25 1.03Zm1.47-3.27a.94.94 0 0 1-1.29.31c-3.23-1.98-8.15-2.55-11.96-1.39a.94.94 0 0 1-.55-1.8c4.35-1.32 9.78-.68 13.49 1.59a.94.94 0 0 1 .31 1.29Zm.13-3.4C15.23 8.33 8.84 8.12 5.14 9.24a1.13 1.13 0 0 1-.65-2.16c4.25-1.29 11.31-1.04 15.76 1.6a1.13 1.13 0 0 1-1.15 1.95Z" />
    </svg>
  );
}

function IgTrackRow() {
  return (
    <div className="guide-ig-result" role="status">
      <IgGenericCover />
      <div className="guide-ig-result-text">
        <div className="guide-ig-result-title">
          <span className="guide-eq" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>{DEMO_TRACK}</span>
        </div>
        <div className="guide-ig-result-sub">{DEMO_ARTIST} · 3:24</div>
      </div>
      <Bookmark size={19} strokeWidth={1.75} className="guide-ig-bookmark" aria-hidden="true" />
    </div>
  );
}

export default function GuideDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const [demoCopied, setDemoCopied] = useState(false);
  const [demoSaved, setDemoSaved] = useState(false);
  const [demoPasted, setDemoPasted] = useState(false);
  const [selectedCode, setSelectedCode] = useState<"alt" | "primary">("alt");
  const [platform, setPlatform] = useState<Platform>("ios");
  const { canInstall, promptInstall } = useInstallPrompt();

  useEffect(() => {
    const handleOpen = () => {
      setStep(0);
      setDemoCopied(false);
      setDemoSaved(false);
      setDemoPasted(false);
      setSelectedCode("alt");
      setPlatform(detectPlatform());
      showModalDialog(dialogRef.current);
    };

    listeners.add(handleOpen);
    return () => {
      listeners.delete(handleOpen);
    };
  }, []);

  const close = (focusSearch = false) => {
    closeModalDialog(dialogRef.current);
    if (focusSearch) {
      document.getElementById("mainQuery")?.focus();
    }
  };

  const handleDemoCopy = () => {
    setDemoCopied(true);
    try {
      if (navigator.clipboard && window.isSecureContext) {
        void navigator.clipboard.writeText(DEMO_PASTE_VALUE).catch(() => undefined);
      }
    } catch {
      // Interactive demo still completes even if clipboard access is blocked.
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog"
      aria-labelledby="guide-title"
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          close();
        }
      }}
    >
      <div className="guide-header">
        <div className="guide-header-top">
          <span className="guide-step-count">
            Step {step + 1} of {TOTAL_STEPS}
          </span>
          <button
            className="guide-close"
            type="button"
            aria-label="Close guide"
            onClick={() => close()}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="guide-progress" role="tablist" aria-label="Guide steps">
          {STEP_LABELS.map((label, index) => {
            const active = index === step;
            const completed = index < step;
            return (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={active}
                aria-current={active ? "step" : undefined}
                aria-label={`Step ${index + 1}: ${label}`}
                className={`guide-progress-segment${active ? " active" : ""}${completed ? " completed" : ""}`}
                onClick={() => setStep(index)}
              />
            );
          })}
        </div>
      </div>

      <div className="guide-body" key={step}>
        {step === 0 ? (
          <>
            <h2 id="guide-title">Search &amp; copy the ISRC</h2>
            <p className="guide-copy">
              When Instagram hides a song by name, searching its ISRC code usually brings it right
              up. Search for your song here and tap <strong>Copy ISRC</strong>.
            </p>
            <div className="guide-stage guide-stage--app">
              <div className="guide-app-form" aria-hidden="true">
                <div className="field main-field">
                  <div className="guide-app-input">
                    <span>{DEMO_QUERY}</span>
                  </div>
                  <div className="field-trailing">
                    <span className="clear-btn">
                      <CloseIcon />
                    </span>
                  </div>
                </div>
                <span className="view-all-btn">
                  <LayoutGrid size={16} aria-hidden="true" />
                </span>
                <span className="icon-btn guide-app-submit">
                  <SearchIcon />
                </span>
              </div>

              <article className="card">
                <div className="card-top">
                  <div className="card-left">
                    <div className="card-art-btn guide-art-static" aria-hidden="true">
                      <GenericCover className="card-art" />
                      <span className="card-play-badge">
                        <Play size={12} fill="currentColor" stroke="none" />
                      </span>
                    </div>
                    <div className="card-info">
                      <div className="card-title">{DEMO_TRACK}</div>
                      <div className="card-sub">{DEMO_ARTIST}</div>
                      <div className="card-meta">2026</div>
                    </div>
                  </div>
                  <button
                    className="save-toggle card-save"
                    type="button"
                    aria-label={demoSaved ? `Remove ${DEMO_TRACK} from saved` : `Save ${DEMO_TRACK}`}
                    aria-pressed={demoSaved}
                    onClick={() => setDemoSaved((current) => !current)}
                  >
                    <StarIcon saved={demoSaved} />
                  </button>
                </div>
                <div className="isrc-row">
                  <button
                    className={`isrc-chip${demoCopied ? " copied" : ""}`}
                    type="button"
                    onClick={handleDemoCopy}
                  >
                    <CopyIcon copied={demoCopied} />
                    <span>{demoCopied ? DEMO_ISRC_PRIMARY : "Copy ISRC"}</span>
                  </button>
                  <span className="isrc-chip spotify-link" aria-hidden="true">
                    <SpotifyLogo />
                    Listen on Spotify
                  </span>
                </div>
              </article>

              <div className="guide-app-feedback">
                {demoCopied ? (
                  <span className="guide-app-toast" role="status">
                    Copied {DEMO_ISRC_PRIMARY}
                  </span>
                ) : (
                  <span className="guide-demo-hint">Tap Copy ISRC to try</span>
                )}
              </div>
            </div>
          </>
        ) : null}

        {step === 1 ? (
          <>
            <h2 id="guide-title">Paste into Instagram Music</h2>
            <p className="guide-copy">
              Open Instagram Stories or Reels, tap <strong>Music</strong>, and paste the copied{" "}
              <code>isrc:</code> code straight into the search bar.
            </p>
            <div className="guide-stage guide-stage--ig">
              <div className="guide-ig-backdrop-top" aria-hidden="true">
                <X size={22} strokeWidth={1.5} />
              </div>
              <div className="guide-ig-sheet">
                <div className="guide-ig-handle" aria-hidden="true" />
                <div className="guide-ig-bar-row">
                  <div className={`guide-ig-bar${demoPasted ? " filled" : ""}`}>
                    <Search size={15} strokeWidth={2} className="guide-ig-search-icon" aria-hidden="true" />
                    <span className="guide-ig-bar-text">
                      {demoPasted ? DEMO_PASTE_VALUE : "Search music"}
                    </span>
                    {demoPasted ? (
                      <button
                        className="guide-ig-clear"
                        type="button"
                        aria-label="Clear demo search"
                        onClick={() => setDemoPasted(false)}
                      >
                        <X size={11} strokeWidth={2.8} aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                  <span className="guide-ig-cancel" aria-hidden="true">
                    Cancel
                  </span>
                </div>

                {demoPasted ? (
                  <IgTrackRow />
                ) : (
                  <div className="guide-ig-empty">
                    <button
                      className="guide-paste-btn"
                      type="button"
                      onClick={() => setDemoPasted(true)}
                    >
                      <ClipboardPaste size={14} aria-hidden="true" />
                      <span>Paste {DEMO_PASTE_VALUE}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <h2 id="guide-title">Multiple ISRCs? Try another</h2>
            <p className="guide-copy">
              Some songs have more than one ISRC across releases—if the first doesn&apos;t appear on
              Instagram, try the next. ISRC Finder is free with no ads, and you can star songs to
              save them here.
            </p>
            <div className="guide-stage guide-stage--app">
              <article className="card">
                <div className="card-top">
                  <div className="card-left">
                    <div className="card-art-btn guide-art-static" aria-hidden="true">
                      <GenericCover className="card-art" />
                      <span className="card-play-badge">
                        <Play size={12} fill="currentColor" stroke="none" />
                      </span>
                    </div>
                    <div className="card-info">
                      <div className="card-title">{DEMO_TRACK}</div>
                      <div className="card-sub">{DEMO_ARTIST}</div>
                      <div className="card-meta">2026 · 2 releases</div>
                    </div>
                  </div>
                  <button
                    className="save-toggle card-save"
                    type="button"
                    aria-label={demoSaved ? `Remove ${DEMO_TRACK} from saved` : `Save ${DEMO_TRACK}`}
                    aria-pressed={demoSaved}
                    onClick={() => setDemoSaved((current) => !current)}
                  >
                    <StarIcon saved={demoSaved} />
                  </button>
                </div>
                <div className="isrc-row" role="group" aria-label="Try different ISRC codes">
                  <button
                    className={`isrc-chip guide-mono-chip${selectedCode === "alt" ? " guide-chip-active" : ""}`}
                    type="button"
                    aria-pressed={selectedCode === "alt"}
                    onClick={() => setSelectedCode("alt")}
                  >
                    <CopyIcon />
                    <span>{DEMO_ISRC_ALT}</span>
                  </button>
                  <button
                    className={`isrc-chip guide-mono-chip${selectedCode === "primary" ? " copied" : ""}`}
                    type="button"
                    aria-pressed={selectedCode === "primary"}
                    onClick={() => setSelectedCode("primary")}
                  >
                    <CopyIcon copied={selectedCode === "primary"} />
                    <span>{DEMO_ISRC_PRIMARY}</span>
                  </button>
                </div>
              </article>

              <div className="guide-ig-mini">
                <div className="guide-ig-bar filled">
                  <Search size={13} strokeWidth={2} className="guide-ig-search-icon" aria-hidden="true" />
                  <span className="guide-ig-bar-text">
                    isrc:{selectedCode === "primary" ? DEMO_ISRC_PRIMARY : DEMO_ISRC_ALT}
                  </span>
                </div>
                {selectedCode === "primary" ? (
                  <IgTrackRow />
                ) : (
                  <div className="guide-ig-no-results" role="status">
                    <strong>No results found</strong>
                    <span>Tap {DEMO_ISRC_PRIMARY} above to try the next code.</span>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <h2 id="guide-title">Install as an app</h2>
            <p className="guide-copy">
              Add <strong>isrc.gavesh.lol</strong> to your home screen for one-tap access whenever
              you post.
            </p>
            <div className="guide-stage">
              <div className="guide-os-tabs" role="tablist" aria-label="Choose your device">
                <button
                  type="button"
                  role="tab"
                  aria-selected={platform === "ios"}
                  className={`guide-os-tab${platform === "ios" ? " active" : ""}`}
                  onClick={() => setPlatform("ios")}
                >
                  iPhone (iOS)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={platform === "android"}
                  className={`guide-os-tab${platform === "android" ? " active" : ""}`}
                  onClick={() => setPlatform("android")}
                >
                  Android (Chrome)
                </button>
              </div>

              {platform === "ios" ? (
                <>
                  <div className="guide-pwa-preview" aria-hidden="true">
                    <div className="guide-ios-sheet-row">
                      <span>Add to Home Screen</span>
                      <PlusSquare size={17} strokeWidth={1.75} />
                    </div>
                    <div className="guide-ios-bar">
                      <div className="guide-ios-url">
                        <Lock size={11} strokeWidth={2} />
                        <span>isrc.gavesh.lol</span>
                      </div>
                      <span className="guide-ios-share-highlight">
                        <Share size={15} strokeWidth={2} />
                      </span>
                    </div>
                  </div>
                  <ol className="guide-install-steps">
                    <li>
                      <span className="guide-install-num">1</span>
                      <span>
                        Open <strong>isrc.gavesh.lol</strong> in Safari.
                      </span>
                    </li>
                    <li>
                      <span className="guide-install-num">2</span>
                      <span>
                        Tap the <strong>Share</strong>{" "}
                        <Share className="guide-inline-icon" size={13} aria-hidden="true" /> button.
                      </span>
                    </li>
                    <li>
                      <span className="guide-install-num">3</span>
                      <span>
                        Tap <strong>Add to Home Screen</strong>.
                      </span>
                    </li>
                  </ol>
                </>
              ) : (
                <>
                  <div className="guide-pwa-preview" aria-hidden="true">
                    <div className="guide-android-bar">
                      <div className="guide-android-url">
                        <Lock size={11} strokeWidth={2} />
                        <span>isrc.gavesh.lol</span>
                      </div>
                      <span className="guide-android-dots-highlight">
                        <MoreVertical size={16} strokeWidth={2} />
                      </span>
                    </div>
                    <div className="guide-android-menu">
                      <div className="guide-android-menu-item muted">New tab</div>
                      <div className="guide-android-menu-item highlighted">
                        <Smartphone size={14} strokeWidth={1.9} />
                        <span>Add to Home screen</span>
                      </div>
                    </div>
                  </div>
                  <ol className="guide-install-steps">
                    <li>
                      <span className="guide-install-num">1</span>
                      <span>
                        Open <strong>isrc.gavesh.lol</strong> in Chrome.
                      </span>
                    </li>
                    <li>
                      <span className="guide-install-num">2</span>
                      <span>
                        Tap the <strong>three dots</strong>{" "}
                        <MoreVertical className="guide-inline-icon" size={13} aria-hidden="true" />{" "}
                        menu.
                      </span>
                    </li>
                    <li>
                      <span className="guide-install-num">3</span>
                      <span>
                        Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.
                      </span>
                    </li>
                  </ol>
                  <p className="guide-install-note">
                    Opened from Reddit or Instagram? Tap <strong>Open in Chrome</strong> first.
                    Older Android devices can still use <strong>Add to Home screen</strong> or
                    browse directly.
                  </p>
                </>
              )}

              {canInstall ? (
                <button
                  className="guide-install-now"
                  type="button"
                  onClick={() => void promptInstall()}
                >
                  <InstallIcon />
                  <span>Install app now</span>
                </button>
              ) : null}
            </div>
          </>
        ) : null}
      </div>

      <div className="guide-footer">
        <button
          className="guide-nav-back"
          type="button"
          disabled={step === 0}
          onClick={() => setStep((current) => Math.max(0, current - 1))}
        >
          Back
        </button>
        {step < TOTAL_STEPS - 1 ? (
          <button
            className="guide-nav-next"
            type="button"
            onClick={() => setStep((current) => Math.min(TOTAL_STEPS - 1, current + 1))}
          >
            Next
          </button>
        ) : (
          <button
            className="guide-nav-next"
            type="button"
            onClick={() => close(true)}
          >
            Start searching
          </button>
        )}
      </div>
    </dialog>
  );
}
