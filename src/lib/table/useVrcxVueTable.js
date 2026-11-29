import {
    columnFilteringFeature,
    columnOrderingFeature,
    columnPinningFeature,
    columnResizingFeature,
    columnSizingFeature,
    columnVisibilityFeature,
    createExpandedRowModel,
    createFilteredRowModel,
    createPaginatedRowModel,
    createSortedRowModel,
    isFunction,
    rowExpandingFeature,
    rowPaginationFeature,
    rowSortingFeature,
    sortFn_alphanumeric,
    sortFn_alphanumericCaseSensitive,
    sortFn_basic,
    sortFn_datetime,
    sortFn_text,
    sortFn_textCaseSensitive,
    tableFeatures,
    useTable
} from '@tanstack/vue-table';
import { computed, ref, unref, watch } from 'vue';

import configRepository from '../../services/config';

const baseFeatures = {
    rowSortingFeature,
    rowPaginationFeature,
    rowExpandingFeature,
    columnFilteringFeature,
    columnPinningFeature,
    columnSizingFeature,
    columnResizingFeature,
    columnOrderingFeature,
    columnVisibilityFeature,
    sortFns: {
        alphanumeric: sortFn_alphanumeric,
        alphanumericCaseSensitive: sortFn_alphanumericCaseSensitive,
        basic: sortFn_basic,
        datetime: sortFn_datetime,
        text: sortFn_text,
        textCaseSensitive: sortFn_textCaseSensitive
    }
};

/**
 * @param str
 */
export function safeJsonParse(str) {
    if (!str) {
        return null;
    }
    try {
        return JSON.parse(str);
    } catch {
        return null;
    }
}

/**
 * @param fn
 * @param wait
 */
function debounce(fn, wait) {
    let t = null;
    return (...args) => {
        if (t) {
            clearTimeout(t);
        }
        t = setTimeout(() => fn(...args), wait);
    };
}

/**
 * @param sizing
 * @param columns
 */
export function filterSizingByColumns(sizing, columns) {
    if (!sizing || typeof sizing !== 'object') {
        return {};
    }
    const ids = new Set((columns ?? []).map((c) => c?.id).filter(Boolean));
    const out = {};
    for (const [key, value] of Object.entries(sizing)) {
        if (ids.has(key)) {
            out[key] = value;
        }
    }
    return out;
}

/**
 * @param sorting
 * @param columns
 */
export function filterSortingByColumns(sorting, columns) {
    if (!Array.isArray(sorting)) {
        return [];
    }
    const ids = new Set((columns ?? []).map((c) => c?.id).filter(Boolean));
    return sorting.filter((s) => s && ids.has(s.id));
}

/**
 * @param order
 * @param columns
 */
export function filterOrderByColumns(order, columns) {
    if (!Array.isArray(order)) {
        return [];
    }
    const ids = new Set((columns ?? []).map((c) => c?.id).filter(Boolean));
    return order.filter((id) => ids.has(id));
}

/**
 * @param visibility
 * @param columns
 */
export function filterVisibilityByColumns(visibility, columns) {
    if (!visibility || typeof visibility !== 'object') {
        return {};
    }
    const ids = new Set((columns ?? []).map((c) => c?.id).filter(Boolean));
    const out = {};
    for (const [key, value] of Object.entries(visibility)) {
        if (ids.has(key)) {
            out[key] = value;
        }
    }
    return out;
}

/**
 * @param col
 */
export function getColumnId(col) {
    return col?.id ?? col?.accessorKey ?? null;
}

/**
 * @param columns
 */
export function findStretchColumnId(columns) {
    if (!Array.isArray(columns)) {
        return null;
    }
    for (const col of columns) {
        if (col?.meta?.['stretch']) {
            return getColumnId(col);
        }
    }
    return null;
}

/**
 * @param updaterOrValue
 * @param targetRef
 */
function setRef(updaterOrValue, targetRef) {
    targetRef.value = isFunction(updaterOrValue) ? updaterOrValue(targetRef.value) : updaterOrValue;
}

/**
 * @param func
 */
function resolveMaybeGetter(func) {
    return typeof func === 'function' ? func() : unref(func);
}

/**
 * @param columns
 * @param enabled
 * @param spacerId
 * @param stretchAfterId
 */
export function withSpacerColumn(columns, enabled, spacerId, stretchAfterId) {
    if (!enabled) {
        return columns;
    }
    if (!Array.isArray(columns)) {
        return columns;
    }

    const id = spacerId ?? '__spacer';

    if (columns.some((c) => getColumnId(c) === id)) {
        return columns;
    }

    const spacerColumn = {
        id,
        header: () => null,
        cell: () => null,
        enableSorting: false,
        size: 0,
        minSize: 0,
        meta: { thClass: 'p-0', tdClass: 'p-0' }
    };

    if (stretchAfterId) {
        const idx = columns.findIndex((c) => getColumnId(c) === stretchAfterId);
        if (idx !== -1) {
            return [...columns.slice(0, idx + 1), spacerColumn, ...columns.slice(idx + 1)];
        }
    }

    return [...columns, spacerColumn];
}

/**
 * @param options
 */
export function useVrcxVueTable(options) {
    const {
        getRowId,
        getRowCanExpand,

        enablePagination = true,
        initialPagination,
        enableSorting = true,
        initialSorting,
        enableFiltering = true,

        enableExpanded = false,
        initialExpanded,

        enablePinning = false,
        initialColumnPinning,

        enableColumnResizing = true,
        columnResizeMode = 'onChange',
        initialColumnSizing,

        enableColumnReorder = true,
        initialColumnOrder,

        enableColumnVisibility = true,
        initialColumnVisibility,

        fillRemainingSpace = true,
        spacerColumnId = '__spacer',

        persistKey,
        persistColumnSizing = true,
        persistSorting = true,
        persistColumnOrder = true,
        persistColumnVisibility = true,
        persistPageSize = true,
        persistDebounceMs = 200,

        tableOptions = {}
    } = options ?? {};

    const hasData = options && 'data' in options;
    const hasColumns = options && 'columns' in options;
    if (!hasData) console.warn('useVrcxVueTable: `data` is required');
    if (!hasColumns) console.warn('useVrcxVueTable: `columns` is required');

    const expanded = ref(initialExpanded ?? {});
    const pagination = ref(initialPagination ?? { pageIndex: 0, pageSize: 50 });
    const columnPinning = ref(initialColumnPinning ?? { start: [], end: [] });
    const columnSizing = ref(initialColumnSizing ?? {});
    const columnOrder = ref(initialColumnOrder ?? []);
    const columnVisibility = ref(initialColumnVisibility ?? {});

    const storageKey = persistKey ? `vrcx:table:${persistKey}` : null;

    let persistQueue = Promise.resolve();

    /**
     * @param {(cur: object) => object} update
     */
    function updatePersisted(update) {
        if (!storageKey) {
            return;
        }
        persistQueue = persistQueue
            .then(async () => {
                const cur = await configRepository.getObject(storageKey, {});
                await configRepository.setObject(storageKey, { ...update(cur), updatedAt: Date.now() });
            })
            .catch((err) => console.error(err));
    }

    /**
     * @param patch
     */
    function writePersisted(patch) {
        updatePersisted((cur) => ({ ...cur, ...patch }));
    }

    /**
     * @param keys
     */
    function removePersisted(keys) {
        updatePersisted((cur) => {
            for (const key of keys) {
                delete cur[key];
            }
            return cur;
        });
    }

    const sorting = ref(initialSorting ?? []);
    const columnOrderLocked = ref(false);

    async function loadPersisted() {
        const persisted = await configRepository.getObject(storageKey);
        if (!persisted) {
            return;
        }

        if (persistSorting && Array.isArray(persisted.sorting)) {
            sorting.value = persisted.sorting;
        }

        if (persistColumnSizing && persisted.columnSizing) {
            columnSizing.value = persisted.columnSizing;
        }

        if (persistColumnOrder && Array.isArray(persisted.columnOrder)) {
            columnOrder.value = persisted.columnOrder;
        }

        if (persistColumnVisibility && persisted.columnVisibility) {
            columnVisibility.value = persisted.columnVisibility;
        }

        if (persistPageSize && typeof persisted.pageSize === 'number' && persisted.pageSize > 0) {
            pagination.value = {
                ...pagination.value,
                pageSize: persisted.pageSize
            };
        }

        columnOrderLocked.value = persisted.columnOrderLocked === true;
    }

    const state = {};
    const handlers = {};
    const rowModels = {};
    const extra = {};

    /**
     * @param enabled
     * @param key
     * @param r
     * @param onChangeKey
     * @param rowModelPart
     * @param extraPart
     */
    function register(enabled, key, r, onChangeKey, rowModelPart, extraPart) {
        if (!enabled) {
            return;
        }

        Object.defineProperty(state, key, {
            enumerable: true,
            get: () => r.value
        });

        if (onChangeKey) handlers[onChangeKey] = (val) => setRef(val, r);
        if (rowModelPart) Object.assign(rowModels, rowModelPart);
        if (extraPart) Object.assign(extra, extraPart);
    }

    register(enableSorting, 'sorting', sorting, 'onSortingChange', {
        sortedRowModel: createSortedRowModel()
    });

    register(enablePagination, 'pagination', pagination, 'onPaginationChange', {
        paginatedRowModel: createPaginatedRowModel()
    });

    register(
        enableExpanded,
        'expanded',
        expanded,
        'onExpandedChange',
        { expandedRowModel: createExpandedRowModel() },
        { getRowCanExpand }
    );

    register(enablePinning, 'columnPinning', columnPinning, 'onColumnPinningChange');

    register(enableColumnResizing, 'columnSizing', columnSizing, 'onColumnSizingChange', null, {
        enableColumnResizing: true,
        columnResizeMode
    });

    register(enableColumnReorder, 'columnOrder', columnOrder, 'onColumnOrderChange');

    register(enableColumnVisibility, 'columnVisibility', columnVisibility, 'onColumnVisibilityChange');

    if (enableFiltering) {
        Object.assign(rowModels, {
            filteredRowModel: createFilteredRowModel()
        });
    }

    const dataSource = computed(() => options.data);
    const columnsSource = computed(() => resolveMaybeGetter(options.columns));

    const table = useTable({
        features: tableFeatures({ ...baseFeatures, ...rowModels }),
        data: dataSource,
        get columns() {
            const cols = columnsSource.value;

            const stretchAfterId = findStretchColumnId(cols);

            return withSpacerColumn(cols, fillRemainingSpace, spacerColumnId, stretchAfterId);
        },
        getRowId,

        ...handlers,
        ...extra,

        state,

        meta: {
            resetAll: storageKey ? resetAll : undefined,
            columnOrderLocked: storageKey ? columnOrderLocked : undefined
        },

        ...tableOptions
    });

    watch(
        columnsSource,
        (next) => {
            table.setOptions((prev) => ({
                ...prev,
                columns: withSpacerColumn(next, fillRemainingSpace, spacerColumnId, findStretchColumnId(next))
            }));
        },
        { immediate: true }
    );

    const persistWrite = debounce((payload) => writePersisted(payload), persistDebounceMs);

    if (storageKey && persistColumnSizing) {
        watch(
            columnSizing,
            (val) => {
                const cols = table.getAllLeafColumns?.() ?? [];
                persistWrite({
                    columnSizing: filterSizingByColumns(val, cols)
                });
            },
            { deep: true }
        );
    }

    if (storageKey && persistSorting) {
        watch(
            sorting,
            (val) => {
                const cols = table.getAllLeafColumns?.() ?? [];
                persistWrite({
                    sorting: filterSortingByColumns(val, cols)
                });
            },
            { deep: true }
        );
    }

    if (storageKey && persistColumnOrder) {
        watch(
            columnOrder,
            (val) => {
                const cols = table.getAllLeafColumns?.() ?? [];
                persistWrite({
                    columnOrder: filterOrderByColumns(val, cols)
                });
            },
            { deep: true }
        );
    }

    if (storageKey && persistColumnVisibility) {
        watch(
            columnVisibility,
            (val) => {
                const cols = table.getAllLeafColumns?.() ?? [];
                persistWrite({
                    columnVisibility: filterVisibilityByColumns(val, cols)
                });
            },
            { deep: true }
        );
    }

    if (storageKey && persistPageSize) {
        watch(
            () => pagination.value.pageSize,
            (val) => {
                if (typeof val === 'number' && val > 0) {
                    persistWrite({ pageSize: val });
                }
            }
        );
    }

    if (storageKey) {
        watch(columnOrderLocked, (val) => {
            writePersisted({ columnOrderLocked: val });
        });
        loadPersisted();
    }

    function resetAll() {
        columnSizing.value = {};
        columnOrder.value = [];

        const cols = columnsSource.value ?? [];
        const defaultHiddenVisibility = {};
        for (const col of cols) {
            const id = getColumnId(col);
            if (id && col?.meta?.defaultHidden) {
                defaultHiddenVisibility[id] = false;
            }
        }
        columnVisibility.value = defaultHiddenVisibility;

        sorting.value = initialSorting ?? [];
        pagination.value = {
            ...pagination.value,
            pageIndex: 0,
            pageSize: initialPagination?.pageSize ?? 50
        };
        columnOrderLocked.value = false;

        removePersisted([
            'columnSizing',
            'columnOrder',
            'columnVisibility',
            'sorting',
            'pageSize',
            'columnOrderLocked'
        ]);
    }

    return {
        table,
        sorting,
        pagination,
        expanded,
        columnPinning,
        columnSizing,
        columnOrder,
        columnVisibility,
        columnOrderLocked,
        resetAll
    };
}
