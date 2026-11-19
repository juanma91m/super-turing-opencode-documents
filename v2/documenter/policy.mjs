export const DOC_CHILDREN = ['artifact-planner', 'artifact-renderer', 'content-editor', 'data-viz', 'diagram-designer', 'visual-qa'];
export const DOCUMENT_ROLES = ['documenter', ...DOC_CHILDREN];
export const RENDER_TOOLS = ['artifact-render', 'artifact-preview', 'artifact-validate', 'artifact-fonts', 'artifact-service-flow', 'artifact-narrated-sequence', 'artifact-verify-receipt'];
export const ALL_TOOLS = [...RENDER_TOOLS, 'excalidraw-canvas'];
export const roleTools = { documenter: ALL_TOOLS, 'artifact-renderer': RENDER_TOOLS, 'visual-qa': ['artifact-preview', 'artifact-validate'] };
export const MEMORY_WRITES = ['engram_mem_save', 'engram_mem_session_summary', 'engram_mem_update', 'engram_mem_judge', 'engram_mem_review'];
export const documentMemoryOverrides = Object.fromEntries(DOC_CHILDREN.map(id => [id, Object.fromEntries(MEMORY_WRITES.map(name => [name, 'deny']))]));
