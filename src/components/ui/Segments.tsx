import styles from './admin.module.css';

export interface SegmentsProps<T extends string> {
  label: string;
  options: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange(id: T): void;
}

/** A choice among two or three, all in view. */
export default function Segments<T extends string>({
  label,
  options,
  value,
  onChange,
}: SegmentsProps<T>) {
  return (
    <div className={styles.seg} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
