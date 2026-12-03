
BEGIN;

-- Add a configurable target stock level
ALTER TABLE erpbridge.products
ADD COLUMN target_stock INTEGER;

-- Initial demo policy: target = 2 x reorder point
UPDATE erpbridge.products
SET target_stock = GREATEST(reorder_point * 2, 1);

-- Ensure targets are valid
ALTER TABLE erpbridge.products
ALTER COLUMN target_stock SET NOT NULL;

ALTER TABLE erpbridge.products
ADD CONSTRAINT valid_target_stock
CHECK (
    target_stock > 0
    AND target_stock >= reorder_point
);

-- Extend the existing inventory view.
-- Keep all existing columns in the same order.
CREATE OR REPLACE VIEW erpbridge.inventory AS
SELECT
    p.sku,
    p.name,
    p.unit,
    p.supplier_code,
    p.reorder_point,
    COALESCE(SUM(s.on_hand), 0) AS on_hand,
    COALESCE(SUM(s.reserved), 0) AS reserved,
    COALESCE(SUM(s.on_hand - s.reserved), 0) AS available,
    p.target_stock
FROM erpbridge.products p
LEFT JOIN erpbridge.stock s
    ON s.sku = p.sku
GROUP BY p.sku;

COMMIT;
