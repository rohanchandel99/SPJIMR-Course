import React, { useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Crosshair, MapPin, Search } from 'lucide-react';
import type { SavedLocation } from '../types/commute';

interface SuggestionItem {
  id: string;
  primaryText: string;
  secondaryText: string;
  saved?: SavedLocation;
  placePrediction?: google.maps.places.PlacePrediction;
}

interface PlaceAutocompleteInputProps {
  id: string;
  label: string;
  value: SavedLocation;
  savedLocations: SavedLocation[];
  onSelect: (loc: SavedLocation) => void;
  showGpsButton?: boolean;
  onUseGps?: () => void;
  gpsLoading?: boolean;
  hasMapsKey: boolean;
}

const PlacesLibBridge: React.FC<{
  onReady: (lib: google.maps.PlacesLibrary | null) => void;
}> = ({ onReady }) => {
  const lib = useMapsLibrary('places');
  useEffect(() => {
    onReady(lib);
  }, [lib, onReady]);
  return null;
};

export const PlaceAutocompleteInput: React.FC<PlaceAutocompleteInputProps> = ({
  id,
  label,
  value,
  savedLocations,
  onSelect,
  showGpsButton = false,
  onUseGps,
  gpsLoading = false,
  hasMapsKey,
}) => {
  const [placesLib, setPlacesLib] = useState<google.maps.PlacesLibrary | null>(null);
  const [query, setQuery] = useState(value.label);
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [placesError, setPlacesError] = useState<string | null>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastFetchedQueryRef = useRef<string>('');

  useEffect(() => {
    setQuery(value.label);
  }, [value.label, value.id]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();

    // Local saved matches always shown immediately
    const localMatches: SuggestionItem[] = savedLocations
      .filter((loc) =>
        !trimmed ||
        loc.label.toLowerCase().includes(trimmed.toLowerCase()) ||
        loc.address.toLowerCase().includes(trimmed.toLowerCase()) ||
        loc.city.toLowerCase().includes(trimmed.toLowerCase())
      )
      .slice(0, 5)
      .map((loc) => ({
        id: loc.id,
        primaryText: loc.label,
        secondaryText: `${loc.city} · ${loc.address}`,
        saved: loc,
      }));

    if (!hasMapsKey || !placesLib || trimmed.length < 3) {
      setSuggestions(localMatches);
      return;
    }

    if (lastFetchedQueryRef.current === trimmed) {
      return;
    }

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setPlacesError(null);
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const { suggestions: raw } =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: trimmed,
            sessionToken: sessionTokenRef.current,
            region: 'in',
            language: 'en',
          });
        lastFetchedQueryRef.current = trimmed;
        const remoteItems: SuggestionItem[] = (raw ?? [])
          .filter((s) => s.placePrediction)
          .slice(0, 5)
          .map((s) => ({
            id: s.placePrediction!.placeId,
            primaryText: s.placePrediction!.mainText?.text || s.placePrediction!.text.text,
            secondaryText: s.placePrediction!.secondaryText?.text || '',
            placePrediction: s.placePrediction!,
          }));

        setSuggestions([...localMatches.slice(0, 2), ...remoteItems]);
      } catch (err) {
        lastFetchedQueryRef.current = trimmed;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setPlacesError('Google Places quota reached — showing saved locations.');
        }
        setSuggestions(localMatches);
      } finally {
        setLoading(false);
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [query, open, hasMapsKey, placesLib, savedLocations]);

  const handleChoose = async (item: SuggestionItem) => {
    setOpen(false);
    if (item.saved) {
      setQuery(item.saved.label);
      onSelect(item.saved);
      return;
    }
    if (item.placePrediction) {
      setLoading(true);
      try {
        const place = item.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        sessionTokenRef.current = null; // End session after fetchFields per billing best practice
        const lat = place.location?.lat();
        const lng = place.location?.lng();
        if (typeof lat === 'number' && typeof lng === 'number') {
          const picked: SavedLocation = {
            id: `place-${item.id}`,
            label: place.displayName || item.primaryText,
            category: 'custom',
            address: place.formattedAddress || item.secondaryText || item.primaryText,
            city: item.secondaryText.split(',')[0] || 'Selected Place',
            coords: { lat, lng },
          };
          setQuery(picked.label);
          onSelect(picked);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setPlacesError('Could not load details for that place. Try a saved location.');
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div ref={containerRef} className="relative">
      {hasMapsKey && <PlacesLibBridge onReady={setPlacesLib} />}
      <div className="flex items-center justify-between mb-1.5">
        <label htmlFor={id} className="text-xs font-medium text-slate-700">
          {label}
        </label>
        {showGpsButton && onUseGps && (
          <button
            type="button"
            onClick={onUseGps}
            disabled={gpsLoading}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:text-[#115E59] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
            {gpsLoading ? 'Locating…' : 'Use GPS'}
          </button>
        )}
      </div>
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id={id}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Search place, landmark, or saved stop"
          autoComplete="off"
          className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] transition-colors"
        />
      </div>
      <p className="mt-1 text-[11px] text-slate-500 truncate">{value.address}</p>

      {open && (
        <div
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute z-30 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-y-auto thin-scroll"
        >
          {loading && (
            <div className="px-3 py-2 text-xs text-slate-500">Searching places…</div>
          )}
          {placesError && (
            <div className="px-3 py-2 text-xs text-amber-700 bg-amber-50 border-b border-amber-100">
              {placesError}
            </div>
          )}
          {suggestions.length === 0 && !loading && (
            <div className="px-3 py-3 text-xs text-slate-500">
              No matching locations. Type 3+ characters to search or pick a saved stop.
            </div>
          )}
          {suggestions.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleChoose(item)}
              className="w-full text-left px-3 py-2.5 hover:bg-slate-50 flex items-start gap-2.5 border-b border-slate-100 last:border-b-0 transition-colors cursor-pointer"
            >
              <MapPin className={`w-4 h-4 mt-0.5 shrink-0 ${item.saved ? 'text-[#0F766E]' : 'text-slate-400'}`} />
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-900 truncate">
                  {item.primaryText}
                  {item.saved && (
                    <span className="ml-1.5 text-[11px] font-normal text-slate-500">· Saved</span>
                  )}
                </div>
                <div className="text-xs text-slate-500 truncate">{item.secondaryText}</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
