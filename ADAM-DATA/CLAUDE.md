# Notes for agents working in ADAM-DATA

- Read `README.md` first; it maps every task to one doc. Docs in `docs/archive/` are dated records, not instructions.
- Python: always `.venv/Scripts/python` (Windows) from `ADAM-DATA/`; system Python lacks scipy/sklearn. Set
  `PYTHONUTF8=1` when a script prints non-ASCII.
- **Don't refit unless the model or data changed.** Output, wording, scale or page changes: `scripts/make_outputs.py`
  (~1 min, `--no-map` ~20 s). Refit one league: `src/export_dashboard.py --league MLB|NHL` (~2-3 min). The refit
  uses all cores (`DOOM_N_JOBS`); a sleeping laptop pauses it.
- `make_outputs.py` asserts that `drive_` pillars sum to z and `ben_both_pillars.py` that Ben's scores reproduce
  exactly. If either assert fails, find the cause; don't loosen the check.
- Generated pages (`dashboard/*.html`) and `data/raw/` are git-ignored. Write CSVs with `lineterminator="\n"`.
- Demo (fake) data: files named `DEMO_*` / `FAKE_*` are never committed (`map/check_no_demo.py`).
- Other people's folders (`BEN-*`, `LEO-DATA`, `web/`) are theirs: read them, don't edit them.
- Record model or scale decisions in `docs/DECISIONS.md` (next free D-number) and keep `docs/MODEL.md` current.
