// Closing YouTube's chat panel blanks its iframe, which is the only source of
// danmaku. This keeps an invisible copy of the same chat loaded inside the
// player, so danmaku continue while the panel is closed.

export interface YouTubeChatSource {
  continuation: string;
  isReplay: boolean;
}

/** Finds the chat of a watch page in its HTML. Undefined without a chat. */
export function parseYouTubeChatSource(
  watchPageHtml: string,
): YouTubeChatSource | undefined {
  let start = watchPageHtml.indexOf(`"liveChatRenderer":{`);
  if (start === -1) {
    return undefined;
  }
  let segment = watchPageHtml.slice(start, start + 30000);
  let matched = segment.match(
    /"continuations":\[\{"reloadContinuationData":\{"continuation":"([^"]+)"/,
  );
  if (!matched) {
    return undefined;
  }
  return {
    continuation: matched[1],
    isReplay: segment.includes(`"isReplay":true`),
  };
}

export function createYouTubeChatUrl(source: YouTubeChatSource): string {
  return `/${source.isReplay ? "live_chat_replay" : "live_chat"}?continuation=${encodeURIComponent(source.continuation)}`;
}

export class YouTubeBackgroundChat {
  public static FRAME_CLASS = "kickdanmu-background-chat";
  // YouTube posts the playhead to its own chat frame at about this rate.
  private static PROGRESS_INTERVAL = 250; // ms
  private static RETRY_INTERVAL = 5000; // ms
  // The first rows of a freshly loaded chat are history, not new messages.
  private static HISTORY_SETTLE_TIMEOUT = 3000; // ms

  private pageKey: string | undefined;
  private lookupStarted = false;
  private retryAt = 0;
  private chatUrl: string | undefined;
  private frame: HTMLIFrameElement | undefined;
  private frameLoadedAt = 0;
  private video: HTMLVideoElement | undefined;
  private progressTimerId: number | undefined;

  public constructor(
    private window: Window,
    private fetchText: (url: string) => Promise<string> = (url) =>
      fetch(url).then((response) => response.text()),
  ) {}

  // Call repeatedly while the native chat is closed. Returns the document of
  // the hidden chat once it is ready to be read, and undefined until then or
  // when the video has no chat.
  public ensure(
    host: HTMLElement,
    video: HTMLVideoElement,
  ): Document | undefined {
    let location = this.window.location;
    let pageKey =
      location.pathname +
      "?" +
      (new URLSearchParams(location.search).get("v") ?? "");
    if (pageKey !== this.pageKey) {
      this.remove();
      this.pageKey = pageKey;
    }
    this.video = video;

    if (!this.chatUrl) {
      this.lookUpChatUrl(pageKey, location.href);
      return undefined;
    }
    if (!this.frame) {
      this.frame = this.createFrame(host);
    } else if (this.frame.parentElement !== host) {
      // The player was replaced. Moving an iframe reloads it.
      this.frameLoadedAt = 0;
      host.append(this.frame);
    }
    if (!this.frameLoadedAt) {
      return undefined;
    }
    let frameDocument = this.frame.contentDocument;
    let items = frameDocument?.querySelector("#chat #items");
    if (
      !items ||
      (items.childElementCount === 0 &&
        this.window.performance.now() - this.frameLoadedAt <
          YouTubeBackgroundChat.HISTORY_SETTLE_TIMEOUT)
    ) {
      return undefined;
    }
    return frameDocument;
  }

  private lookUpChatUrl(pageKey: string, pageUrl: string): void {
    if (this.lookupStarted || this.window.performance.now() < this.retryAt) {
      return;
    }
    this.lookupStarted = true;
    this.fetchText(pageUrl).then(
      (html) => {
        if (pageKey !== this.pageKey) {
          return;
        }
        // Without a chat, lookupStarted stays set: do not ask again.
        let source = parseYouTubeChatSource(html);
        if (source) {
          this.chatUrl = createYouTubeChatUrl(source);
        }
      },
      () => {
        if (pageKey !== this.pageKey) {
          return;
        }
        this.lookupStarted = false;
        this.retryAt =
          this.window.performance.now() + YouTubeBackgroundChat.RETRY_INTERVAL;
      },
    );
  }

  private createFrame(host: HTMLElement): HTMLIFrameElement {
    let frame = host.ownerDocument.createElement("iframe");
    frame.className = YouTubeBackgroundChat.FRAME_CLASS;
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    // Kept laid out and inside the player so the chat keeps rendering rows,
    // also in fullscreen. display: none would stop its animation frames.
    frame.style.cssText =
      "position: absolute; left: 0; top: 0; width: 400px; height: 600px; border: 0; opacity: 0; pointer-events: none; z-index: -1;";
    frame.addEventListener("load", () => {
      this.frameLoadedAt = this.window.performance.now();
    });
    frame.src = this.chatUrl;
    host.append(frame);
    this.progressTimerId = this.window.setInterval(
      this.postProgress,
      YouTubeBackgroundChat.PROGRESS_INTERVAL,
    );
    return frame;
  }

  // Chat replays follow the playhead through these messages, seeks included.
  private postProgress = (): void => {
    if (!this.frameLoadedAt || !this.video) {
      return;
    }
    this.frame?.contentWindow?.postMessage(
      { "yt-player-video-progress": this.video.currentTime },
      this.window.location.origin,
    );
  };

  public remove(): void {
    if (this.progressTimerId !== undefined) {
      this.window.clearInterval(this.progressTimerId);
      this.progressTimerId = undefined;
    }
    this.frame?.remove();
    this.frame = undefined;
    this.frameLoadedAt = 0;
    this.chatUrl = undefined;
    this.lookupStarted = false;
    this.retryAt = 0;
    this.pageKey = undefined;
    this.video = undefined;
  }
}
