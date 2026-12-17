import { useRef } from 'react'
import { slotSummary } from '../../lib/save'
import { useSession } from '../../ui/SessionProvider'

export function SaveSlots() {
  const { saveDoc, saveReady, saveNotice, saveSlot, loadSlot, deleteSlot, downloadSave, importSaveText } = useSession()
  const importRef = useRef<HTMLInputElement | null>(null)

  return (
    <section className="home-save" aria-label="Save">
      <h2>Save</h2>
      {saveNotice && <p className="recovery" role="status">{saveNotice}</p>}
      <p className="save-note">Autosaves after a shop purchase and between waves. Three manual slots stay on this device.</p>
      {saveDoc?.autosave && <p className="save-note">Last autosave: {slotSummary(saveDoc.autosave, '')}</p>}
      {([0, 1, 2] as const).map((index) => (
        <div key={index} className="save-slot">
          <span>Slot {index + 1}<small>{slotSummary(saveDoc?.slots[index] ?? null, 'Empty')}</small></span>
          <button type="button" disabled={!saveReady} onClick={() => saveSlot(index)}>Save</button>
          <button type="button" disabled={!saveDoc?.slots[index]} onClick={() => loadSlot(index)}>Load</button>
          <button type="button" disabled={!saveDoc?.slots[index]} onClick={() => deleteSlot(index)}>Delete</button>
        </div>
      ))}
      <div className="save-actions">
        <button type="button" disabled={!saveDoc} onClick={downloadSave}>Export</button>
        <button type="button" disabled={!saveReady} onClick={() => importRef.current?.click()}>Import</button>
        <input
          ref={importRef}
          className="sr-only"
          type="file"
          accept="application/json,.json"
          aria-label="Import save file"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (!file) return
            void file.text().then((text) => { importSaveText(text) })
          }}
        />
      </div>
    </section>
  )
}
