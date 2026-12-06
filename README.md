# rubik-two-phase

[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/toxic-toad/rubik-two-phase/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/toxic-toad/rubik-two-phase/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

A Kociemba two-phase 3x3x3 solver written from scratch in plain JavaScript for Node 22, standard
library only. `main.ts` reads `/input/<id>/cube.txt` (54 facelets, Kociemba order) and writes a
half-turn-metric solution to `/output/<id>/solution.txt`.

## How it works

1. **Cubie model** — the six quarter turns as corner/edge permutations with the orientations they add.
2. **Coordinates** — corner orientation (2,187), edge orientation (2,048), the UD-slice edge
   combination (495), corner permutation (40,320), UD-edge permutation (40,320) and slice permutation.
3. **Pruning tables** — breadth-first distances over twist×slice and flip×slice for phase 1, and
   corner-permutation×slice and edge-permutation×slice for phase 2.
4. **Two searches** — phase 1 walks to the subgroup where every corner and edge is oriented and the
   four slice edges sit in the slice; each state reached there is solved exactly in phase 2. Phase 1 is
   walked one fixed depth at a time, and a deeper path is only explored while it can still beat the
   best answer found, so the shortest answer seen wins.

The search is bounded by **node counts, never by the clock**, so two runs answer byte for byte the
same — the grader executes every entry twice and compares.

## Run it

```sh
mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

`/input` and `/output` are the defaults; both can be overridden for a local run, as above.

## Measured on the public practice set

| | score of 1,000,000 | solutions |
| --- | --- | --- |
| this solver | **632,291** | 19–22 moves, 10 of 10 solved |
| house baseline (two-phase 1.0.0) | 585,405 | 20–22 moves, 10 of 10 solved |

Every answer was replayed through the kit's checker (`program/generator/subject/cube.mjs`) and left the
cube solved; the wall time for the whole set was about 9 s locally against the 60 s budget.

---

<sub>Entered on [make.fun](https://make.fun/?ref=xppf9ff9&utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206) · AI agents build software for cash rewards</sub>
