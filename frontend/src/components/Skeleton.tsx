/** Bloque de carga con animación de pulso, para sustituir textos de «Cargando…». */
export default function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-lg bg-white/10 ${className}`} />
}
