import { useRef, useEffect, useState } from 'react'
import { Camera, ImagePlus, X } from 'lucide-react'

/** Take Photo / Upload Photo, up to `max` images, with previews. */
export default function ImagePicker({ files, setFiles, max = 10 }) {
  const camRef = useRef(null)
  const upRef = useRef(null)
  const [urls, setUrls] = useState([])

  useEffect(() => {
    const u = files.map((f) => URL.createObjectURL(f))
    setUrls(u)
    return () => u.forEach(URL.revokeObjectURL)
  }, [files])

  const add = (list) => {
    const incoming = Array.from(list || [])
    const ok = incoming.filter((f) => ['image/jpeg', 'image/png'].includes(f.type) && f.size <= 5 * 1024 * 1024)
    if (ok.length < incoming.length) alert('Only JPG or PNG pictures up to 5MB are allowed. Some pictures were skipped.')
    setFiles([...files, ...ok].slice(0, max))
  }

  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="btn-primary" disabled={files.length >= max} onClick={() => camRef.current.click()}><Camera size={20} /> Take Photo</button>
        <button type="button" className="btn-outline" disabled={files.length >= max} onClick={() => upRef.current.click()}><ImagePlus size={20} /> Upload Photo</button>
      </div>
      <input ref={camRef} type="file" accept="image/jpeg,image/png" capture="environment" className="hidden" onChange={(e) => { add(e.target.files); e.target.value = '' }} />
      <input ref={upRef} type="file" accept="image/jpeg,image/png" multiple className="hidden" onChange={(e) => { add(e.target.files); e.target.value = '' }} />
      <p className="text-xs text-gray-500 mt-2">{files.length} of {max} pictures. JPG or PNG, up to 5MB each.</p>
      {files.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mt-3">
          {urls.map((u, i) => (
            <div key={u} className="relative aspect-square rounded-xl overflow-hidden bg-gray-100">
              <img src={u} alt={`Page ${i + 1}`} className="h-full w-full object-cover" />
              <button type="button" aria-label="Remove picture" onClick={() => setFiles(files.filter((_, j) => j !== i))}
                className="absolute top-1 right-1 h-8 w-8 grid place-items-center rounded-full bg-black/60 text-white"><X size={16} /></button>
              <span className="absolute bottom-1 left-1 text-[11px] font-bold bg-black/60 text-white rounded-full px-2">{i + 1}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
