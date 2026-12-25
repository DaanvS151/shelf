/** Something to paste elsewhere: what it is, the text, and a button that copies it. */
import { Copy } from 'lucide-react';
import { useState } from 'react';
import { toast } from './Toasts';

/** Some apps around a page only allow the old way. */
async function copied(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.body.appendChild(Object.assign(document.createElement('textarea'), { value: text, readOnly: true, className: 'unseen' }));
    field.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      field.remove();
    }
  }
}

const BLOCKED = 'Copying is blocked here. Select the text and copy it yourself';

export function CopyLine({ label, text }: { label: string; text: string }) {
  const copy = async () => ((await copied(text)) ? toast('Copied') : toast(BLOCKED, { bad: true }));
  return (
    <div className="copyline">
      <span>{label}</span>
      <code>{text}</code>
      <button type="button" className="round" aria-label={`Copy: ${label}`} onClick={() => void copy()}>
        <Copy />
      </button>
    </div>
  );
}

/** In a sentence. The address itself is only shown when it can't be copied. */
export function CopyLink({ link, then }: { link: string; then: string }) {
  const [shown, setShown] = useState(false);
  const copy = async () => {
    if (await copied(link)) return toast(then);
    setShown(true);
    toast(BLOCKED, { bad: true });
  };
  return shown ? (
    <code className="address">{link}</code>
  ) : (
    <button type="button" className="textlink" onClick={() => void copy()}>
      Copy the link
    </button>
  );
}
