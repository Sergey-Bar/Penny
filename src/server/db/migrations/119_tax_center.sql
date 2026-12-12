-- The tax center's own books: lots, sales and dividends. They are separate from assets because a
-- lot is a tax unit, not a valuation, and a sale can be matched FIFO across several lots.
CREATE TABLE tax_lots (
  id INTEGER PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  asset_id INTEGER REFERENCES assets(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  symbol TEXT,
  acquired_at TEXT NOT NULL,
  quantity REAL NOT NULL,
  cost_ils REAL NOT NULL,
  fees_ils REAL NOT NULL DEFAULT 0,
  cpi_factor REAL NOT NULL DEFAULT 1,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (quantity > 0),
  CHECK (cost_ils >= 0),
  CHECK (fees_ils >= 0),
  CHECK (cpi_factor > 0)
);
CREATE INDEX idx_tax_lots_workspace ON tax_lots(workspace_id, acquired_at);

CREATE TABLE tax_sales (
  id INTEGER PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  lot_id INTEGER NOT NULL REFERENCES tax_lots(id) ON DELETE CASCADE,
  sold_at TEXT NOT NULL,
  quantity REAL NOT NULL,
  proceeds_ils REAL NOT NULL,
  fees_ils REAL NOT NULL DEFAULT 0,
  cpi_factor REAL NOT NULL DEFAULT 1,
  withholding_pct REAL NOT NULL DEFAULT 25,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (quantity > 0),
  CHECK (proceeds_ils >= 0),
  CHECK (cpi_factor > 0),
  CHECK (withholding_pct >= 0 AND withholding_pct <= 100)
);
CREATE INDEX idx_tax_sales_workspace ON tax_sales(workspace_id, sold_at);

CREATE TABLE tax_dividends (
  id INTEGER PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  asset_id INTEGER REFERENCES assets(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  paid_at TEXT NOT NULL,
  gross_ils REAL NOT NULL,
  tax_withheld_ils REAL NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (gross_ils >= 0),
  CHECK (tax_withheld_ils >= 0)
);
CREATE INDEX idx_tax_dividends_workspace ON tax_dividends(workspace_id, paid_at);
