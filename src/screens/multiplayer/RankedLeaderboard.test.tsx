import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RankedLeaderboard, RankedStandingView } from './RankedLeaderboard'
import type { RankedView } from '../../multiplayer/rankedClient'

describe('ranked leaderboard views',()=>{
  it('is unavailable with no adapter and shows no invented ranks',()=>{
    const html=renderToStaticMarkup(<RankedLeaderboard/>);expect(html).toContain('Online rankings are unavailable');expect(html).not.toContain('<table')
  })
  it('renders actual verified records, accessible table and distinct locked rewards',()=>{
    const record={rating:1317,tier:'gold' as const,played:3,wins:2,losses:1,draws:0}
    const view:RankedView={season:{id:'one',closed:false},scope:'friends',rows:[{...record,position:1,displayName:'<Aster>',isViewer:true}],ownRecord:record,rewards:['first-ranked-victory']}
    const html=renderToStaticMarkup(<RankedStandingView view={view}/>);expect(html).toContain('Friends rankings');expect(html).toContain('&lt;Aster&gt; (you)');expect(html).toContain('1317');expect(html).toContain('Ranked victor · Unlocked');expect(html).toContain('Gold season · Locked');expect(html).not.toContain('<Aster>')
    expect(renderToStaticMarkup(<RankedStandingView view={{...view,rows:[],ownRecord:null}}/>)).toContain('No eligible players')
  })
})
