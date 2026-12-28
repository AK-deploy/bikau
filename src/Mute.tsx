import { useState } from 'react'
import { D, Icon } from './bits'
import { recall, save } from './me'
import { setMuted, unlock } from './voice'

setMuted(recall('bikau-mute') === '1')
export function Mute() {
  const [m, set] = useState(recall('bikau-mute') === '1')
  return <button className="round" aria-label={m ? 'Turn sound on' : 'Turn sound off'} aria-pressed={!m} onClick={() => { unlock(); setMuted(!m); save('bikau-mute', m ? '0' : '1'); set(!m) }}><Icon d={m ? D.mute : D.sound} /></button>
}
