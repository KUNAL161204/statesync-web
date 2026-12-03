import type { IncidentReviewState, OperationalState } from '../types/state';

export function buildDefaultIncidentReview(): IncidentReviewState {
  return {
    incidentId: 'INC-2026-408',
    title: 'EU Payment Gateway Webhook Latency Spike',
    severity: 'SEV-2',
    status: 'investigating',
    rootCauseDraft:
      'Connection pool saturation on primary PostgreSQL read replica during flash sale burst.',
    mitigationNotes:
      'Increased pool max_connections to 250 and enabled circuit-breaker fallback.',
    checklist: {
      customerImpactVerified: true,
      rollbackTested: false,
      postmortemSignedOff: false,
    },
  };
}

export function buildDefaultState(): OperationalState {
  return {
    navigation: {
      activeModule: 'dashboard',
      activeRoute: '/builder',
      activeTab: 'canvas',
      breadcrumbs: ['Q4 Revenue Operations', 'Executive KPI Studio'],
    },
    workflow: {
      currentStage: 2,
      completedStages: [1],
      stageStatus: 'in_progress',
    },
    widgets: {
      w1: {
        id: 'w1',
        title: 'Net Revenue (MTD)',
        type: 'kpi',
        x: 0,
        y: 0,
        w: 4,
        h: 2,
        metricField: 'net_revenue',
        value: '$1,482,900',
        delta: '+14.2%',
        isDirty: false,
        deleted: false,
      },
      w2: {
        id: 'w2',
        title: 'Checkout Conversion Rate',
        type: 'line_chart',
        x: 4,
        y: 0,
        w: 4,
        h: 2,
        metricField: 'conversion_rate',
        value: '4.86%',
        delta: '+0.7%',
        isDirty: false,
        deleted: false,
      },
      w3: {
        id: 'w3',
        title: 'Enterprise Churn Risk',
        type: 'bar_chart',
        x: 8,
        y: 0,
        w: 4,
        h: 2,
        metricField: 'churn_risk',
        value: '1.92%',
        delta: '-0.3%',
        isDirty: false,
        deleted: false,
      },
    },
    calculations: {
      activeFilters: {
        region: 'ALL',
        dateRange: 'LAST_30_DAYS',
        minAmount: 500,
      },
      draftFormula: 'SUM(revenue) * 0.85 - refunds',
      computedPreview: 1241215.0,
      formulaError: null,
    },
    uiContext: {
      selectedWidgetId: 'w1',
      inspectorDrawerOpen: true,
      inspectorTab: 'formula',
      canvasScroll: {
        x: 0,
        y: 0,
        zoom: 1,
        scrollRatio: 0,
        anchorId: 'w1',
      },
      theme: 'light',
    },
    pendingActions: {
      activeModal: null,
      modalStep: 1,
      draftPayload: {
        reportTitle: '',
        format: 'PDF',
        recipientEmail: '',
        includeAuditTrail: true,
      },
      exportJob: null,
    },
    incidentReview: buildDefaultIncidentReview(),
    permissions: {
      roleAtLastEdit: 'editor',
      canEditLayout: true,
      canPublish: false,
      permissionDriftDetected: false,
    },
  };
}

export function getByPath(obj: unknown, path: string): unknown {
  const parts = path.split('.');
  let cur: unknown = obj;
  for (const key of parts) {
    if (cur === null || cur === undefined || typeof cur !== 'object') {
      return undefined;
    }
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

export function setByPath<T extends object>(obj: T, path: string, value: unknown): T {
  const cloned = structuredClone(obj) as Record<string, unknown>;
  const parts = path.split('.');
  let cur: Record<string, unknown> = cloned;

  for (let i = 0; i < parts.length - 1; i += 1) {
    const key = parts[i];
    if (typeof cur[key] !== 'object' || cur[key] === null) {
      cur[key] = {};
    }
    cur = cur[key] as Record<string, unknown>;
  }

  const leaf = parts[parts.length - 1];
  if (value === '__DELETE__') {
    delete cur[leaf];
  } else {
    cur[leaf] = structuredClone(value);
  }
  return cloned as T;
}

export function evaluateFormulaPreview(
  formula: string,
  filters: { region: string; dateRange: string; minAmount: number }
): { value: number | null; error: string | null } {
  const trimmed = formula.trim();
  if (!trimmed) {
    return { value: null, error: 'Formula cannot be empty' };
  }

  const regionMultiplier: Record<string, number> = {
    ALL: 1.0,
    NA: 0.44,
    EMEA: 0.31,
    APAC: 0.25,
  };
  const rangeMultiplier: Record<string, number> = {
    LAST_7_DAYS: 0.24,
    LAST_30_DAYS: 1.0,
    LAST_90_DAYS: 2.85,
  };

  const rMult = regionMultiplier[filters.region] ?? 1.0;
  const dMult = rangeMultiplier[filters.dateRange] ?? 1.0;
  const thresholdFactor = Math.max(0.4, 1 - filters.minAmount / 10000);

  const revenue = Math.round(1482900 * rMult * dMult * thresholdFactor);
  const refunds = Math.round(19250 * rMult * dMult);
  const orders = Math.round(18420 * rMult * dMult * thresholdFactor);
  const cost = Math.round(612000 * rMult * dMult);

  const substituted = trimmed
    .replace(/SUM\(\s*revenue\s*\)/gi, String(revenue))
    .replace(/SUM\(\s*cost\s*\)/gi, String(cost))
    .replace(/COUNT\(\s*orders\s*\)/gi, String(orders))
    .replace(/\brevenue\b/gi, String(revenue))
    .replace(/\brefunds\b/gi, String(refunds))
    .replace(/\borders\b/gi, String(orders))
    .replace(/\bcost\b/gi, String(cost));

  if (!/^[0-9+\-*/().\s]+$/.test(substituted)) {
    return {
      value: null,
      error: 'Use SUM(revenue), refunds, cost, orders and arithmetic (+ - * /)',
    };
  }

  try {
    const computed = Function(`"use strict"; return (${substituted});`)() as unknown;
    if (typeof computed !== 'number' || !Number.isFinite(computed)) {
      return { value: null, error: 'Formula did not evaluate to a finite number' };
    }
    return { value: Math.round(computed * 100) / 100, error: null };
  } catch {
    return { value: null, error: 'Syntax error in draft formula' };
  }
}

export function recomputeDerivedState(state: OperationalState): OperationalState {
  const evaluated = evaluateFormulaPreview(
    state.calculations.draftFormula,
    state.calculations.activeFilters
  );
  return {
    ...state,
    navigation: {
      ...state.navigation,
      activeModule: state.navigation.activeModule ?? 'dashboard',
    },
    calculations: {
      ...state.calculations,
      computedPreview: evaluated.value,
      formulaError: evaluated.error,
    },
    incidentReview: state.incidentReview ?? buildDefaultIncidentReview(),
  };
}

export function computeStateHash(state: OperationalState): string {
  const str = JSON.stringify({
    workflow: state.workflow,
    widgets: state.widgets,
    calculations: {
      activeFilters: state.calculations.activeFilters,
      draftFormula: state.calculations.draftFormula,
    },
    pendingActions: {
      activeModal: state.pendingActions.activeModal,
      modalStep: state.pendingActions.modalStep,
      draftPayload: state.pendingActions.draftPayload,
    },
    incidentReview: state.incidentReview ?? null,
  });
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0').toUpperCase();
}