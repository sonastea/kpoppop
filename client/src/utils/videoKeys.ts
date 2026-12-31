import type { KeyboardEvent } from 'react';

/** What `videoKeys` adds to the keys that browsers have for a video, for `aria-keyshortcuts`. */
export const VIDEO_KEYS = 'K M F';

/**
 * Plays, mutes and fills the screen with the keys that most players have. Only while the video has
 * the focus, and browsers do the rest, like going back and forth with the arrows.
 */
export const videoKeys = (e: KeyboardEvent<HTMLVideoElement>) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  const video = e.currentTarget;
  switch (e.key.toLowerCase()) {
    case 'k':
      if (video.paused) video.play().catch(() => {});
      else video.pause();
      break;
    case 'm':
      video.muted = !video.muted;
      break;
    case 'f':
      if (document.fullscreenElement) document.exitFullscreen();
      // iPhones don't have it
      else video.requestFullscreen?.().catch(() => {});
      break;
    default:
      return;
  }
  e.preventDefault();
};
