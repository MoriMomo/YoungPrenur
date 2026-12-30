/** MDIP's indicator: turns with aria-expanded, aria-current or data-open on a parent, and keeps turning while `busy`. */
export function Cube({ className = "", busy = false }: { className?: string; busy?: boolean }) {
  return (
    <span aria-hidden="true" data-busy={busy || undefined} className={`cube ${className}`}>
      <i />
      <i />
      <i />
    </span>
  );
}
