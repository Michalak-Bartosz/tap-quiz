/**
 * Whether the browser can open a camera here. Needs no permission: the kind of a device is known before access is given.
 * False without a secure context, where `mediaDevices` is missing.
 */
export async function hasCamera(): Promise<boolean> {
  const media = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
  if (!media?.getUserMedia || !media.enumerateDevices) return false;
  try {
    return (await media.enumerateDevices()).some((device) => device.kind === 'videoinput');
  } catch {
    return false;
  }
}
