/** Something to paste elsewhere: what it is, the text, and a button that copies it. */
import { Copy } from 'lucide-react';
import { toast } from './Toasts';

export function CopyLine({ label, text }: { label: string; text: string }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied');
    } catch {
      toast('Copying is blocked here. Select the text and copy it yourself', { bad: true });
    }
  };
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
