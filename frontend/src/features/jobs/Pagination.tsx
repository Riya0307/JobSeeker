interface PaginationProps {
  page: number;
  count: number;
  pageSize?: number;
  onChange: (page: number) => void;
  ariaLabel?: string;
  disabled?: boolean;
}

export default function Pagination({ page, count, pageSize = 10, onChange, ariaLabel = "Job results pages", disabled = false }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(count / pageSize));
  if (pages <= 1) return null;
  return (
    <nav aria-label={ariaLabel} className="ws-divider mt-5 flex flex-wrap items-center justify-between gap-2 border-t pt-4">
      <button type="button" className="ws-button" disabled={disabled || page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
      <span className="ws-muted text-xs sm:text-sm">Page {page} of {pages}</span>
      <button type="button" className="ws-button" disabled={disabled || page >= pages} onClick={() => onChange(page + 1)}>Next</button>
    </nav>
  );
}
