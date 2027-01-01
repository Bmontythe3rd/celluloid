import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatLongDate, getTodayIso, MONTH_LONG } from '../utils/format';

interface DatePickerFieldProps {
  id?: string;
  value: string; // YYYY-MM-DD
  onChange: (isoDate: string) => void;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseIsoParts(isoDate: string): { year: number; month: number; day: number } {
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(isoDate.trim());
  if (match) {
    const year = Number.parseInt(match[1], 10);
    const month = Number.parseInt(match[2], 10) - 1;
    const day = Number.parseInt(match[3], 10);
    if (year >= 1900 && year <= 2100 && month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
}

export function DatePickerField({ id, value, onChange }: DatePickerFieldProps) {
  const [open, setOpen] = useState(false);
  const parsed = useMemo(() => parseIsoParts(value), [value]);
  const [viewYear, setViewYear] = useState(parsed.year);
  const [viewMonth, setViewMonth] = useState(parsed.month);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const todayIso = getTodayIso();
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    if (open) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
  }, [open, parsed.month, parsed.year]);

  useEffect(() => {
    if (!open) return;

    function handleMouseDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const yearOptions = useMemo(() => {
    const maxYear = Math.max(currentYear + 1, parsed.year, viewYear);
    const minYear = Math.min(1950, parsed.year, viewYear);
    const list: number[] = [];
    for (let y = maxYear; y >= minYear; y--) {
      list.push(y);
    }
    return list;
  }, [currentYear, parsed.year, viewYear]);

  const calendarCells = useMemo(() => {
    const firstDow = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const prevMonthYear = viewMonth === 0 ? viewYear - 1 : viewYear;
    const prevMonthIdx = viewMonth === 0 ? 11 : viewMonth - 1;
    const nextMonthYear = viewMonth === 11 ? viewYear + 1 : viewYear;
    const nextMonthIdx = viewMonth === 11 ? 0 : viewMonth + 1;

    const cells: Array<{ iso: string; day: number; outside: boolean }> = [];

    for (let i = firstDow - 1; i >= 0; i--) {
      const day = daysInPrevMonth - i;
      cells.push({
        iso: toIsoDate(prevMonthYear, prevMonthIdx, day),
        day,
        outside: true,
      });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({
        iso: toIsoDate(viewYear, viewMonth, day),
        day,
        outside: false,
      });
    }

    const totalCells = cells.length <= 35 ? 35 : 42;
    for (let day = 1; cells.length < totalCells; day++) {
      cells.push({
        iso: toIsoDate(nextMonthYear, nextMonthIdx, day),
        day,
        outside: true,
      });
    }

    return cells;
  }, [viewMonth, viewYear]);

  function stepMonth(delta: number) {
    let nextMonth = viewMonth + delta;
    let nextYear = viewYear;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear -= 1;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }
    if (nextYear >= 1900 && nextYear <= 2100) {
      setViewYear(nextYear);
      setViewMonth(nextMonth);
    }
  }

  function selectDate(iso: string) {
    onChange(iso);
    setOpen(false);
  }

  return (
    <div className="date-picker" ref={containerRef}>
      <button
        id={id}
        type="button"
        className={`date-picker-trigger ${open ? 'date-picker-trigger--open' : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="date-picker-trigger-left">
          <Calendar size={15} className="date-picker-icon" />
          <span className="date-picker-label">{formatLongDate(value)}</span>
        </span>
        <span className="date-picker-trigger-right">
          <span className="date-picker-iso mono">{value}</span>
          <ChevronDown size={14} />
        </span>
      </button>

      {open && (
        <div
          className="calendar-popover"
          role="dialog"
          aria-label="Choose watched date"
        >
          <div className="calendar-header">
            <button
              type="button"
              className="calendar-nav-btn"
              onClick={() => stepMonth(-1)}
              aria-label="Previous month"
            >
              <ChevronLeft size={15} />
            </button>

            <div className="calendar-selects">
              <select
                aria-label="Month"
                className="calendar-select"
                value={viewMonth}
                onChange={(e) => setViewMonth(Number.parseInt(e.target.value, 10))}
              >
                {MONTH_LONG.map((name, idx) => (
                  <option key={name} value={idx}>
                    {name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Year"
                className="calendar-select mono"
                value={viewYear}
                onChange={(e) => setViewYear(Number.parseInt(e.target.value, 10))}
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              className="calendar-nav-btn"
              onClick={() => stepMonth(1)}
              aria-label="Next month"
            >
              <ChevronRight size={15} />
            </button>
          </div>

          <div className="calendar-weekdays" aria-hidden="true">
            {WEEKDAYS.map((day) => (
              <span key={day} className="calendar-weekday mono">
                {day}
              </span>
            ))}
          </div>

          <div className="calendar-grid">
            {calendarCells.map((cell) => {
              const isSelected = cell.iso === value;
              const isToday = cell.iso === todayIso;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  className={`calendar-day mono ${cell.outside ? 'calendar-day--outside' : ''} ${
                    isToday ? 'calendar-day--today' : ''
                  } ${isSelected ? 'calendar-day--selected' : ''}`}
                  aria-label={formatLongDate(cell.iso)}
                  aria-pressed={isSelected}
                  onClick={() => selectDate(cell.iso)}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="calendar-footer">
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="calendar-quick-btn"
                onClick={() => selectDate(todayIso)}
              >
                Today
              </button>
              <button
                type="button"
                className="calendar-quick-btn"
                onClick={() => selectDate(getYesterdayIso())}
              >
                Yesterday
              </button>
            </div>
            <button
              type="button"
              className="calendar-quick-btn"
              onClick={() => setOpen(false)}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
