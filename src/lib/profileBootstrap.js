/** Decide whether a signed-in account may be created or left untouched. */
export function profileBootstrapDecision({ rpcRow, rpcMissing, selectRow, selectDenied, requestFailed = false }) {
  if (rpcRow?.id) return { action: 'existing', row: rpcRow }
  if (selectRow?.id) return { action: 'existing', row: selectRow }
  if (selectDenied || requestFailed) return { action: 'leave-unchanged' }
  if (rpcMissing) return { action: 'create' }
  if (!rpcRow && !selectRow) return { action: 'create' }
  return { action: 'leave-unchanged' }
}
