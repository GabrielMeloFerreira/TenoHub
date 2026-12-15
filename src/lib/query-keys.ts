export const queryKeys = {
  notes: {
    all: ['notes'] as const,
    list: () => ['notes', 'list'] as const,
    trash: () => ['notes', 'trash'] as const,
  },
  folders: {
    all: ['folders'] as const,
    list: () => ['folders', 'list'] as const,
  },
  tags: {
    all: ['tags'] as const,
    list: () => ['tags', 'list'] as const,
    links: () => ['tags', 'links'] as const,
  },
  tasks: {
    all: ['tasks'] as const,
    list: () => ['tasks', 'list'] as const,
    columns: () => ['tasks', 'columns'] as const,
    automations: () => ['tasks', 'automations'] as const,
  },
  focus: {
    recent: () => ['focus', 'recent'] as const,
  },
}

/*
 * Chaves das mutations. São persistidas junto com a fila offline: ao renomear uma
 * chave, suba o CACHE_VERSION em app/(app)/providers.tsx para descartar filas antigas.
 */
export const mutationKeys = {
  notes: {
    create: ['notes', 'create'] as const,
    updateContent: ['notes', 'updateContent'] as const,
    setFlags: ['notes', 'setFlags'] as const,
    setShare: ['notes', 'setShare'] as const,
    setReminder: ['notes', 'setReminder'] as const,
    markReminded: ['notes', 'markReminded'] as const,
    move: ['notes', 'move'] as const,
    trash: ['notes', 'trash'] as const,
    restore: ['notes', 'restore'] as const,
    deleteForever: ['notes', 'deleteForever'] as const,
    emptyTrash: ['notes', 'emptyTrash'] as const,
  },
  folders: {
    create: ['folders', 'create'] as const,
    update: ['folders', 'update'] as const,
    reorder: ['folders', 'reorder'] as const,
    delete: ['folders', 'delete'] as const,
  },
  tags: {
    addToNote: ['tags', 'addToNote'] as const,
    removeFromNote: ['tags', 'removeFromNote'] as const,
    rename: ['tags', 'rename'] as const,
    delete: ['tags', 'delete'] as const,
  },
  tasks: {
    create: ['tasks', 'create'] as const,
    update: ['tasks', 'update'] as const,
    delete: ['tasks', 'delete'] as const,
    createColumn: ['tasks', 'createColumn'] as const,
    updateColumn: ['tasks', 'updateColumn'] as const,
    deleteColumn: ['tasks', 'deleteColumn'] as const,
    createAutomation: ['tasks', 'createAutomation'] as const,
    updateAutomation: ['tasks', 'updateAutomation'] as const,
    deleteAutomation: ['tasks', 'deleteAutomation'] as const,
    logFocus: ['tasks', 'logFocus'] as const,
    markReminded: ['tasks', 'markReminded'] as const,
  },
  preferences: {
    appearance: ['preferences', 'appearance'] as const,
  },
}
