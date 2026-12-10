# OpenStax 631

The ELEC 631 Fall 2026 final projects, combined into one course on OpenStax Biology 2e section 12.2 (Characteristics and Traits).

Live at https://lab.darshon.com/631/ (class password needed). 107 second video: https://lab.darshon.com/631-video/

One sign-in, one concept map, one learner model. A learner picks a concept, reads the textbook passages for it, and then learns it four ways. Every graded answer from any of the four updates the same mastery record.

## What each group's work became

| Group | Their project | What it is here |
|---|---|---|
| 1 | OpenStax game agent | Play: the Hex Settlers game, plus 117 quoted textbook facts on the reading pages |
| 2 | AdaptivePath | The ten-concept map and prerequisites, the textbook passages and 12 figures, 320 practice questions, and the mastery rules |
| 3 | Hypothesis Bench | Experiment: the test cross and Inside the pea |
| 6 | Critical Lens | Critique the AI: all 78 items for 12.2, and the adaptive item picker |
| 6 | Rasch model (Devan Shan) | The ability estimate, and 80 of the 100 true/false items |

Groups 4 and 5 had not sent code when this was built (10 Dec 2026).

## How it fits together

- `app/scripts/import*.py` read the group repos and build `app/data/`. Nothing in a group repo is edited. Re-run them after a `git pull`.
- `app/data/graph.json` is the concept map: ten concepts, `c01` to `c10`. Group 1's twelve concepts and the four textbook learning objectives are mapped onto them in `app/scripts/import.py`.
- `app/server/model.mjs` is the learner model. Mastery per concept uses Group 2's rule set (`bio-l2-v1`). Overall ability uses Group 6's probit Rasch engine. `app/server/model.test.mjs` has 8 tests.
- Every activity reports the same event shape (`LearnEvent` in `app/web/src/api.ts`) to `POST /api/events`.
- Practice and Critique are rebuilt in the app's own UI from the groups' data. Experiment is Group 3's page with six small patches, shown in a frame. Play talks to Group 1's game server through a proxy that only allows the play routes.

## Other folders

- `compare/` is a before and after page for each group's app.
- `video/` is everything that makes the video: the script (`narration.json`), the voice script, the app recorder, the 3D scene and `compose.sh`.
- `deploy/` has the Docker file for Group 1's server, the systemd unit and the Caddy route.

## Run it

```
cd deploy && docker compose up -d --build g1     # Group 1's game server on 127.0.0.1:8631
cd ../app && npm install && (cd web && npm install && npm run build)
python3 -I scripts/import.py && python3 -I scripts/import_critique.py && python3 -I scripts/import_experiment.py && python3 -I scripts/import_game.py
CLASS_PASSWORD=choose-one node server/index.mjs  # http://127.0.0.1:8640
```

The group repos are expected in `repos/g1`, `repos/g2`, `repos/g3`, `repos/g6` and `repos/g6-rasch`.

## What is not done

- The live tutor in Practice is a short rewrite of Group 2's idea (it sees the question and your pick, and guides without giving the answer), not their full tutor. Each tester pastes their own Anthropic, OpenAI or DeepSeek key. It was checked with invalid keys only, so a real conversation has not been tested.
- Only section 12.2 is merged. Group 2 has seven more units, Group 6 has banks for 5.2 and 12.3, and Group 3 has four experiments outside 12.2.
- Group 3's page and Group 1's game engine still run as their own code inside the app. Only their results are merged.
- The concept tags on Group 6's items and Group 3's steps were assigned by reading each one. No subject expert has checked them.
- Group 3 grades a one-seed "can't tell yet" verdict as correct every time, so it can be used to raise test-cross mastery without learning anything.
- No student has used this yet. Nothing here says it helps anyone learn.

## Licenses

Group 2's code is AGPL-3.0. Group 3 and Group 6 are MIT. Group 1 and the Rasch repo have no code license. Textbook content is from OpenStax Biology 2e; Groups 1 and 2 mark it CC BY-NC-SA 4.0 and Group 6 marks it CC BY 4.0.
