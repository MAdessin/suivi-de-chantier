import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Plus, Search, X } from 'lucide-react';
import { matchesSearchTokens } from '../lib/domain';

export interface SearchableComboboxProps<T> {
  items: T[];
  value: string | number | null;
  onChange: (item: T | null) => void;
  getKey: (item: T) => string | number;
  getLabel: (item: T) => string;
  getSearchText: (item: T) => string;
  renderOption?: (item: T, state: { active: boolean; selected: boolean }) => React.ReactNode;
  scoreItem?: (item: T, query: string) => number;
  placeholder?: string;
  emptyText?: string;
  allowClear?: boolean;
  disabled?: boolean;
  maxResults?: number;
  onCreateNew?: (query: string) => void;
  createNewLabel?: (query: string) => string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  ariaLabel?: string;
  compact?: boolean;
  autoFocus?: boolean;
}

export function SearchableCombobox<T>({
  items,
  value,
  onChange,
  getKey,
  getLabel,
  getSearchText,
  renderOption,
  scoreItem,
  placeholder = 'Taper pour rechercher…',
  emptyText = 'Aucun résultat.',
  allowClear = true,
  disabled = false,
  maxResults = 60,
  onCreateNew,
  createNewLabel,
  inputRef: externalRef,
  ariaLabel,
  compact = false,
  autoFocus = false,
}: SearchableComboboxProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const internalInputRef = useRef<HTMLInputElement>(null);
  const inputElRef = externalRef || internalInputRef;

  const selectedItem = useMemo(
    () => items.find((it) => String(getKey(it)) === String(value ?? '')) || null,
    [items, getKey, value]
  );

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});

  const filteredItems = useMemo(() => {
    const q = query.trim();
    const matched = q ? items.filter((it) => matchesSearchTokens(getSearchText(it), q)) : items;
    if (scoreItem && q) {
      return matched
        .slice()
        .sort((a, b) => scoreItem(b, q) - scoreItem(a, q))
        .slice(0, maxResults);
    }
    return matched.slice(0, maxResults);
  }, [items, query, getSearchText, scoreItem, maxResults]);

  const showCreateAction = Boolean(onCreateNew);
  const totalNavigable = filteredItems.length + (showCreateAction ? 1 : 0);

  useEffect(() => {
    if (!open) return;
    setHighlightIndex(0);
  }, [open, query]);

  const updateMenuPosition = () => {
    const anchor = containerRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    const openUp = spaceBelow < 240 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(160, Math.min(340, openUp ? spaceAbove : spaceBelow));
    const width = Math.max(rect.width, 280);
    const left = Math.min(rect.left, Math.max(8, window.innerWidth - width - 8));

    setMenuStyle({
      position: 'fixed',
      left,
      width: Math.min(width, window.innerWidth - 16),
      maxHeight,
      ...(openUp
        ? { bottom: window.innerHeight - rect.top + 4, top: 'auto' }
        : { top: rect.bottom + 4, bottom: 'auto' }),
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updateMenuPosition();
    const onScrollOrResize = () => updateMenuPosition();
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open, filteredItems.length]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !containerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [open]);

  useEffect(() => {
    if (!open || !menuRef.current) return;
    const activeEl = menuRef.current.querySelector(`[data-option-index="${highlightIndex}"]`);
    if (activeEl instanceof HTMLElement) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightIndex, open]);

  const selectItem = (item: T | null) => {
    onChange(item);
    setOpen(false);
    setQuery('');
  };

  const triggerCreate = () => {
    const q = query.trim();
    setOpen(false);
    setQuery('');
    onCreateNew?.(q);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (totalNavigable > 0) {
        setHighlightIndex((i) => (i + 1) % totalNavigable);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (totalNavigable > 0) {
        setHighlightIndex((i) => (i - 1 + totalNavigable) % totalNavigable);
      }
    } else if (e.key === 'Enter') {
      if (!open) return;
      e.preventDefault();
      e.stopPropagation();
      if (highlightIndex < filteredItems.length) {
        selectItem(filteredItems[highlightIndex]);
      } else if (showCreateAction) {
        triggerCreate();
      }
    } else if (e.key === 'Escape') {
      if (!open) return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      setQuery('');
    } else if (e.key === 'Tab') {
      if (open) {
        setOpen(false);
        setQuery('');
      }
    }
  };

  const displayValue = open ? query : selectedItem ? getLabel(selectedItem) : '';
  const createText = createNewLabel
    ? createNewLabel(query.trim())
    : query.trim()
      ? `Créer "${query.trim()}"`
      : 'Créer un nouvel élément';

  return (
    <div
      ref={containerRef}
      className={`combobox ${compact ? 'is-compact' : ''} ${open ? 'is-open' : ''}`}
    >
      <div className="combobox-control">
        <Search size={compact ? 13 : 14} className="combobox-icon" aria-hidden="true" />
        <input
          ref={inputElRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-label={ariaLabel || placeholder}
          autoFocus={autoFocus}
          disabled={disabled}
          className={`input combobox-input ${compact ? 'is-compact' : ''}`}
          placeholder={selectedItem && open ? getLabel(selectedItem) : placeholder}
          value={displayValue}
          onFocus={() => {
            if (!disabled) {
              setOpen(true);
              setQuery('');
            }
          }}
          onClick={() => {
            if (!disabled && !open) {
              setOpen(true);
              setQuery('');
            }
          }}
          onChange={(e) => {
            if (!open) setOpen(true);
            setQuery(e.target.value);
          }}
          onKeyDown={handleKeyDown}
        />
        <div className="combobox-actions">
          {allowClear && selectedItem && !disabled && (
            <button
              type="button"
              className="combobox-clear"
              title="Effacer la sélection"
              aria-label="Effacer la sélection"
              onMouseDown={(e) => {
                e.preventDefault();
                selectItem(null);
              }}
            >
              <X size={13} />
            </button>
          )}
          <button
            type="button"
            className="combobox-toggle"
            tabIndex={-1}
            disabled={disabled}
            aria-label={open ? 'Fermer la liste' : 'Ouvrir la liste'}
            onMouseDown={(e) => {
              e.preventDefault();
              if (disabled) return;
              if (open) {
                setOpen(false);
                setQuery('');
              } else {
                setOpen(true);
                setQuery('');
                inputElRef.current?.focus();
              }
            }}
          >
            <ChevronDown size={14} />
          </button>
        </div>
      </div>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            className="combobox-menu"
            style={menuStyle}
            role="listbox"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {filteredItems.length === 0 ? (
              <div className="combobox-empty">{emptyText}</div>
            ) : (
              filteredItems.map((item, idx) => {
                const key = getKey(item);
                const selected = Boolean(selectedItem && String(getKey(selectedItem)) === String(key));
                const active = idx === highlightIndex;
                return (
                  <button
                    key={String(key)}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    data-option-index={idx}
                    className={`combobox-option ${active ? 'is-highlighted' : ''} ${selected ? 'is-selected' : ''}`}
                    onMouseEnter={() => setHighlightIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectItem(item);
                    }}
                  >
                    {renderOption ? (
                      renderOption(item, { active, selected })
                    ) : (
                      <span>{getLabel(item)}</span>
                    )}
                  </button>
                );
              })
            )}

            {showCreateAction && (
              <button
                type="button"
                data-option-index={filteredItems.length}
                className={`combobox-create ${highlightIndex === filteredItems.length ? 'is-highlighted' : ''}`}
                onMouseEnter={() => setHighlightIndex(filteredItems.length)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  triggerCreate();
                }}
              >
                <Plus size={14} />
                <span>{createText}</span>
              </button>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
