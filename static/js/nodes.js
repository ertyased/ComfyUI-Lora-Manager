import { appCore } from './core.js';
import { initNodeLoras } from './components/NodeLoras.js';

document.addEventListener('DOMContentLoaded', async () => {
    await appCore.initialize();
    initNodeLoras(document.getElementById('nodeLoras'));
});
