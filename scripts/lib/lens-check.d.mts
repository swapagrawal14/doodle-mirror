export interface LensCheckIo {
  pngSize(file: string): [number, number] | null;
  paintFile?(paint: string): string | null;
}
export function checkLens(lens: unknown, io: LensCheckIo): string[];
export function pngSizeFromBuffer(buf: Uint8Array & { readUInt32BE(o: number): number }): [number, number] | null;
