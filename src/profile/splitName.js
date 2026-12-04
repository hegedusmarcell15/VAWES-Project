const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null

/**
 * The name as a list of visible letters (grapheme clusters, so an emoji with a skin tone or an
 * accented letter stays whole). Spaces become no-break spaces so letter spans keep their width.
 */
export function splitName(name) {
  const text = String(name ?? '')
  const letters = segmenter ? Array.from(segmenter.segment(text), (part) => part.segment) : [...text]
  return letters.map((letter) => (letter === ' ' ? ' ' : letter))
}
