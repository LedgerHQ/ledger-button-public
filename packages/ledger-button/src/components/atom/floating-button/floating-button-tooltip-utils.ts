export type TooltipState = {
  dismissingContent: string | null;
  celebrationOpen: boolean;
  validatedCount: number;
  failedCount: number;
  postCloseTooltipOpen: boolean;
  pendingCount: number;
  delayTooltipOpen: boolean;
};

export type TooltipI18n = {
  pendingHoverOne: string;
  pendingHoverOther: string;
  newTransactionPendingText: string;
  validatedOne: string;
  validatedOther: string;
  failedOne: string;
  failedOther: string;
};

function formatContent(
  count: number,
  forms: { one: string; other: string },
): string {
  return count === 1
    ? forms.one
    : forms.other.replace("{count}", String(count));
}

export function resolveTooltipContent(
  state: TooltipState,
  i18n: TooltipI18n,
): { content: string; isControlled: boolean } {
  const isControlled =
    (state.celebrationOpen && !state.delayTooltipOpen) ||
    state.postCloseTooltipOpen;

  let content: string;
  if (state.dismissingContent) {
    content = state.dismissingContent;
  } else if (state.celebrationOpen && state.failedCount > 0) {
    content = formatContent(state.failedCount, {
      one: i18n.failedOne,
      other: i18n.failedOther,
    });
  } else if (state.celebrationOpen && state.validatedCount > 0) {
    content = formatContent(state.validatedCount, {
      one: i18n.validatedOne,
      other: i18n.validatedOther,
    });
  } else if (state.postCloseTooltipOpen) {
    content = i18n.newTransactionPendingText;
  } else {
    content = formatContent(state.pendingCount, {
      one: i18n.pendingHoverOne,
      other: i18n.pendingHoverOther,
    });
  }

  return { content, isControlled };
}
