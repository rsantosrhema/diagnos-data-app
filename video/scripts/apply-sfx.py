#!/usr/bin/env python3
"""Aplica a folha de SFX afinada no real-sfx (out/sfx-work/cues-vertical.json, congelada com sheet.py freeze)
a um render base do HyperFrames. Para o LinkedIn, troca os tempos pelos de out/hf/events-linkedin.json
(mesmos eventos, mesma ordem; só o CTA e a assinatura mudam de lugar).
  python3 scripts/apply-sfx.py <vertical|linkedin> <base.mp4> <saida.mp4>"""
import json, subprocess, sys, pathlib
V = pathlib.Path(__file__).resolve().parent.parent
SKILL = V.parent / ".claude/skills/real-sfx"
variant, base, out = sys.argv[1], pathlib.Path(sys.argv[2]).resolve(), pathlib.Path(sys.argv[3]).resolve()
sheet = json.loads((V / "out/sfx-work/cues-vertical.json").read_text())
events = json.loads((V / f"out/hf/events-{variant}.json").read_text())
cues = sorted(sheet["cues"], key=lambda c: c["t"])
if len(cues) != len(events):
    sys.exit(f"folha com {len(cues)} sons para {len(events)} eventos: regenere a folha")
ref = json.loads((V / "out/hf/events-vertical.json").read_text())
for c, e, r in zip(cues, events, ref):
    c["t"] = round(c["t"] + (e["t"] - r["t"]), 3)  # mantém o ajuste fino de ancoragem do real-sfx
sheet["cues"] = cues
sheet["video"] = str(base)
tmp = V / f"out/sfx-work/cues-{variant}-{base.stem}.json"
tmp.write_text(json.dumps(sheet, ensure_ascii=False, indent=1))
subprocess.run([sys.executable, "scripts/mix.py", str(tmp), "--out", str(out), "--voice-safe", "--voice-depth", "light", "--no-match-layer"],
               cwd=SKILL, check=True)
