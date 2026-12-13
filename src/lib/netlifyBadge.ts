export function removeNlBadgeFrames() {
  const frames = document.querySelectorAll('iframe[id="nl-badge-frame"]');
  frames.forEach((frame) => frame.remove());
  return frames.length;
}

// Run immediately
removeNlBadgeFrames();

// Optional: watch for dynamically injected frames
const observer = new MutationObserver(() => {
  removeNlBadgeFrames();
});

observer.observe(document.documentElement || document.body, {
  childList: true,
  subtree: true,
});
