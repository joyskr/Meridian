import type { ChangeEvent } from 'react';

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search',
  disabled = false,
  label = 'Search'
}: {
  value: string;
  onChange(value: string): void;
  placeholder?: string;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <label className="search-input">
      <span className="search-input__label">{label}</span>
      <input
        className="text-input search-input__field"
        type="search"
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value)}
      />
    </label>
  );
}
