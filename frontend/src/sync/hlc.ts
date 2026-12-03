export interface ParsedHLC {
  ptMs: number;
  lc: number;
  nodeId: string;
}

export function parseHlc(hlcStr: string): ParsedHLC {
  const firstColon = hlcStr.indexOf(':');
  const secondColon = hlcStr.indexOf(':', firstColon + 1);
  if (firstColon === -1 || secondColon === -1) {
    return { ptMs: 0, lc: 0, nodeId: 'unknown' };
  }
  return {
    ptMs: Number.parseInt(hlcStr.slice(0, firstColon), 10) || 0,
    lc: Number.parseInt(hlcStr.slice(firstColon + 1, secondColon), 10) || 0,
    nodeId: hlcStr.slice(secondColon + 1),
  };
}

export function formatHlc(ptMs: number, lc: number, nodeId: string): string {
  const ptStr = String(ptMs).padStart(13, '0');
  const lcStr = String(lc).padStart(5, '0');
  return `${ptStr}:${lcStr}:${nodeId}`;
}

export function compareHlc(a: string | null | undefined, b: string | null | undefined): number {
  if (a === b) return 0;
  if (!a) return -1;
  if (!b) return 1;
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export class HybridLogicalClock {
  private ptMs: number;
  private lc: number;
  private readonly nodeId: string;

  constructor(nodeId: string, initialHlc?: string) {
    this.nodeId = nodeId;
    if (initialHlc) {
      const parsed = parseHlc(initialHlc);
      this.ptMs = parsed.ptMs;
      this.lc = parsed.lc;
    } else {
      this.ptMs = Date.now();
      this.lc = 0;
    }
  }

  public current(): string {
    return formatHlc(this.ptMs, this.lc, this.nodeId);
  }

  public tick(): string {
    const now = Date.now();
    if (now > this.ptMs) {
      this.ptMs = now;
      this.lc = 0;
    } else {
      this.lc += 1;
    }
    return this.current();
  }

  public receive(remoteHlc: string): string {
    const remote = parseHlc(remoteHlc);
    const now = Date.now();
    const maxPt = Math.max(now, this.ptMs, remote.ptMs);

    if (maxPt === this.ptMs && maxPt === remote.ptMs) {
      this.lc = Math.max(this.lc, remote.lc) + 1;
    } else if (maxPt === this.ptMs) {
      this.lc += 1;
    } else if (maxPt === remote.ptMs) {
      this.lc = remote.lc + 1;
    } else {
      this.lc = 0;
    }

    this.ptMs = maxPt;
    return this.current();
  }
}