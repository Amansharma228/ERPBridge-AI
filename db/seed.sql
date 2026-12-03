BEGIN;

INSERT INTO erpbridge.suppliers (code, name, email, city, lead_time_days)
VALUES
    ('SUP-ATLAS', 'Atlas Vale Industrial', 'orders@atlas-vale.example', 'Pune', 5),
    ('SUP-HARBOR', 'Cobalt Harbor Packaging', 'sales@cobalt-harbor.example', 'Surat', 3),
    ('SUP-ORBIT', 'Orbit Fen Electrical', 'supply@orbit-fen.example', 'Bengaluru', 9)
ON CONFLICT (code) DO NOTHING;

INSERT INTO erpbridge.products (sku, name, unit, supplier_code, reorder_point)
VALUES
    ('BLT-M8-30', 'M8 x 30 mm hex bolt', 'each', 'SUP-ATLAS', 80),
    ('LBL-100X50', '100 x 50 mm thermal labels', 'roll', 'SUP-HARBOR', 20),
    ('BOX-420', '420 mm double-wall shipping carton', 'each', 'SUP-HARBOR', 30),
    ('SENS-M12', 'M12 inductive proximity sensor', 'each', 'SUP-ORBIT', 10),
    ('FUSE-5A', '5 A DIN rail fuse', 'each', 'SUP-ORBIT', 15)
ON CONFLICT (sku) DO NOTHING;

INSERT INTO erpbridge.stock (sku, warehouse_code, on_hand, reserved)
VALUES
    ('BLT-M8-30', 'WEST', 120, 30),
    ('BLT-M8-30', 'SOUTH', 55, 5),
    ('LBL-100X50', 'WEST', 28, 12),
    ('BOX-420', 'WEST', 37, 7),
    ('SENS-M12', 'SOUTH', 0, 0)
ON CONFLICT (sku, warehouse_code) DO NOTHING;

COMMIT;
