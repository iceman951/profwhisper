/** Save a string as a file in the user's Downloads folder. */
export function downloadText(filename: string, text: string, mime = 'text/plain'): void {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** "my talk.mp3" -> "my talk" */
export function baseName(filename: string): string {
  return filename.replace(/\.[^.]+$/, '') || 'transcript'
}
