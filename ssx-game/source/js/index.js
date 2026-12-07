import { isDemo } from './backend.js';
if (isDemo()) {
  document.getElementById('demoNote').innerHTML = '<div class="banner" style="margin-top:24px"><b>Demo mode.</b> Firebase isn\'t connected yet, so the game only works across tabs on this one computer. Open the teacher page, create a game, then use "Open a student tab" to play along. See SETUP.md to go live with a class.</div>';
}
