import { Fragment } from 'react'

const segmenter = new Intl.Segmenter('th', { granularity: 'word' })

/** The concept's headline style: the last word wears the spectrum gradient (`h1 span`). Works for Thai via word segmentation. */
export function accentTitle(text: string) {
  const words = [...segmenter.segment(text.trim())]
  const last = words.findLastIndex(word => word.isWordLike)
  if (last <= 0) return text
  const head = words.slice(0, last).map(word => word.segment).join('')
  return <Fragment>{head}<span>{words.slice(last).map(word => word.segment).join('')}</span></Fragment>
}
