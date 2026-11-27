import { useEffect, useMemo, useRef, useState } from 'react'

export interface SearchableOption {
  value: string
  label: string
  hint?: string
}

interface SearchableSelectProps {
  value: string
  options: SearchableOption[]
  placeholder?: string
  searchPlaceholder?: string
  disabled?: boolean
  loading?: boolean
  emptyLabel?: string
  onChange: (value: string) => void
}

export function SearchableSelect({
  value,
  options,
  placeholder = 'Selecionar…',
  searchPlaceholder = 'Pesquisar…',
  disabled = false,
  loading = false,
  emptyLabel = 'Nenhuma opção encontrada',
  onChange,
}: SearchableSelectProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  const selected = options.find((o) => o.value === value)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((o) => {
      const hay = `${o.label} ${o.value} ${o.hint || ''}`.toLowerCase()
      return hay.includes(q)
    })
  }, [options, query])

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false)
        setQuery('')
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [open])

  return (
    <div className={`search-select ${open ? 'open' : ''}`} ref={rootRef}>
      <button
        type="button"
        className="search-select-trigger field"
        disabled={disabled || loading}
        onClick={() => {
          if (disabled || loading) return
          setOpen((v) => !v)
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={selected ? '' : 'placeholder'}>
          {loading
            ? 'Carregando modelos…'
            : selected
              ? selected.label
              : placeholder}
        </span>
        <span className="search-select-caret" aria-hidden>
          ▾
        </span>
      </button>

      {open && !disabled && (
        <div className="search-select-menu" role="listbox">
          <div className="search-select-search">
            <input
              ref={inputRef}
              className="field"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
            />
          </div>
          <div className="search-select-list">
            {filtered.length === 0 ? (
              <div className="search-select-empty">{emptyLabel}</div>
            ) : (
              filtered.map((opt) => {
                const active = opt.value === value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={`search-select-option ${active ? 'active' : ''}`}
                    onClick={() => {
                      onChange(opt.value)
                      setOpen(false)
                      setQuery('')
                    }}
                  >
                    <span className="search-select-option-label">{opt.label}</span>
                    {opt.hint ? (
                      <span className="search-select-option-hint">{opt.hint}</span>
                    ) : opt.label !== opt.value ? (
                      <span className="search-select-option-hint mono">{opt.value}</span>
                    ) : null}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
