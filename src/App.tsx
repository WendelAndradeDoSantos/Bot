import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  AreaChart, Area, ComposedChart, Bar
} from 'recharts';
import { 
  TrendingUp, TrendingDown, Activity, Shield, History, 
  Settings, RefreshCcw, Brain, Wallet, Play
} from 'lucide-react';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';
import { Kline, AnalysisResult, BacktestResult } from './types';
import { getAiOpinion } from './services/geminiService';

export default function App() {
  const [klines, setKlines] = useState<Kline[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [aiOpinion, setAiOpinion] = useState<string>('');
  const [interval, setIntervalTime] = useState('1h');
  const [loading, setLoading] = useState(true);
  const [assets, setAssets] = useState<string[]>([]);
  const [selectedAsset, setSelectedAsset] = useState('EURUSD');

  const currentPrice = klines[klines.length - 1]?.close || 0;
  const priceChange = useMemo(() => {
    if (klines.length < 2) return 0;
    const firstPrice = klines[0].close;
    const lastPrice = klines[klines.length - 1].close;
    return (((lastPrice - firstPrice) / firstPrice) * 100).toFixed(2);
  }, [klines]);

  const [botStatus, setBotStatus] = useState<any>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [mt5Form, setMt5Form] = useState({ login: '', password: '', server: '' });

  const fetchAssets = async () => {
    try {
      const res = await axios.get('/api/market/assets');
      setAssets(res.data);
    } catch (e) { console.error(e); }
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const res = await axios.get(`/api/market/klines?asset=${selectedAsset}&interval=${interval}`);
      if (!res.data || res.data.length < 2) {
        setKlines(res.data || []);
        setLoading(false);
        return;
      }

      setKlines(res.data);
      
      const last = res.data[res.data.length - 1];
      const prev = res.data[res.data.length - 2];
      
      // Mapear resultado para o frontend
      setAnalysis({
          signal: (last.rvgi?.value > last.rvgi?.signal && prev?.rvgi?.value <= prev?.rvgi?.signal) ? 'BUY' : 
                  (last.rvgi?.value < last.rvgi?.signal && prev?.rvgi?.value >= prev?.rvgi?.signal) ? 'SELL' : 'NEUTRAL',
          mlConfidence: "85",
          indicators: {
              price: last.close,
              macd: last.macd,
              mcginley: last.mcginley,
              rvgi: last.rvgi
          }
      } as any);

    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchBotStatus = async () => {
    try {
      const resp = await axios.get('/api/bot/status');
      setBotStatus(resp.data);
      if (resp.data.mt5Config && !mt5Form.login) {
          setMt5Form({
            login: resp.data.mt5Config.login,
            password: resp.data.mt5Config.password,
            server: resp.data.mt5Config.server
          });
      }
      if (resp.data.currentAsset !== selectedAsset) {
          setSelectedAsset(resp.data.currentAsset);
      }
    } catch (err) { console.error(err); }
  };

  const saveMt5Config = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await axios.post('/api/bot/config/mt5', mt5Form);
      setIsSettingsOpen(false);
      fetchBotStatus();
    } catch (e) { alert("Erro ao salvar configurações"); }
  };

  const changeAsset = async (asset: string) => {
      setSelectedAsset(asset);
      await axios.post('/api/bot/settings', { asset });
      fetchData();
  };

  useEffect(() => {
    fetchAssets();
    fetchData();
    fetchBotStatus();
    const timer = setInterval(() => {
      fetchData();
      fetchBotStatus();
    }, 30000);
    return () => clearInterval(timer);
  }, [interval, selectedAsset]);

  return (
    <div className="trading-layout overflow-hidden">
      {/* HEADER */}
      <header className="px-8 flex items-center justify-between border-b border-[var(--border-color)] bg-[var(--bg-surface)] h-20">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[var(--accent-blue)] to-orange-600 flex items-center justify-center font-bold text-white">E</div>
          <div>
            <h2 className="text-[18px] font-bold leading-none mb-1">AuraBot Exness</h2>
            <p className="text-[11px] text-[var(--text-secondary)]">Multi-Asset MT5 Core</p>
          </div>
        </div>

        <div className="flex gap-12 items-center">
          <div className="flex flex-col">
            <span className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1">
              <div className="w-1 h-1 rounded-full bg-[var(--accent-blue)] animate-ping" /> Global Scanner
            </span>
            <div className="text-[18px] font-semibold mono text-[var(--accent-blue)] flex items-center gap-2">
              {selectedAsset}
              <span className="text-[10px] bg-white/5 px-1.5 py-0.5 rounded text-white/40 uppercase tracking-tighter">Auto</span>
            </div>
          </div>
          <div className="flex flex-col">
            <span className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Variação Período</span>
            <span className={`text-[18px] font-semibold mono ${Number(priceChange) >= 0 ? 'text-[var(--accent-green)]' : 'text-[var(--accent-red)]'}`}>
              {Number(priceChange) >= 0 ? '+' : ''}{priceChange}%
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className={`px-3 py-1.5 rounded-full border flex items-center gap-2 ${botStatus?.mt5Config?.connected ? 'border-[var(--accent-green)]/30 bg-[var(--accent-green)]/5 text-[var(--accent-green)]' : 'border-white/10 bg-white/5 text-white/40'}`}>
            <div className={`w-1.5 h-1.5 rounded-full ${botStatus?.mt5Config?.connected ? 'bg-[var(--accent-green)] shadow-[0_0_8px_var(--accent-green)]' : 'bg-white/20'}`} />
            <span className="text-[10px] font-bold uppercase tracking-wider">
              {botStatus?.mt5Config?.connected ? `MT5: ${botStatus.mt5Config.login}` : 'MT5: DISCONNECTED'}
            </span>
          </div>

          <button 
            onClick={() => setIsSettingsOpen(true)}
            className="w-10 h-10 rounded-full bg-[var(--bg-card)] border border-white/5 flex items-center justify-center hover:bg-white/10 transition-colors"
          >
            <Settings size={18} className="text-[var(--text-secondary)]" />
          </button>
        </div>
      </header>

      {/* MAIN GRID */}
      <div className="main-grid">
        {/* LEFT PANEL: AI Intelligence */}
        <div className="panel flex flex-col">
          <div className="panel-header">
            <span>Análise Cross-Asset</span>
          </div>
          
          <div className="p-6 text-center flex-shrink-0">
             <div className="relative w-40 h-40 mx-auto mb-6 flex items-center justify-center rounded-full border-[8px] border-[var(--bg-card)] border-t-[var(--accent-blue)]">
                <div className="flex flex-col">
                  <span className="text-3xl font-bold">{botStatus?.lastConfidence || '0'}%</span>
                  <span className="text-[9px] text-[var(--text-secondary)] uppercase tracking-widest">Confiança</span>
                </div>
             </div>
             
             <div className="mb-4">
                <p className="text-sm font-medium mb-1">Sinal Exness:</p>
                <span className={`text-lg font-bold uppercase ${
                  botStatus?.lastSignal === 'BUY' ? 'text-[var(--accent-green)]' : 
                  botStatus?.lastSignal === 'SELL' ? 'text-[var(--accent-red)]' : 
                  'text-[var(--text-secondary)]'
                }`}>
                  {botStatus?.lastSignal === 'BUY' ? 'COMPRA FORTE' : botStatus?.lastSignal === 'SELL' ? 'VENDA FORTE' : 'NEUTRO'}
                </span>
             </div>
          </div>

          <div className="panel-header border-t border-[var(--border-color)]">
            <span>Indicadores de Estratégia</span>
          </div>
          <div className="p-3 flex-1 overflow-y-auto space-y-2">
            {[
              { label: 'McGinley', value: analysis?.indicators.mcginley?.toFixed(4), state: currentPrice > (analysis?.indicators.mcginley || 0) ? 'Bullish' : 'Bearish', sig: currentPrice > (analysis?.indicators.mcginley || 0) ? 1 : 2 },
              { label: 'MACD Hist', value: analysis?.indicators.macd?.histogram?.toFixed(5), state: (analysis?.indicators.macd?.histogram || 0) > 0 ? 'Positive' : 'Negative', sig: (analysis?.indicators.macd?.histogram || 0) > 0 ? 1 : 2 },
              { label: 'RVGI Value', value: analysis?.indicators.rvgi?.value?.toFixed(4), state: 'Momentum', sig: 0 },
              { label: 'RVGI Sig', value: analysis?.indicators.rvgi?.signal?.toFixed(4), state: (analysis?.indicators.rvgi?.value || 0) > (analysis?.indicators.rvgi?.signal || 0) ? 'Cross Up' : 'Cross Down', sig: (analysis?.indicators.rvgi?.value || 0) > (analysis?.indicators.rvgi?.signal || 0) ? 1 : 2 }
            ].map((idx, i) => (
              <div key={i} className="flex justify-between items-center p-3 bg-[var(--bg-card)] rounded-lg text-[13px]">
                <span className="text-[var(--text-secondary)]">{idx.label}</span>
                <span className={idx.sig === 1 ? 'text-[var(--accent-green)] font-bold' : idx.sig === 2 ? 'text-[var(--accent-red)] font-bold' : 'text-[var(--text-primary)]'}>
                  {idx.value} ({idx.state})
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* CENTER PANEL: Chart & Logs */}
        <div className="flex flex-col gap-5 overflow-hidden">
          <div className="panel flex-[2] min-h-0 flex flex-col">
             <div className="panel-header py-2 flex justify-between">
                <span>Visualização MT5: {selectedAsset}</span>
                <span className="text-xs text-[var(--accent-blue)]">McGinley Dynamic Active</span>
             </div>
             <div className="flex-1 px-4 py-2 overflow-hidden">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={klines}>
                    <defs>
                      <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--accent-blue)" stopOpacity={0.2}/>
                        <stop offset="95%" stopColor="var(--accent-blue)" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" vertical={false} />
                    <XAxis dataKey="time" hide />
                    <YAxis domain={['auto', 'auto']} orientation="right" tick={{fontSize: 9, fill: '#555'}} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#1A1C23', border: '1px solid #2D313E', fontSize: '10px' }} />
                    <Area type="monotone" dataKey="close" stroke="var(--accent-blue)" fill="url(#chartGradient)" strokeWidth={2} />
                    <Line type="monotone" dataKey="mcginley" stroke="#f59e0b" strokeWidth={1} dot={false} opacity={0.8} />
                  </ComposedChart>
                </ResponsiveContainer>
             </div>

             <div className="panel-header py-1 text-[10px] border-t border-white/5 opacity-50">MACD Convergence/Divergence</div>
             <div className="h-20 px-4 py-1">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={klines.map(k => ({ ...k, hist: k.macd?.histogram || 0 }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" vertical={false} />
                    <XAxis dataKey="time" hide />
                    <YAxis hide domain={['auto', 'auto']} />
                    <Bar dataKey="hist" fill={(d: any) => d > 0 ? 'var(--accent-green)' : 'var(--accent-red)'} opacity={0.6} />
                    <Line dataKey="macd.MACD" stroke="#00b4d8" strokeWidth={1} dot={false} />
                    <Line dataKey="macd.signal" stroke="#f06292" strokeWidth={1} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
             </div>

             <div className="panel-header py-1 text-[10px] border-t border-white/5 opacity-50">Relative Vigor Index (RVGI)</div>
             <div className="h-20 px-4 py-1">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={klines.map(k => ({ ...k, rvVal: k.rvgi?.value, rvSig: k.rvgi?.signal }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" vertical={false} />
                    <XAxis dataKey="time" hide />
                    <YAxis hide domain={['auto', 'auto']} />
                    <Line type="monotone" dataKey="rvVal" stroke="#00c087" strokeWidth={1.5} dot={false} />
                    <Line type="monotone" dataKey="rvSig" stroke="#ff5252" strokeWidth={1} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
             </div>
          </div>
          
          <div className="panel h-[230px] flex-shrink-0">
             <div className="panel-header">MT5 Execution Logs</div>
             <div className="terminal">
                {botStatus?.logs.map((log: string, i: number) => (
                  <div key={i}>{log}</div>
                ))}
                {!botStatus?.logs.length && <div>Connecting to Exness MetaTrader 5 Bridge...</div>}
                <div className="animate-pulse">_</div>
             </div>
          </div>
        </div>

        {/* RIGHT PANEL: Live History */}
        <div className="panel flex flex-col">
          <div className="panel-header">
            <span>Sinais de Trading</span>
            <span className="text-[10px] text-[var(--accent-green)] flex items-center gap-1">
               <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent-green)]" /> BRIDGE ACTIVE
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 p-4 border-b border-white/5 bg-[var(--bg-card)]/30">
            <div className={`p-4 rounded-lg text-center border border-white/5 ${botStatus?.currentPosition ? 'bg-blue-500/10 border-blue-500/30' : 'bg-[var(--bg-card)]'}`}>
              <span className="text-[10px] uppercase text-[var(--text-secondary)] block mb-1 font-bold tracking-tighter">Status de Execução</span>
              <span className={`text-sm font-bold mono leading-tight block truncate uppercase ${botStatus?.currentPosition ? 'text-[var(--accent-blue)]' : 'text-white/40'}`}>
                {botStatus?.currentPosition ? `EM POSIÇÃO: ${botStatus.currentPosition.type} (${botStatus.currentPosition.asset})` : 'Aguardando Oportunidade'}
              </span>
            </div>
          </div>
          
          <div className="flex-1 overflow-y-auto">
            <div className="px-4 py-4">
              <div className="bg-[var(--bg-card)] p-4 rounded-lg">
                 <div className="panel-header !p-0 !border-none !mb-4 !text-[11px] opacity-60 uppercase tracking-widest">
                    Alertas de Operação
                 </div>
                 <div className="space-y-2 max-h-[500px] overflow-y-auto pr-2">
                    {botStatus?.trades.map((t: any, i: number) => (
                      <div key={i} className="flex justify-between items-center text-[12px] py-2 border-b border-white/5 last:border-none">
                         <div className="flex flex-col">
                            <span className={`font-bold ${t.type === 'BUY' ? 'text-[var(--accent-green)]' : 'text-[var(--accent-red)]'}`}>{t.type} {t.asset}</span>
                            <span className="text-[9px] text-[var(--text-secondary)]">{format(new Date(t.time), 'HH:mm:ss')}</span>
                         </div>
                         <div className="text-right">
                            <div className="mono font-semibold text-[var(--accent-green)]">+{t.profit}%</div>
                            <div className="text-[10px] text-[var(--text-secondary)]">${t.price.toFixed(4)}</div>
                         </div>
                      </div>
                    ))}
                    {!botStatus?.trades.length && (
                      <div className="text-center py-8 opacity-30 text-xs italic">
                        Sistema monitorando {selectedAsset} via Algoritmo McGinley...
                      </div>
                    )}
                 </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* FOOTER */}
      <footer className="footer bg-[var(--bg-surface)] border-t border-[var(--border-color)] px-8 flex items-center justify-between text-[12px] text-[var(--text-secondary)]">
        <div className="flex items-center gap-2">
          <span>MT5 Bridge:</span>
          <span className="text-[var(--accent-green)] font-bold flex items-center gap-1">
            <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent-green)] animate-pulse" /> AZURE VPS ACTIVE
          </span>
        </div>
        <div className="flex gap-8">
           <span className="flex gap-1">Assets: <span className="text-[var(--text-primary)]">8 Monitored</span></span>
           <span className="flex gap-1">Broker: <span className="text-[var(--text-primary)]">Exness</span></span>
        </div>
      </footer>
      {/* SETTINGS MODAL */}
      <AnimatePresence>
        {isSettingsOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/80 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-[var(--bg-surface)] border border-white/10 p-8 rounded-2xl w-full max-w-md shadow-2xl"
            >
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h3 className="text-xl font-bold">Conectar MetaTrader 5</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">Insira suas credenciais da corretora</p>
                </div>
                <button onClick={() => setIsSettingsOpen(false)} className="text-xl text-white/40 hover:text-white">&times;</button>
              </div>

              <form onSubmit={saveMt5Config} className="space-y-6">
                <div>
                  <label className="text-[10px] uppercase font-bold text-white/40 block mb-2">Usuário (Login)</label>
                  <input 
                    type="text" 
                    value={mt5Form.login}
                    onChange={(e) => setMt5Form({...mt5Form, login: e.target.value})}
                    placeholder="Ex: 50493821"
                    className="w-full bg-[var(--bg-card)] border border-white/5 rounded-lg px-4 py-3 text-sm focus:border-[var(--accent-blue)] outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-white/40 block mb-2">Senha Master</label>
                  <input 
                    type="password" 
                    value={mt5Form.password}
                    onChange={(e) => setMt5Form({...mt5Form, password: e.target.value})}
                    placeholder="Senha da conta meta"
                    className="w-full bg-[var(--bg-card)] border border-white/5 rounded-lg px-4 py-3 text-sm focus:border-[var(--accent-blue)] outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-white/40 block mb-2">Servidor</label>
                  <input 
                    type="text" 
                    value={mt5Form.server}
                    onChange={(e) => setMt5Form({...mt5Form, server: e.target.value})}
                    placeholder="Ex: MetaQuotes-Demo"
                    className="w-full bg-[var(--bg-card)] border border-white/5 rounded-lg px-4 py-3 text-sm focus:border-[var(--accent-blue)] outline-none transition-all"
                  />
                </div>

                <div className="pt-4 flex gap-3">
                   <button 
                    type="button"
                    onClick={() => setIsSettingsOpen(false)}
                    className="flex-1 px-4 py-3 rounded-lg border border-white/5 text-xs font-bold hover:bg-white/5 transition-colors"
                   >
                     CANCELAR
                   </button>
                   <button 
                    type="submit"
                    className="flex-1 px-4 py-3 rounded-lg bg-[var(--accent-blue)] text-white text-xs font-bold shadow-lg shadow-blue-500/20 active:scale-95 transition-all"
                   >
                     CONECTAR BRIDGE
                   </button>
                </div>

                <p className="text-[10px] text-center text-white/20 px-4">
                  Nota: Esta conexão simula a autenticação com o terminal MT5. Para execuções reais, certifique-se de que o gateway está ativo na VPS.
                </p>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
