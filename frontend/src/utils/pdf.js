import api, { errMsg } from '../services/api'

/** Fetch a PDF with the auth token, then download it or print it. */
export async function fetchPdf(url, params) {
  const res = await api.get(url, { params, responseType: 'blob' })
  return URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
}

export async function downloadPdf(url, params, filename) {
  const blobUrl = await fetchPdf(url, params)
  const a = document.createElement('a')
  a.href = blobUrl
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(blobUrl), 30000)
}

export async function printPdf(url, params) {
  const blobUrl = await fetchPdf(url, params)
  const iframe = document.createElement('iframe')
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  iframe.src = blobUrl
  iframe.onload = () => {
    try { iframe.contentWindow.focus(); iframe.contentWindow.print() } catch { window.open(blobUrl, '_blank') }
  }
  document.body.appendChild(iframe)
  setTimeout(() => { iframe.remove(); URL.revokeObjectURL(blobUrl) }, 120000)
}

export { errMsg }
