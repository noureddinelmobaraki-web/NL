let lockCount = 0;

export function acquireProfileFullscreenLock(): () => void {
  lockCount += 1;
  if (lockCount === 1 && typeof document !== 'undefined') {
    document.documentElement.classList.add('nl-profile-fullscreen-open');
    // Pause any background <video> inside #root while full-screen profile covers the viewport
    document.querySelectorAll<HTMLVideoElement>('#root video').forEach((v) => {
      if (!v.paused) {
        v.dataset.nlPausedByProfile = '1';
        try { v.pause(); } catch {}
      }
    });
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0 && typeof document !== 'undefined') {
      document.documentElement.classList.remove('nl-profile-fullscreen-open');
      document.querySelectorAll<HTMLVideoElement>('#root video[data-nl-paused-by-profile="1"]').forEach((v) => {
        delete v.dataset.nlPausedByProfile;
        v.play().catch(() => {});
      });
    }
  };
}
