-- ====================================================================
-- MOHIT KIRANA - SUPABASE CLOUD DATABASE SCHEMA (100% FREE TIER)
-- Cloud backup & multi-device sync setup
-- ====================================================================
-- INSTRUCTIONS:
-- 1. Open your Supabase Dashboard: https://supabase.com/dashboard
-- 2. Select your Mohit Kirana project (or create one for free)
-- 3. In the left sidebar, click "SQL Editor" -> "New Query"
-- 4. Paste this entire file and click "Run" (Green Button)
-- ====================================================================

-- 1. Store Settings Table
CREATE TABLE IF NOT EXISTS store_settings (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Products Table
CREATE TABLE IF NOT EXISTS products (
  id BIGINT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT,
  barcode TEXT,
  selling_price NUMERIC,
  stock_quantity NUMERIC,
  unit TEXT,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Customers Table
CREATE TABLE IF NOT EXISTS customers (
  id BIGINT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  outstanding_udhar NUMERIC DEFAULT 0,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Invoices Table
CREATE TABLE IF NOT EXISTS invoices (
  id BIGINT PRIMARY KEY,
  invoice_number TEXT UNIQUE NOT NULL,
  customer_name TEXT,
  customer_phone TEXT,
  total_amount NUMERIC,
  payment_method TEXT,
  date TIMESTAMPTZ,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Udhar Ledger Table
CREATE TABLE IF NOT EXISTS udhar_ledger (
  id BIGINT PRIMARY KEY,
  customer_id BIGINT,
  invoice_id BIGINT,
  amount NUMERIC,
  date TIMESTAMPTZ,
  data JSONB NOT NULL
);

-- 6. Stock Movements Table
CREATE TABLE IF NOT EXISTS stock_movements (
  id BIGINT PRIMARY KEY,
  product_id BIGINT,
  type TEXT,
  quantity_change NUMERIC,
  date TIMESTAMPTZ,
  data JSONB NOT NULL
);

-- 7. Suppliers Table
CREATE TABLE IF NOT EXISTS suppliers (
  id BIGINT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  data JSONB NOT NULL
);

-- 8. Purchases Table
CREATE TABLE IF NOT EXISTS purchases (
  id BIGINT PRIMARY KEY,
  supplier_id BIGINT,
  purchase_invoice_no TEXT,
  total_cost NUMERIC,
  date TIMESTAMPTZ,
  data JSONB NOT NULL
);

-- Enable Row Level Security (RLS) on all tables
ALTER TABLE store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE udhar_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchases ENABLE ROW LEVEL SECURITY;

-- Server-side brute-force lockout table for Customer Portal
CREATE TABLE IF NOT EXISTS portal_login_attempts (
  username TEXT PRIMARY KEY,
  attempts INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ
);
ALTER TABLE portal_login_attempts ENABLE ROW LEVEL SECURITY;

-- Customer Advance / Udhaar Payment Requests (Pending Shop Owner Approval)
CREATE TABLE IF NOT EXISTS customer_payment_requests (
  id BIGSERIAL PRIMARY KEY,
  customer_id BIGINT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  portal_username TEXT NOT NULL,
  request_type TEXT NOT NULL DEFAULT 'advance' CHECK (request_type IN ('advance', 'udhar')),
  payment_mode TEXT NOT NULL DEFAULT 'upi' CHECK (payment_mode IN ('upi', 'cash')),
  amount NUMERIC NOT NULL CHECK (amount > 0),
  utr_ref TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ
);
ALTER TABLE customer_payment_requests ADD COLUMN IF NOT EXISTS payment_mode TEXT NOT NULL DEFAULT 'upi';
ALTER TABLE customer_payment_requests ENABLE ROW LEVEL SECURITY;

-- ====================================================================
-- PRIORITY 1 SECURITY LOCKDOWN (Zero Data Loss, Owner Auth Only)
-- IMPORTANT: Before running this block, create your Owner user in
-- Supabase Dashboard -> Authentication -> Users, then sign in inside
-- App Settings -> Cloud Owner Auth! Existing rows stay 100% intact.
-- ====================================================================
REVOKE ALL ON TABLE store_settings, products, customers, invoices, udhar_ledger, stock_movements, suppliers, purchases, portal_login_attempts, customer_payment_requests FROM anon;
GRANT ALL ON TABLE store_settings, products, customers, invoices, udhar_ledger, stock_movements, suppliers, purchases, customer_payment_requests TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

DROP POLICY IF EXISTS "Public access customer_payment_requests" ON customer_payment_requests;
DROP POLICY IF EXISTS "Owner auth customer_payment_requests" ON customer_payment_requests;
CREATE POLICY "Owner auth customer_payment_requests" ON customer_payment_requests FOR ALL TO authenticated USING ((SELECT auth.uid()) IS NOT NULL) WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Public access store_settings" ON store_settings;
DROP POLICY IF EXISTS "Owner auth store_settings" ON store_settings;
CREATE POLICY "Owner auth store_settings" ON store_settings FOR ALL TO authenticated USING ((SELECT auth.uid()) IS NOT NULL) WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Public access products" ON products;
DROP POLICY IF EXISTS "Owner auth products" ON products;
CREATE POLICY "Owner auth products" ON products FOR ALL TO authenticated USING ((SELECT auth.uid()) IS NOT NULL) WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Public access customers" ON customers;
DROP POLICY IF EXISTS "Owner auth customers" ON customers;
CREATE POLICY "Owner auth customers" ON customers FOR ALL TO authenticated USING ((SELECT auth.uid()) IS NOT NULL) WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Public access invoices" ON invoices;
DROP POLICY IF EXISTS "Owner auth invoices" ON invoices;
CREATE POLICY "Owner auth invoices" ON invoices FOR ALL TO authenticated USING ((SELECT auth.uid()) IS NOT NULL) WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Public access udhar_ledger" ON udhar_ledger;
DROP POLICY IF EXISTS "Owner auth udhar_ledger" ON udhar_ledger;
CREATE POLICY "Owner auth udhar_ledger" ON udhar_ledger FOR ALL TO authenticated USING ((SELECT auth.uid()) IS NOT NULL) WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Public access stock_movements" ON stock_movements;
DROP POLICY IF EXISTS "Owner auth stock_movements" ON stock_movements;
CREATE POLICY "Owner auth stock_movements" ON stock_movements FOR ALL TO authenticated USING ((SELECT auth.uid()) IS NOT NULL) WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Public access suppliers" ON suppliers;
DROP POLICY IF EXISTS "Owner auth suppliers" ON suppliers;
CREATE POLICY "Owner auth suppliers" ON suppliers FOR ALL TO authenticated USING ((SELECT auth.uid()) IS NOT NULL) WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Public access purchases" ON purchases;
DROP POLICY IF EXISTS "Owner auth purchases" ON purchases;
CREATE POLICY "Owner auth purchases" ON purchases FOR ALL TO authenticated USING ((SELECT auth.uid()) IS NOT NULL) WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

-- Enable Supabase Realtime for Multi-Device Live Sync
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE store_settings;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE products;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE customers;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE invoices;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE udhar_ledger;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE stock_movements;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE suppliers;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE purchases;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

-- ====================================================================
-- HARDENED CUSTOMER PORTAL RPC (Server-Side Rate Limit + Zero-Leak)
-- Returns strictly sanitized single-customer profile, bills (stripping
-- purchasePrice/costAmount/profit), udhaar ledger, and public store UPI/header info.
-- ====================================================================
CREATE OR REPLACE FUNCTION public.customer_portal_login(p_username TEXT, p_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user TEXT := LOWER(REGEXP_REPLACE(COALESCE(p_username, ''), '[^a-zA-Z0-9]', '', 'g'));
  v_pin  TEXT := REGEXP_REPLACE(COALESCE(p_pin, ''), '[^0-9]', '', 'g');
  v_attempt RECORD;
  v_cust RECORD;
  v_cust_phone10 TEXT;
  v_store JSONB;
  v_invoices JSONB;
  v_ledger JSONB;
  v_requests JSONB;
BEGIN
  IF LENGTH(v_user) < 4 OR RIGHT(v_user, 3) <> 'mkb' OR LENGTH(v_pin) <> 4 THEN
    RETURN jsonb_build_object('found', FALSE);
  END IF;

  -- Check server-side brute-force lockout
  SELECT * INTO v_attempt FROM portal_login_attempts WHERE username = v_user;
  IF FOUND AND v_attempt.locked_until IS NOT NULL AND v_attempt.locked_until > NOW() THEN
    RETURN jsonb_build_object(
      'found', FALSE,
      'locked', TRUE,
      'locked_seconds', CEIL(EXTRACT(EPOCH FROM (v_attempt.locked_until - NOW())))::INT
    );
  END IF;

  SELECT c.* INTO v_cust
  FROM customers c
  WHERE LENGTH(REGEXP_REPLACE(COALESCE(c.phone, ''), '[^0-9]', '', 'g')) >= 4
    AND RIGHT(REGEXP_REPLACE(COALESCE(c.phone, ''), '[^0-9]', '', 'g'), 4) = v_pin
    AND (
      LOWER(REGEXP_REPLACE(SPLIT_PART(TRIM(c.name), ' ', 1), '[^a-zA-Z0-9]', '', 'g')) || 'mkb' = v_user
      OR LOWER(REGEXP_REPLACE(TRIM(c.name), '[^a-zA-Z0-9]', '', 'g')) || 'mkb' = v_user
    )
  ORDER BY COALESCE((c.data->>'purchaseCount')::INT, 0) DESC, c.id DESC
  LIMIT 1;

  IF NOT FOUND THEN
    INSERT INTO portal_login_attempts (username, attempts, locked_until)
    VALUES (v_user, 1, NULL)
    ON CONFLICT (username) DO UPDATE
    SET
      attempts = CASE
        WHEN portal_login_attempts.locked_until IS NOT NULL AND portal_login_attempts.locked_until <= NOW() THEN 1
        ELSE portal_login_attempts.attempts + 1
      END,
      locked_until = CASE
        WHEN (
          CASE
            WHEN portal_login_attempts.locked_until IS NOT NULL AND portal_login_attempts.locked_until <= NOW() THEN 1
            ELSE portal_login_attempts.attempts + 1
          END
        ) >= 5 THEN NOW() + INTERVAL '120 seconds'
        ELSE NULL
      END;
    RETURN jsonb_build_object('found', FALSE);
  END IF;

  DELETE FROM portal_login_attempts WHERE username = v_user;
  v_cust_phone10 := RIGHT(REGEXP_REPLACE(COALESCE(v_cust.phone, ''), '[^0-9]', '', 'g'), 10);

  SELECT COALESCE(
    (
      SELECT jsonb_build_object(
        'shopName', data->>'shopName',
        'tagline', data->>'tagline',
        'phone', data->>'phone',
        'address', data->>'address',
        'upiId', data->>'upiId',
        'upiQrCode', data->>'upiQrCode',
        'receiptFooter', data->>'receiptFooter'
      )
      FROM store_settings WHERE id = 'main' LIMIT 1
    ),
    '{}'::JSONB
  ) INTO v_store;

  SELECT COALESCE(
    jsonb_agg(
      (i.data - 'costAmount' - 'profit') || jsonb_build_object(
        'items',
        COALESCE(
          (
            SELECT jsonb_agg(elem - 'purchasePrice')
            FROM jsonb_array_elements(COALESCE(i.data->'items', '[]'::JSONB)) AS elem
          ),
          '[]'::JSONB
        )
      )
      ORDER BY i.date DESC
    ),
    '[]'::JSONB
  ) INTO v_invoices
  FROM invoices i
  WHERE (i.data->>'customerId')::BIGINT = v_cust.id
     OR (
       LENGTH(v_cust_phone10) >= 10
       AND RIGHT(REGEXP_REPLACE(COALESCE(i.customer_phone, ''), '[^0-9]', '', 'g'), 10) = v_cust_phone10
     );

  SELECT COALESCE(
    jsonb_agg(u.data ORDER BY u.date DESC),
    '[]'::JSONB
  ) INTO v_ledger
  FROM udhar_ledger u
  WHERE u.customer_id = v_cust.id;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'requestType', r.request_type,
        'paymentMode', COALESCE(
          NULLIF(LOWER(r.payment_mode), ''),
          CASE WHEN UPPER(COALESCE(r.utr_ref, '')) LIKE 'CASH%' THEN 'cash' ELSE 'upi' END
        ),
        'amount', r.amount,
        'utrRef', r.utr_ref,
        'notes', COALESCE(r.notes, ''),
        'status', r.status,
        'createdAt', r.created_at,
        'reviewedAt', r.reviewed_at
      )
      ORDER BY r.created_at DESC
    ),
    '[]'::JSONB
  ) INTO v_requests
  FROM (
    SELECT * FROM customer_payment_requests
    WHERE customer_id = v_cust.id
    ORDER BY created_at DESC
    LIMIT 20
  ) r;

  RETURN jsonb_build_object(
    'found', TRUE,
    'store', v_store,
    'customer', (v_cust.data - 'notes' - 'communicationConsent') || jsonb_build_object('id', v_cust.id),
    'invoices', v_invoices,
    'ledger', v_ledger,
    'paymentRequests', v_requests
  );
END;
$$;

REVOKE ALL ON FUNCTION public.customer_portal_login(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.customer_portal_login(TEXT, TEXT) TO anon, authenticated;

-- ====================================================================
-- CUSTOMER PAYMENT REQUEST RPC (Advance / Udhaar UPI & Cash Submission)
-- Only logs a 'pending' verification ticket. Customer account balance
-- NEVER changes until the authenticated Shop Owner clicks Approve!
-- ====================================================================
DROP FUNCTION IF EXISTS public.submit_customer_payment_request(TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.submit_customer_payment_request(TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.submit_customer_payment_request(
  p_username TEXT,
  p_pin TEXT,
  p_request_type TEXT,
  p_amount NUMERIC,
  p_utr TEXT,
  p_notes TEXT DEFAULT '',
  p_payment_mode TEXT DEFAULT 'upi'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user TEXT := LOWER(REGEXP_REPLACE(COALESCE(p_username, ''), '[^a-zA-Z0-9]', '', 'g'));
  v_pin  TEXT := REGEXP_REPLACE(COALESCE(p_pin, ''), '[^0-9]', '', 'g');
  v_type TEXT := CASE WHEN LOWER(COALESCE(p_request_type, '')) = 'udhar' THEN 'udhar' ELSE 'advance' END;
  v_mode TEXT := CASE WHEN LOWER(COALESCE(p_payment_mode, '')) = 'cash' THEN 'cash' ELSE 'upi' END;
  v_utr  TEXT := REGEXP_REPLACE(TRIM(COALESCE(p_utr, '')), '[^a-zA-Z0-9\-_]', '', 'g');
  v_amt  NUMERIC := ROUND(COALESCE(p_amount, 0), 2);
  v_attempt RECORD;
  v_cust RECORD;
  v_new_id BIGINT;
BEGIN
  IF LENGTH(v_user) < 4 OR RIGHT(v_user, 3) <> 'mkb' OR LENGTH(v_pin) <> 4 THEN
    RETURN jsonb_build_object('submitted', FALSE, 'error', 'Invalid customer credentials.');
  END IF;

  IF v_amt <= 0 OR v_amt > 100000 THEN
    RETURN jsonb_build_object('submitted', FALSE, 'error', 'Enter a valid amount between ₹1 and ₹1,00,000.');
  END IF;

  IF v_mode = 'cash' THEN
    IF LENGTH(v_utr) < 4 THEN
      v_utr := 'CASH-' || TO_CHAR(NOW(), 'HH24MISS');
    ELSIF UPPER(LEFT(v_utr, 4)) <> 'CASH' THEN
      v_utr := 'CASH-' || LEFT(v_utr, 24);
    END IF;
  ELSIF LENGTH(v_utr) < 6 THEN
    RETURN jsonb_build_object('submitted', FALSE, 'error', 'Enter a valid UPI Ref / UTR number (at least 6 characters).');
  END IF;

  SELECT * INTO v_attempt FROM portal_login_attempts WHERE username = v_user;
  IF FOUND AND v_attempt.locked_until IS NOT NULL AND v_attempt.locked_until > NOW() THEN
    RETURN jsonb_build_object('submitted', FALSE, 'error', 'Too many failed attempts. Please wait and try again.');
  END IF;

  SELECT c.* INTO v_cust
  FROM customers c
  WHERE LENGTH(REGEXP_REPLACE(COALESCE(c.phone, ''), '[^0-9]', '', 'g')) >= 4
    AND RIGHT(REGEXP_REPLACE(COALESCE(c.phone, ''), '[^0-9]', '', 'g'), 4) = v_pin
    AND (
      LOWER(REGEXP_REPLACE(SPLIT_PART(TRIM(c.name), ' ', 1), '[^a-zA-Z0-9]', '', 'g')) || 'mkb' = v_user
      OR LOWER(REGEXP_REPLACE(TRIM(c.name), '[^a-zA-Z0-9]', '', 'g')) || 'mkb' = v_user
    )
  ORDER BY COALESCE((c.data->>'purchaseCount')::INT, 0) DESC, c.id DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('submitted', FALSE, 'error', 'Customer authentication failed.');
  END IF;

  INSERT INTO customer_payment_requests (
    customer_id, customer_name, customer_phone, portal_username,
    request_type, payment_mode, amount, utr_ref, notes, status
  )
  VALUES (
    v_cust.id,
    v_cust.name,
    v_cust.phone,
    v_user,
    v_type,
    v_mode,
    v_amt,
    v_utr,
    LEFT(TRIM(COALESCE(p_notes, '')), 180),
    'pending'
  )
  RETURNING id INTO v_new_id;

  RETURN jsonb_build_object('submitted', TRUE, 'id', v_new_id, 'status', 'pending');
END;
$$;

REVOKE ALL ON FUNCTION public.submit_customer_payment_request(TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_customer_payment_request(TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT) TO anon, authenticated;
