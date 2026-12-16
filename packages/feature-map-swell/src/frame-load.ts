import type { SwellMapManifest } from '@tonnta/swell-map';

/** A frame's name within its run. Undefined when the run has no such frame. */
export function frameKey(manifest: SwellMapManifest, frameIndex: number): string | undefined {
  const frame = manifest.frames[frameIndex];
  return frame === undefined ? undefined : `${manifest.run}/${frame.file}`;
}

export type FrameLoad = 'loading' | 'ready' | 'failed';

interface FrameLoadInput {
  selected: string | undefined;
  loaded: string | undefined;
  failed: string | undefined;
  decoded: boolean;
}

/** Where the selected frame stands. An earlier frame still on screen never counts as ready. */
export function frameLoad({ selected, loaded, failed, decoded }: FrameLoadInput): FrameLoad {
  if (selected === undefined) return 'failed';
  if (loaded === selected) return decoded ? 'ready' : 'failed';
  return failed === selected ? 'failed' : 'loading';
}
