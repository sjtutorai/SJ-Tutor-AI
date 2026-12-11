import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Languages, Search, ChevronDown, Check, X, Globe, RotateCcw } from 'lucide-react';
import {
  WORLD_LANGUAGES,
  SUPPORTED_LANGUAGES,
  LanguageOption,
  getLanguageByCodeOrName,
} from '../services/languageService';

interface LanguageSelectorProps {
  value: string;
  onChange: (languageName: string) => void;
  disabled?: boolean;
  placeholder?: string;
  variant?: 'input' | 'settings';
  settingsDefaultLanguage?: string;
}

const SUPPORTED_CODES = new Set(SUPPORTED_LANGUAGES.map((l) => l.code));

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  value,
  onChange,
  disabled = false,
  placeholder = 'Select language',
  variant = 'input',
  settingsDefaultLanguage,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [openUpward, setOpenUpward] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const resolvedSelected = useMemo(
    () => getLanguageByCodeOrName(value || settingsDefaultLanguage || 'English'),
    [value, settingsDefaultLanguage]
  );

  // Close dropdown on click outside
  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, [isOpen]);

  // Focus search box and compute flip direction when opening
  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      return;
    }
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setOpenUpward(spaceBelow < 320 && spaceAbove > spaceBelow);
    }
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  // Pre-sorted remaining world languages (A-Z)
  const sortedOtherLanguages = useMemo(() => {
    return WORLD_LANGUAGES.filter((l) => !SUPPORTED_CODES.has(l.code)).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, []);

  // Filtered matches when searching
  const filteredLanguages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return WORLD_LANGUAGES;

    const startsWithMatches: LanguageOption[] = [];
    const containsMatches: LanguageOption[] = [];

    for (const lang of WORLD_LANGUAGES) {
      const nameL = lang.name.toLowerCase();
      const nativeL = lang.nativeName.toLowerCase();
      const codeL = lang.code.toLowerCase();
      const regionL = (lang.region || '').toLowerCase();
      const aliasesL = (lang.aliases || []).map((a) => a.toLowerCase());

      if (
        nameL.startsWith(q) ||
        nativeL.startsWith(q) ||
        codeL === q ||
        aliasesL.some((a) => a.startsWith(q))
      ) {
        startsWithMatches.push(lang);
      } else if (
        nameL.includes(q) ||
        nativeL.includes(q) ||
        codeL.includes(q) ||
        regionL.includes(q) ||
        aliasesL.some((a) => a.includes(q))
      ) {
        containsMatches.push(lang);
      }
    }

    return [...startsWithMatches, ...containsMatches];
  }, [query]);

  const hasExactMatch = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return WORLD_LANGUAGES.some(
      (l) =>
        l.name.toLowerCase() === q ||
        l.nativeName.toLowerCase() === q ||
        l.code.toLowerCase() === q
    );
  }, [query]);

  const handleSelect = (langName: string) => {
    onChange(langName);
    setIsOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredLanguages.length > 0) {
        handleSelect(filteredLanguages[0].name);
      } else if (query.trim()) {
        handleSelect(query.trim());
      }
    }
  };

  const isSelectedItem = (lang: LanguageOption) => {
    const current = (value || '').trim().toLowerCase();
    return (
      lang.name.toLowerCase() === current ||
      lang.code.toLowerCase() === current ||
      lang.name.toLowerCase() === resolvedSelected.name.toLowerCase()
    );
  };

  const isSettingsDefault = (langName: string) =>
    Boolean(
      settingsDefaultLanguage &&
        langName.trim().toLowerCase() === settingsDefaultLanguage.trim().toLowerCase()
    );

  const showResetToSettings =
    Boolean(settingsDefaultLanguage) &&
    !query.trim() &&
    (value || '').trim().toLowerCase() !== (settingsDefaultLanguage || '').trim().toLowerCase();

  const renderOptionRow = (lang: LanguageOption) => {
    const selected = isSelectedItem(lang);
    const isDefault = isSettingsDefault(lang.name);
    const showNative = lang.nativeName && lang.nativeName.toLowerCase() !== lang.name.toLowerCase();

    return (
      <button
        key={`${lang.code}-${lang.name}`}
        type="button"
        onClick={() => handleSelect(lang.name)}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-sm rounded-lg transition-colors cursor-pointer ${
          selected
            ? 'bg-primary-50 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300 font-semibold'
            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-base leading-none shrink-0" aria-hidden="true">
            {lang.flag}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="truncate">{lang.name}</span>
              {isDefault && (
                <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-700 shrink-0">
                  Settings
                </span>
              )}
            </div>
            {showNative && (
              <div className="text-[11px] text-slate-400 dark:text-slate-400 truncate">
                {lang.nativeName}
              </div>
            )}
          </div>
        </div>
        {selected && <Check className="w-4 h-4 text-primary-600 dark:text-primary-400 shrink-0" />}
      </button>
    );
  };

  const triggerClasses =
    variant === 'settings'
      ? 'w-full px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500/30 focus:border-primary-500 text-slate-800 dark:text-white text-sm flex items-center justify-between gap-2 transition-all cursor-pointer disabled:opacity-60'
      : 'w-full pl-9 pr-8 py-2 bg-slate-50 dark:bg-slate-800/90 hover:bg-slate-100/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 text-slate-900 dark:text-white text-sm flex items-center justify-between gap-2 transition-all cursor-pointer disabled:opacity-60 text-left';

  return (
    <div ref={containerRef} className="relative group">
      {variant === 'input' && (
        <Languages className="absolute left-3 top-2.5 w-4 h-4 text-slate-400 dark:text-slate-400 group-focus-within:text-primary-500 transition-colors pointer-events-none z-10" />
      )}

      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className={triggerClasses}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          <span className="text-sm leading-none shrink-0" aria-hidden="true">
            {resolvedSelected.flag}
          </span>
          <span className="truncate font-medium">
            {value ? resolvedSelected.name : placeholder}
          </span>
          {value &&
            resolvedSelected.nativeName &&
            resolvedSelected.nativeName.toLowerCase() !== resolvedSelected.name.toLowerCase() && (
              <span className="text-xs text-slate-400 dark:text-slate-400 truncate hidden sm:inline">
                ({resolvedSelected.nativeName})
              </span>
            )}
        </span>

        {variant === 'settings' && (
          <ChevronDown
            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-primary-500' : ''
            }`}
          />
        )}
      </button>

      {variant === 'input' && (
        <ChevronDown
          className={`absolute right-2.5 top-2.5 w-4 h-4 text-slate-400 pointer-events-none transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-primary-500' : ''
          }`}
        />
      )}

      {isOpen && (
        <div
          role="listbox"
          className={`absolute left-0 right-0 z-50 min-w-[240px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl shadow-slate-900/10 dark:shadow-black/50 overflow-hidden ${
            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          {/* Search Input Header */}
          <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60">
            <div className="relative flex items-center">
              <Search className="absolute left-2.5 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Search any world language..."
                className="w-full pl-8 pr-7 py-1.5 text-xs sm:text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/30 focus:border-primary-500"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="flex items-center justify-between mt-1.5 px-1 text-[10px] text-slate-400 dark:text-slate-400">
              <span className="flex items-center gap-1">
                <Globe className="w-3 h-3" />
                {query.trim()
                  ? `${filteredLanguages.length} match${filteredLanguages.length === 1 ? '' : 'es'}`
                  : `${WORLD_LANGUAGES.length}+ World Languages`}
              </span>
              {showResetToSettings && settingsDefaultLanguage && (
                <button
                  type="button"
                  onClick={() => handleSelect(settingsDefaultLanguage)}
                  className="flex items-center gap-1 text-primary-600 dark:text-primary-400 hover:underline font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  Use {settingsDefaultLanguage}
                </button>
              )}
            </div>
          </div>

          {/* Language List */}
          <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
            {query.trim() ? (
              <>
                {filteredLanguages.map((lang) => renderOptionRow(lang))}
                {!hasExactMatch && query.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleSelect(query.trim())}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-sm rounded-lg text-primary-700 dark:text-primary-300 bg-primary-50/70 dark:bg-primary-950/40 hover:bg-primary-100 dark:hover:bg-primary-950/70 transition-colors cursor-pointer mt-1"
                  >
                    <Globe className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      Use custom language: <strong>&ldquo;{query.trim()}&rdquo;</strong>
                    </span>
                  </button>
                )}
              </>
            ) : (
              <>
                {/* Popular & Indian Languages */}
                <div className="px-2.5 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Popular &amp; Regional Languages
                </div>
                {SUPPORTED_LANGUAGES.map((lang) => renderOptionRow(lang))}

                {/* All World Languages A-Z */}
                <div className="px-2.5 pt-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 border-t border-slate-100 dark:border-slate-800 mt-1.5">
                  All World Languages (A–Z)
                </div>
                {sortedOtherLanguages.map((lang) => renderOptionRow(lang))}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default LanguageSelector;
