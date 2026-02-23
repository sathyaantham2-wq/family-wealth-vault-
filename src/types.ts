export interface Holding {
  id?: number;
  user_id: string;
  symbol: string;
  quantity: number;
  avg_price: number;
  bucket_color: string;
  bucket_name: string;
  updated_at?: string;
}

export interface MarketData {
  price: number;
  change: number;
  news: string;
}

export interface FamilyMember {
  id: string;
  name: string;
  role: 'admin' | 'member';
  color: string;
}
