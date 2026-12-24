/** Gives a text to another app: with the phone's own share menu or, where there is none, by copying it. */
export async function sendText(title: string, text: string): Promise<'sent' | 'copied' | 'blocked'> {
  if ('share' in navigator) {
    try {
      await navigator.share({ title, text });
      return 'sent';
    } catch (error) {
      if ((error as Error).name === 'AbortError') return 'sent'; // they changed their mind
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return copyOld(text) ? 'copied' : 'blocked';
  }
}

/** The way from before there was a clipboard to write to: it still works inside another page. */
function copyOld(text: string): boolean {
  const field = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
  field.style.cssText = 'position:fixed;opacity:0';
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
  }
}
