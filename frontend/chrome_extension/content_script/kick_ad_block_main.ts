// Runs in the page's own JavaScript world on kick.com at document_start (see
// manifest.json), so that fetch is wrapped before Kick's player uses it. The
// rest of the extension runs in the isolated world from main.ts.
import {
  installKickAdBlock,
  readKickAdBlockEnabled,
} from "./kick/kick_ad_block";

installKickAdBlock(window, readKickAdBlockEnabled);
