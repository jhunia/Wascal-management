/* ==========================================================================
   EXTRAS
   - Menu       : a "⋯" or labelled button that opens a small list of actions
   - ChipPicker : choose several options by tapping chips (funders, countries…)
   - Notice     : a coloured message strip (info / warning / danger / success)
   ========================================================================== */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import s from './Extras.module.css';

export interface MenuItem {
  label: ReactNode;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  hidden?: boolean;
}

export function Menu({ trigger, items, align = 'right', label }: { trigger: ReactNode; items: MenuItem[]; align?: 'left' | 'right'; label: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // close on outside click / Escape
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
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
    <div className={s.menuWrap} ref={ref}>
      <span onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={label}>
        {trigger}
      </span>
      {open && (
        <div className={cx(s.menu, align === 'left' && s.menuLeft)} role="menu">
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
        </div>
      )}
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
