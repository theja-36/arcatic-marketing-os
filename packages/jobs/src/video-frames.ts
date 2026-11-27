import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ffmpeg } from "@arcatic/integrations";

export type FfmpegBins = { ffmpegBin?: string; ffprobeBin?: string };

/** `count` JPEG stills spread evenly through a video, in order, at most 1280 px wide. */
export async function videoFrames(video: Uint8Array, count: number, { ffmpegBin = "ffmpeg", ffprobeBin = "ffprobe" }: FfmpegBins, signal: AbortSignal): Promise<Uint8Array[]> {
  const dir = await mkdtemp(join(tmpdir(), "ref-video-"));
  try {
    const input = join(dir, "in");
    await writeFile(input, video);
    const { durationMs } = ffmpeg.parseProbe((await ffmpeg.run(ffprobeBin, ffmpeg.probeArgs(input), { signal })).stdout);
    const frames: Uint8Array[] = [];
    for (let i = 0; i < count; i++) {
      const out = join(dir, `${i}.jpg`);
      const at = ((durationMs / 1000) * (i + 0.5)) / count;
      await ffmpeg.run(ffmpegBin, ["-hide_banner", "-nostdin", "-y", "-ss", at.toFixed(3), "-i", input, "-frames:v", "1", "-vf", "scale='min(1280,iw)':-2", "-q:v", "4", out], { signal, timeoutMs: 60_000 });
      frames.push(new Uint8Array(await readFile(out)));
    }
    return frames;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
