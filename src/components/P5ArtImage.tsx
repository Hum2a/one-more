import { useEffect, useState } from 'react'

interface Props {
  src: string | null | undefined
  alt?: string
  className?: string
  loading?: 'eager' | 'lazy'
  fetchPriority?: 'high' | 'low' | 'auto'
}

/**
 * Renders a licensed image when `src` loads. Otherwise a neutral empty frame —
 * never a drawn character.
 */
export function P5ArtImage({ src, alt = '', className, loading = 'eager', fetchPriority = 'auto' }: Props) {
  const [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [src])
  const showArt = !!src && !failed

  if (!showArt) return <span className={`art-frame ${className ?? ''}`} aria-hidden="true" />

  return (
    <img
      className={className}
      src={src}
      alt={alt}
      draggable={false}
      loading={loading}
      decoding="async"
      fetchPriority={fetchPriority}
      onError={() => setFailed(true)}
    />
  )
}
