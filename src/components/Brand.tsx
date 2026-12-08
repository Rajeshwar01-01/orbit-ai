export function OrbitMark({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      width="30"
      height="30"
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M20 3C21.7 14.1 25.9 18.3 37 20C25.9 21.7 21.7 25.9 20 37C18.3 25.9 14.1 21.7 3 20C14.1 18.3 18.3 14.1 20 3Z"
        fill="currentColor"
      />
    </svg>
  );
}
