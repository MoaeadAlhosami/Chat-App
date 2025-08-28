import { useEffect } from 'react';

export function useIntersectionObserver(
  targetRef: React.RefObject<Element | null>,
  onVisible: () => void,
  options: IntersectionObserverInit = { root: null, threshold: 0.6 }
) {
  useEffect(() => {
    const el = targetRef.current;
    if (!el) return;
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) onVisible();
      });
    }, options);
    obs.observe(el);
    return () => obs.disconnect();
  }, [targetRef, onVisible, options.root, options.rootMargin, options.threshold]);
}



