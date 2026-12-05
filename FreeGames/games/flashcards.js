// The three flashcard games share one DOM-based screen (lib/flashui.js). They are registered in
// games/index.js with `dom: true`, so the runner's canvas loop is never used for them.
import { flashScreen } from "../lib/flashui.js";
export default { dom: true, screen: flashScreen };
