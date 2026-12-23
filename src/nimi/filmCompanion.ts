import {
  getNimiShell,
  isNimiConnectionRequiredResult,
  requireNimiRuntime,
  waitForNimiShell,
  type NimiAppScope,
  type NimiAppSessionSnapshot,
  type NimiScopeChangeReason,
  type NimiShellElement,
} from "@nimiplatform/app-shell";
import type { NimiLocalAppTextMessage } from "@nimiplatform/sdk/app";
import type {
  AiCompanionMode,
  FilmCompanionRunResult,
  ReactionNote,
  SubtitleCue,
  TargetLanguage,
} from "../types/screening";
import {
  formatCuesForPrompt,
  formatTimestamp,
  getSpoilerFreeSubtitleWindow,
} from "../utils/subtitles";

export const COMPANION_SLOT_ID = "companion";

export type AccountClearedReason = "revoked" | "signed-out" | "session-changed";

let accountEpoch = 0;
let activeViewKey: string | null = null;

export function getNimiAccountEpoch(): number {
  return accountEpoch;
}

export function getNimiActiveViewKey(): string | null {
  return activeViewKey;
}

export function resetNimiLifecycleStateForTests(): void {
  accountEpoch = 0;
  activeViewKey = null;
}

export interface FilmCompanionRunRequest {
  readonly mode: AiCompanionMode;
  readonly roomName: string;
  readonly videoTitle: string;
  readonly currentTime: number;
  readonly cues: readonly SubtitleCue[];
  readonly selectedCueIds: readonly string[];
  readonly notes: readonly ReactionNote[];
  readonly targetLanguage: TargetLanguage;
  readonly userQuestion?: string;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, fullText: string) => void;
}

const FEATURE_LABEL_BY_MODE: Record<AiCompanionMode, string> = {
  explain: "Spoiler-Free Scene & Subtitle Explainer",
  translate: "Subtitle Translator",
  recap: "Film Club Discussion & Recap",
};

/**
 * Resolves the active subtitle lines for translation or explanation.
 * In `explain` mode, strictly enforces spoiler-free timestamp capping so cues after
 * `currentTime + 2s` are NEVER included.
 */
export function resolveContextCues(
  mode: AiCompanionMode,
  cues: readonly SubtitleCue[],
  currentTime: number,
  selectedCueIds: readonly string[],
): SubtitleCue[] {
  if (mode === "translate" && selectedCueIds.length > 0) {
    const idSet = new Set(selectedCueIds);
    const selected = cues.filter((cue) => idSet.has(cue.id));
    if (selected.length > 0) {
      return selected;
    }
  }

  if (mode === "explain") {
    const windowCues = getSpoilerFreeSubtitleWindow(cues, currentTime, {
      lookbackSeconds: 50,
      graceSeconds: 2,
      maxCues: 10,
    });
    if (selectedCueIds.length > 0) {
      const idSet = new Set(selectedCueIds);
      const safeSelected = cues.filter(
        (cue) => idSet.has(cue.id) && cue.startTime <= currentTime + 2,
      );
      if (safeSelected.length > 0) {
        return safeSelected;
      }
    }
    return windowCues;
  }

  if (mode === "translate") {
    return getSpoilerFreeSubtitleWindow(cues, currentTime, {
      lookbackSeconds: 25,
      graceSeconds: 2,
      maxCues: 5,
    });
  }

  // Recap mode: summarize everything watched up to current timestamp.
  return getSpoilerFreeSubtitleWindow(cues, currentTime, {
    lookbackSeconds: Math.max(120, currentTime + 5),
    graceSeconds: 2,
    maxCues: 24,
  });
}

export function buildFilmCompanionMessages(
  request: Pick<
    FilmCompanionRunRequest,
    | "mode"
    | "roomName"
    | "videoTitle"
    | "currentTime"
    | "cues"
    | "selectedCueIds"
    | "notes"
    | "targetLanguage"
    | "userQuestion"
  >,
): NimiLocalAppTextMessage[] {
  const contextCues = resolveContextCues(
    request.mode,
    request.cues,
    request.currentTime,
    request.selectedCueIds,
  );
  const cueBlock =
    contextCues.length > 0
      ? formatCuesForPrompt(contextCues)
      : "(No subtitle cues loaded up to this timestamp yet.)";
  const timecode = formatTimestamp(request.currentTime);
  const customQuestion = request.userQuestion?.trim();

  if (request.mode === "explain") {
    return [
      {
        role: "system",
        text: [
          "You are WatchParty's AI Film Companion inside a dark-cinema screening room.",
          "STRICT SPOILER RULE: Only discuss dialogue, idioms, cinematic references, and subtext visible up to the current playback timestamp.",
          "NEVER mention or infer future plot twists or scenes beyond the provided transcript window.",
          "Respond clearly and concisely with bullet points for idioms, cultural/cinematic references, and subtext.",
        ].join(" "),
      },
      {
        role: "user",
        text: [
          `Screening: ${request.videoTitle} (Room: ${request.roomName})`,
          `Current Timestamp (Spoiler Cutoff): ${timecode}`,
          "",
          "Recent dialogue up to current timestamp:",
          cueBlock,
          customQuestion ? `\nViewer's question: ${customQuestion}` : "",
          "",
          "Explain the key idioms, cultural or cinema references, and scene subtext without spoiling anything after this moment.",
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ];
  }

  if (request.mode === "translate") {
    return [
      {
        role: "system",
        text: [
          "You are WatchParty's bilingual subtitle translator for film lovers.",
          `Translate the provided subtitle lines naturally into ${request.targetLanguage} while preserving cinematic tone and character voice.`,
          "Format each line clearly with the timestamp, original line, natural translation, and a brief note on any idiom or nuance.",
        ].join(" "),
      },
      {
        role: "user",
        text: [
          `Screening: ${request.videoTitle} @ ${timecode}`,
          `Target Language: ${request.targetLanguage}`,
          "",
          "Subtitle lines to translate:",
          cueBlock,
          customQuestion ? `\nAdditional focus: ${customQuestion}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ];
  }

  const notesBlock =
    request.notes.length > 0
      ? request.notes
          .slice(0, 15)
          .map(
            (note) =>
              `- [${formatTimestamp(note.timestamp)}] (${note.category}) ${note.text}`,
          )
          .join("\n")
      : "(No room notes yet.)";

  return [
    {
      role: "system",
      text: [
        "You are WatchParty's AI Film Club moderator.",
        "Synthesize the watched scenes (strictly up to the viewer's current timestamp) and the room's timestamped notes into:",
        "1) A concise Screening Recap (3-4 sentences, spoiler-free beyond current timestamp).",
        "2) 3-4 engaging Film Club Discussion Prompts grounded in the notes and dialogue.",
      ].join(" "),
    },
    {
      role: "user",
      text: [
        `Screening: ${request.videoTitle} (Room: ${request.roomName})`,
        `Watched up to: ${timecode}`,
        "",
        "Room's timestamped notes & bookmarks:",
        notesBlock,
        "",
        "Watched dialogue excerpt:",
        cueBlock,
        customQuestion ? `\nClub focus topic: ${customQuestion}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    },
  ];
}

/**
 * Hard-cut App Shell 0.28.0 passive lifecycle observer:
 * - Sole authority: `snapshot.revoked` (boolean) and `snapshot.view?.viewKey` (`NimiAppView | null`).
 * - Never treats `snapshot.view === null` alone as revocation.
 * - Transient disconnect aborts active AI streams while preserving rooms, subtitles, notes, and drafts.
 * - True revocation, sign-out, or view/account switch advances monotonic `accountEpoch`, aborts active
 *   streams immediately, and notifies `onAccountCleared` while NEVER deleting local rooms or notes.
 */
export function subscribeNimiDisconnectAbort(
  onAbortActiveStreams: () => void,
  options: {
    readonly onAccountCleared?: (reason: AccountClearedReason, epoch: number) => void;
  } = {},
): () => void {
  let disposed = false;
  let attachedShell: NimiShellElement | null = null;
  let lastNotifiedRevoked = false;

  const advanceEpoch = (reason: AccountClearedReason, nextViewKey: string | null) => {
    accountEpoch += 1;
    activeViewKey = nextViewKey;
    onAbortActiveStreams();
    options.onAccountCleared?.(reason, accountEpoch);
  };

  const applySnapshot = (snapshot: NimiAppSessionSnapshot | null | undefined) => {
    if (!snapshot) return;

    const nextViewKey = snapshot.view?.viewKey ?? null;

    if (snapshot.revoked) {
      if (!lastNotifiedRevoked || activeViewKey !== null) {
        lastNotifiedRevoked = true;
        advanceEpoch("revoked", null);
      } else {
        onAbortActiveStreams();
      }
      return;
    }
    lastNotifiedRevoked = false;

    if (snapshot.identity.status === "signed-out") {
      if (activeViewKey !== null) {
        advanceEpoch("signed-out", null);
      } else {
        onAbortActiveStreams();
      }
      return;
    }

    if (nextViewKey !== null && activeViewKey !== null && nextViewKey !== activeViewKey) {
      advanceEpoch("session-changed", nextViewKey);
      return;
    }

    if (nextViewKey !== null) {
      activeViewKey = nextViewKey;
    }
  };

  const handleStateChange = (event: Event) => {
    const detail = (event as CustomEvent<{ readonly snapshot?: NimiAppSessionSnapshot }>).detail;
    applySnapshot(detail?.snapshot ?? attachedShell?.snapshot);
  };

  const handleScopeChange = (event: Event) => {
    const detail = (
      event as CustomEvent<{
        readonly scope?: NimiAppScope | null;
        readonly viewKey?: string | null;
        readonly retained?: boolean;
        readonly reason?: NimiScopeChangeReason;
      }>
    ).detail;

    const snapshot = attachedShell?.snapshot;
    if (snapshot) {
      applySnapshot(snapshot);
    }

    const nextViewKey = detail?.viewKey ?? snapshot?.view?.viewKey ?? null;
    if (nextViewKey !== null && activeViewKey !== null && nextViewKey !== activeViewKey) {
      advanceEpoch("session-changed", nextViewKey);
      return;
    }
    if (nextViewKey !== null && !snapshot?.revoked) {
      activeViewKey = nextViewKey;
    }

    if (!detail?.scope) {
      onAbortActiveStreams();
      if (detail?.reason === "revoked" && !lastNotifiedRevoked) {
        lastNotifiedRevoked = true;
        advanceEpoch("revoked", null);
      } else if (detail?.reason === "signed-out" && activeViewKey !== null) {
        advanceEpoch("signed-out", null);
      } else if (detail?.reason === "session-changed") {
        advanceEpoch("session-changed", nextViewKey);
      }
    }
  };

  const handleDisconnected = () => {
    onAbortActiveStreams();
  };

  const handleRevoked = () => {
    if (!lastNotifiedRevoked || activeViewKey !== null) {
      lastNotifiedRevoked = true;
      advanceEpoch("revoked", null);
    } else {
      onAbortActiveStreams();
    }
  };

  const attach = (shell: NimiShellElement) => {
    if (disposed || attachedShell === shell) return;
    attachedShell = shell;
    if (shell.snapshot) {
      applySnapshot(shell.snapshot);
    }
    shell.addEventListener("nimi:state-change", handleStateChange);
    shell.addEventListener("nimi:scope-change", handleScopeChange);
    shell.addEventListener("nimi:disconnected", handleDisconnected);
    shell.addEventListener("nimi:revoked", handleRevoked);
  };

  const existing = getNimiShell();
  if (existing) {
    attach(existing);
  } else {
    void waitForNimiShell({ timeoutMs: 8000 })
      .then((shell) => attach(shell))
      .catch(() => {
        // Running without shell host (e.g. unit test or plain LAN browser client).
      });
  }

  return () => {
    disposed = true;
    if (attachedShell) {
      attachedShell.removeEventListener("nimi:state-change", handleStateChange);
      attachedShell.removeEventListener("nimi:scope-change", handleScopeChange);
      attachedShell.removeEventListener("nimi:disconnected", handleDisconnected);
      attachedShell.removeEventListener("nimi:revoked", handleRevoked);
      attachedShell = null;
    }
  };
}

/**
 * Runs an on-demand AI Film Companion streaming turn via Nimi Runtime.
 * Never prompts on startup; only calls `requireNimiRuntime` when invoked by user action.
 */
export async function runFilmCompanionStream(
  request: FilmCompanionRunRequest,
): Promise<FilmCompanionRunResult> {
  const startEpoch = getNimiAccountEpoch();
  const runtimeResult = await requireNimiRuntime({
    feature: FEATURE_LABEL_BY_MODE[request.mode],
    action: "ai",
    slotId: COMPANION_SLOT_ID,
  });

  if (isNimiConnectionRequiredResult(runtimeResult)) {
    return {
      status: "connection-required",
      text: "",
    };
  }

  if (!runtimeResult.ok) {
    return {
      status: "connection-required",
      text: "",
    };
  }

  const { scope } = runtimeResult;
  const combinedController = new AbortController();

  const onExternalAbort = () => {
    if (!combinedController.signal.aborted) {
      combinedController.abort();
    }
  };

  if (request.signal?.aborted || scope.signal.aborted || getNimiAccountEpoch() !== startEpoch) {
    return { status: "aborted", text: "" };
  }

  request.signal?.addEventListener("abort", onExternalAbort, { once: true });
  scope.signal.addEventListener("abort", onExternalAbort, { once: true });

  const messages = buildFilmCompanionMessages(request);
  let accumulated = "";
  let activeStream: { cancel: () => Promise<void> } | null = null;

  const onCombinedAbort = () => {
    if (activeStream) {
      void activeStream.cancel().catch(() => {});
    }
  };
  combinedController.signal.addEventListener("abort", onCombinedAbort, {
    once: true,
  });

  try {
    const stream = await scope.client.ai.text.streamTurn({
      selection: { slotId: COMPANION_SLOT_ID },
      messages,
      temperature: 0.4,
      maxTokens: 900,
    });
    activeStream = stream;

    if (combinedController.signal.aborted || getNimiAccountEpoch() !== startEpoch) {
      await stream.cancel().catch(() => {});
      return { status: "aborted", text: "" };
    }

    for await (const event of stream) {
      if (combinedController.signal.aborted || getNimiAccountEpoch() !== startEpoch) {
        await stream.cancel().catch(() => {});
        return {
          status: "aborted",
          text: getNimiAccountEpoch() === startEpoch ? accumulated : "",
        };
      }

      if (event.type === "delta" && event.text) {
        accumulated += event.text;
        request.onDelta?.(event.text, accumulated);
      } else if (event.type === "failed") {
        return {
          status: "error",
          text: accumulated,
          message:
            event.actionHint ||
            event.reasonCode ||
            "The AI model could not complete this request.",
        };
      } else if (event.type === "completed") {
        if (getNimiAccountEpoch() !== startEpoch) {
          return { status: "aborted", text: "" };
        }
        return {
          status: "completed",
          text: accumulated,
        };
      }
    }

    return {
      status:
        combinedController.signal.aborted || getNimiAccountEpoch() !== startEpoch
          ? "aborted"
          : "completed",
      text: getNimiAccountEpoch() === startEpoch ? accumulated : "",
    };
  } catch (err) {
    if (combinedController.signal.aborted || getNimiAccountEpoch() !== startEpoch) {
      return {
        status: "aborted",
        text: getNimiAccountEpoch() === startEpoch ? accumulated : "",
      };
    }
    const message =
      err instanceof Error ? err.message : "Failed to stream AI response.";
    return {
      status: "error",
      text: accumulated,
      message,
    };
  } finally {
    if (activeStream && combinedController.signal.aborted) {
      await activeStream.cancel().catch(() => {});
    }
    request.signal?.removeEventListener("abort", onExternalAbort);
    scope.signal.removeEventListener("abort", onExternalAbort);
    combinedController.signal.removeEventListener("abort", onCombinedAbort);
  }
}
