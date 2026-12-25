import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PlayerLobbyPanel } from './PlayerLobbyPanel'

describe('standalone multiplayer entry', () => {
  it('defaults disabled and does not render any pretend room, queue or friends', () => {
    const markup = renderToStaticMarkup(<PlayerLobbyPanel />)
    expect(markup).toContain('Online multiplayer is unavailable')
    expect(markup).toMatch(/disabled=""[^>]*>Create room/)
    expect(markup).toMatch(/disabled=""[^>]*>Find opponent/)
    expect(markup).not.toMatch(/Room code \(share privately\)|Searching for a compatible opponent|Showing online|Match confirmed by server/)
  })
})
