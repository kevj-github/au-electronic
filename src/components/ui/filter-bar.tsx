'use client'

import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'

interface FilterBarOption<T extends string> {
  value: T
  label: string
}

interface FilterBarProps<T extends string> {
  searchValue: string
  onSearchChange: (value: string) => void
  searchPlaceholder: string
  selectValue: T
  onSelectChange: (value: T) => void
  selectOptions: FilterBarOption<T>[]
  /** Accessible name for the select (it has no visible label). */
  selectLabel?: string
}

/** Search field + one filter select, laid out per the brief's filter row. */
export function FilterBar<T extends string>({
  searchValue,
  onSearchChange,
  searchPlaceholder,
  selectValue,
  onSelectChange,
  selectOptions,
  selectLabel = 'Filter',
}: FilterBarProps<T>) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <label className="relative block min-w-0 flex-1">
        <span className="sr-only">{searchPlaceholder}</span>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          className="pl-8"
        />
      </label>
      <NativeSelect
        value={selectValue}
        onChange={(e) => onSelectChange(e.target.value as T)}
        aria-label={selectLabel}
        className="w-full sm:w-col-wide"
      >
        {selectOptions.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </NativeSelect>
    </div>
  )
}
