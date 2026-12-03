BEGIN;
-- Extend the existing read-only MCP account for a local dashboard. No write
-- privileges are granted. For production, use a distinct authenticated role.
GRANT SELECT ON erpbridge.purchase_orders,
                erpbridge.purchase_order_items,
                erpbridge.purchase_order_audit
TO erpbridge_reader;
COMMIT;
