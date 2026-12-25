import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { artistNames } from '../artists.js'

export function ArtistLink({ id, children }) {
  if (!id) return children
  return <Link className="track-link" to={`/eloado/${encodeURIComponent(id)}`} onClick={(event) => event.stopPropagation()}>{children}</Link>
}

/** The artists of a song, each with a link to their own page. */
export function ArtistLinks({ artist }) {
  return artistNames(artist).map((name, index) => (
    <Fragment key={name}>{index > 0 && ', '}<ArtistLink id={name}>{name}</ArtistLink></Fragment>
  ))
}

export function AlbumLink({ id, children }) {
  if (!id) return children
  return <Link className="track-link" to={`/album/${encodeURIComponent(id)}`} onClick={(event) => event.stopPropagation()}>{children}</Link>
}
