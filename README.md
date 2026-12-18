<p align="center"><img src="docs/banner.png" width="900" alt="Agents graph: a live comic pane for Claude Code that shows what every agent is doing, right beside the chat. Shown with a frame of the pane: the session header, The central casting with tokens by model, and the Mission log with four working agents"></p>

# Agents graph

A live side pane for Claude Code that shows what your agents are doing, drawn as a comic.

```
claude plugin install agents-graph --marketplace salpbes/agents-graph
```

Unofficial and not affiliated with Anthropic. Free and MIT-licensed. Tested on Windows, and installed and run on macOS.

**Why:** when Claude hands work to several agents at once, the chat shows little of who is doing what, which model is burning tokens, or how close you are to your plan limits. This pane puts all of that beside the chat, and makes it fun to watch.

<p>
  <img src="docs/team-in-action.gif" width="440" alt="Recording of the pane: The central casting on top shows tokens by model; below it the Mission log, with four robot agents on Haiku, Sonnet, Opus and Fable, each with a heartbeat monitor and the file it is reading; one finishes with Shipped it">
  <img src="docs/header.gif" width="440" alt="Recording of the pane's header: the plan bar fills as steps are checked off, the speech bubble shows what Claude is doing, with context, agents, model and plan usage below">
</p>

<sub>Recorded in the Claude desktop app.</sub>

## What it shows

- **Mission log:** the plan Claude is working through, with each agent under the step it was started for: its model, tokens, how full its context is, tool calls, errors and a rough time left. It comes back when you reopen a chat, with unfinished work shown as paused.
- **Team chatter:** who gave whom a job, messages between agents, reports, decisions, and questions for you. The bold opening words are jokes; what follows comes from the real message, report or job title. Lines about crashes, stops and new plans are worded by the pane.
- **Plan usage:** your 5-hour and weekly limits, when they reset, and whether you are on pace to run out. If you pay per request (an API key or a cloud provider), it shows the estimated cost instead.
- **Next blockbuster film's scenario:** the notes Claude saved to its memory during the chat, for later conversations: what each is about (you, how to work, the project, or where to look), its one-line description, and whether it was saved or updated. It appears only once Claude saves one.
- **On set** and **Bloopers**, side by side: the files Claude and its agents created or changed in the chat (who edited each, how often, and which are new), and what went wrong (failed commands, edits that didn't apply, calls you refused, agents that crashed), each with the first line of its error. Each appears only once it has something to show; alone, it takes the full width.
- **Shooting schedule:** the moments that shaped the project's design, over a Gantt chart of when its recent sessions and their agents were at work. There are three kinds: **Director's call** (a design decision), **Plot twist** (a change of course) and **Premiere** (a release). Each keeps why it was decided and who made the call. Claude records a milestone with the mod's `milestone` tool when a design decision is made; a `git tag` or `gh release create` is recorded as a release; and you can add one yourself with `/agents-graph milestone Title - why`. The schedule is kept per project folder across sessions (a worktree counts as its project), and appears once the project has its first milestone.
- **Background work:** commands, monitors and workflows running behind the chat.
- **The central casting:** which models did the work, at the top of the panel.
- **Other sessions:** every other running session that has the mod, and which of them need you. You also get a notification when one starts waiting.

In the Comic look everyone has a face: Mastermind (the main conversation) is a brain, agents are robots in their model's colour, and an agent whose task or type says "referee" or "judge" dresses for the part. A working agent has a heartbeat monitor, with a glow sweeping along its trace: bright while it uses a tool, soft while it thinks, a fading flat line when it has done nothing for three minutes. Its beats stand taller the higher its effort setting, and the sweep speeds up with the tool calls it made in the last minute. It also collects a coffee cup for every 40k tokens.

Switches at the top of the pane change the look (**Comic** or **Clean**) and the colours (**Auto**, **Light** or **Dark**). Time estimates are guesses based on finished steps and agents.

<p>
  <img src="docs/chatter.svg" width="430" alt="Team chatter: the Inspector gives Mastermind a quest, Mastermind hands out a job, agents talk and report back, all in speech bubbles">
  <img src="docs/log.svg" width="430" alt="The central casting on top, showing tokens by model; below it the Mission log: plan steps with robot agents under them, each saying what it is working on, with a heartbeat monitor whose glow sweeps along the trace">
</p>

<p>
  <img src="docs/schedule.svg" width="430" alt="Shooting schedule: numbered starbursts for six milestones over a Gantt chart of six sessions, with thin bars for their agents and a red line for now; below, the newest milestones: a Director's call, two Premieres and a Plot twist, each with why and who made the call">
</p>

<sub>Illustrations: drawn by the pane's own code, with made-up data.</sub>

## Install

In the Claude desktop app: click **+** next to the prompt box, then **Plugins**, **Manage plugins**, **Add**, **Add marketplace**, **Add from a repository**, and enter `salpbes/agents-graph`. Then add the plugin and restart the app.

At the prompt of a Claude Code terminal session:

```
/plugin install agents-graph --marketplace salpbes/agents-graph
```

Answer `y` to add the marketplace, then pick a scope (user scope loads it in every session).

From a shell:

```
claude plugin install agents-graph --marketplace salpbes/agents-graph
```

The pane opens by itself when a session starts. `/agents-graph` brings it back, and replies with a short text summary: the current step, running agents, plan usage, your other sessions and the latest milestone. `/agents-graph milestone Title - why` records a milestone for the project.

## Updating

New versions may not arrive by themselves. To get the latest one, run this in a terminal:

```
claude plugin marketplace update agents-graph
claude plugin update agents-graph@agents-graph
```

Then start a new chat. In a terminal session that is already open, `/reload-plugins` loads it too. Your settings are kept.

## Your name

The team calls you "Inspector". To change it, set **Your name** in the mod's settings, or add this to `~/.claude/settings.json`:

```json
"pluginConfigs": {
  "agents-graph@agents-graph": { "options": { "yourName": "Captain Ada" } }
}
```

## What it runs

The mod is one hooks module (`hooks/register.tsx` and the files it imports), all readable TypeScript. It starts no programs, runs no scripts and makes no network requests. While a session runs, it:

- listens to Claude Code's own events in that session: plans, tool calls, agents starting and finishing, messages between them, and the end of each turn;
- asks Claude Code for the session's model, context size, plan-usage limits, cost estimate and the kind of sign-in;
- reads the chat titles Claude Code keeps under `~/.claude/projects/`, and, right after Claude writes or edits a memory note there, the top of that note (its name, kind and description);
- checks whether a file already exists just before Claude writes it, to mark new files, and reads the project's folder from the session, to show paths relative to it;
- writes one small file per session to `~/.claude/mods-data/agents-graph/sessions/`, reads the other sessions' files from there, and keeps your look and colour choices in `~/.claude/mods-data/agents-graph/prefs.json`;
- keeps each project's milestones, and when its sessions worked, in one file per project folder in `~/.claude/mods-data/agents-graph/projects/`, only once the project has a milestone;
- draws the pane, shows a notification when another session needs you, and adds the `/agents-graph` command and a `milestone` tool Claude can call.

It writes nothing else: no settings, instructions, build or start-up files.

### What each hook does

Every hook only watches. Each one passes the event on to Claude Code unchanged, so it never decides, blocks, approves or alters anything. The one exception is the mod's own `milestone` tool: its hook answers the call by saving the milestone.

| Hook | When it runs | What it does |
|---|---|---|
| `session.start`, `session.end` | A session opens or closes | Adds `/agents-graph` and the `milestone` tool, opens the pane, brings back the session's log; saves the session's file |
| `prompt.submit` | You send a message | Notes the new request, so an old plan is put aside |
| `turn.start`, `turn.complete`, `turn.abort` | Claude starts or ends a reply | Tracks whether Claude is working, and checks off a finished step |
| `session.append` (responses) | Claude writes a reply | Reads plan updates as soon as they are written |
| `tool.call` | Any tool is used | Records what each agent is doing, plans, skills, background commands, memory notes saved, files changed, failed or refused calls, and releases made with `git tag` or `gh release create` |
| `tool.call` (`milestone`) | Claude calls the mod's `milestone` tool | Saves the milestone to the project's file and answers the call |
| `agent.spawn` | An agent starts | Adds its card; reads the result only |
| `classic.Stop` | A reply ends | Checks which background tasks are still running |
| `classic.PermissionRequest`, `classic.Elicitation` | Claude asks you something | Marks the session as waiting for you |
| `ui.render` (Spinner) | The "working" word is drawn | Reads the word to show it in the pane; the spinner is left as it is |
| `ui.render` (Pane), `command.run` | The pane is drawn, or you run `/agents-graph` | Draws the pane, and replies with the text summary; with `milestone`, saves your milestone |

## Privacy

The mod makes no network requests of its own. It asks Claude Code which kind of sign-in you use (a subscription or an API key, for example), only to decide whether to show costs. So that sessions can show each other, and bring their log back after a restart, each one writes a small file to `~/.claude/mods-data/agents-graph/` on your computer. It holds the session's title, plan and agents, plus short excerpts of your requests and the agents' messages and reports, the names and descriptions of memory notes saved in the chat, the paths of files changed, and the first line of each error (with long folder paths shortened). A project with milestones also gets a file there, under `projects/`, named after its folder's path: the milestones (title, why, who made the call), and each session's title, model and working times. Nothing is written into the project itself, so milestones are never committed or published with your code. These files are not encrypted and are not deleted automatically; you can delete the folder at any time.

## Good to know

- It needs a recent Claude Code version with support for mods (hooks modules), which is an early feature and may change. Built and tested with 2.1.337, on Windows; it also runs on macOS.
- The drawn pane needs the Claude desktop app. The terminal shows a plain text list. The mobile app does not show the pane (tried through Remote Control), but it does show the text summary that `/agents-graph` replies with.
- It is not in Anthropic's plugin directory, which takes mods only from Verified company accounts. Install it from GitHub as above.
- The plan comes from the desktop app's task list, or from `TodoWrite`. Other task lists are not read.

## Development

```
claude plugin validate .
claude plugin test .
```

## Credits

The idea, and parts of the code that tracks plans, agents and sessions, come from [claude-agents-view](https://github.com/qaokss/claude-agents-view) by qaokss (MIT). The Clean look uses colour values from [Cloudscape](https://cloudscape.design/)'s published design tokens (Apache 2.0). This project is not affiliated with Anthropic, AWS or qaokss.

## License

[MIT](LICENSE)
