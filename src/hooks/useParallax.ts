import { useEffect, useRef } from 'react';

export function useParallax(intensity = 20) {
  const ref = useRef<HTMLDivElement>(null);
  const requestRef = useRef<number | null>(null);
  const mousePos = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (intensity <= 0) return undefined;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return undefined;
    }

    let vw = window.innerWidth || 1;
    let vh = window.innerHeight || 1;
    const handleResize = () => {
      vw = window.innerWidth || 1;
      vh = window.innerHeight || 1;
    };

    const updateParallax = () => {
      if (ref.current) {
        ref.current.style.transform = `translate3d(${mousePos.current.x}px, ${mousePos.current.y}px, 0)`;
      }
      requestRef.current = null;
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (document.hidden) return;
      mousePos.current = {
        x: (e.clientX / vw - 0.5) * intensity,
        y: (e.clientY / vh - 0.5) * intensity,
      };

      if (requestRef.current === null) {
        requestRef.current = requestAnimationFrame(updateParallax);
      }
    };

    let scrollTimeout: ReturnType<typeof setTimeout> | null = null;
    const handleScroll = () => {
      document.body.classList.add('scrolling');
      if (scrollTimeout) clearTimeout(scrollTimeout);
      scrollTimeout = setTimeout(() => {
        document.body.classList.remove('scrolling');
      }, 200);
    };

    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('scroll', handleScroll);
      if (scrollTimeout) {
        clearTimeout(scrollTimeout);
      }
      if (requestRef.current !== null) {
        cancelAnimationFrame(requestRef.current);
      }
    };
  }, [intensity]);

  return ref;
}
