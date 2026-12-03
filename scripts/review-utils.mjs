// Keep input validation independent of the database so it is unit-testable.
export function parseReviewArgs(args) {
  if (args.length < 2 || args.length > 3) {
    throw new Error('Usage: node scripts/review-order.mjs <order-id> approve|reject [reason]');
  }

  const [id, action, rawReason] = args;
  if (!/^\d+$/.test(id) || BigInt(id) < 1n || BigInt(id) > 9223372036854775807n) {
    throw new Error('Order ID must be a positive PostgreSQL BIGINT.');
  }

  const decision = action.toLowerCase() === 'approve' ? 'APPROVED'
    : action.toLowerCase() === 'reject' ? 'REJECTED' : null;
  if (!decision) throw new Error('Decision must be approve or reject.');

  const reason = rawReason?.trim() || null;
  if (reason && reason.length > 500) throw new Error('Reason must be at most 500 characters.');
  if (decision === 'REJECTED' && !reason) {
    throw new Error('A reason is required when rejecting an order.');
  }

  return { id, decision, reason };
}
