import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import { MapPin, Search } from 'lucide-react';
import { searchCities } from '../services/apiClient';
import { PRESET_CITIES } from '../services/storageService';
import type { SelectedLocation } from '../types/airwise';

interface CitySearchInputProps {
  selectedLocation: SelectedLocation;
  onSelectLocation: (loc: SelectedLocation) => void;
}

/**
 * Accessible ARIA combobox for global city search with keyboard arrow navigation
 * and quick preset buttons.
 */
export function CitySearchInput({
  selectedLocation,
  onSelectLocation,
}: CitySearchInputProps) {
  const inputId = useId();
  const listboxId = useId();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SelectedLocation[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const hits = await searchCities(trimmed);
        setResults(hits);
        setActiveIndex(hits.length > 0 ? 0 : -1);
        setOpen(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Search failed.');
        setResults([]);
        setActiveIndex(-1);
      } finally {
        setLoading(false);
      }
    }, 320);

    return () => window.clearTimeout(timer);
  }, [query]);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    if (value.trim().length < 2) {
      setResults([]);
      setActiveIndex(-1);
      setOpen(false);
      setError('');
    }
  };

  const handleChoose = (loc: SelectedLocation) => {
    onSelectLocation(loc);
    setQuery('');
    setResults([]);
    setActiveIndex(-1);
    setOpen(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open || results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && results[activeIndex]) {
      e.preventDefault();
      handleChoose(results[activeIndex]);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  const activeOptionId =
    open && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined;

  return (
    <div className="space-y-2.5">
      <div className="relative">
        <label htmlFor={inputId} className="block text-xs font-semibold text-slate-700">
          Search any city worldwide
        </label>
        <div className="relative mt-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            id={inputId}
            type="search"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Currently: ${selectedLocation.name}, ${selectedLocation.country}`}
            role="combobox"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={activeOptionId}
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-500"
          />
        </div>

        {loading && (
          <p className="mt-1 text-xs text-slate-600" role="status">
            Searching cities...
          </p>
        )}
        {error && (
          <p className="mt-1 text-xs text-rose-700" role="alert">
            {error}
          </p>
        )}

        {open && results.length > 0 && (
          <ul
            id={listboxId}
            role="listbox"
            aria-label="Matching cities"
            className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-300 bg-white shadow-lg"
          >
            {results.map((city, idx) => {
              const key = `${city.name}-${city.latitude}-${city.longitude}`;
              const isSelected = idx === activeIndex;
              return (
                <li
                  key={key}
                  id={`${listboxId}-opt-${idx}`}
                  role="option"
                  aria-selected={isSelected}
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => handleChoose(city)}
                    className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm ${
                      isSelected ? 'bg-teal-100' : 'hover:bg-teal-50'
                    }`}
                  >
                    <span className="font-medium text-slate-900">
                      {city.name}
                      {city.admin1 ? `, ${city.admin1}` : ''}
                    </span>
                    <span className="text-xs text-slate-600">
                      {city.country} · {city.timezone}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Preset cities">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          Presets:
        </span>
        {PRESET_CITIES.map((city) => {
          const active =
            city.name === selectedLocation.name &&
            Math.abs(city.latitude - selectedLocation.latitude) < 0.05;
          return (
            <button
              key={city.name}
              type="button"
              onClick={() => handleChoose(city)}
              aria-pressed={active}
              className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${
                active
                  ? 'border-teal-700 bg-teal-700 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {city.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
