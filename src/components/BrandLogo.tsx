interface BrandLogoProps {
  size?: 'sm' | 'md';
  showText?: boolean;
}

export function BrandLogo({ size = 'md', showText = true }: BrandLogoProps) {
  const iconSize = size === 'sm' ? 24 : 28;

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Architectural ticket / stub silhouette */}
        <path
          d="M4 7C4 5.89543 4.89543 5 6 5H26C27.1046 5 28 5.89543 28 7V12.5C26.3431 12.5 25 13.8431 25 15.5C25 17.1569 26.3431 18.5 28 18.5V25C28 26.1046 27.1046 27 26 27H6C4.89543 27 4 26.1046 4 25V18.5C5.65685 18.5 7 17.1569 7 15.5C7 13.8431 5.65685 12.5 4 12.5V7Z"
          fill="#09090B"
        />
        {/* Perforation guide line */}
        <line
          x1="21"
          y1="8"
          x2="21"
          y2="24"
          stroke="#3F3F46"
          strokeWidth="1.5"
          strokeDasharray="2 2"
        />
        {/* Stylized geometric "40" / stage bars */}
        <path
          d="M10.5 11.5V16.5H14.5M14.5 11.5V20.5"
          stroke="#FAFAFA"
          strokeWidth="2"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
        <rect x="23" y="13" width="2.5" height="5" fill="#C83E2B" />
      </svg>
      {showText && (
        <span className="text-lg md:text-xl font-display font-bold tracking-tight text-zinc-950 whitespace-nowrap">
          DSA Group 40 Project
        </span>
      )}
    </span>
  );
}
