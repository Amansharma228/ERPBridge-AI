BEGIN;

-- A key supplied by the caller makes retries safe. Older drafts can leave it NULL.
ALTER TABLE erpbridge.purchase_orders
    ADD COLUMN IF NOT EXISTS request_id UUID;

CREATE UNIQUE INDEX IF NOT EXISTS purchase_orders_request_id_unique
    ON erpbridge.purchase_orders(request_id);

-- Critical: table-wide INSERT would let the drafter supply status='APPROVED'.
-- Restrict insertable header columns, so status must use the DRAFT default.
REVOKE INSERT ON erpbridge.purchase_orders FROM erpbridge_drafter;
GRANT INSERT (supplier_code, created_by, request_id)
    ON erpbridge.purchase_orders TO erpbridge_drafter;

-- Item and audit tables stay append-only for the drafter.
-- Identity-generated IDs may use these internal sequences.
GRANT USAGE ON SEQUENCE
    erpbridge.purchase_orders_id_seq,
    erpbridge.purchase_order_audit_id_seq
TO erpbridge_drafter;

COMMIT;
