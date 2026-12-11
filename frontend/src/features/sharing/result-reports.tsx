import { csvCell } from './csv'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/primitives'

type Cell = string | number

function save(bytes: BlobPart, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function ResultReports({
  title,
  headers,
  rows,
}: {
  title: string
  headers: string[]
  rows: Cell[][]
}) {
  const [busy, setBusy] = useState(false)
  function csv() {
    const content = [headers, ...rows]
      .map((row) => row.map(csvCell).join(','))
      .join('\r\n')
    save('\uFEFF' + content, 'text/csv;charset=utf-8', 'votely-results.csv')
  }
  async function pdf() {
    setBusy(true)
    try {
      const { PDFDocument, StandardFonts } = await import('pdf-lib')
      const document = await PDFDocument.create()
      const font = await document.embedFont(StandardFonts.Helvetica)
      let page = document.addPage([595, 842])
      let y = 785
      const write = (input: string, size: number) => {
        const safe = input.normalize('NFKD').replace(/[^\u0020-\u007e]/g, '?')
        let line = ''
        for (const word of safe.match(/.{1,70}(?:\s|$)|.{1,70}/g) ?? ['']) {
          if (font.widthOfTextAtSize(line + word, size) > 485 && line) {
            draw(line, size)
            line = ''
          }
          line += word
        }
        draw(line, size)
      }
      const draw = (line: string, size: number) => {
        if (y < 48) {
          page = document.addPage([595, 842])
          y = 785
        }
        page.drawText(line, { x: 55, y, size, font })
        y -= size + 7
      }
      write('Votely | Aggregate results', 18)
      write(title, 14)
      write(headers.join('  |  '), 11)
      rows.forEach((row) => write(row.join('  |  '), 10))
      const bytes = await document.save()
      save(
        Uint8Array.from(bytes).buffer,
        'application/pdf',
        'votely-results.pdf',
      )
    } catch {
      toast.error('Could not generate the PDF report.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="action-row">
      <Button className="quiet" onClick={csv}>
        Download CSV
      </Button>
      <Button className="quiet" disabled={busy} onClick={() => void pdf()}>
        Download PDF
      </Button>
    </div>
  )
}
