import time
from dataclasses import dataclass


@dataclass(frozen=True, order=True)
class HLCTimestamp:
    pt_ms: int
    lc: int
    node_id: str

    def serialize(self) -> str:
        return f"{self.pt_ms:013d}:{self.lc:05d}:{self.node_id}"


def parse_hlc(hlc_str: str) -> HLCTimestamp:
    try:
        pt_s, lc_s, node_id = hlc_str.split(":", 2)
        return HLCTimestamp(pt_ms=int(pt_s), lc=int(lc_s), node_id=node_id)
    except Exception as exc:
        raise ValueError(f"Invalid HLC format: {hlc_str!r}") from exc


def compare_hlc(a: str | None, b: str | None) -> int:
    if a == b:
        return 0
    if a is None:
        return -1
    if b is None:
        return 1
    ha = parse_hlc(a)
    hb = parse_hlc(b)
    if ha < hb:
        return -1
    if ha > hb:
        return 1
    return 0


def server_now_hlc(last_hlc: str | None = None, node_id: str = "server") -> str:
    now_ms = int(time.time() * 1000)
    if not last_hlc:
        return HLCTimestamp(pt_ms=now_ms, lc=0, node_id=node_id).serialize()
    prev = parse_hlc(last_hlc)
    if now_ms > prev.pt_ms:
        return HLCTimestamp(pt_ms=now_ms, lc=0, node_id=node_id).serialize()
    return HLCTimestamp(pt_ms=prev.pt_ms, lc=prev.lc + 1, node_id=node_id).serialize()