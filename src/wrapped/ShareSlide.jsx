import { useEffect, useRef, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { toast } from '../toast.js'
import { loadCover } from './images.js'
import { drawShareCard } from './shareCard.js'
import { formatNumber } from './texts.js'
import { splitTime } from './wrapped.js'

export default function ShareSlide({ slide, data, colours, name, say, language }) {
  const canvasRef = useRef(null)
  const [file, setFile] = useState(null)
  const [failed, setFailed] = useState(false)
  const { hours, allMinutes } = splitTime(data.totalSeconds)

  useEffect(() => {
    let active = true
    const inHours = hours >= 3
    const amount = inHours ? hours : allMinutes
    const card = {
      year: data.year,
      name,
      lead: say('cardLead'),
      bigNumber: formatNumber(amount, language),
      unit: say(inHours ? 'hours' : 'minutes', amount),
      type: slide.when ? say(slide.when.id) : '',
      lists: [
        { title: say('cardSongs'), rows: slide.topSongs.map(({ song }) => ({ title: song.title, detail: song.artist })) },
        { title: say('cardArtists'), rows: slide.topArtists.map((artist) => ({ title: artist.name, detail: say('plays', artist.plays) })) },
      ].filter((list) => list.rows.length > 0),
    }
    // The other way round than the screen, so the picture stands out on it.
    const cardColours = { background: colours.pop, ink: colours.popInk, pop: colours.background, popInk: colours.ink }
    setFile(null)
    setFailed(false)
    loadCover(slide.topSongs[0]?.song.cover_url).then((cover) => {
      const canvas = canvasRef.current
      if (!active || !canvas) return
      drawShareCard(canvas, card, cover, cardColours)
      // Made ahead of time: browsers only allow sharing and copying right after the click.
      canvas.toBlob((blob) => {
        if (!active) return
        if (blob) setFile(new File([blob], `vawes-${data.year}.png`, { type: 'image/png' }))
        else setFailed(true)
      }, 'image/png')
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [slide, data, colours, name, say, language, hours, allMinutes])

  const canShare = Boolean(file && navigator.canShare?.({ files: [file] }))
  const canCopy = Boolean(window.ClipboardItem && navigator.clipboard?.write)

  const save = () => {
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 10000)
  }
  const share = async () => {
    try {
      await navigator.share({ files: [file] })
    } catch (error) {
      if (error.name !== 'AbortError') toast(say('shareFailed'), 'error')
    }
  }
  const copy = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })])
      toast(say('copied'))
    } catch {
      toast(say('shareFailed'), 'error')
    }
  }

  return (
    <>
      <h2 className="wr-lead wr-in">{say('shareTitle')}</h2>
      <canvas ref={canvasRef} className="wr-preview wr-in" role="img" aria-label={say('cardAlt', data.year)} />
      {failed && <p className="wr-small" role="alert">{say('cardFailed')}</p>}
      <div className="wr-actions wr-in">
        <button type="button" className="wr-button" disabled={!file} onClick={save}><Icon name="download" size={18} />{say('save')}</button>
        {canShare && <button type="button" className="wr-button" onClick={share}><Icon name="external" size={18} />{say('share')}</button>}
        {canCopy && <button type="button" className="wr-button" disabled={!file} onClick={copy}>{say('copy')}</button>}
      </div>
    </>
  )
}
