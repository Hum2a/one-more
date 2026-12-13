// Original SVG sprite art drawn in code — stylised masked figures and emblem
// creatures. Official licensed art (when pulled) replaces these via P5ArtImage;
// without the art package key the SVGs remain the only presentation.
import { P5ArtImage } from './P5ArtImage'
import { resolvePartyPortrait, resolvePersonaArt } from '../lib/p5Art'

interface SpriteProps { defId: string; accent: string; glyph: string; persona?: string }

const HAIR: Record<string, string> = {
  joker: '#15151c', skull: '#f2d13c', panther: '#f2d13c', mona: '#15151c',
  fox: '#274b8f', queen: '#5a3a2a', noir: '#e8b4c8', crow: '#8a6a4a',
}
const COAT: Record<string, string> = {
  joker: '#1b1b24', skull: '#23232e', panther: '#a30d1d', mona: '#1b1b24',
  fox: '#243447', queen: '#23232e', noir: '#3a2438', crow: '#e8e4da',
}

function Weapon({ defId, accent }: { defId: string; accent: string }) {
  switch (defId) {
    case 'joker': return <path d="M78 62 L96 44 L92 66 L80 72 Z" fill="#cfd6e4" stroke="#111" strokeWidth="2" />
    case 'skull': return <path d="M74 78 L98 34" stroke="#9aa3b2" strokeWidth="7" strokeLinecap="round" />
    case 'panther': return <path d="M76 58 Q98 70 92 96 Q88 108 78 104" fill="none" stroke={accent} strokeWidth="4" strokeLinecap="round" />
    case 'mona': return <path d="M76 66 L98 50 L94 70 L78 74 Z" fill="#cfd6e4" stroke="#111" strokeWidth="2" />
    case 'fox': return <path d="M72 84 L100 30" stroke="#dfe9ff" strokeWidth="4" strokeLinecap="round" />
    case 'queen': return <><circle cx="82" cy="66" r="11" fill="none" stroke={accent} strokeWidth="5" /><circle cx="70" cy="80" r="9" fill="none" stroke={accent} strokeWidth="5" /></>
    case 'noir': return <path d="M76 82 L96 36 L104 44 L86 88 Z" fill="#b8c2d4" stroke="#111" strokeWidth="2" />
    case 'crow': return <path d="M74 80 L98 38" stroke="#e8c87a" strokeWidth="5" strokeLinecap="round" />
    default: return null
  }
}

export function ThiefSprite({ defId, accent }: SpriteProps) {
  const hair = HAIR[defId] ?? '#222'
  const coat = COAT[defId] ?? '#22222c'
  const isMona = defId === 'mona'
  const art = resolvePartyPortrait(defId)
  return (
    <P5ArtImage src={art} className="sprite-img" alt="">
      <svg className="sprite-svg" viewBox="0 0 110 130" role="img" aria-hidden="true">
        <ellipse cx="52" cy="122" rx="30" ry="6" fill="rgba(0,0,0,0.45)" />
        {isMona && <path d="M78 104 Q104 100 100 76" fill="none" stroke="#15151c" strokeWidth="7" strokeLinecap="round" />}
        <path d="M38 118 L44 84 L52 84 L50 118 Z" fill="#14141c" />
        <path d="M58 118 L56 84 L64 84 L72 118 Z" fill="#1d1d28" />
        <path d="M30 92 L38 44 Q54 34 70 44 L80 92 L64 98 L54 76 L44 98 Z" fill={coat} stroke="#0a0a10" strokeWidth="2.5" />
        <path d="M44 46 L54 70 L64 46 L58 42 L54 52 L50 42 Z" fill={accent} />
        <path d="M36 52 L20 78" stroke={coat} strokeWidth="10" strokeLinecap="round" />
        <path d="M70 52 L82 66" stroke={coat} strokeWidth="10" strokeLinecap="round" />
        <Weapon defId={defId} accent={accent} />
        <circle cx="54" cy="30" r="17" fill={isMona ? '#15151c' : '#f0c8a8'} stroke="#0a0a10" strokeWidth="2" />
        {isMona ? (
          <>
            <path d="M40 20 L36 4 L50 14 Z" fill="#15151c" /><path d="M68 20 L72 4 L58 14 Z" fill="#15151c" />
            <ellipse cx="54" cy="36" rx="10" ry="7" fill="#fff" />
            <circle cx="47" cy="28" r="3.4" fill="#35c4ff" /><circle cx="61" cy="28" r="3.4" fill="#35c4ff" />
            <path d="M42 46 Q54 54 66 46 L63 56 Q54 60 45 56 Z" fill="#ffd60a" />
          </>
        ) : (
          <>
            <path d="M36 30 Q34 8 54 8 Q74 8 72 30 Q66 16 54 18 Q42 16 36 30 Z" fill={hair} />
            {defId === 'panther' && <><path d="M38 16 Q26 44 34 66" stroke={hair} strokeWidth="9" fill="none" strokeLinecap="round" /><path d="M70 16 Q82 44 74 66" stroke={hair} strokeWidth="9" fill="none" strokeLinecap="round" /></>}
            {defId === 'noir' && <path d="M38 14 Q54 2 70 14 L66 24 Q54 16 42 24 Z" fill="#2a1a2e" />}
            <path d="M38 28 Q54 20 70 28 Q68 40 54 41 Q40 40 38 28 Z" fill={defId === 'crow' ? '#c62828' : '#f5f2ea'} stroke="#0a0a10" strokeWidth="1.6" />
            <ellipse cx="46" cy="31" rx="4.6" ry="2.4" fill="#111" />
            <ellipse cx="62" cy="31" rx="4.6" ry="2.4" fill="#111" />
          </>
        )}
      </svg>
    </P5ArtImage>
  )
}

function ShadowShape({ defId, accent }: { defId: string; accent: string }) {
  const dark = '#17171f'
  switch (defId) {
    case 'pixie': case 'high-pixie': return (<>
      <ellipse cx="24" cy="46" rx="20" ry="10" fill="#dff6ff" opacity="0.75" transform="rotate(-28 24 46)" />
      <ellipse cx="86" cy="46" rx="20" ry="10" fill="#dff6ff" opacity="0.75" transform="rotate(28 86 46)" />
      <path d="M42 66 L55 34 L68 66 L76 104 L34 104 Z" fill={accent} stroke={dark} strokeWidth="2.5" />
      <circle cx="55" cy="28" r="14" fill="#f0c8a8" stroke={dark} strokeWidth="2" />
      <path d="M41 26 Q44 10 55 12 Q66 10 69 26 Q60 17 55 20 Q48 17 41 26Z" fill="#d94f70" />
      <circle cx="50" cy="29" r="2" fill="#111" /><circle cx="60" cy="29" r="2" fill="#111" />
    </>)
    case 'jack-o-lantern': case 'pyro-jack': return (<>
      <path d="M38 76 L72 76 L78 112 L32 112 Z" fill={dark} />
      <circle cx="55" cy="48" r="30" fill="#f07d12" stroke={dark} strokeWidth="3" />
      <path d="M55 18 Q58 6 70 6" stroke="#3d7a2a" strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M38 42 L48 36 L48 50 Z M72 42 L62 36 L62 50 Z" fill="#ffe082" />
      <path d="M36 60 Q55 76 74 60 L68 70 L60 62 L52 72 L44 62 Z" fill="#ffe082" />
      <circle cx="86" cy="82" r="11" fill="#ffb300" opacity="0.9" /><circle cx="86" cy="82" r="5" fill="#fff3b0" />
    </>)
    case 'jack-frost': return (<>
      <circle cx="55" cy="58" r="34" fill="#eaf7ff" stroke={dark} strokeWidth="3" />
      <path d="M28 38 Q55 12 82 38 L74 26 Q55 14 36 26 Z" fill="#35a7d9" />
      <circle cx="43" cy="54" r="4" fill="#111" /><circle cx="67" cy="54" r="4" fill="#111" />
      <path d="M40 72 Q55 84 70 72" stroke="#111" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M30 92 Q55 104 80 92 L84 114 L26 114 Z" fill="#35a7d9" stroke={dark} strokeWidth="2.5" />
    </>)
    case 'bicorn': case 'kelpie': return (<>
      <path d="M18 78 Q22 48 52 44 L82 50 Q96 58 92 78 L84 112 L72 112 L70 84 L40 84 L36 112 L24 112 Z" fill={accent} stroke={dark} strokeWidth="3" />
      <path d="M78 50 L98 34 L100 56 L86 66 Z" fill={accent} stroke={dark} strokeWidth="3" />
      <path d="M92 36 L104 18 M84 40 L90 20" stroke="#e8e0cc" strokeWidth="5" strokeLinecap="round" />
      <circle cx="90" cy="50" r="3.4" fill="#fff" />
      <path d="M30 52 Q16 74 24 100" stroke={dark} strokeWidth="7" fill="none" strokeLinecap="round" />
    </>)
    case 'silky': return (<>
      <path d="M55 14 Q84 30 80 66 L90 116 Q72 104 55 116 Q38 104 20 116 L30 66 Q26 30 55 14Z" fill="#dceeff" stroke={dark} strokeWidth="2.5" />
      <circle cx="55" cy="42" r="16" fill="#f4e8dc" stroke={dark} strokeWidth="2" />
      <path d="M39 40 Q42 20 55 22 Q68 20 71 40 Q62 30 55 32 Q47 30 39 40Z" fill="#7a4a2a" />
      <circle cx="49" cy="44" r="2.2" fill="#17324a" /><circle cx="61" cy="44" r="2.2" fill="#17324a" />
      <path d="M40 74 Q55 66 70 74 L66 92 Q55 86 44 92Z" fill={accent} opacity="0.8" />
    </>)
    case 'berith': case 'eligor': return (<>
      <path d="M20 96 Q30 66 62 62 L88 70 L92 96 L80 96 L76 80 L38 80 L34 112 L22 112Z" fill="#2c2c38" stroke={dark} strokeWidth="2.5" />
      <path d="M48 62 L52 30 L70 30 L74 62Z" fill={accent} stroke={dark} strokeWidth="2.5" />
      <path d="M52 30 Q61 12 70 30 L66 38 L56 38Z" fill="#c8ccd8" stroke={dark} strokeWidth="2" />
      <path d="M74 70 L104 22" stroke="#d8b25a" strokeWidth="5" strokeLinecap="round" />
      <path d="M104 22 L98 38 L110 34Z" fill="#e8eef8" />
      <circle cx="61" cy="32" r="2.6" fill="#ffd60a" />
    </>)
    case 'archangel': return (<>
      <path d="M40 44 Q8 20 6 58 Q22 62 34 78Z M70 44 Q102 20 104 58 Q88 62 76 78Z" fill="#f4ecd8" stroke={dark} strokeWidth="2.5" />
      <path d="M42 58 L55 34 L68 58 L76 114 L34 114Z" fill="#e8e2d2" stroke={dark} strokeWidth="2.5" />
      <circle cx="55" cy="28" r="14" fill="#f0c8a8" stroke={dark} strokeWidth="2" />
      <ellipse cx="55" cy="10" rx="14" ry="4.5" fill="none" stroke="#ffd60a" strokeWidth="4" />
      <path d="M80 108 L92 44" stroke="#dfe9ff" strokeWidth="5" strokeLinecap="round" />
      <path d="M44 66 L66 66 L62 92 L48 92Z" fill={accent} />
    </>)
    case 'nue': return (<>
      <path d="M16 84 Q20 50 54 46 L84 52 Q98 62 92 86 L84 112 L72 112 L68 86 L40 86 L34 112 L22 112Z" fill={accent} stroke={dark} strokeWidth="3" />
      <circle cx="88" cy="52" r="17" fill={accent} stroke={dark} strokeWidth="3" />
      <path d="M76 40 L70 22 M96 40 L104 24" stroke="#e8e0cc" strokeWidth="5" strokeLinecap="round" />
      <circle cx="84" cy="50" r="3" fill="#ffd60a" /><circle cx="96" cy="50" r="3" fill="#ffd60a" />
      <path d="M20 60 Q4 44 14 28" stroke={accent} strokeWidth="8" fill="none" strokeLinecap="round" />
      <path d="M40 46 L48 30 L56 46 L64 30 L70 48" fill="none" stroke="#ffd60a" strokeWidth="4" />
    </>)
    case 'rakshasa': case 'kin-ki': return (<>
      <path d="M34 112 L40 58 Q55 46 70 58 L76 112 L62 112 L55 82 L48 112Z" fill={accent} stroke={dark} strokeWidth="3" />
      <circle cx="55" cy="38" r="17" fill={accent} stroke={dark} strokeWidth="2.5" />
      <path d="M42 28 L34 10 M68 28 L76 10" stroke="#e8e0cc" strokeWidth="6" strokeLinecap="round" />
      <circle cx="48" cy="38" r="3" fill="#ffd60a" /><circle cx="62" cy="38" r="3" fill="#ffd60a" />
      <path d="M44 50 Q55 56 66 50" stroke="#fff" strokeWidth="4" fill="none" />
      <path d="M38 64 L12 40 M72 64 L98 40" stroke="#dfe9ff" strokeWidth="5" strokeLinecap="round" />
    </>)
    case 'succubus': return (<>
      <path d="M40 48 Q8 30 10 70 Q26 66 36 84Z M70 48 Q102 30 100 70 Q84 66 74 84Z" fill="#3a1430" stroke={dark} strokeWidth="2.5" />
      <path d="M42 62 L55 38 L68 62 L74 112 L36 112Z" fill={accent} stroke={dark} strokeWidth="2.5" />
      <circle cx="55" cy="32" r="15" fill="#f0c8a8" stroke={dark} strokeWidth="2" />
      <path d="M43 24 L36 8 M67 24 L74 8" stroke={dark} strokeWidth="5" strokeLinecap="round" />
      <path d="M40 30 Q44 12 55 14 Q66 12 70 30 Q61 20 55 22 Q48 20 40 30Z" fill="#7a1f4d" />
      <circle cx="49" cy="33" r="2.2" fill="#7a1f4d" /><circle cx="61" cy="33" r="2.2" fill="#7a1f4d" />
    </>)
    case 'obariyon': return (<>
      <ellipse cx="55" cy="74" rx="32" ry="38" fill={accent} stroke={dark} strokeWidth="3" />
      <circle cx="44" cy="62" r="4" fill="#111" /><circle cx="66" cy="62" r="4" fill="#111" />
      <path d="M40 84 Q55 94 70 84" stroke="#111" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M55 36 Q50 18 66 14" stroke={dark} strokeWidth="5" fill="none" strokeLinecap="round" />
      <circle cx="68" cy="14" r="6" fill={accent} stroke={dark} strokeWidth="2" />
    </>)
    case 'cait-sith': return (<>
      <path d="M40 70 L55 42 L70 70 L76 104 L34 104Z" fill="#2c2c38" stroke={dark} strokeWidth="2.5" />
      <circle cx="55" cy="36" r="18" fill="#f4f0e6" stroke={dark} strokeWidth="2.5" />
      <path d="M42 24 L38 8 L52 18Z M68 24 L72 8 L58 18Z" fill="#2c2c38" />
      <path d="M38 22 Q55 12 72 22 L70 28 Q55 20 40 28Z" fill={accent} />
      <circle cx="48" cy="36" r="3" fill="#111" /><circle cx="62" cy="36" r="3" fill="#111" />
      <path d="M36 104 L30 118 L46 118 L46 104Z M64 104 L64 118 L80 118 L74 104Z" fill={dark} />
      <path d="M74 92 Q100 88 96 62" stroke="#2c2c38" strokeWidth="7" fill="none" strokeLinecap="round" />
    </>)
    case 'shiki-ouji': return (<>
      <rect x="28" y="22" width="54" height="88" rx="4" fill="#f2ead8" stroke={dark} strokeWidth="3" transform="rotate(-2 55 66)" />
      <circle cx="45" cy="48" r="4" fill="#111" /><circle cx="65" cy="48" r="4" fill="#111" />
      <path d="M44 68 Q55 62 66 68" stroke="#c62828" strokeWidth="4" fill="none" />
      <path d="M40 88 L70 88 M55 78 L55 102" stroke={accent} strokeWidth="5" />
      <path d="M28 44 L10 66 M82 44 L100 66" stroke="#f2ead8" strokeWidth="10" strokeLinecap="round" />
    </>)
    case 'alice': return (<>
      <path d="M40 62 L55 36 L70 62 L84 114 L26 114Z" fill="#3a2a5e" stroke={dark} strokeWidth="2.5" />
      <path d="M42 78 Q55 88 68 78 L72 96 Q55 104 38 96Z" fill="#f4f0ff" />
      <circle cx="55" cy="30" r="16" fill="#f4e0d0" stroke={dark} strokeWidth="2" />
      <path d="M39 30 Q40 10 55 12 Q70 10 71 30 L66 44 Q62 26 55 28 Q48 26 44 44Z" fill="#e8c85a" />
      <path d="M40 14 L28 4 L34 20Z M70 14 L82 4 L76 20Z" fill={accent} stroke={dark} strokeWidth="2" />
      <circle cx="49" cy="31" r="2.4" fill="#3a2a5e" /><circle cx="61" cy="31" r="2.4" fill="#3a2a5e" />
      <path d="M50 40 Q55 43 60 40" stroke="#a33" strokeWidth="2.5" fill="none" />
    </>)
    case 'reaper': return (<>
      <path d="M55 8 Q86 24 82 62 L92 118 Q72 106 55 118 Q38 106 18 118 L28 62 Q24 24 55 8Z" fill="#101016" stroke="#000" strokeWidth="3" />
      <ellipse cx="55" cy="40" rx="17" ry="20" fill="#e8e2d2" stroke="#000" strokeWidth="2.5" />
      <ellipse cx="48" cy="38" rx="4.5" ry="6" fill="#0a0a0a" /><ellipse cx="62" cy="38" rx="4.5" ry="6" fill="#0a0a0a" />
      <circle cx="48" cy="38" r="1.8" fill="#e60012" /><circle cx="62" cy="38" r="1.8" fill="#e60012" />
      <path d="M46 56 L64 56 M50 56 L50 62 M55 56 L55 62 M60 56 L60 62" stroke="#0a0a0a" strokeWidth="2.4" />
      <path d="M86 112 L96 30" stroke="#6a5138" strokeWidth="6" strokeLinecap="round" />
      <path d="M96 30 Q70 8 44 22 Q72 24 88 42Z" fill="#c8d2e0" stroke="#0a0a0a" strokeWidth="2" />
      <path d="M28 84 Q44 96 62 86" stroke="#8a93a5" strokeWidth="3.5" fill="none" strokeDasharray="5 4" />
    </>)
    default: return (<>
      <path d="M55 16 Q88 34 84 72 L92 114 Q72 102 55 114 Q38 102 18 114 L26 72 Q22 34 55 16Z" fill={accent} stroke={dark} strokeWidth="3" />
      <circle cx="44" cy="52" r="4" fill="#fff" /><circle cx="66" cy="52" r="4" fill="#fff" />
    </>)
  }
}

export function ShadowSprite({ defId, accent }: SpriteProps) {
  return (
    <svg className="sprite-svg" viewBox="0 0 110 130" role="img" aria-hidden="true">
      <ellipse cx="55" cy="122" rx="32" ry="6" fill="rgba(0,0,0,0.45)" />
      <ShadowShape defId={defId} accent={accent} />
    </svg>
  )
}

/** Persona apparition: official art when pulled, else a translucent emblem figure. */
export function PersonaApparition({ name, accent, glyph }: { name: string; accent: string; glyph: string }) {
  const art = resolvePersonaArt(name)
  return (
    <P5ArtImage src={art} className="apparition-img" alt="">
      <svg className="apparition-svg" viewBox="0 0 110 130" aria-hidden="true">
        <path d="M55 6 Q92 26 86 68 L96 122 Q74 108 55 122 Q36 108 14 122 L24 68 Q18 26 55 6Z" fill={accent} opacity="0.5" />
        <path d="M30 52 Q6 34 10 66 Q22 62 30 76Z M80 52 Q104 34 100 66 Q88 62 80 76Z" fill={accent} opacity="0.65" />
        <circle cx="55" cy="38" r="17" fill="#0d0d14" opacity="0.85" />
        <path d="M40 30 L32 12 M70 30 L78 12" stroke={accent} strokeWidth="6" strokeLinecap="round" opacity="0.9" />
        <circle cx="48" cy="38" r="3" fill="#ffd60a" /><circle cx="62" cy="38" r="3" fill="#ffd60a" />
        <text x="55" y="96" textAnchor="middle" fontSize="30" fontWeight="900" fill="#fff" opacity="0.9">{glyph}</text>
        <title>{name}</title>
      </svg>
    </P5ArtImage>
  )
}
