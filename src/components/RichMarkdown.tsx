import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { getSignedUrl } from '../api/client';

function StorageImage({ src, alt }: { src?: string; alt?: string }) {
  const [resolved, setResolved] = useState<string>('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    if (!src) return;
    if (src.startsWith('storage://attachments/')) {
      const storagePath = src.replace('storage://attachments/', '');
      getSignedUrl('attachments', storagePath)
        .then((url) => {
          if (active) setResolved(url);
        })
        .catch(() => {
          if (active) setFailed(true);
        });
    } else {
      setResolved(src);
    }
    return () => {
      active = false;
    };
  }, [src]);

  if (failed) {
    return <span className="badge amber">Image inaccessible ({alt || 'pièce jointe'})</span>;
  }
  if (!resolved) {
    return <span className="text-muted text-sm">Chargement de l’image…</span>;
  }

  return (
    <a href={resolved} target="_blank" rel="noreferrer" className="md-img-link">
      <img src={resolved} alt={alt || ''} className="md-img" loading="lazy" />
    </a>
  );
}

export function normalizeMarkdown(raw: string): string {
  if (!raw) return '';

  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let inFence = false;
  let fenceChar = '`';
  let fenceLen = 3;
  let prevBlank = false;
  let listStack: Array<{ rawIndent: number; outIndent: number }> = [];

  const cleanInlineHtml = (text: string) =>
    text
      .replace(/<page[^>]*>([\s\S]*?)<\/page>/gi, '$1')
      .replace(/<br\s*\/?>/gi, '  \n');

  for (const line of lines) {
    const trimmed = line.trimStart();

    if (inFence) {
      const closeMatch = trimmed.match(new RegExp(`^${fenceChar}{${fenceLen},}\\s*$`));
      if (closeMatch) {
        inFence = false;
        out.push(trimmed.trimEnd());
      } else {
        out.push(line);
      }
      prevBlank = false;
      continue;
    }

    const openMatch = trimmed.match(/^(`{3,}|~{3,})/);
    if (openMatch) {
      fenceChar = openMatch[1][0];
      fenceLen = openMatch[1].length;
      inFence = true;
      listStack = [];
      prevBlank = false;
      out.push(trimmed);
      continue;
    }

    if (trimmed === '') {
      out.push('');
      prevBlank = true;
      continue;
    }

    const leading = line.slice(0, line.length - trimmed.length);
    const rawIndent = leading.replace(/\t/g, '  ').length;
    const cleaned = cleanInlineHtml(trimmed);

    if (/^(?:[-*+]|\d+[.)])\s/.test(cleaned)) {
      while (listStack.length > 0 && rawIndent < listStack[listStack.length - 1].rawIndent) {
        listStack.pop();
      }
      let outIndent = 0;
      if (listStack.length === 0) {
        listStack.push({ rawIndent, outIndent: 0 });
      } else {
        const top = listStack[listStack.length - 1];
        if (rawIndent === top.rawIndent) {
          outIndent = top.outIndent;
        } else {
          outIndent = top.outIndent + 2;
          listStack.push({ rawIndent, outIndent });
        }
      }
      out.push(`${' '.repeat(outIndent)}${cleaned}`);
      prevBlank = false;
      continue;
    }

    if (!prevBlank && listStack.length > 0 && rawIndent > listStack[listStack.length - 1].rawIndent) {
      const contIndent = listStack[listStack.length - 1].outIndent + 2;
      out.push(`${' '.repeat(contIndent)}${cleaned}`);
      prevBlank = false;
      continue;
    }

    listStack = [];
    out.push(cleaned);
    prevBlank = false;
  }

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function RichMarkdown({ content }: { content: string }) {
  if (!content || !content.trim()) {
    return <div className="text-muted text-sm">Aucun contenu dans cette page.</div>;
  }

  const normalized = normalizeMarkdown(content);

  return (
    <div className="rich-md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={(url) => url}
        components={{
          img: ({ src, alt }) => <StorageImage src={src} alt={alt} />,
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
}
