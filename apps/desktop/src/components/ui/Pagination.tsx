const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const

export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number]

interface PaginationProps {
  page: number
  pageSize: PageSize
  totalItems: number
  itemLabel: string
  onPageChange: (page: number) => void
  onPageSizeChange: (size: PageSize) => void
}

function pageWindow(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)

  const items: Array<number | 'ellipsis'> = [1]
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)

  if (start > 2) items.push('ellipsis')
  for (let p = start; p <= end; p += 1) items.push(p)
  if (end < total - 1) items.push('ellipsis')
  items.push(total)
  return items
}

export function Pagination({
  page,
  pageSize,
  totalItems,
  itemLabel,
  onPageChange,
  onPageSizeChange,
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize) || 1)
  const currentPage = Math.min(Math.max(1, page), totalPages)
  const from = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1
  const to = Math.min(currentPage * pageSize, totalItems)
  const pages = pageWindow(currentPage, totalPages)

  return (
    <div className="table-footer">
      <span>
        Exibindo {from}–{to} de {totalItems} {itemLabel}
      </span>
      <div className="pagination-controls">
        <label className="pagination-field">
          <span>Itens por página</span>
          <select
            className="pagination-select"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value) as PageSize)}
            aria-label="Itens por página"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
        <label className="pagination-field">
          <span>Página</span>
          <select
            className="pagination-select"
            value={currentPage}
            onChange={(e) => onPageChange(Number(e.target.value))}
            aria-label="Escolher página"
          >
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <span>de {totalPages}</span>
        </label>
        <div className="pagination">
          <button
            type="button"
            className="page-btn page-btn-nav"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage <= 1}
          >
            Retroceder
          </button>
          {pages.map((item, index) =>
            item === 'ellipsis' ? (
              <span key={`ellipsis-${index}`} className="page-ellipsis">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                className={`page-btn ${item === currentPage ? 'current' : ''}`}
                onClick={() => onPageChange(item)}
                aria-current={item === currentPage ? 'page' : undefined}
              >
                {item}
              </button>
            ),
          )}
          <button
            type="button"
            className="page-btn page-btn-nav"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage >= totalPages}
          >
            Avançar
          </button>
        </div>
      </div>
    </div>
  )
}
