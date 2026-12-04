import React, { useEffect, useRef, useState, useMemo } from 'react';

export type VideoDeviceClass = 'desktop' | 'tablet' | 'mobile';

export interface HeroVideoProps {
  className?: string;
  opacity?: number; // Clamped strictly between 0.05 and 0.07 (default 0.06)
  device?: VideoDeviceClass | 'auto';
  objectPosition?: string;
  cinematicOverlay?: boolean;
}

const DESKTOP_VIDEO_ASSET = '/assets/videos/ArcadeFx_Hero_desktop_16x9_1920x1080.mp4';

/**
 * Detects whether viewport is desktop (>= 1024px).
 * Mobile (< 768px) and Tablet (768px - 1023px) are strictly prohibited from downloading
 * or rendering any video elements per architectural policy.
 */
function isDesktopViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth >= 1024;
}

export const HeroVideo: React.FC<HeroVideoProps> = ({
  className = '',
  opacity = 0.06,
  device = 'auto',
  objectPosition = 'object-center',
  cinematicOverlay = true,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Determine if desktop video is permitted
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (device === 'mobile' || device === 'tablet') return false;
    if (device === 'desktop') return true;
    return isDesktopViewport();
  });

  const [isPlaybackFailed, setIsPlaybackFailed] = useState<boolean>(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  // Clamp opacity strictly between 0.05 and 0.07
  const sanitizedOpacity = useMemo(() => {
    return Math.min(Math.max(opacity, 0.05), 0.07);
  }, [opacity]);

  // Responsive listener for device sizing — media-aware, prevents downloading video on tablet/mobile
  useEffect(() => {
    if (device !== 'auto') {
      setIsDesktop(device === 'desktop');
      return;
    }

    let timeoutId: number | undefined;
    const handleResize = () => {
      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => {
        const nextDesktop = isDesktopViewport();
        setIsDesktop(prev => (prev !== nextDesktop ? nextDesktop : prev));
      }, 150);
    };

    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener('resize', handleResize);
    };
  }, [device]);

  // Reduced motion preference listener
  useEffect(() => {
    if (!isDesktop) return;
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(motionQuery.matches);

    const onMotionChange = (e: MediaQueryListEvent) => {
      setReducedMotion(e.matches);
      if (videoRef.current) {
        if (e.matches) {
          videoRef.current.pause();
        } else {
          videoRef.current.play().catch(() => {});
        }
      }
    };

    motionQuery.addEventListener('change', onMotionChange);
    return () => motionQuery.removeEventListener('change', onMotionChange);
  }, [isDesktop]);

  // Visibility change handling (pause when tab hidden to save CPU/GPU cycles)
  useEffect(() => {
    if (!isDesktop) return;
    const handleVisibilityChange = () => {
      if (!videoRef.current) return;
      if (document.hidden) {
        videoRef.current.pause();
      } else if (!reducedMotion) {
        videoRef.current.play().catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isDesktop, reducedMotion]);

  // Auto-play control for desktop video
  useEffect(() => {
    if (!isDesktop || !videoRef.current) return;
    setIsPlaybackFailed(false);
    if (!reducedMotion) {
      const playPromise = videoRef.current.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          // Autoplay was prevented by browser policy or media failed; silently handled
        });
      }
    }
  }, [isDesktop, reducedMotion]);

  return (
    <div className="absolute inset-0 w-full h-full overflow-hidden select-none pointer-events-none bg-transparent">
      {/* 1. Underlying Terminal Atmosphere Background */}
      <div
        className="absolute inset-0 bg-gradient-to-br from-primary/5 via-surface-secondary to-background"
        aria-hidden="true"
      />

      {/* 2. Desktop-Only Video Layer: STRICTLY not rendered or downloaded on mobile and tablet */}
      {isDesktop && !isPlaybackFailed && (
        <video
          ref={videoRef}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
          style={{ opacity: sanitizedOpacity }}
          onError={() => setIsPlaybackFailed(true)}
          className={`absolute inset-0 w-full h-full object-cover ${objectPosition} transition-opacity duration-700 ease-out ${className}`}
        >
          <source src={DESKTOP_VIDEO_ASSET} type="video/mp4" />
        </video>
      )}

      {/* 3. Lightweight Static Hero Atmosphere for Mobile & Tablet (Zero Layout Shift, Zero Video Download) */}
      {!isDesktop && (
        <div
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_35%,rgba(37,99,235,0.12)_0%,rgba(59,130,246,0.06)_40%,transparent_75%)] pointer-events-none"
          aria-hidden="true"
        />
      )}

      {/* 4. Deep Navy & Charcoal Cinematic Overlay */}
      {cinematicOverlay && (
        <>
          <div
            className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(47,91,234,0.10)_0%,rgba(99,102,241,0.04)_45%,transparent_75%)] pointer-events-none"
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#060A10]/80 via-transparent to-[#060A10]/50 lg:bg-gradient-to-l lg:from-transparent lg:via-[#060A10]/20 lg:to-[#060A10]/60 pointer-events-none"
            aria-hidden="true"
          />
        </>
      )}
    </div>
  );
};

export default HeroVideo;
