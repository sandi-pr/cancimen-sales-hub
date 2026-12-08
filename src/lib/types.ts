export type UserRole = 'admin_sales' | 'director';

export type ChannelType =
  | 'Indomaret'
  | 'Alfamart'
  | 'Distributor Daerah'
  | 'Direct / Lainnya'
  | 'Non-Komersial';

export type SourceKind =
  | 'accurate_po'
  | 'accurate_invoice'
  | 'idm_sell_out'
  | 'alfa_sell_out'
  | 'distributor_summary'
  | 'historical_seed';

export interface Profile {
  id: string;
  email: string | null;
  full_name: string;
  role: UserRole;
  created_at: string;
}

export interface Customer {
  id: string;
  canonical_name: string;
  channel: ChannelType;
  is_active: boolean;
  sort_order: number;
  notes: string | null;
}

export interface CustomerAlias {
  id: string;
  alias_name: string;
  customer_id: string;
}

export interface Product {
  id: string;
  sku_code: string;
  brand: 'CANCIMEN' | 'MAKAROCIZ' | 'LAINNYA';
  product_name: string;
  alfa_plu: string | null;
  idm_code: string | null;
  unit_conversion: string | null;
  price_list: number | null;
}

export interface ParsedSellInOrder {
  so_number: string;
  po_number: string;
  order_date: string; // YYYY-MM-DD
  month_key: string; // YYYY-MM
  raw_customer_name: string;
  total_amount: number;
  status: string;
}

export interface ParsedSellInInvoice {
  invoice_number: string;
  invoice_date: string; // YYYY-MM-DD
  month_key: string; // YYYY-MM
  raw_customer_name: string;
  total_amount: number;
}

export interface ParsedSellOutDaily {
  sale_date: string; // YYYY-MM-DD
  month_key: string; // YYYY-MM
  channel: 'Indomaret' | 'Alfamart' | 'Distributor Daerah';
  branch: string;
  sku_code: string;
  product_name: string;
  brand: string;
  qty_pcs: number;
  value_reported: number;
  value_ex_ppn: number;
  value_inc_ppn: number;
}

export interface ParsedAlfaJtdJtj {
  period_type: 'weekly' | 'monthly';
  period_label: string;
  period_start: string;
  period_end: string;
  product_group: string;
  branch: string;
  jtd_count: number;
  jtj_count: number;
  total_value_reported: number;
}

export interface ParseResultPreview {
  sourceKind: SourceKind;
  fileType: 'xlsx' | 'csv';
  fileName: string;
  periodStart: string | null;
  periodEnd: string | null;
  rawRowCount: number;
  outputRowCount: number;
  totalValueReported: number;
  totalValueIncPpn: number;
  totalQtyPcs: number;
  uniqueCustomers: string[];
  warnings: string[];
  sellInOrders?: ParsedSellInOrder[];
  sellInInvoices?: ParsedSellInInvoice[];
  sellOutDaily?: ParsedSellOutDaily[];
  alfaJtdJtj?: ParsedAlfaJtdJtj[];
}
