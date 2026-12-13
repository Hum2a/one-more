import { useEffect, useState, type ReactNode } from 'react'

interface Props {
  src: string | null | undefined
  alt?: string
  className?: string
  children: ReactNode
}

/**
 * Renders official art when `src` is present and loads; otherwise the SVG/children fallback.
 * Failed loads flip to the fallback automatically (per-asset).
 */
export function P5ArtImage({ src, alt = '', className, children }: Props) {
  const [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [src])
  const showArt = !!src && !failed

  if (!showArt) return <>{children}</>

  return (
    <img
      className={className}
      src={src}
      alt={alt}
      draggable={false}
      onError={() => setFailed(true)}
    />
  )
}
