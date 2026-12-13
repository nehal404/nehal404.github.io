// Read a CV file in the browser and turn it into plain text. Nothing is uploaded here:
// PDF goes through pdf.js, DOCX is unzipped with fflate, TXT is read directly. Both
// libraries are imported on demand, so they only load when someone picks a file.

const MAX_BYTES = 8 * 1024 * 1024;

export class CvError extends Error {}

async function pdfText(buffer) {
  const [pdfjs, { default: workerUrl }] = await Promise.all([
    import('pdfjs-dist/build/pdf.min.mjs'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const doc = await task.promise;
  const pages = [];
  for (let i = 1; i <= Math.min(doc.numPages, 6); i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    // Keep line breaks: pdf.js marks the end of a line with hasEOL.
    pages.push(content.items.map((it) => it.str + (it.hasEOL ? '\n' : ' ')).join(''));
  }
  task.destroy(); // frees the worker and memory
  return pages.join('\n');
}

async function docxText(buffer) {
  const { unzipSync, strFromU8 } = await import('fflate');
  let files;
  try {
    files = unzipSync(new Uint8Array(buffer), { filter: (f) => f.name === 'word/document.xml' });
  } catch {
    throw new CvError('That Word file could not be opened. Try saving it as PDF.');
  }
  const xml = files['word/document.xml'];
  if (!xml) throw new CvError('That Word file has no readable text.');
  return strFromU8(xml)
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<\/w:p>|<w:br\/>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/** Read a File into text. Throws CvError with a message fit to show the visitor. */
export async function readCv(file) {
  if (file.size > MAX_BYTES) throw new CvError('That file is over 8 MB. Try a smaller PDF.');
  const name = file.name.toLowerCase();
  let text;
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    try {
      text = await pdfText(await file.arrayBuffer());
    } catch (err) {
      if (err instanceof CvError) throw err;
      console.error('PDF read failed:', err);
      throw new CvError('That PDF could not be read. Try another file or paste the text.');
    }
  } else if (name.endsWith('.docx')) {
    text = await docxText(await file.arrayBuffer());
  } else if (name.endsWith('.txt') || name.endsWith('.md') || file.type.startsWith('text/')) {
    text = await file.text();
  } else {
    throw new CvError('Please use a PDF, DOCX or TXT file.');
  }
  text = tidy(text);
  if (text.length < 200) {
    throw new CvError('Very little text was found. If the PDF is a scanned image, paste the text instead.');
  }
  return text;
}

export function tidy(text) {
  return text
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Remove contact details before the text leaves the browser. */
export function redact(text) {
  return text
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link]')
    .replace(/\b(?:linkedin|github)\.com\/\S+/gi, '[link]')
    .replace(/(?:\+|00)?\d[\d\s().-]{7,}\d/g, (m) => (m.replace(/\D/g, '').length >= 8 ? '[phone]' : m));
}
