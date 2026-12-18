const installations = new WeakMap();
const playedRoots = new WeakSet();

export function installMotion(root = document) {
  installations.get(root)?.();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const active = new Set();
  let observer = null;
  let pendingFrame = null;
  let disposed = false;

  const animate = (node, frames, options = {}) => {
    if (!node || disposed || reduced.matches || typeof node.animate !== 'function') return null;
    const animation = node.animate(frames, {
      duration: 360,
      easing: 'cubic-bezier(.2,.8,.2,1)',
      fill: 'none',
      iterations: 1,
      ...options,
    });
    active.add(animation);
    const settled = () => { active.delete(animation); };
    animation.finished.then(settled, settled);
    return animation;
  };

  /* The stage and UHS icons are governed by lib/dom.js: retained icons move there, static icons do not.
   * This module's remaining work is the delivery illustration, which plays once when it comes into view. */
  const collection = root.querySelector('.a-collection');
  const playCollection = () => {
    if (!collection || disposed || reduced.matches || playedRoots.has(root)) return;
    playedRoots.add(root);
    observer?.disconnect();
    const part = (name) => collection.querySelector(`[data-motion="${name}"]`);
    const lift = (amount) => [
      { transform: 'translateY(0)' },
      { transform: `translateY(-${amount}px)`, offset: .42 },
      { transform: 'translateY(0)' },
    ];
    ['reply-1', 'reply-2', 'reply-3'].forEach((name, i) => {
      animate(part(name), lift(3), { duration: 360, delay: i * 70 });
    });
    animate(part('resources'), lift(2), { duration: 340, delay: 250 });
    animate(part('arrow'), [
      { transform: 'translateX(0)' },
      { transform: 'translateX(3px)', offset: .5 },
      { transform: 'translateX(0)' },
    ], { duration: 260, delay: 500 });
    animate(part('mail'), [
      { transform: 'scale(1)' },
      { transform: 'scale(1.035)', offset: .42 },
      { transform: 'scale(1)' },
    ], { duration: 300, delay: 680 });
  };

  if (collection && !playedRoots.has(root) && !reduced.matches) {
    if (typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= .5)) playCollection();
      }, { threshold: [.5] });
      observer.observe(collection);
    } else {
      pendingFrame = requestAnimationFrame(playCollection);
    }
  }

  const reduceChanged = () => {
    if (!reduced.matches) return;
    playedRoots.add(root);
    observer?.disconnect();
    if (pendingFrame !== null) cancelAnimationFrame(pendingFrame);
    for (const animation of active) animation.cancel();
  };
  reduced.addEventListener('change', reduceChanged);

  const dispose = () => {
    disposed = true;
    observer?.disconnect();
    if (pendingFrame !== null) cancelAnimationFrame(pendingFrame);
    for (const animation of active) animation.cancel();
    reduced.removeEventListener('change', reduceChanged);
    installations.delete(root);
  };
  installations.set(root, dispose);
  return dispose;
}
