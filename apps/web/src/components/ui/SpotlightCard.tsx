import React, { useRef } from "react";

interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  variant?: "default" | "champagne";
}

/**
 * Quiet Luxury Champagne SpotlightCard.
 * Tracks pointer coordinates via --spot-x / --spot-y to illuminate a responsive
 * warm champagne radial surface sheen with subtle hover border brightening.
 */
export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className = "",
  variant = "default",
  onMouseMove,
  ...rest
}) => {
  const ref = useRef<HTMLDivElement>(null);

  const handleMouseMove: React.MouseEventHandler<HTMLDivElement> = (e) => {
    const el = ref.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      el.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
      el.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
    }
    onMouseMove?.(e);
  };

  const surfaceClass =
    variant === "champagne"
      ? "spotlight-card vault-card-champagne"
      : "spotlight-card";

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      className={`${surfaceClass} ${className}`}
      {...rest}
    >
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
};
