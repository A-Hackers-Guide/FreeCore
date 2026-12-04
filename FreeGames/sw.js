// FreeGames service worker: every game works offline (nothing needs the network).
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freegames",
  version: 2,
  shell: ["./", "index.html", "style.css", "app.js", "manifest.webmanifest", "icon.svg",
    "games/bloom.js", "games/bumper.js", "games/cascade.js", "games/checkers.js", "games/chess.js", "games/dots.js", "games/drift.js", "games/flipside.js", "games/fourup.js", "games/glimmer.js", "games/glowworm.js", "games/index.js", "games/klondike.js", "games/letterlock.js", "games/lumen.js", "games/mancala.js", "games/meta.js", "games/opencell.js", "games/paddle.js", "games/pixel.js", "games/puffin.js", "games/rooftop.js", "games/sapper.js", "games/shatter.js", "games/slider.js", "games/starlance.js", "games/sudoku.js", "games/temple.js", "games/wordhunt.js", "icons/cascade.svg", "icons/chess.svg", "icons/daily.svg", "icons/solitaire.svg", "icons/sudoku.svg", "lib/audio.js", "lib/data.js", "lib/draw.js", "lib/input.js", "lib/rng.js", "lib/runner.js", "logic/bloom.js", "logic/cards.js", "logic/checkers.js", "logic/chess-worker.js", "logic/chess.js", "logic/connect4.js", "logic/dots.js", "logic/freecell.js", "logic/klondike.js", "logic/letterlock.js", "logic/lumen.js", "logic/mancala.js", "logic/match3.js", "logic/mines.js", "logic/nonogram.js", "logic/reversi.js", "logic/sudoku.js", "logic/temple.js", "logic/ttt.js", "logic/words.js", "logic/wordsearch.js"],
});
