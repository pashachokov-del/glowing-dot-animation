import { useEffect, useState, useRef } from 'react';

interface Dot {
  id: number;
  isFlashing: boolean;
  flashStartTime: number;
  flashOpacity: number; // Opacity of the flash layer (0-1)
  heat: number; // Heat level from mouse proximity (0-1)
  lastHeatTime: number; // When this dot was last heated
}

interface Ripple {
  id: number;
  centerX: number; // Grid coordinates
  centerY: number; // Grid coordinates
  startTime: number;
  duration: number; // How long the ripple lasts
  maxRadius: number; // Maximum radius in grid cells
}

export function StarfieldMatrix() {
  const [dots, setDots] = useState<Dot[]>([]);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const animationRef = useRef<number>();
  const lastUpdateRef = useRef<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const mousePositionRef = useRef<{ x: number; y: number } | null>(null);
  const rippleIdRef = useRef<number>(0);

  // Grid configuration
  const GRID_COLS = 80;
  const GRID_ROWS = 50;
  const TOTAL_DOTS = GRID_COLS * GRID_ROWS;

  // Initialize dots
  useEffect(() => {
    const initialDots: Dot[] = Array.from({ length: TOTAL_DOTS }, (_, i) => ({
      id: i,
      isFlashing: false,
      flashStartTime: 0,
      flashOpacity: 0, // Flash layer starts invisible
      heat: 0, // No initial heat
      lastHeatTime: 0,
    }));
    setDots(initialDots);
  }, []);

  // Mouse tracking and click handling
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      mousePositionRef.current = { x, y };
    };

    const handleMouseLeave = () => {
      mousePositionRef.current = null;
    };

    const handleClick = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      
      // Convert click position to grid coordinates
      const containerRect = container.getBoundingClientRect();
      const cellWidth = (containerRect.width - 32) / GRID_COLS; // Account for padding
      const cellHeight = (containerRect.height - 32) / GRID_ROWS;
      
      const centerX = (x - 16) / cellWidth; // Account for left padding
      const centerY = (y - 16) / cellHeight; // Account for top padding
      
      console.log('Click:', { x, y, centerX, centerY, cellWidth, cellHeight });
      
      // Create a new ripple
      const newRipple: Ripple = {
        id: rippleIdRef.current++,
        centerX,
        centerY,
        startTime: performance.now(),
        duration: 3000, // 3 second duration for better visibility
        maxRadius: Math.max(GRID_COLS, GRID_ROWS) * 0.8, // Larger radius
      };
      
      console.log('Created ripple:', newRipple);
      setRipples(prev => [...prev, newRipple]);
    };

    container.addEventListener('mousemove', handleMouseMove);
    container.addEventListener('mouseleave', handleMouseLeave);
    container.addEventListener('click', handleClick);

    return () => {
      container.removeEventListener('mousemove', handleMouseMove);
      container.removeEventListener('mouseleave', handleMouseLeave);
      container.removeEventListener('click', handleClick);
    };
  }, []);

  // Animation loop
  useEffect(() => {
    const animate = (timestamp: number) => {
      if (timestamp - lastUpdateRef.current > 16) { // ~60fps
        // Update ripples - remove expired ones
        setRipples(prevRipples => 
          prevRipples.filter(ripple => 
            timestamp - ripple.startTime < ripple.duration
          )
        );

        setDots(prevDots => 
          prevDots.map((dot, index) => {
            // Calculate grid position for this dot
            const row = Math.floor(index / GRID_COLS);
            const col = index % GRID_COLS;
            
            // Update heat based on mouse proximity
            let newHeat = dot.heat;
            let newLastHeatTime = dot.lastHeatTime;
            
            if (mousePositionRef.current && containerRef.current) {
              const containerRect = containerRef.current.getBoundingClientRect();
              const cellWidth = (containerRect.width - 32) / GRID_COLS; // Account for padding
              const cellHeight = (containerRect.height - 32) / GRID_ROWS;
              
              // Convert mouse position to grid coordinates
              const mouseCellX = mousePositionRef.current.x / cellWidth;
              const mouseCellY = mousePositionRef.current.y / cellHeight;
              
              // Calculate distance from mouse to this dot
              const distance = Math.sqrt(
                Math.pow(mouseCellX - col, 2) + Math.pow(mouseCellY - row, 2)
              );
              
              // Apply heat based on proximity (falloff radius of ~8 cells)
              const maxInfluenceRadius = 8;
              if (distance < maxInfluenceRadius) {
                const proximity = 1 - (distance / maxInfluenceRadius);
                const heatAmount = Math.pow(proximity, 2); // Quadratic falloff
                newHeat = Math.max(newHeat, heatAmount);
                newLastHeatTime = timestamp;
              }
            }
            
            // Decay heat over time (trailing effect)
            const timeSinceHeat = timestamp - newLastHeatTime;
            const heatDecayTime = 2000; // 2 seconds to fully decay
            if (timeSinceHeat > 0) {
              const decayFactor = Math.max(0, 1 - (timeSinceHeat / heatDecayTime));
              newHeat = newHeat * decayFactor;
            }
            
            // Check if any ripples should trigger this dot to flash
            let rippleTriggered = false;
            ripples.forEach(ripple => {
              const rippleAge = timestamp - ripple.startTime;
              const rippleProgress = rippleAge / ripple.duration;
              
              if (rippleProgress >= 0 && rippleProgress <= 1) {
                // Current ripple radius
                const currentRadius = rippleProgress * ripple.maxRadius;
                
                // Distance from ripple center to this dot
                const distance = Math.sqrt(
                  Math.pow(ripple.centerX - col, 2) + Math.pow(ripple.centerY - row, 2)
                );
                
                // Check if the ripple wave is passing through this dot
                const waveThickness = 5; // How thick the ripple wave is (increased for visibility)
                const isInWave = Math.abs(distance - currentRadius) < waveThickness;
                
                // Debug logging for a few dots
                if (index < 5 && isInWave) {
                  console.log(`Dot ${index} (${col}, ${row}) in wave:`, {
                    distance,
                    currentRadius,
                    rippleProgress,
                    centerX: ripple.centerX,
                    centerY: ripple.centerY
                  });
                }
                
                // Higher chance to flash when the ripple is newer (stronger effect)
                const rippleStrength = Math.max(0, 1 - rippleProgress);
                const rippleFlashChance = isInWave ? 1.0 * rippleStrength : 0; // 100% chance for testing
                
                if (Math.random() < rippleFlashChance) {
                  rippleTriggered = true;
                }
              }
            });

            // Calculate flash probability based on base rate + heat + ripples
            const baseFlashRate = 0.0005; // 0.05% base chance
            const heatMultiplier = 1 + (newHeat * 19); // Up to 20x more likely when hot
            const flashProbability = baseFlashRate * heatMultiplier;
            
            // If not currently flashing, randomly trigger a flash or ripple trigger
            if (!dot.isFlashing && (Math.random() < flashProbability || rippleTriggered)) {
              return {
                ...dot,
                isFlashing: true,
                flashStartTime: timestamp,
                flashOpacity: 0, // Flash layer starts invisible
                heat: newHeat,
                lastHeatTime: newLastHeatTime,
              };
            }

            // If currently flashing, animate the flash layer opacity
            if (dot.isFlashing) {
              const flashDuration = timestamp - dot.flashStartTime;
              
              // Easing functions for smoother transitions
              const easeOut = (t: number) => 1 - Math.pow(1 - t, 3); // Cubic ease-out
              const easeIn = (t: number) => t * t * t; // Cubic ease-in
              
              if (flashDuration < 400) {
                // Phase 1: Fade-in (0-400ms) with cubic ease-out
                const fadeInProgress = flashDuration / 400;
                const easedProgress = easeOut(fadeInProgress);
                return {
                  ...dot,
                  flashOpacity: easedProgress,
                };
              } else if (flashDuration < 800) {
                // Phase 2: Hold bright (400-800ms) - flash layer stays at 100%
                return {
                  ...dot,
                  flashOpacity: 1.0,
                };
              } else if (flashDuration < 2400) {
                // Phase 3: Fade-out (800-2400ms) with cubic ease-in
                const fadeOutProgress = (flashDuration - 800) / 1600;
                const easedProgress = easeIn(fadeOutProgress);
                return {
                  ...dot,
                  flashOpacity: 1.0 - easedProgress,
                };
              } else {
                // After 2400ms: return to base state
                return {
                  ...dot,
                  isFlashing: false,
                  flashOpacity: 0,
                  flashStartTime: 0,
                };
              }
            }

            // Update heat even if not flashing
            return {
              ...dot,
              heat: newHeat,
              lastHeatTime: newLastHeatTime,
            };
          })
        );
        lastUpdateRef.current = timestamp;
      }
      animationRef.current = requestAnimationFrame(animate);
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, []);

  return (
    <div className="size-full bg-black overflow-hidden relative">
      <div 
        ref={containerRef}
        className="absolute inset-0 p-4 cursor-pointer"
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${GRID_COLS}, 1fr)`,
          gridTemplateRows: `repeat(${GRID_ROWS}, 1fr)`,
          gap: '1px',
        }}
      >
        {dots.map((dot) => {
          // Calculate base layer opacity: 90% + (heat * 10%) = 90% to 100%
          const baseOpacity = 0.9 + (dot.heat * 0.1);
          
          // Interpolate color from dark gray to dark blue based on heat
          const interpolateColor = (heat: number) => {
            const darkGray = { r: 0x12, g: 0x13, b: 0x13 }; // #121313
            const darkBlue = { r: 0x11, g: 0x1D, b: 0x4C }; // #111D4C
            
            const r = Math.round(darkGray.r + (darkBlue.r - darkGray.r) * heat);
            const g = Math.round(darkGray.g + (darkBlue.g - darkGray.g) * heat);
            const b = Math.round(darkGray.b + (darkBlue.b - darkGray.b) * heat);
            
            return `rgb(${r}, ${g}, ${b})`;
          };
          
          const baseColor = interpolateColor(dot.heat);
          
          return (
            <div key={dot.id} className="w-2 h-2 relative">
              {/* Base layer - interpolates from dark gray to white with heat */}
              <div
                className="absolute inset-0 w-2 h-2"
                style={{
                  opacity: baseOpacity,
                  backgroundColor: baseColor,
                }}
              />
              {/* Flash layer - bright blue that fades in/out */}
              <div
                className="absolute inset-0 w-2 h-2"
                style={{
                  opacity: dot.flashOpacity,
                  backgroundColor: '#0193FE',
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}