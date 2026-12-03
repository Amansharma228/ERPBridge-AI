BEGIN;

CREATE SCHEMA erpbridge;

CREATE TABLE erpbridge.suppliers (
    code text PRIMARY KEY,
    name text NOT NULL,
    email text NOT NULL,
    city text NOT NULL,
    lead_time_days integer NOT NULL CHECK (lead_time_days >= 0)
);

CREATE TABLE erpbridge.products (
    sku text PRIMARY KEY,
    name text NOT NULL,
    unit text NOT NULL,
    supplier_code text NOT NULL REFERENCES erpbridge.suppliers(code),
    reorder_point integer NOT NULL CHECK (reorder_point >= 0)
);

CREATE TABLE erpbridge.stock (
    sku text NOT NULL REFERENCES erpbridge.products(sku),
    warehouse_code text NOT NULL,
    on_hand integer NOT NULL CHECK (on_hand >= 0),
    reserved integer NOT NULL CHECK (reserved BETWEEN 0 AND on_hand),
    PRIMARY KEY (sku, warehouse_code)
);

CREATE VIEW erpbridge.inventory AS
SELECT p.sku, p.name, p.unit, p.supplier_code, p.reorder_point,
       COALESCE(SUM(s.on_hand), 0) AS on_hand,
       COALESCE(SUM(s.reserved), 0) AS reserved,
       COALESCE(SUM(s.on_hand - s.reserved), 0) AS available
FROM erpbridge.products p
LEFT JOIN erpbridge.stock s ON s.sku = p.sku
GROUP BY p.sku;

GRANT USAGE ON SCHEMA erpbridge TO erpbridge_reader;
GRANT SELECT ON erpbridge.inventory, erpbridge.suppliers TO erpbridge_reader;

COMMIT;
