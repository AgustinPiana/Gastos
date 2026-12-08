/** Marca de Linguini: tres tiras de linguine onduladas. */
export function MarcaLinguini({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="var(--marca)" />
      <path
        d="M14 22c4.5-5 9-5 13.5 0s9 5 13.5 0 6-4 9-2M14 32c4.5-5 9-5 13.5 0s9 5 13.5 0 6-4 9-2M14 42c4.5-5 9-5 13.5 0s9 5 13.5 0 6-4 9-2"
        fill="none" stroke="var(--sobre-marca)" strokeWidth="4.6" strokeLinecap="round"
      />
    </svg>
  );
}
