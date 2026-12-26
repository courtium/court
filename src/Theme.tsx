import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react"

type Theme = "light" | "dark"

const STORAGE_KEY = "courtium-theme"
const ThemeContext = createContext<{ theme: Theme; toggleTheme: () => void } | null>(null)

function readPreference(): Theme | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved === "light" || saved === "dark" ? saved : null
  } catch (error) {
    console.error("Could not read theme preference:", error)
    return null
  }
}

function systemTheme(): Theme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<Theme | null>(readPreference)
  const [system, setSystem] = useState<Theme>(systemTheme)
  const theme = preference ?? system

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
  }, [theme])

  useLayoutEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const onSystemChange = () => setSystem(systemTheme())
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) setPreference(readPreference())
    }
    media.addEventListener("change", onSystemChange)
    window.addEventListener("storage", onStorage)
    return () => {
      media.removeEventListener("change", onSystemChange)
      window.removeEventListener("storage", onStorage)
    }
  }, [])

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light"
    setPreference(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch (error) {
      console.error("Could not save theme preference:", error)
    }
  }

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>
}

export function ThemeToggle() {
  const context = useContext(ThemeContext)
  if (!context) throw new Error("ThemeToggle must be used within ThemeProvider")
  const next = context.theme === "light" ? "dark" : "light"
  return (
    <button type="button" className="theme-toggle" onClick={context.toggleTheme} aria-label={`Switch to ${next} theme`}>
      <span aria-hidden="true">{next === "dark" ? "☾" : "☀"}</span>
      <span>{next === "dark" ? "Dark" : "Light"}</span>
    </button>
  )
}
