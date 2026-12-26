export default function LogoMark({ className = 'h-7 w-7' }) {
  return (
    <div
      className={`${className} flex items-center justify-center rounded-[9px] bg-white text-[#09090B] shadow-[0_1px_2px_rgba(0,0,0,0.4),inset_0_-1px_0_rgba(0,0,0,0.12)] shrink-0`}
    >
      <svg
        viewBox="0 0 20 20"
        fill="none"
        className="h-4 w-4"
        aria-hidden="true"
      >
        <rect x="2.5" y="6.5" width="2.2" height="7" rx="1.1" fill="currentColor" opacity="0.55" />
        <rect x="6.2" y="3.5" width="2.2" height="13" rx="1.1" fill="currentColor" />
        <path
          d="M11 5.6C11 4.98 11.68 4.6 12.21 4.92L17.4 8.07C17.91 8.38 17.91 9.12 17.4 9.43L12.21 12.58C11.68 12.9 11 12.52 11 11.9V5.6Z"
          fill="currentColor"
        />
      </svg>
    </div>
  );
}
