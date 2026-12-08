/** Marca de Linguini: una tira de linguine que forma la L, y una moneda. */
export function MarcaLinguini({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="var(--marca)" />
      <path
        d="M21 13c-4.5 4 4.5 7 0 11s4.5 7 0 11 4.5 7 0 9.5c0 4 2.5 6.5 6.5 6.5H45"
        fill="none" stroke="var(--sobre-marca)" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round"
      />
      <circle cx="43" cy="21" r="7" fill="var(--sobre-marca)" />
      <path d="M43 17.5v7" stroke="var(--marca)" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
