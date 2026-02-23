import React, { useState, useEffect, useRef } from 'react';
import { 
  BarChart3, 
  Plus, 
  Upload, 
  Users, 
  PieChart, 
  TrendingUp, 
  AlertCircle, 
  Check, 
  X, 
  Camera,
  ChevronRight,
  RefreshCw,
  Wallet,
  ArrowUpRight,
  ArrowDownRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  PieChart as RePieChart, 
  Pie, 
  Cell, 
  ResponsiveContainer, 
  Tooltip as ReTooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid
} from 'recharts';
import { cn } from './lib/utils';
import { Holding, MarketData, FamilyMember } from './types';

const FAMILY_MEMBERS: FamilyMember[] = [
  { id: 'user1', name: 'Dad', role: 'admin', color: '#3b82f6' },
  { id: 'user2', name: 'Mom', role: 'member', color: '#ec4899' },
  { id: 'user3', name: 'Arjun', role: 'member', color: '#f59e0b' },
];

const BUCKETS = [
  { name: 'Retirement', color: '#10b981' },
  { name: 'Speculative', color: '#3b82f6' },
  { name: 'Kids Education', color: '#f59e0b' },
  { name: 'General', color: '#6b7280' },
];

export default function App() {
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [marketData, setMarketData] = useState<Record<string, MarketData>>({});
  const [isUploading, setIsUploading] = useState(false);
  const [ocrResults, setOcrResults] = useState<Partial<Holding>[] | null>(null);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'holdings' | 'family'>('dashboard');
  const [isLoading, setIsLoading] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchHoldings();
  }, []);

  const fetchHoldings = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/holdings');
      const data = await res.json();
      setHoldings(data);
      
      const symbols = Array.from(new Set(data.map((h: Holding) => h.symbol)));
      if (symbols.length > 0) {
        fetchMarketData(symbols as string[]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchMarketData = async (symbols: string[]) => {
    try {
      const res = await fetch('/api/market-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbols }),
      });
      const data = await res.json();
      setMarketData(data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64 = reader.result as string;
      try {
        const res = await fetch('/api/ocr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: base64 }),
        });
        const data = await res.json();
        setOcrResults(data);
      } catch (err) {
        console.error(err);
      } finally {
        setIsUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const updateOcrResult = (idx: number, field: string, value: any) => {
    if (!ocrResults) return;
    const newResults = [...ocrResults];
    newResults[idx] = { ...newResults[idx], [field]: value };
    setOcrResults(newResults);
  };

  const discardOcrResult = (idx: number) => {
    if (!ocrResults) return;
    const newResults = ocrResults.filter((_, i) => i !== idx);
    setOcrResults(newResults.length > 0 ? newResults : null);
  };

  const commitOcrResult = async (idx: number) => {
    const result = ocrResults?.[idx];
    if (!result) return;

    const ownerId = (document.getElementById(`owner-${idx}`) as HTMLSelectElement).value;
    const bucketName = (document.getElementById(`bucket-${idx}`) as HTMLSelectElement).value;
    const bucket = BUCKETS.find(b => b.name === bucketName)!;

    try {
      await fetch('/api/holdings/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...result,
          userId: ownerId,
          bucketName: bucket.name,
          bucketColor: bucket.color,
        }),
      });
      discardOcrResult(idx);
      fetchHoldings();
    } catch (err) {
      console.error(err);
    }
  };

  // Aggregation Logic
  const aggregatedHoldings = holdings.reduce((acc, curr) => {
    if (!acc[curr.symbol]) {
      acc[curr.symbol] = {
        symbol: curr.symbol,
        totalQty: 0,
        totalCost: 0,
        members: [],
        bucket_color: curr.bucket_color,
        bucket_name: curr.bucket_name
      };
    }
    acc[curr.symbol].totalQty += curr.quantity;
    acc[curr.symbol].totalCost += curr.quantity * curr.avg_price;
    acc[curr.symbol].members.push({
      userId: curr.user_id,
      qty: curr.quantity,
      avgPrice: curr.avg_price
    });
    return acc;
  }, {} as Record<string, any>);

  const familyStats = Object.values(aggregatedHoldings).map(h => {
    const currentPrice = marketData[h.symbol]?.price || 0;
    const value = h.totalQty * currentPrice;
    const cost = h.totalCost;
    const profit = value - cost;
    const profitPct = cost > 0 ? (profit / cost) * 100 : 0;
    return { ...h, value, cost, profit, profitPct, currentPrice };
  });

  const totalNetWorth = familyStats.reduce((sum, s) => sum + s.value, 0);
  const totalCost = familyStats.reduce((sum, s) => sum + s.cost, 0);
  const totalProfit = totalNetWorth - totalCost;
  const totalProfitPct = totalCost > 0 ? (totalProfit / totalCost) * 100 : 0;

  const bucketDistribution = BUCKETS.map(b => ({
    name: b.name,
    value: familyStats.filter(s => s.bucket_name === b.name).reduce((sum, s) => sum + s.value, 0),
    color: b.color
  })).filter(b => b.value > 0);

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#1A1A1A] font-sans pb-24">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-black/5 px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 bg-black rounded-xl flex items-center justify-center">
            <Wallet className="text-white w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">Vault</h1>
        </div>
        <button 
          onClick={() => fileInputRef.current?.click()}
          className="bg-black text-white px-4 py-2 rounded-full text-sm font-medium flex items-center gap-2 hover:bg-zinc-800 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Sync
        </button>
        <input 
          type="file" 
          ref={fileInputRef} 
          className="hidden" 
          accept="image/*" 
          onChange={handleFileUpload}
        />
      </header>

      <main className="max-w-xl mx-auto px-6 py-8">
        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-8"
            >
              {/* Net Worth Card */}
              <section className="bg-white rounded-3xl p-8 border border-black/5 shadow-sm">
                <p className="text-sm font-medium text-zinc-500 uppercase tracking-wider mb-1">Family Net Worth</p>
                <h2 className="text-4xl font-bold tracking-tight mb-4">
                  ${totalNetWorth.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </h2>
                <div className="flex items-center gap-3">
                  <div className={cn(
                    "flex items-center gap-1 px-3 py-1 rounded-full text-sm font-semibold",
                    totalProfit >= 0 ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                  )}>
                    {totalProfit >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingUp className="w-4 h-4 rotate-180" />}
                    {Math.abs(totalProfitPct).toFixed(2)}%
                  </div>
                  <span className="text-sm text-zinc-400 font-medium">
                    ${Math.abs(totalProfit).toLocaleString()} total gain
                  </span>
                </div>
              </section>

              {/* Bucket Distribution */}
              <section>
                <div className="flex justify-between items-end mb-4">
                  <h3 className="text-lg font-bold">Allocation</h3>
                  <span className="text-xs font-bold text-zinc-400 uppercase tracking-widest">By Intent</span>
                </div>
                <div className="bg-white rounded-3xl p-6 border border-black/5 shadow-sm">
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <RePieChart>
                        <Pie
                          data={bucketDistribution}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={80}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          {bucketDistribution.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <ReTooltip 
                          contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                        />
                      </RePieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="grid grid-cols-2 gap-4 mt-4">
                    {bucketDistribution.map((b) => (
                      <div key={b.name} className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: b.color }} />
                        <span className="text-sm font-medium text-zinc-600">{b.name}</span>
                        <span className="text-sm font-bold ml-auto">{((b.value / totalNetWorth) * 100).toFixed(0)}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {/* Top Movers */}
              <section>
                <h3 className="text-lg font-bold mb-4">Top Holdings</h3>
                <div className="space-y-3">
                  {familyStats.sort((a, b) => b.value - a.value).slice(0, 5).map((stock) => (
                    <div key={stock.symbol} className="bg-white p-4 rounded-2xl border border-black/5 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-zinc-100 flex items-center justify-center font-bold text-zinc-600">
                          {stock.symbol.substring(0, 2)}
                        </div>
                        <div>
                          <p className="font-bold">{stock.symbol}</p>
                          <p className="text-xs text-zinc-400 font-medium">{stock.totalQty} Shares</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-bold">${stock.value.toLocaleString()}</p>
                        <p className={cn(
                          "text-xs font-bold",
                          stock.profit >= 0 ? "text-emerald-600" : "text-rose-600"
                        )}>
                          {stock.profit >= 0 ? '+' : ''}{stock.profitPct.toFixed(2)}%
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </motion.div>
          )}

          {activeTab === 'holdings' && (
            <motion.div
              key="holdings"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="flex justify-between items-center">
                <h2 className="text-2xl font-bold">Holdings</h2>
                <div className="flex gap-2">
                  <button className="p-2 bg-zinc-100 rounded-lg"><RefreshCw className="w-4 h-4 text-zinc-500" /></button>
                </div>
              </div>

              {familyStats.map((stock) => (
                <div key={stock.symbol} className="bg-white rounded-3xl border border-black/5 overflow-hidden shadow-sm">
                  <div className="p-6 border-b border-black/5 flex justify-between items-center">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <h4 className="text-xl font-bold">{stock.symbol}</h4>
                        <span className="px-2 py-0.5 bg-zinc-100 rounded text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
                          {stock.bucket_name}
                        </span>
                      </div>
                      <p className="text-sm text-zinc-400 font-medium">Family Weighted Avg: ${ (stock.totalCost / stock.totalQty).toFixed(2) }</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold">${stock.value.toLocaleString()}</p>
                      <p className="text-sm text-zinc-400 font-medium">CMP: ${stock.currentPrice}</p>
                    </div>
                  </div>
                  <div className="bg-zinc-50/50 p-4 space-y-3">
                    {stock.members.map((m: any) => {
                      const member = FAMILY_MEMBERS.find(f => f.id === m.userId);
                      return (
                        <div key={m.userId} className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: member?.color }} />
                            <span className="font-medium text-zinc-600">{member?.name}</span>
                          </div>
                          <div className="flex gap-4 font-mono text-xs">
                            <span className="text-zinc-400">{m.qty} @ ${m.avgPrice}</span>
                            <span className="font-bold text-zinc-700">${(m.qty * stock.currentPrice).toLocaleString()}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {marketData[stock.symbol]?.news && (
                    <div className="p-4 bg-amber-50/30 border-t border-amber-100/50">
                      <p className="text-[11px] text-amber-800/70 leading-relaxed italic">
                        "{marketData[stock.symbol].news}"
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </motion.div>
          )}

          {activeTab === 'family' && (
            <motion.div
              key="family"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="space-y-6"
            >
              <h2 className="text-2xl font-bold">Family Group</h2>
              <div className="grid gap-4">
                {FAMILY_MEMBERS.map((member) => {
                  const memberHoldings = holdings.filter(h => h.user_id === member.id);
                  const memberValue = memberHoldings.reduce((sum, h) => sum + (h.quantity * (marketData[h.symbol]?.price || 0)), 0);
                  
                  return (
                    <div key={member.id} className="bg-white p-6 rounded-3xl border border-black/5 flex items-center justify-between shadow-sm">
                      <div className="flex items-center gap-4">
                        <div 
                          className="w-14 h-14 rounded-2xl flex items-center justify-center text-white font-bold text-xl"
                          style={{ backgroundColor: member.color }}
                        >
                          {member.name[0]}
                        </div>
                        <div>
                          <h4 className="font-bold text-lg">{member.name}</h4>
                          <p className="text-sm text-zinc-400 font-medium capitalize">{member.role}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold">${memberValue.toLocaleString()}</p>
                        <p className="text-xs text-zinc-400 font-medium">{memberHoldings.length} Positions</p>
                      </div>
                    </div>
                  );
                })}
              </div>
              
              <button className="w-full py-4 border-2 border-dashed border-zinc-200 rounded-3xl text-zinc-400 font-bold hover:border-zinc-300 hover:text-zinc-500 transition-all flex items-center justify-center gap-2">
                <Plus className="w-5 h-5" />
                Invite Family Member
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* OCR Modal */}
      <AnimatePresence>
        {(isUploading || ocrResults) && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          >
            <motion.div 
              initial={{ y: 100 }}
              animate={{ y: 0 }}
              exit={{ y: 100 }}
              className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl"
            >
              <div className="p-6 border-b border-black/5 flex justify-between items-center">
                <h3 className="text-xl font-bold">Verification Screen</h3>
                <button onClick={() => setOcrResults(null)} className="p-2 hover:bg-zinc-100 rounded-full">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-6 max-h-[60vh] overflow-y-auto space-y-4">
                {isUploading ? (
                  <div className="py-12 flex flex-col items-center gap-4">
                    <RefreshCw className="w-10 h-10 text-zinc-300 animate-spin" />
                    <p className="text-zinc-500 font-medium">AI is reading your screenshot...</p>
                  </div>
                ) : (
                  ocrResults?.map((result, idx) => (
                    <div key={idx} className="bg-white p-5 rounded-2xl border border-black/5 shadow-sm space-y-4">
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-lg bg-zinc-100 flex items-center justify-center">
                            <Camera className="w-4 h-4 text-zinc-400" />
                          </div>
                          <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Detected Asset {idx + 1}</span>
                        </div>
                        <button 
                          onClick={() => discardOcrResult(idx)}
                          className="p-1.5 hover:bg-rose-50 text-zinc-400 hover:text-rose-500 rounded-lg transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-12 gap-3">
                        <div className="col-span-4 space-y-1">
                          <label className="text-[10px] font-bold text-zinc-400 uppercase">Ticker</label>
                          <div className="relative">
                            <input 
                              type="text" 
                              value={result.symbol}
                              onChange={(e) => updateOcrResult(idx, 'symbol', e.target.value.toUpperCase())}
                              className="w-full bg-zinc-50 border border-black/5 rounded-xl pl-8 pr-2.5 py-2.5 text-sm font-mono font-bold focus:ring-2 ring-black/5 focus:bg-white focus:border-black/20 outline-none transition-all"
                              placeholder="AAPL"
                            />
                            <div className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400">
                              <BarChart3 className="w-3.5 h-3.5" />
                            </div>
                          </div>
                        </div>
                        <div className="col-span-4 space-y-1">
                          <label className="text-[10px] font-bold text-zinc-400 uppercase">Quantity</label>
                          <input 
                            type="number" 
                            value={result.quantity}
                            onChange={(e) => updateOcrResult(idx, 'quantity', parseFloat(e.target.value))}
                            className="w-full bg-zinc-50 border border-black/5 rounded-xl p-2.5 text-sm font-bold focus:ring-2 ring-black/5 outline-none"
                          />
                        </div>
                        <div className="col-span-4 space-y-1">
                          <label className="text-[10px] font-bold text-zinc-400 uppercase">Avg Cost</label>
                          <input 
                            type="number" 
                            value={result.avg_price}
                            onChange={(e) => updateOcrResult(idx, 'avg_price', parseFloat(e.target.value))}
                            className="w-full bg-zinc-50 border border-black/5 rounded-xl p-2.5 text-sm font-bold focus:ring-2 ring-black/5 outline-none"
                          />
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-zinc-400 uppercase">Assign Owner</label>
                          <select 
                            id={`owner-${idx}`}
                            className="w-full bg-zinc-50 border border-black/5 rounded-xl p-2.5 text-sm font-medium focus:ring-2 ring-black/5 outline-none appearance-none"
                          >
                            {FAMILY_MEMBERS.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-zinc-400 uppercase">Bucket</label>
                          <select 
                            id={`bucket-${idx}`}
                            className="w-full bg-zinc-50 border border-black/5 rounded-xl p-2.5 text-sm font-medium focus:ring-2 ring-black/5 outline-none appearance-none"
                          >
                            {BUCKETS.map(b => <option key={b.name} value={b.name}>{b.name}</option>)}
                          </select>
                        </div>
                      </div>
                      
                      <button 
                        onClick={() => commitOcrResult(idx)}
                        className="w-full bg-black text-white py-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 transition-all active:scale-[0.98]"
                      >
                        <Check className="w-4 h-4" /> Confirm & Vault
                      </button>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Nav */}
      <nav className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-black/90 backdrop-blur-lg border border-white/10 px-4 py-3 rounded-full flex items-center gap-8 shadow-2xl z-40">
        <button 
          onClick={() => setActiveTab('dashboard')}
          className={cn("p-2 transition-all", activeTab === 'dashboard' ? "text-white scale-110" : "text-zinc-500 hover:text-zinc-300")}
        >
          <BarChart3 className="w-6 h-6" />
        </button>
        <button 
          onClick={() => setActiveTab('holdings')}
          className={cn("p-2 transition-all", activeTab === 'holdings' ? "text-white scale-110" : "text-zinc-500 hover:text-zinc-300")}
        >
          <PieChart className="w-6 h-6" />
        </button>
        <button 
          onClick={() => setActiveTab('family')}
          className={cn("p-2 transition-all", activeTab === 'family' ? "text-white scale-110" : "text-zinc-500 hover:text-zinc-300")}
        >
          <Users className="w-6 h-6" />
        </button>
      </nav>
    </div>
  );
}
