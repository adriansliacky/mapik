/* Entry point of the app: activities, editor, blind map and home hero. */

import { classicData } from './classic-data.js';
import { initActivities, openActivityFromQuery } from './classic-activities.js';
import { initEditor, openEditorAt } from './editor.js';
import { initFullscreen } from './fullscreen.js';
import { initHero } from './hero.js';
import { initLayerSettings } from './map-layers.js';
import { initRenameNotice } from './notice.js';
import { initRivers } from './rivers.js';
import { registerRoute, startRouter } from './navigation.js';
import { toast } from './classic-ui.js';

async function boot() {
  try {
    initFullscreen();
    initRivers();
    initHero();
    initLayerSettings();
    initRenameNotice();
    await initActivities();
    await initEditor();
    // Preload the configuration and map index; scenes and .mef files stay lazy.
    await classicData.init();
    registerRoutes();
    startRouter();
  } catch (error) {
    console.error(error);
    toast(`Aplikáciu sa nepodarilo spustiť: ${error.message}`, 'error', 6000);
  }
}

function registerRoutes() {
  registerRoute('classic-setup', (route) => openActivityFromQuery(
    { ...route, autostart: false },
    { history: false, replace: true }
  ));
  registerRoute('classic-game', (route) => openActivityFromQuery(
    { ...route, autostart: true },
    { history: false, replace: true }
  ));
  registerRoute('editor', (route) => openEditorAt(route.mapKey, { history: false }));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
