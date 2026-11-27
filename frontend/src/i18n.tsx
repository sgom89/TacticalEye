import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { EN } from './i18n.en'

export type Lang = 'es' | 'en'

const STORAGE_KEY = 'te-lang'

interface I18nContextValue {
  lang: Lang
  /** Código BCP-47 para formatear fechas y números (es-ES / en-GB). */
  locale: string
  setLang: (lang: Lang) => void
  /**
   * `t` traduce una cadena fuente escrita en español; en inglés usa el diccionario.
   * `context` permite desambiguar cadenas idénticas con distinto significado
   * (p. ej. «G» = partidos ganados en una tabla o = goles en la ficha de jugador).
   */
  t: (
    source: string,
    params?: Record<string, string | number>,
    context?: string,
  ) => string
}

const I18nContext = createContext<I18nContextValue | null>(null)

const TITLES: Record<Lang, string> = {
  es: 'TacticalEye — Análisis táctico',
  en: 'TacticalEye — Tactical analysis',
}

/** Idioma inicial: preferencia guardada o el del navegador. */
function detectLang(): Lang {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'es' || stored === 'en') return stored
  } catch {
    /* sin almacenamiento disponible */
  }
  const nav = typeof navigator !== 'undefined' ? navigator.language : 'es'
  return nav.toLowerCase().startsWith('es') ? 'es' : 'en'
}

function interpolate(text: string, params?: Record<string, string | number>) {
  if (!params) return text
  return text.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in params ? String(params[key]) : match,
  )
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(detectLang)

  useEffect(() => {
    document.documentElement.lang = lang
    document.title = TITLES[lang]
  }, [lang])

  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      /* sin almacenamiento disponible */
    }
  }, [])

  const t = useCallback(
    (source: string, params?: Record<string, string | number>, context?: string) => {
      if (lang === 'es') return interpolate(source, params)
      const key = context ? `${context}::${source}` : source
      const template = EN[key] ?? EN[source] ?? source
      return interpolate(template, params)
    },
    [lang],
  )

  const locale = lang === 'es' ? 'es-ES' : 'en-GB'

  const value = useMemo(() => ({ lang, locale, setLang, t }), [lang, locale, setLang, t])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const context = useContext(I18nContext)
  if (!context) throw new Error('useI18n must be used within I18nProvider')
  return context
}

/** Atajo cuando solo se necesita traducir. */
export function useT() {
  return useI18n().t
}

const OPTIONS: Array<{ value: Lang; label: string; aria: string }> = [
  { value: 'es', label: 'ES', aria: 'Español' },
  { value: 'en', label: 'EN', aria: 'English' },
]

/** Conmutador de idioma: español o inglés. */
export function LanguageToggle() {
  const { lang, setLang } = useI18n()
  return (
    <div className="no-print glass inline-flex rounded-xl p-1 text-xs">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => setLang(option.value)}
          aria-pressed={lang === option.value}
          aria-label={option.aria}
          className={`rounded-lg px-2.5 py-1.5 font-semibold transition ${
            lang === option.value
              ? 'bg-emerald-400/15 text-emerald-200'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
