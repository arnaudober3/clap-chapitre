/** The line icons, on one 24 × 24 grid. Always beside a label, seen or read out. */
const PATHS = {
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z',
  heart:
    'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z',
  share: 'M12 15V4M8 7.5 12 3.5l4 4M5 12v7h14v-7',
  chevron: 'm7 10 5 5 5-5',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  // The back-office's.
  out: 'M9 6h9v9M18 6 6.5 17.5',
  logout: 'M10 5H5v14h5M9.5 12H20M16 8l4 4-4 4',
  warning: 'M12 4.5 21 19.5H3ZM12 10v4.5M12 17h.01',
  message:
    'M20 12a7.5 7.5 0 0 1-7.5 7.5c-1.3 0-2.5-.3-3.5-.8L4.5 20l1.3-4A7.5 7.5 0 1 1 20 12Z',
  mail: 'M4 6.5h16v11.5H4ZM4.5 7l7.5 6 7.5-6',
  pen: 'M4.5 19.5l1-4L16 5l3 3L8.5 18.5ZM14 7l3 3',
  up: 'm7 14 5-5 5 5',
  left: 'm14.5 6-6 6 6 6',
  right: 'm10 6 6 6-6 6',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16.2 16.2 20.5 20.5',
  more: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
  bold: 'M8 5h5a3.5 3.5 0 0 1 0 7H8ZM8 12h6a3.5 3.5 0 0 1 0 7H8Z',
  italic: 'M14.5 5h-4M13.5 19h-4M14 5l-4 14',
  heading: 'M7 5v14M17 5v14M7 12h10',
  quote: 'M5 13h5v5H5ZM5 13c0-4 1.5-6 4-7M14 13h5v5h-5ZM14 13c0-4 1.5-6 4-7',
  rule: 'M4 12h16',
  image: 'M4.5 5.5h15v13h-15ZM4.5 16l4.5-4.5 4 4 2.5-2.5 4 4M15 9.5h.01',
} as const;

export type IconName = keyof typeof PATHS;

export default function SiteIcon({
  name,
  size = 22,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      fill="none"
      stroke="currentColor"
      // Dots, at the width of a line, would all but vanish.
      strokeWidth={name === 'more' ? 2.6 : 1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
