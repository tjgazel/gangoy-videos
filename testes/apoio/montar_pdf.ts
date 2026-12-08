export function montar_pdf(conteudo: string | string[], rotulos?: string): Uint8Array {
  const conteudos = Array.isArray(conteudo) ? conteudo : [conteudo]
  const n = conteudos.length
  const fonte = 3 + 2 * n
  const objs = [
    `<< /Type /Catalog /Pages 2 0 R${rotulos ? ` /PageLabels ${rotulos}` : ''} >>`,
    `<< /Type /Pages /Kids [${conteudos.map((_, i) => `${3 + 2 * i} 0 R`).join(' ')}] /Count ${n} >>`,
    ...conteudos.flatMap((c, i) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${4 + 2 * i} 0 R /Resources << /Font << /F1 ${fonte} 0 R >> >> >>`,
      `<< /Length ${c.length} >>
stream
${c}
endstream`,
    ]),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let pdf = '%PDF-1.4\n'
  const deslocs: number[] = []
  objs.forEach((o, i) => {
    deslocs.push(pdf.length)
    pdf += `${i + 1} 0 obj
${o}
endobj
`
  })
  const xref = pdf.length
  pdf += `xref
0 ${objs.length + 1}
0000000000 65535 f 
`
  pdf += deslocs.map((d) => `${String(d).padStart(10, '0')} 00000 n 
`).join('')
  pdf += `trailer
<< /Size ${objs.length + 1} /Root 1 0 R >>
startxref
${xref}
%%EOF
`
  return new Uint8Array(Buffer.from(pdf, 'latin1'))
}

export const texto_pagina = (t: string) => `BT /F1 12 Tf 50 700 Td (${t}) Tj ET`
