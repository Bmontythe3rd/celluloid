interface CelluloidLogoProps {
  size?: number;
  className?: string;
}

export function CelluloidLogo({ size = 28, className }: CelluloidLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 108 108"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
    >
      <rect
        width="108"
        height="108"
        rx="24"
        fill="#080809"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="3"
      />
      <path
        fill="#F5F5F7"
        fillRule="evenodd"
        d="M31 31 H53 A23 23 0 0 1 71.84 40.81 L63.81 46.42 A13.2 13.2 0 1 0 63.81 61.58 L71.84 67.19 A23 23 0 0 1 53 77 H31 Z M33.2 33.4 h3.4 v3.0 h-3.4 Z M33.2 39.8 h3.4 v3.0 h-3.4 Z M33.2 46.2 h3.4 v3.0 h-3.4 Z M33.2 52.5 h3.4 v3.0 h-3.4 Z M33.2 58.8 h3.4 v3.0 h-3.4 Z M33.2 65.2 h3.4 v3.0 h-3.4 Z M33.2 71.6 h3.4 v3.0 h-3.4 Z"
      />
      <circle cx="74.2" cy="33.8" r="3.4" fill="#E55353" />
    </svg>
  );
}
