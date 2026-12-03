BEGIN;

-- Local demonstration only. Run as the PostgreSQL administrator.
-- Reviewer may execute this narrowly scoped function but cannot UPDATE
-- purchase_orders or INSERT purchase_order_audit directly.
CREATE OR REPLACE FUNCTION erpbridge.review_purchase_order(
    p_order_id BIGINT,
    p_decision TEXT,
    p_reason TEXT DEFAULT NULL
)
RETURNS TABLE (
    order_id BIGINT,
    status TEXT,
    supplier_code TEXT,
    reviewed_by TEXT,
    reviewed_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_order erpbridge.purchase_orders%ROWTYPE;
    v_reason TEXT := NULLIF(BTRIM(COALESCE(p_reason, '')), '');
BEGIN
    -- session_user remains the login account inside SECURITY DEFINER.
    -- This is role-based local-demo gating, not individual human login.
    IF SESSION_USER <> 'erpbridge_reviewer' THEN
        RAISE EXCEPTION 'Only the dedicated reviewer login may review orders.'
            USING ERRCODE = '42501';
    END IF;

    IF p_order_id IS NULL OR p_order_id < 1 THEN
        RAISE EXCEPTION 'Order ID must be a positive integer.'
            USING ERRCODE = '22023';
    END IF;

    IF p_decision IS NULL OR p_decision NOT IN ('APPROVED', 'REJECTED') THEN
        RAISE EXCEPTION 'Decision must be APPROVED or REJECTED.'
            USING ERRCODE = '22023';
    END IF;

    IF LENGTH(COALESCE(v_reason, '')) > 500 THEN
        RAISE EXCEPTION 'Reason must be at most 500 characters.'
            USING ERRCODE = '22023';
    END IF;

    IF p_decision = 'REJECTED' AND v_reason IS NULL THEN
        RAISE EXCEPTION 'A reason is required for rejection.'
            USING ERRCODE = '22023';
    END IF;

    -- The status transition is atomic; competing reviewers cannot both
    -- move the same order from DRAFT. Exclude self-review by login name.
    UPDATE erpbridge.purchase_orders AS po
       SET status = p_decision,
           reviewed_by = SESSION_USER,
           reviewed_at = CLOCK_TIMESTAMP()
     WHERE po.id = p_order_id
       AND po.status = 'DRAFT'
       AND po.created_by <> SESSION_USER
    RETURNING * INTO v_order;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order not found, already reviewed, or self-review not allowed.'
            USING ERRCODE = 'P0001';
    END IF;

    -- Any failure to record the audit entry rolls back the status change.
    INSERT INTO erpbridge.purchase_order_audit
      (purchase_order_id, action, actor, details)
    VALUES
      (v_order.id, 'ORDER_' || p_decision, SESSION_USER,
       JSONB_BUILD_OBJECT(
         'previous_status', 'DRAFT',
         'new_status', p_decision,
         'reason', v_reason,
         'source', 'local-review-cli'
       ));

    RETURN QUERY
    SELECT v_order.id, v_order.status, v_order.supplier_code,
           v_order.reviewed_by, v_order.reviewed_at;
END;
$$;

-- PostgreSQL functions are executable by PUBLIC by default.
-- Revoke that default BEFORE committing the function creation.
REVOKE ALL ON FUNCTION erpbridge.review_purchase_order(BIGINT, TEXT, TEXT)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION erpbridge.review_purchase_order(BIGINT, TEXT, TEXT)
  TO erpbridge_reviewer;

COMMIT;
