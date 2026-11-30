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

export function RichMarkdown({ content }: { content: string }) {
  if (!content || !content.trim()) {
    return <div className="text-muted text-sm">Aucun contenu dans cette page.</div>;
  }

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
        {content}
      </ReactMarkdown>
    </div>
  );
}
