"""Build the game's mono sound sprite from the original Suno MP3 exports."""
import argparse
from array import array
import ctypes as C
from ctypes.util import find_library
import json
import math
from pathlib import Path
import sys
import wave
import zipfile

ROOT = Path(__file__).resolve().parent
RATE = 22050
UNITS = ("Warden|Longbow|Ram|Drakeguard|Emberwing|Cinder Drake|Imp|Chain Fiend|"
         "Siegeborn|Rivet Scout|Bolt Walker|Mortar Cart|Prowler|Barkhide|Mimic|"
         "Humans|Dragons|Demons|Gnomes|Shapeshifters|Werewolf|Grazer|Ancient|City").split("|")
ALIASES = dict(zip(UNITS[15:21], ["Human Champion", "Dragon Champion", "Demon Champion",
                                   "Gnome Champion", "Shapeshifter Champion", "Werewolf Form"]))


class Mp3Header(C.Structure):
    _fields_ = [(key, C.c_int) for key in ("parsed", "channels", "rate", "bitrate",
                "mode", "mode_ext", "framesize")] + [("samples", C.c_ulong),
                ("totalframes", C.c_int), ("framenum", C.c_int)]


def decode(lib, data):
    if data.startswith(b"ID3"):
        tag_size = sum((b & 127) << shift for b, shift in zip(data[6:10], [21, 14, 7, 0]))
        data = data[10 + tag_size:]
    decoder = lib.hip_decode_init()
    header = Mp3Header()
    left, right = (C.c_short * 1152)(), (C.c_short * 1152)()
    pcm = array("h")
    try:
        offset = 0
        while True:
            part = data[offset:offset+512]
            offset += len(part)
            count = lib.hip_decode1_headers(decoder, part, len(part), left, right, C.byref(header))
            if count < 0:
                raise ValueError("Invalid MPEG audio frame")
            if not count and not part:
                break
            pcm.extend((left[i] + right[i]) // 2 if header.channels == 2 else left[i]
                       for i in range(count))
    finally:
        lib.hip_decode_exit(decoder)
    if not pcm:
        raise ValueError("Empty recording")
    # Average each source interval when downsampling for the mono effects bus.
    ratio = header.rate / RATE
    return [sum(chunk) / len(chunk) for i in range(int(len(pcm) / ratio))
            if (chunk := pcm[int(i * ratio):max(int(i * ratio) + 1, int((i + 1) * ratio))])]


def one_shot(samples, max_seconds):
    hop = RATE // 200
    levels = [math.sqrt(sum(x*x for x in samples[i:i+hop]) / len(samples[i:i+hop]))
              for i in range(0, len(samples), hop)]
    gate = max(24, max(levels) * 0.045)
    active = [i for i, level in enumerate(levels) if level >= gate]
    if not active:
        raise ValueError("Silent recording")
    start = max(0, (active[0] - 1) * hop)
    end = min(len(samples), (active[-1] + 4) * hop, start + int(max_seconds * RATE))
    clip = samples[start:end]
    rms = math.sqrt(sum(x*x for x in clip) / len(clip))
    gain = min(23000 / max(map(abs, clip)), 5400 / rms)
    return array("h", (round(x * gain * min(1, i / 24, (len(clip)-1-i) / 300))
                       for i, x in enumerate(clip)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("interaction_archive", type=Path)
    parser.add_argument("capital_archive", type=Path)
    parser.add_argument("--lame", default=find_library("mp3lame"), help="Path to a LAME library with HIP decoding")
    args = parser.parse_args()
    if not args.lame:
        parser.error("Supply --lame with the path to libmp3lame")
    lib = C.CDLL(args.lame)
    lib.hip_decode_init.restype = C.c_void_p
    lib.hip_decode_exit.argtypes = [C.c_void_p]
    lib.hip_decode1_headers.argtypes = [C.c_void_p, C.c_char_p, C.c_size_t,
                                       C.POINTER(C.c_short), C.POINTER(C.c_short), C.POINTER(Mp3Header)]
    bank, ranges = array("h"), []
    files = []
    for unit in UNITS:
        name = ALIASES.get(unit, unit)
        files.extend([(name + " Selected", 0.65), (name + " Attack", 1.05)]
                     if unit != "City" else [("City Alarm", 0.85), ("City Defensive Shot", 1.05)])
    interactions = [("UI Button Press", 0.14), ("Mana Conduit Build", 0.90), ("Soul Pickup", 0.45)]
    capitals = [(race + " Capital", 1.25) for race in UNITS[15:20]]
    results = [("Victory Fanfare", 30), ("Defeat Melody", 30)]
    for archive, cues in [(args.archive, files), (args.interaction_archive, interactions),
                          (args.capital_archive, capitals + results)]:
        with zipfile.ZipFile(archive) as source:
            entries = {p.lower(): p for p in source.namelist()}
            for name, limit in cues:
                clip = one_shot(decode(lib, source.read(entries[name.lower() + ".mp3"])), limit)
                ranges.append([len(bank) / RATE, len(clip) / RATE])
                bank.extend(clip)
    if sys.byteorder != "little":
        bank.byteswap()
    with wave.open(str(ROOT / "dist/creature-bank.wav"), "wb") as out:
        out.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        out.writeframes(bank.tobytes())
    (ROOT / "dist/sound-index.js").write_text(
        "export const cueNames=" + json.dumps(UNITS) + ";\n" +
        "export const interactionNames=" + json.dumps([name for name, _ in interactions + capitals + results]) + ";\n" +
        "export const cueRanges=" + json.dumps(ranges) + ";\n")


if __name__ == "__main__":
    main()
