/** A name people recognise in the list of phones. */
export function deviceName(agent = navigator.userAgent): string {
  const model = /Android [\d.]+; ([^;)]+)/.exec(agent)?.[1];
  if (model && model !== 'K') return model;
  if (/Android/.test(agent)) return 'Android phone';
  if (/iPhone/.test(agent)) return 'iPhone';
  if (/iPad/.test(agent)) return 'iPad';
  return /Windows/.test(agent) ? 'Windows computer' : /Mac/.test(agent) ? 'Mac' : 'Computer';
}
