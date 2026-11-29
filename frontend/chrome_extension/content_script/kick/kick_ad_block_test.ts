import {
  installKickAdBlock,
  isKickPlaybackInitUrl,
  reportAdSdksUnavailable,
} from "./kick_ad_block";
import { TEST_RUNNER } from "@selfage/puppeteer_test_runner";
import { assertThat, eq } from "@selfage/test_matcher";

let PLAYBACK_URL =
  "https://web.kick.com/api/v1/stream/01a22618-3f48-7c76-8ba7-bbcc3e310057/playback";

// Shape of the body Kick's player sent on 2026-11-29 (nonce shortened).
function playbackBody(): string {
  return JSON.stringify({
    video_player: {
      player: { player_name: "web", player_software: "IVS Player" },
      mux_sdk: { sdk_available: true },
      pal_sdk: { sdk_available: true, nonce: "AQzzBGQEGjIq" },
      datazoom_sdk: { sdk_available: true, datazoom_sdk_version: "2.33.0" },
      google_ads_sdk: { sdk_available: false },
      ima_sdk: { sdk_available: true },
    },
    video_session: { page_type: "channel", url_path: "somechannel" },
    user_session: { session_id: "480fa2a7", browser_lang: "zh" },
  });
}

class FetchRecorder {
  public calls = new Array<{ url: string; body: string }>();

  public fetch = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    if (input instanceof Request) {
      this.calls.push({ url: input.url, body: await input.clone().text() });
    } else {
      this.calls.push({ url: String(input), body: String(init?.body ?? "") });
    }
    return new Response("{}");
  };
}

function sdkAvailability(body: string): Record<string, boolean> {
  let videoPlayer = JSON.parse(body).video_player;
  let availability: Record<string, boolean> = {};
  for (let name of Object.keys(videoPlayer)) {
    if (name.endsWith("_sdk")) {
      availability[name] = videoPlayer[name].sdk_available;
    }
  }
  return availability;
}

TEST_RUNNER.run({
  name: "KickAdBlockTests",
  cases: [
    {
      name: "ReportsAdSdksAsUnavailableAndKeepsTheRest",
      execute: () => {
        let rewritten = JSON.parse(reportAdSdksUnavailable(playbackBody()));

        assertThat(
          JSON.stringify(sdkAvailability(JSON.stringify(rewritten))),
          eq(
            JSON.stringify({
              mux_sdk: true,
              pal_sdk: false,
              datazoom_sdk: false,
              google_ads_sdk: false,
              ima_sdk: false,
            }),
          ),
          "sdk availability",
        );
        assertThat(rewritten.video_player.pal_sdk.nonce, eq(""), "nonce");
        assertThat(
          rewritten.video_player.datazoom_sdk.datazoom_sdk_version,
          eq("2.33.0"),
          "other sdk fields",
        );
        assertThat(
          rewritten.video_player.player.player_software,
          eq("IVS Player"),
          "player info",
        );
        assertThat(
          JSON.stringify(rewritten.video_session),
          eq(JSON.stringify(JSON.parse(playbackBody()).video_session)),
          "video session",
        );
      },
    },
    {
      name: "LeavesBodiesItDoesNotUnderstand",
      execute: () => {
        assertThat(reportAdSdksUnavailable("not json"), eq(undefined), "text");
        assertThat(reportAdSdksUnavailable("null"), eq(undefined), "null");
        assertThat(
          reportAdSdksUnavailable(JSON.stringify({ content: "hello" })),
          eq(undefined),
          "no video_player",
        );
        assertThat(
          reportAdSdksUnavailable(
            JSON.stringify({ video_player: { player: {} } }),
          ),
          eq(undefined),
          "no sdk entries",
        );
      },
    },
    {
      name: "MatchesOnlyKickPlaybackInitUrls",
      execute: () => {
        assertThat(isKickPlaybackInitUrl(PLAYBACK_URL), eq(true), "web host");
        assertThat(
          isKickPlaybackInitUrl("/api/v1/stream/abc/playback"),
          eq(true),
          "relative",
        );
        assertThat(
          isKickPlaybackInitUrl(
            "https://web.kick.com/api/v1/chat/4550089/history",
          ),
          eq(false),
          "other api",
        );
        assertThat(
          isKickPlaybackInitUrl(
            "https://web.kick.com/api/v1/stream/abc/playback/extra",
          ),
          eq(false),
          "longer path",
        );
        assertThat(
          isKickPlaybackInitUrl(
            "https://notkick.com/api/v1/stream/abc/playback",
          ),
          eq(false),
          "other host",
        );
      },
    },
    {
      name: "RewritesThePlaybackRequestBody",
      execute: async () => {
        let recorder = new FetchRecorder();
        installKickAdBlock(recorder, () => true);

        await recorder.fetch(PLAYBACK_URL, {
          method: "POST",
          body: playbackBody(),
        });

        assertThat(recorder.calls.length, eq(1), "calls");
        assertThat(recorder.calls[0].url, eq(PLAYBACK_URL), "url");
        assertThat(
          sdkAvailability(recorder.calls[0].body).pal_sdk,
          eq(false),
          "pal sdk",
        );
        assertThat(
          sdkAvailability(recorder.calls[0].body).ima_sdk,
          eq(false),
          "ima sdk",
        );
      },
    },
    {
      name: "RewritesAPlaybackRequestObject",
      execute: async () => {
        let recorder = new FetchRecorder();
        installKickAdBlock(recorder, () => true);

        await recorder.fetch(
          new Request(PLAYBACK_URL, { method: "POST", body: playbackBody() }),
        );

        assertThat(recorder.calls.length, eq(1), "calls");
        assertThat(
          sdkAvailability(recorder.calls[0].body).pal_sdk,
          eq(false),
          "pal sdk",
        );
      },
    },
    {
      name: "LeavesRequestsAloneWhenSwitchedOff",
      execute: async () => {
        let recorder = new FetchRecorder();
        installKickAdBlock(recorder, () => false);

        await recorder.fetch(PLAYBACK_URL, {
          method: "POST",
          body: playbackBody(),
        });

        assertThat(recorder.calls[0].body, eq(playbackBody()), "body");
      },
    },
    {
      name: "LeavesOtherRequestsAlone",
      execute: async () => {
        let recorder = new FetchRecorder();
        installKickAdBlock(recorder, () => true);

        await recorder.fetch("https://web.kick.com/api/v1/other", {
          method: "POST",
          body: playbackBody(),
        });
        await recorder.fetch(PLAYBACK_URL);
        await recorder.fetch(PLAYBACK_URL, { method: "POST", body: "oops" });

        assertThat(recorder.calls[0].body, eq(playbackBody()), "other url");
        assertThat(recorder.calls[1].body, eq(""), "GET");
        assertThat(recorder.calls[2].body, eq("oops"), "unknown body");
      },
    },
  ],
});
