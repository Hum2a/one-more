import { createElement, memo } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { ArenaUnit, arenaUnitPropsEqual, unitAnimation, type ArenaUnitProps } from '../../src/components/combat'
import { createBattle } from '../../src/engine'
import type { Anim } from '../../src/ui/types'

/** Mount real combat cards. Identical props are presented through an unoptimised
 * control and the production memo comparator, measuring actual React renders.
 * No instrumentation is added to the shipping app or asset package. */
export function measureArenaRenders() {
  const battle = createBattle({ partyIds: ['joker', 'skull', 'panther', 'mona'], enemyIds: ['slime', 'jack-frost'], seed: 42 })
  const units = [...battle.party, ...battle.enemies]
  const choose = () => {}
  const initial: ArenaUnitProps[] = units.map((unit) => ({ unit, active: false, targetable: false, onSelect: choose, anim: null }))
  const anim: Anim = { actorUid: units[0].uid, targetUids: [units[4].uid], kind: 'attack', key: 1 }
  const contact = initial.map((props) => ({
    ...props, anim: unitAnimation(anim, props.unit.uid),
    popup: props.unit.uid === units[4].uid ? { label: '20', key: 1 } : undefined,
  }))

  function run(optimised: boolean) {
    const node = document.createElement('div')
    document.body.appendChild(node)
    const root = createRoot(node)
    let renders = 0
    function Card(props: ArenaUnitProps) {
      renders++
      // React.memo exposes the wrapped real view as .type, preserving the exact component.
      return <ArenaUnit.type {...props} />
    }
    const Component = optimised ? memo(Card, arenaUnitPropsEqual) : Card
    const draw = (items: ArenaUnitProps[]) => flushSync(() => root.render(
      items.map((props) => createElement(Component, { ...props, key: props.unit.uid })),
    ))
    try {
      draw(initial)
      const mount = renders
      draw(contact)
      const appear = renders - mount
      draw(initial)
      const expire = renders - mount - appear
      return { mount, appear, expire }
    } finally {
      flushSync(() => root.unmount())
      node.remove()
    }
  }

  return { control: run(false), optimised: run(true) }
}
