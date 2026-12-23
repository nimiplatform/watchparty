import type { NimiAppSessionSnapshot } from "@nimiplatform/app-shell";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { App } from "../App";
import {
  buildFilmCompanionMessages,
  COMPANION_SLOT_ID,
  getNimiAccountEpoch,
  resetNimiLifecycleStateForTests,
} from "../nimi/filmCompanion";
import { WATCHPARTY_STORAGE_KEY } from "../store/screeningStore";
import { parseSubtitles } from "../utils/subtitles";

function makeSnapshot(
  overrides: Partial<NimiAppSessionSnapshot> = {},
): NimiAppSessionSnapshot {
  const ac = new AbortController();
  return {
    identity: {
      status: "signed-in",
      user: { displayName: "Alice", accountId: "acc-alice" },
      viewKey: "view-alice",
      signal: ac.signal,
    },
    runtime: { status: "disconnected" },
    busy: "none",
    issue: null,
    pendingRevocation: false,
    revoked: false,
    view: { viewKey: "view-alice", scope: null },
    webView: { viewKey: "view-alice", scope: null },
    ...overrides,
  };
}

const mockRequireNimiRuntime = vi.fn();
const mockGetNimiShell = vi.fn();
const mockWaitForNimiShell = vi.fn();

vi.mock("@nimiplatform/app-shell", () => ({
  NIMI_CONNECTION_REQUIRED_REASON_CODE: "NIMI_CONNECTION_REQUIRED",
  isNimiConnectionRequiredResult: (value: unknown) =>
    Boolean(
      value &&
        typeof value === "object" &&
        (value as { ok?: boolean; reasonCode?: string }).ok === false &&
        (value as { reasonCode?: string }).reasonCode ===
          "NIMI_CONNECTION_REQUIRED",
    ),
  requireNimiRuntime: (...args: unknown[]) => mockRequireNimiRuntime(...args),
  getNimiShell: (...args: unknown[]) => mockGetNimiShell(...args),
  waitForNimiShell: (...args: unknown[]) => mockWaitForNimiShell(...args),
}));

function renderApp() {
  return render(
    <MantineProvider forceColorScheme="dark">
      <App />
    </MantineProvider>,
  );
}

describe("WatchParty Nimi Film Companion & ownership guarantees", () => {
  beforeEach(() => {
    resetNimiLifecycleStateForTests();
    mockRequireNimiRuntime.mockReset();
    mockGetNimiShell.mockReset();
    mockWaitForNimiShell.mockReset();
    mockGetNimiShell.mockReturnValue(null);
    mockWaitForNimiShell.mockRejectedValue(new Error("no shell in unit test"));
  });

  it("mounts <nimi-shell> statically once as an empty sibling of #root in index.html", () => {
    const html = fs.readFileSync(
      path.resolve(process.cwd(), "index.html"),
      "utf8",
    );
    const shellMatches = html.match(
      /<nimi-shell\s+app-id="io\.github\.nimiplatform\.watchparty"><\/nimi-shell>/g,
    );
    expect(shellMatches).toHaveLength(1);
    expect(html).toContain('<div id="root"></div>');
    expect(html).not.toMatch(/<nimi-shell[^>]*>[\s\S]*<div id="root"/);
  });

  it("starts passively offline without calling requireNimiRuntime or mounting <nimi-model-pill> until opened", () => {
    const { container } = renderApp();

    // Ready to play offline immediately with zero login wall.
    expect(screen.getByTestId("demo-cinema-canvas")).toBeTruthy();
    expect(screen.getByTestId("active-video-title").textContent).toContain(
      "Nocturne at Station 9",
    );
    expect(mockRequireNimiRuntime).not.toHaveBeenCalled();

    // Model pill is NOT mounted when AI Film Companion is closed.
    expect(container.querySelector("nimi-model-pill")).toBeNull();

    // Opening AI Film Companion mounts the model pill inside the panel only.
    fireEvent.click(screen.getByTestId("nimi-watchparty-ai-btn"));
    expect(screen.getByTestId("nimi-watchparty-ai-panel")).toBeTruthy();
    const pill = container.querySelector('nimi-model-pill[slot-id="companion"]');
    expect(pill).not.toBeNull();

    // Closing unmounts the pill cleanly.
    fireEvent.click(screen.getByTestId("nimi-watchparty-ai-close"));
    expect(container.querySelector("nimi-model-pill")).toBeNull();
  });

  it("handles connection-required quietly without mutating natural action copy or showing error toasts", async () => {
    mockRequireNimiRuntime.mockResolvedValue({
      ok: false,
      reason: "disconnected",
      reasonCode: "NIMI_CONNECTION_REQUIRED",
      prompted: true,
      slotId: COMPANION_SLOT_ID,
    });

    renderApp();
    fireEvent.click(screen.getByTestId("nimi-watchparty-ai-btn"));

    const runBtn = screen.getByTestId("nimi-watchparty-run-btn");
    expect(runBtn.textContent).toBe("Explain Scene (Spoiler-Free)");

    fireEvent.click(runBtn);

    await waitFor(() => {
      expect(mockRequireNimiRuntime).toHaveBeenCalledWith({
        feature: "Spoiler-Free Scene & Subtitle Explainer",
        action: "ai",
        slotId: "companion",
      });
    });

    // Natural copy remains intact and no redundant error alert appears.
    expect(runBtn.textContent).toBe("Explain Scene (Spoiler-Free)");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("streams subtitle translation and saves bilingual note into room notes and localStorage", async () => {
    const cancelSpy = vi.fn().mockResolvedValue(undefined);
    const scopeController = new AbortController();

    mockRequireNimiRuntime.mockResolvedValue({
      ok: true,
      scope: {
        signal: scopeController.signal,
        viewKey: "test-view",
        features: {},
        client: {
          ai: {
            text: {
              streamTurn: vi.fn().mockResolvedValue({
                cancel: cancelSpy,
                async *[Symbol.asyncIterator]() {
                  yield {
                    type: "delta",
                    text: "[00:07] MARA: You're burning the midnight reel again.\n",
                  };
                  yield {
                    type: "delta",
                    text: "译文：玛拉：你又在熬夜洗印胶片了。\n注释：化用自 burn the midnight oil。",
                  };
                  yield { type: "completed", finishReason: "stop" };
                },
              }),
            },
          },
        },
      },
    });

    renderApp();
    fireEvent.click(screen.getByTestId("nimi-watchparty-ai-btn"));
    fireEvent.click(screen.getByTestId("ai-mode-translate"));

    const runBtn = screen.getByTestId("nimi-watchparty-run-btn");
    expect(runBtn.textContent).toBe("Translate Subtitles");
    fireEvent.click(runBtn);

    await waitFor(() => {
      expect(screen.getByTestId("nimi-watchparty-output").textContent).toContain(
        "你又在熬夜洗印胶片了",
      );
    });

    const applyBtn = screen.getByTestId("nimi-watchparty-apply-btn");
    expect(applyBtn.textContent).toBe("Save Bilingual Note");
    fireEvent.click(applyBtn);

    await waitFor(() => {
      expect(screen.getByTestId("ai-saved-toast")).toBeTruthy();
    });

    // Saved note appears in room Notes list and persists to localStorage.
    const savedCards = screen.getAllByTestId("reaction-note-card");
    expect(
      savedCards.some((card) =>
        card.textContent?.includes("你又在熬夜洗印胶片了"),
      ),
    ).toBe(true);

    const storedRaw = window.localStorage.getItem(WATCHPARTY_STORAGE_KEY);
    expect(storedRaw).toContain("你又在熬夜洗印胶片了");
    expect(cancelSpy).not.toHaveBeenCalled();
  });

  it("aborts in-flight AI stream on transient nimi:scope-change({ scope: null }) while preserving local playlists, subtitles, and notes", async () => {
    const fakeShell = document.createElement("div");
    mockGetNimiShell.mockReturnValue(fakeShell);

    const cancelSpy = vi.fn().mockResolvedValue(undefined);
    const scopeController = new AbortController();
    let releaseChunk!: () => void;

    mockRequireNimiRuntime.mockResolvedValue({
      ok: true,
      scope: {
        signal: scopeController.signal,
        viewKey: "test-view",
        features: {},
        client: {
          ai: {
            text: {
              streamTurn: vi.fn().mockResolvedValue({
                cancel: cancelSpy,
                async *[Symbol.asyncIterator]() {
                  yield { type: "delta", text: "Partial noir analysis..." };
                  await new Promise<void>((resolve) => {
                    releaseChunk = resolve;
                  });
                  yield { type: "delta", text: "Should never arrive" };
                },
              }),
            },
          },
        },
      },
    });

    renderApp();

    // Record a local timestamped note before triggering AI.
    fireEvent.click(screen.getByTestId("tab-notes"));
    fireEvent.change(screen.getByTestId("note-input"), {
      target: { value: "Keep this local film club note safe!" },
    });
    fireEvent.click(screen.getByTestId("add-note-btn"));
    expect(
      screen
        .getAllByTestId("reaction-note-card")
        .some((c) =>
          c.textContent?.includes("Keep this local film club note safe!"),
        ),
    ).toBe(true);

    // Start streaming in AI Film Companion.
    fireEvent.click(screen.getByTestId("nimi-watchparty-ai-btn"));
    fireEvent.click(screen.getByTestId("nimi-watchparty-run-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("nimi-watchparty-output").textContent).toContain(
        "Partial noir analysis...",
      );
    });

    // Simulate transient network disconnect: nimi:scope-change({ scope: null })
    fakeShell.dispatchEvent(
      new CustomEvent("nimi:scope-change", {
        detail: { scope: null, viewKey: "test-view" },
      }),
    );
    releaseChunk();

    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalled();
    });

    // Local notes, subtitles, and playlist MUST remain 100% preserved!
    expect(
      screen
        .getAllByTestId("reaction-note-card")
        .some((c) =>
          c.textContent?.includes("Keep this local film club note safe!"),
        ),
    ).toBe(true);

    fireEvent.click(screen.getByTestId("tab-subtitles"));
    expect(screen.getByTestId("subtitle-cue-1")).toBeTruthy();

    fireEvent.click(screen.getByTestId("tab-queue"));
    expect(screen.getByTestId("playlist-list").textContent).toContain(
      "Nocturne at Station 9",
    );
    expect(screen.getByTestId("playlist-list").textContent).toContain(
      "Paper Cranes of Kyoto",
    );
  });

  it("strictly excludes future cues from spoiler-free scene explanation prompts", () => {
    const cues = parseSubtitles(`1
00:00:05,000 --> 00:00:10,000
Early clue at Station 9.

2
00:00:50,000 --> 00:00:55,000
ENDING SPOILER: Mara wrote the letter herself.
`);
    const messages = buildFilmCompanionMessages({
      mode: "explain",
      roomName: "Midnight Film Club",
      videoTitle: "Nocturne at Station 9",
      currentTime: 10,
      cues,
      selectedCueIds: [cues[1].id],
      notes: [],
      targetLanguage: "Chinese (Simplified)",
    });

    const combined = messages.map((m) => m.text).join("\n");
    expect(combined).toContain("Early clue at Station 9.");
    expect(combined).not.toContain("ENDING SPOILER");
  });

  it("displays an actionable error alert when the AI stream emits a failed event", async () => {
    const scopeController = new AbortController();
    mockRequireNimiRuntime.mockResolvedValue({
      ok: true,
      scope: {
        signal: scopeController.signal,
        viewKey: "test-view",
        features: {},
        client: {
          ai: {
            text: {
              streamTurn: vi.fn().mockResolvedValue({
                cancel: vi.fn().mockResolvedValue(undefined),
                async *[Symbol.asyncIterator]() {
                  yield {
                    type: "failed",
                    reasonCode: "MODEL_UNAVAILABLE",
                    actionHint: "Selected model is currently busy. Try again.",
                  };
                },
              }),
            },
          },
        },
      },
    });

    renderApp();
    fireEvent.click(screen.getByTestId("nimi-watchparty-ai-btn"));
    fireEvent.click(screen.getByTestId("nimi-watchparty-run-btn"));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "Selected model is currently busy. Try again.",
      );
    });
  });

  it("cancels an active AI stream cleanly when the user clicks Stop", async () => {
    const cancelSpy = vi.fn().mockResolvedValue(undefined);
    const scopeController = new AbortController();
    let release!: () => void;

    mockRequireNimiRuntime.mockResolvedValue({
      ok: true,
      scope: {
        signal: scopeController.signal,
        viewKey: "test-view",
        features: {},
        client: {
          ai: {
            text: {
              streamTurn: vi.fn().mockResolvedValue({
                cancel: cancelSpy,
                async *[Symbol.asyncIterator]() {
                  yield { type: "delta", text: "Starting film club recap..." };
                  await new Promise<void>((resolve) => {
                    release = resolve;
                  });
                  yield { type: "delta", text: "Ignored tail" };
                },
              }),
            },
          },
        },
      },
    });

    renderApp();
    fireEvent.click(screen.getByTestId("nimi-watchparty-ai-btn"));
    fireEvent.click(screen.getByTestId("ai-mode-recap"));
    fireEvent.click(screen.getByTestId("nimi-watchparty-run-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("nimi-watchparty-stop-btn")).toBeTruthy();
    });

    fireEvent.click(screen.getByTestId("nimi-watchparty-stop-btn"));
    release();

    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalled();
    });
  });

  it("enforces App Shell 0.28.0 contract: view === null is not revocation, while snapshot.revoked and viewKey switch advance accountEpoch and clear AI output without deleting rooms", async () => {
    const fakeShell = document.createElement("div");
    mockGetNimiShell.mockReturnValue(fakeShell);

    const scopeController = new AbortController();
    mockRequireNimiRuntime.mockResolvedValue({
      ok: true,
      scope: {
        signal: scopeController.signal,
        viewKey: "view-alice",
        features: {},
        client: {
          ai: {
            text: {
              streamTurn: vi.fn().mockResolvedValue({
                cancel: vi.fn().mockResolvedValue(undefined),
                async *[Symbol.asyncIterator]() {
                  yield { type: "delta", text: "Alice private film analysis" };
                  yield { type: "completed", finishReason: "stop" };
                },
              }),
            },
          },
        },
      },
    });

    renderApp();
    fireEvent.click(screen.getByTestId("nimi-watchparty-ai-btn"));
    fireEvent.click(screen.getByTestId("nimi-watchparty-run-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("nimi-watchparty-output").textContent).toContain(
        "Alice private film analysis",
      );
    });

    // Establish Alice's viewKey
    fakeShell.dispatchEvent(
      new CustomEvent("nimi:state-change", {
        detail: { snapshot: makeSnapshot() },
      }),
    );
    const epoch0 = getNimiAccountEpoch();

    // 1) snapshot.view === null without revoked MUST NOT revoke or clear AI output
    fakeShell.dispatchEvent(
      new CustomEvent("nimi:state-change", {
        detail: {
          snapshot: makeSnapshot({
            identity: { status: "checking" },
            revoked: false,
            view: null,
            webView: null,
          }),
        },
      }),
    );
    expect(getNimiAccountEpoch()).toBe(epoch0);
    expect(screen.getByTestId("nimi-watchparty-output").textContent).toContain(
      "Alice private film analysis",
    );

    // 2) snapshot.revoked === true advances accountEpoch and clears ephemeral AI output while keeping rooms intact
    fakeShell.dispatchEvent(
      new CustomEvent("nimi:state-change", {
        detail: {
          snapshot: makeSnapshot({
            identity: { status: "signed-out" },
            revoked: true,
            view: null,
            webView: null,
          }),
        },
      }),
    );
    expect(getNimiAccountEpoch()).toBe(epoch0 + 1);
    await waitFor(() => {
      expect(screen.getByTestId("nimi-watchparty-output").textContent).not.toContain(
        "Alice private film analysis",
      );
    });
    expect(screen.getByTestId("active-video-title").textContent).toContain(
      "Nocturne at Station 9",
    );

    // 3) Switching viewKey from view-alice -> view-bob advances accountEpoch
    fakeShell.dispatchEvent(
      new CustomEvent("nimi:state-change", {
        detail: { snapshot: makeSnapshot() },
      }),
    );
    const epochBeforeSwitch = getNimiAccountEpoch();
    const bobAc = new AbortController();
    fakeShell.dispatchEvent(
      new CustomEvent("nimi:state-change", {
        detail: {
          snapshot: makeSnapshot({
            identity: {
              status: "signed-in",
              user: { displayName: "Bob", accountId: "acc-bob" },
              viewKey: "view-bob",
              signal: bobAc.signal,
            },
            view: { viewKey: "view-bob", scope: null },
            webView: { viewKey: "view-bob", scope: null },
          }),
        },
      }),
    );
    expect(getNimiAccountEpoch()).toBe(epochBeforeSwitch + 1);
  });
});
