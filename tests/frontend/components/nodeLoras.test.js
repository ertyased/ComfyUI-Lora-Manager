import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../static/js/utils/uiHelpers.js', () => ({
    showToast: vi.fn(),
    copyToClipboard: vi.fn(),
    buildLoraSyntax: (name, tips) => `<lora:${name}:${tips.strength ?? 1}>`,
}));
vi.mock('../../../static/js/components/shared/ModelModal.js', () => ({
    showModelModal: vi.fn(async () => {
        document.getElementById('modelModal')?.remove();
        document.body.insertAdjacentHTML('beforeend', '<div id="modelModal"><div class="info-grid"></div></div>');
    }),
}));
vi.mock('../../../static/js/state/index.js', () => ({
    state: { global: { settings: { blur_mature_content: true, mature_blur_level: 'R' } } },
}));

import { initNodeLoras } from '../../../static/js/components/NodeLoras.js';
import { copyToClipboard } from '../../../static/js/utils/uiHelpers.js';
import { showModelModal } from '../../../static/js/components/shared/ModelModal.js';
import { state } from '../../../static/js/state/index.js';

const lora = { name: 'a', strength: 0.8, clipStrength: 0.8, active: true, expanded: false };
const node = {
    id: 3,
    graph_id: 'root',
    title: 'Loader',
    comfy_class: 'Lora Loader (LoraManager)',
    mode: 0,
    capabilities: { supports_lora: true, loras: [lora] },
};
const model = (file_name, extra) => ({
    folder: '', file_name, model_name: file_name, file_path: `/m/${file_name}.safetensors`,
    preview_url: '/p.png', preview_nsfw_level: 0, base_model: 'Anima', usage_tips: '', ...extra,
});
const items = [
    model('a', { civitai: { trainedWords: ['word one'] } }),
    model('b.v2', { preview_nsfw_level: 16, usage_tips: '{"strength":0.6}' }),
];

const posts = (url) => fetch.mock.calls.filter(([u]) => u === url).map(([, o]) => JSON.parse(o.body));
const edits = () => posts('/api/lm/update-node-widget').map((body) => body.value);
const $ = (selector) => document.querySelector(selector);

describe('Nodes tab', () => {
    beforeAll(async () => {
        global.fetch = vi.fn();
    });

    beforeEach(() => {
        fetch.mockReset();
        fetch.mockImplementation(async (url) => ({
            ok: true,
            json: async () => {
                if (url.includes('/loras/list')) return { items };
                if (url.includes('base-models')) return { base_models: [{ name: 'Anima' }] };
                return { success: true, data: { nodes: { 'root:3': node } } };
            },
        }));
    });

    it('lists, edits, restores, searches and opens models', async () => {
        initNodeLoras(document.body);
        await vi.waitFor(() => expect($('.node-loras-thumb img')).not.toBeNull());

        $('.node-loras-step').click();
        document.querySelectorAll('.node-loras-step')[3].click();
        $('.node-loras-toggle-all').click();
        expect(edits()).toEqual([
            { name: 'a', strengthStep: -0.05 },
            { name: 'a', clipStep: 0.05 },
            { all: true, active: false },
        ]);

        $('.node-loras-remove').click();
        await vi.waitFor(() => expect($('.node-loras-undo').hidden).toBe(false));
        $('.node-loras-undo-button').click();
        await vi.waitFor(() => expect($('.node-loras-undo').hidden).toBe(true));
        expect(edits().at(-1)).toEqual({ restore: [{ index: 0, lora }] });

        $('.node-loras-word').click();
        expect(copyToClipboard).toHaveBeenCalledWith('word one');

        $('.node-loras-name').click();
        await vi.waitFor(() => expect(showModelModal).toHaveBeenLastCalledWith(items[0], 'loras'));

        const search = $('.node-loras-search');
        search.value = 'b';
        search.dispatchEvent(new Event('input'));
        await vi.waitFor(() => expect(document.querySelectorAll('.node-loras-card').length).toBe(2));
        expect(fetch.mock.calls.some(([u]) => u.includes('search=b') && u.includes('base_model=Anima'))).toBe(true);

        const [present, other] = document.querySelectorAll('.node-loras-card');
        expect(present.querySelector('.node-loras-add').disabled).toBe(true);
        expect(other.querySelector('img').classList.contains('blurred')).toBe(true);

        other.querySelector('.node-loras-open').click();
        await vi.waitFor(() => expect($('#modelModal .node-loras-modal-preview')).not.toBeNull());
        state.virtualScroller.updateSingleItem(items[1].file_path, { usage_tips: '{"strength":0.3}' });
        other.querySelector('.node-loras-add').click();
        await vi.waitFor(() => expect(posts('/api/lm/update-lora-code')).toEqual([
            { lora_code: '<lora:b.v2:0.3>', mode: 'append', node_ids: [{ node_id: 3, graph_id: 'root' }] },
        ]));
    });
});
