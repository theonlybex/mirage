---
{"id":"regular","name":"Regular","describe":"No format: the video is cut the way the person asks, with nothing added.","words":["video","edit","clip","cut this","regular"],"beats":["shot"],"free":true}
---
A regular video has no format. There is no story shape to fit it into, no playbook to measure it against, no length to aim for and no title style. Do what the person asked, and nothing they didn't ask for. This is what every new video is unless the person asks for a build story, a vlog or a short by name.

## What goes in
- The person's own footage, in the order they asked for (the order it was shot in when they didn't say), cut where they said to cut.
- The clip's own sound: write `"audio": "keep"` on every shot where someone talks or the sound matters. The person's voice is the video.
- `beat` can be any word that says what the shot is (`shot`, `intro`, `fight`, `answer`); nothing is checked against it.
- `output` is the size and shape of the footage itself (a 1920×1080 recording makes a 1920×1080 video). Never crop it into another shape unless the person asks.

## What stays out unless the person asks for it
Leave each of these out. Don't offer them one by one either; when the edit is done, one line saying they are there if wanted is enough.
- Music and sound effects. When the person asks for music (a game's own soundtrack in the background, say), they give the file; put it in `music/`, run `music`, and place one quiet cue under the talking.
- Zooms and animated moves (`zoom`, `move`), and cropping (`frame` stays `fit`, `focus` is left alone): the whole picture stays on screen, as it was recorded, so what the person is talking about is never pushed out of the frame.
- On-screen text, cards and labels (`overlays`, card items).
- Burned-in captions: write `"captions": { "style": "off" }`.
- Speed changes and montages.
- Narration (`slots`, `guide`, `vo`, `speak`): the person already talks in the footage. Only footage with no voice needs it, and only when asked.
- Thumbnails, titles, descriptions and the forecast (`thumbnail`, `predict`), and shorts made from the video.

## Where a cut falls
A cut that clips a word, lands tight against speech or stops before the thought is finished sounds wrong, and it is the first thing a viewer notices.
- Read the clip's transcript in `catalog.json` (each word has its start and end) and cut at pauses, between sentences. Start a shot about 0.15 s before its first word and end it about 0.3 s after its last, so there is a breath on both sides.
- Never end a shot before the idea being told is finished: keep the whole sentence, and the next one when it completes the thought. When in doubt, keep more.
- Never cut inside a word.
- `check` measures this for every shot that keeps its sound and prints a `⚠` with the time to use. Fix every one before showing the person the cut.

## The person approves every cut
The person decides whether each clip is cut well; a shot is part of the finished video only once they have said so.
1. After `cut`, show them the shots, numbered in order, one line each: when it plays, and the first and last few words said in it. For example: `3 · 0:41–1:07 · “So the first thing I tried…” → “…and that's why it failed.”`
2. Ask them to watch the rough cut and say, shot by shot, whether it is cut well: whether it starts and ends in the right place and nothing is missing. They can answer for all at once ("all good", "3 ends too early, 5 can go").
3. Change what they named, `cut` again, and ask again about the shots that changed. Leave the approved ones exactly as they are.
4. Only when every shot is approved, run `render` for the final video.
