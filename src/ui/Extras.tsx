/* ==========================================================================
   EXTRAS
   - Menu       : a "⋯" or labelled button that opens a small list of actions
   - TagInput   : type names, Enter adds each as a chip (funders)
   - ChipPicker : choose several options by tapping chips (funders, countries…)
   - Notice     : a coloured message strip (info / warning / danger / success)
   ========================================================================== */
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '@/lib/cx';
import s from './Extras.module.css';

export interface MenuItem {
  label: ReactNode;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  hidden?: boolean;
}

/**
 * Dropdown menu. The list is drawn in a "portal" on top of the whole page and
 * placed under its button with fixed coordinates, so it is never cut off by a
 * card or by the page edge (it flips to the other side when there is no room).
 */
export function Menu({ trigger, items, align = 'left', label }: { trigger: ReactNode; items: MenuItem[]; align?: 'left' | 'right'; label: string }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const ref = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Work out where to draw the menu each time it opens (and on scroll / resize).
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      const width = 240;
      let left = align === 'right' ? r.right - width : r.left;
      left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
      const h = menuRef.current?.offsetHeight ?? 0;
      const below = r.bottom + 6;
      const top = below + h > window.innerHeight - 8 && r.top - h - 6 > 8 ? r.top - h - 6 : below;
      setPos({ top, left });
    };
    place();
    requestAnimationFrame(place);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, align]);

  // close on outside click / Escape
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !menuRef.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const visible = items.filter((i) => !i.hidden);
  if (!visible.length) return null;

  return (
    <>
      <span ref={ref} className={s.menuWrap} onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={label}>
        {trigger}
      </span>
      {open &&
        createPortal(
          <div ref={menuRef} className={s.menu} role="menu" style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}>
            {visible.map((i, n) => (
              <button
                key={n}
                role="menuitem"
                className={cx(s.menuItem, i.danger && s.menuDanger)}
                onClick={() => {
                  setOpen(false);
                  i.onSelect();
                }}
              >
                {i.icon}
                <span>{i.label}</span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

/**
 * Free-text list input: type a name and press Enter (or comma) to add it as a chip.
 * Suggestions (e.g. funders already in the system) appear while typing, but any
 * new name is accepted. Used for funders.
 */
export function TagInput({
  value,
  onChange,
  suggestions = [],
  placeholder,
  label,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  label: string;
}) {
  const [text, setText] = useState('');
  const id = useId();
  const add = (raw: string) => {
    const name = raw.trim().replace(/,$/, '').trim();
    if (!name) return;
    if (!value.some((v) => v.toLowerCase() === name.toLowerCase())) onChange([...value, name]);
    setText('');
  };
  return (
    <div className={s.tagInput}>
      {value.map((v) => (
        <span key={v} className={s.tag}>
          {v}
          <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter((x) => x !== v))}>
            ×
          </button>
        </span>
      ))}
      <input
        aria-label={label}
        list={id}
        value={text}
        placeholder={value.length ? '' : placeholder}
        onChange={(e) => {
          if (e.target.value.endsWith(',')) add(e.target.value);
          else setText(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add(text);
          } else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={() => add(text)}
      />
      <datalist id={id}>
        {suggestions
          .filter((x) => !value.includes(x))
          .map((x) => (
            <option key={x} value={x} />
          ))}
      </datalist>
    </div>
  );
}

export function ChipPicker<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: ReactNode }[];
  value: T[];
  onChange: (v: T[]) => void;
  label: string;
}) {
  const toggle = (v: T) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return (
    <div className={s.chips} role="group" aria-label={label}>
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button type="button" key={o.value} className={cx(s.chip, on && s.chipOn)} aria-pressed={on} onClick={() => toggle(o.value)}>
            {on ? '✓ ' : ''}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Notice({ tone = 'info', title, children }: { tone?: 'info' | 'warn' | 'danger' | 'ok'; title?: ReactNode; children?: ReactNode }) {
  return (
    <div className={cx(s.notice, s[`n_${tone}`])} role={tone === 'danger' ? 'alert' : 'status'}>
      {title && <b>{title}</b>}
      {children && <div>{children}</div>}
    </div>
  );
}
