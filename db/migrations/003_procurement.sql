
BEGIN;

-- Main purchase order table
CREATE TABLE erpbridge.purchase_orders (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    supplier_code TEXT NOT NULL
        REFERENCES erpbridge.suppliers(code),

    status TEXT NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN (
            'DRAFT',
            'APPROVED',
            'REJECTED'
        )),

    created_by TEXT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    reviewed_by TEXT,
    reviewed_at TIMESTAMPTZ
);

-- Products included in each purchase order
CREATE TABLE erpbridge.purchase_order_items (
    purchase_order_id BIGINT NOT NULL
        REFERENCES erpbridge.purchase_orders(id),

    sku TEXT NOT NULL
        REFERENCES erpbridge.products(sku),

    quantity BIGINT NOT NULL
        CHECK (quantity > 0),

    PRIMARY KEY (purchase_order_id, sku)
);

-- Record important procurement actions
CREATE TABLE erpbridge.purchase_order_audit (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    purchase_order_id BIGINT NOT NULL
        REFERENCES erpbridge.purchase_orders(id),

    action TEXT NOT NULL,

    actor TEXT NOT NULL,

    details JSONB NOT NULL
        DEFAULT '{}'::jsonb,

    created_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP
);

-- Improve order lookup performance
CREATE INDEX idx_purchase_orders_status
ON erpbridge.purchase_orders(status);

CREATE INDEX idx_purchase_orders_supplier
ON erpbridge.purchase_orders(supplier_code);

CREATE INDEX idx_purchase_order_audit_order
ON erpbridge.purchase_order_audit(purchase_order_id);

COMMIT;
