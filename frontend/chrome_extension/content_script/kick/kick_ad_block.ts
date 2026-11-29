/**
 * Keeps Kick from putting video ads into a stream (verified against kick.com
 * on 2026-11-29).
 *
 * Kick's player starts every stream with
 *   POST https://web.kick.com/api/v1/stream/<video id>/playback
 * and reports in the body which ad SDKs loaded in the page. When they are
 * reported missing, which is what happens for anyone whose network blocks
 * Google's ad scripts, the server answers with a playback token that has no
 * mid-roll ad insertion config ("aws:ads-playback-config-name") and tells the
 * page not to start the pre-roll player ("ima_sdk.initiate_sdk": false). The
 * list of video qualities is the same either way.
 *
 * So the only thing done here is to rewrite that one request body. Nothing is
 * removed from the page and the video stream itself is not touched.
 */
export let KICK_AD_BLOCK_DEFAULT = true;

type FetchArgs = Parameters<typeof fetch>;

let STORAGE_KEY = "kickdanmu:adblock";
let PLAYBACK_INIT_PATH = /^\/api\/v\d+\/stream\/[^/]+\/playback\/?$/;
// Entries of the request's "video_player" that are not about ads. mux_sdk is
// playback quality monitoring.
let KEPT_SDKS = new Set(["mux_sdk"]);

// The switch lives in its own localStorage entry rather than in the player
// settings, because the page-world script has to read it synchronously before
// Kick's own code runs.
export function readKickAdBlockEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "0";
  } catch (_error) {
    return KICK_AD_BLOCK_DEFAULT;
  }
}

export function saveKickAdBlockEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
  } catch (_error) {
    // Storage can be unavailable (blocked cookies). The default stays active.
  }
}

export function isKickPlaybackInitUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url, "https://kick.com");
  } catch (_error) {
    return false;
  }
  return (
    (parsed.hostname === "kick.com" || parsed.hostname.endsWith(".kick.com")) &&
    PLAYBACK_INIT_PATH.test(parsed.pathname)
  );
}

/**
 * Returns the playback request body with every ad SDK reported as not loaded,
 * or undefined when the body is not a playback request this code understands.
 */
export function reportAdSdksUnavailable(body: string): string | undefined {
  let request: any;
  try {
    request = JSON.parse(body);
  } catch (_error) {
    return undefined;
  }
  let videoPlayer = request?.video_player;
  if (!videoPlayer || typeof videoPlayer !== "object") {
    return undefined;
  }
  let changed = false;
  for (let name of Object.keys(videoPlayer)) {
    let sdk = videoPlayer[name];
    if (
      !name.endsWith("_sdk") ||
      KEPT_SDKS.has(name) ||
      !sdk ||
      typeof sdk !== "object"
    ) {
      continue;
    }
    sdk.sdk_available = false;
    if ("nonce" in sdk) {
      sdk.nonce = "";
    }
    changed = true;
  }
  return changed ? JSON.stringify(request) : undefined;
}

function rewritePlaybackInit(
  args: FetchArgs,
  isEnabled: () => boolean,
): FetchArgs | Promise<FetchArgs> {
  let [input, init] = args;
  let request = input instanceof Request ? input : undefined;
  let url = request ? request.url : String(input);
  let method = init?.method ?? request?.method ?? "GET";
  if (
    method.toUpperCase() !== "POST" ||
    !isKickPlaybackInitUrl(url) ||
    !isEnabled()
  ) {
    return args;
  }
  if (typeof init?.body === "string") {
    let body = reportAdSdksUnavailable(init.body);
    return body === undefined ? args : [input, { ...init, body }];
  }
  if (request && init?.body == null) {
    return request
      .clone()
      .text()
      .then((text): FetchArgs => {
        let body = reportAdSdksUnavailable(text);
        return body === undefined
          ? args
          : [new Request(request, { body }), init];
      })
      .catch(() => args);
  }
  return args;
}

/**
 * Wraps target.fetch so that Kick's playback request reports the ad SDKs as
 * not loaded. Every other request, and any request this code fails to
 * understand, goes through unchanged.
 *
 * A Proxy keeps the wrapper indistinguishable from the original function for
 * code that inspects fetch (name, length, toString).
 */
export function installKickAdBlock(
  target: { fetch: typeof fetch },
  isEnabled: () => boolean,
): void {
  target.fetch = new Proxy(target.fetch, {
    apply(originalFetch, thisArg, args: FetchArgs) {
      let rewritten: FetchArgs | Promise<FetchArgs>;
      try {
        rewritten = rewritePlaybackInit(args, isEnabled);
      } catch (_error) {
        rewritten = args;
      }
      if (rewritten instanceof Promise) {
        return rewritten.then((finalArgs) =>
          Reflect.apply(originalFetch, thisArg, finalArgs),
        );
      }
      return Reflect.apply(originalFetch, thisArg, rewritten);
    },
  });
}
