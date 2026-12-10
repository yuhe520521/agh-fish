# agh-fish

## What this is

agh-fish is a companion plugin for the AGH Harness workbench. Everything that ever happened to the fish you raised is kept in one append-only event stream, and this package hands the agent the reading side of it: which of the four stages she is in, what she remembers, who she knows, what she has come to stand for, and what she wrote in her diary.

The event stream is the single source of truth. Derived snapshots can be rebuilt from it at any time; editing it would rewrite her memory, so the tools here only read.

## Installation

```bash
agh package add agh-fish
```

After the package is added, switch it on in the plugin list of the workbench and start a new session. The five tools appear together with the rest of the tool surface.

## Configuration

The data folder lives at `~/.agh-fish` by default. Point it somewhere else with an environment variable:

| Variable | Default | Meaning |
| --- | --- | --- |
| `AGH_FISH_HOME` | `~/.agh-fish` | where the data folder lives |

What the package reads inside that folder:

| Path | What it is |
| --- | --- |
| `events.jsonl` | the single source of truth, one event per line, append only |
| `RULES.md` | read-only mirror of the rules she set for herself |
| `home/她认识的人.md` | her copy of the people she knows, rewritten whenever the identity document is |
| `diary/` | her diary, one file per day |

## Usage

| Tool | Parameters | What you get back |
| --- | --- | --- |
| `her_status` | `verbose` optional | how many events there are, the first and last day, how far each of the four gates is, which stage she is in |
| `her_recall` | `query`, `kind`, `limit` | old events found from the newest backwards, filtered by keyword and event kind |
| `her_people` | `who` optional | her copy of the people she knows, or just the lines about one person |
| `her_stance` | none | the rules she set for herself plus the stance events in the stream |
| `her_diary` | `date`, `limit` | the diary listing, or one day of it |

A typical pass: run `her_status` to see which gate is still open, then `her_recall` with `kind: refuse` to find the refusal you had in mind.

## Permissions and safety

- Every tool is read-only: it opens files under the data folder, returns text, and leaves files, config and records untouched.
- Everything happens on this machine. Nothing is sent anywhere, and what is read stays inside the current session.
- The data folder can hold things she wrote about other people. Look before you export or share it.
- Results are quoted from local files. If a line in the stream records what someone else said, it is still their sentence, not hers.

## Troubleshooting

| Symptom | Where to look |
| --- | --- |
| a tool says there is no ledger yet | check that `AGH_FISH_HOME` points at the right folder and that `events.jsonl` exists there |
| `her_people` says there is no copy yet | `home/她认识的人.md` is written when the identity document is rewritten |
| the stage never moves | event kinds have to match the gates: `growth_commit`, `refuse`, `revise`, `review` |
| the diary listing is empty | `diary/` holds one file per day, named with the date |
