// The specialist's demonstration clips, kept on the phone after the first
// download.
//
// Why: the training screen streamed its clip straight off a signed Storage
// URL every time it opened, and Android fetched it TWICE per open (once by
// the player, once by `stagefright` for the poster frame). A signed URL is
// different on every request, so nothing in between could cache it. On
// 2026-11-28 that was 259 MB of egress in one day — half the free plan's
// monthly 5 GB at that rate before anything else is counted.
//
// Now each clip is downloaded once per phone into the cache directory and
// played (and thumbnailed) from the file. The paid gate is unchanged: the
// caller still asks Storage for a signed URL first, and only a successful
// signature lets it use the file — an account that lost its plan gets no
// URL and so no clip, cached or not.
//
// The file name carries the row's `updated_at`, so a clip re-uploaded at the
// same path is fetched again rather than replayed stale. Old versions of a
// clip are deleted when a new one lands. The cache directory is the OS's to
// purge under storage pressure; a purged clip is simply downloaded again.
import { requireOptionalNativeModule } from 'expo-modules-core';

// Guarded on the name the library itself loads (`requireNativeModule('FileSystem')`
// in expo-file-system/src/ExpoFileSystem.ts), per the rule in CLAUDE.md.
// Every shipped binary has it — it is part of `expo` — but if one did not,
// the screen falls back to streaming exactly as it did before.
const FS: typeof import('expo-file-system') | null = requireOptionalNativeModule('FileSystem')
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- a guarded optional native module
    require('expo-file-system')
  : null;

const DIR_NAME = 'exercise-clips';

/** A file-name-safe key for one version of one clip. */
function keyFor(clipPath: string, version: string): { stem: string; name: string } {
  const stem = clipPath.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const stamp = version.replace(/[^0-9]/g, '');
  const ext = /\.[a-zA-Z0-9]{2,4}$/.exec(clipPath)?.[0] ?? '.mp4';
  return { stem, name: `${stem}__${stamp}${ext}` };
}

/** One download per clip at a time, however many screens ask at once. */
const inFlight = new Map<string, Promise<string>>();

/**
 * A local `file://` URI for the clip, downloading it from `signedUrl` if
 * this phone does not have this version yet. Returns `signedUrl` itself when
 * the file system is unavailable or the download fails, so the caller can
 * always play something.
 */
export async function localClipUri(clipPath: string, version: string, signedUrl: string): Promise<string> {
  if (!FS) return signedUrl;
  const { File, Directory, Paths } = FS;
  const { stem, name } = keyFor(clipPath, version);
  try {
    const dir = new Directory(Paths.cache, DIR_NAME);
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    const target = new File(dir, name);
    if (target.exists && (target.size ?? 0) > 0) return target.uri;

    const running = inFlight.get(name);
    if (running) return await running;

    const job = (async () => {
      // Download beside the target and move it into place, so a download
      // cut off half way (Android writes straight into the destination)
      // never leaves a truncated file that the check above would trust.
      const partial = new File(dir, `${name}.part`);
      if (partial.exists) partial.delete();
      const downloaded = await File.downloadFileAsync(signedUrl, partial, { idempotent: true });
      if (!downloaded.exists || (downloaded.size ?? 0) === 0) throw new Error('empty_download');
      downloaded.move(target);
      // Older versions of the same clip are dead weight now.
      for (const entry of dir.list()) {
        if (entry instanceof File && entry.name.startsWith(`${stem}__`) && entry.name !== name) {
          try {
            entry.delete();
          } catch {
            // A leftover file is wasted space, not a broken screen.
          }
        }
      }
      return target.uri;
    })();
    inFlight.set(name, job);
    try {
      return await job;
    } finally {
      inFlight.delete(name);
    }
  } catch (error) {
    if (__DEV__) console.warn('Clip not cached, streaming instead:', error);
    return signedUrl;
  }
}
