import { LIVE_DANMAKU_PROFILE } from "../danmaku_profile";

/**
 * Creates the region danmaku fly in: the top part of the player, so they never
 * cover the lower part of the picture or the player controls. It is placed
 * inside the player surface so it also shows in fullscreen.
 */
export function createDanmakuOverlay(
  playerSurface: HTMLElement,
  heightPercent = LIVE_DANMAKU_PROFILE.canvasHeightPercent ?? 100,
): HTMLDivElement {
  let canvas = document.createElement("div");
  canvas.className = "kickdanmu-canvas";
  canvas.style.position = "absolute";
  canvas.style.top = "0";
  canvas.style.left = "0";
  canvas.style.width = "100%";
  canvas.style.height = `${heightPercent}%`;
  canvas.style.overflow = "hidden";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "10";
  // Placed first so it never becomes video.nextElementSibling, which Kick
  // uses for its controls.
  playerSurface.prepend(canvas);
  return canvas;
}
