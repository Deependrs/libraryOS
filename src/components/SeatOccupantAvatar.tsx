"use client";

export function GirlSeatIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Girl"
    >
      <circle cx="16" cy="16" r="15" fill="#FCE7F3" stroke="#EC4899" strokeWidth="1.8" />
      {/* Hair back + side locks */}
      <path
        d="M9.5 14.5C9.5 9.8 12.4 7 16 7C19.6 7 22.5 9.8 22.5 14.5V19.5C22.5 20.5 21.5 21 20.8 20.3V15.5H11.2V20.3C10.5 21 9.5 20.5 9.5 19.5V14.5Z"
        fill="#9D174D"
      />
      {/* Face */}
      <circle cx="16" cy="13.5" r="4.2" fill="#FDE68A" stroke="#9D174D" strokeWidth="1.2" />
      {/* Dress / Shoulders */}
      <path
        d="M9.5 25.5C10.2 21.6 12.6 19.5 16 19.5C19.4 19.5 21.8 21.6 22.5 25.5H9.5Z"
        fill="#EC4899"
      />
    </svg>
  );
}

export function BoySeatIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Boy"
    >
      <circle cx="16" cy="16" r="15" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.8" />
      {/* Short hair */}
      <path
        d="M11.4 12.5C11.4 9.5 13.4 7.5 16 7.5C18.6 7.5 20.6 9.5 20.6 12.5C19.5 11.4 17.8 10.9 16 10.9C14.2 10.9 12.5 11.4 11.4 12.5Z"
        fill="#1E3A8A"
      />
      {/* Face */}
      <circle cx="16" cy="13.5" r="4.2" fill="#FDE68A" stroke="#1E3A8A" strokeWidth="1.2" />
      {/* Shirt / Shoulders */}
      <path
        d="M9.5 25.5C10.2 21.6 12.6 19.5 16 19.5C19.4 19.5 21.8 21.6 22.5 25.5H9.5Z"
        fill="#2563EB"
      />
    </svg>
  );
}
