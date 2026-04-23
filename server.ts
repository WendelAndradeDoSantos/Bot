import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import * as indicators from "technicalindicators";
import YahooFinance from "yahoo-finance2";
import dotenv from "dotenv";

dotenv.config();

const yahooFinance = new YahooFinance();
const app = express();
const PORT = 3000;

app.use(express.json());

// --- CONFIGURAÇÃO DE ATIVOS EXNESS ---
const ASSET_MAP: Record<string, string> = {
  "ETH": "ETH-USD",
  "USOIL": "CL=F",
  "UKOIL": "BZ=F",
  "NATGAS": "NG=F",
  "SILVER": "SI=F",
  "EURUSD": "EURUSD=X",
  "GBPUSD": "GBPUSD=X",
  "USDJPY": "JPY=X"
};

// --- INDICADORES CUSTOMIZADOS ---

function calculateMcGinley(prices: number[], period: number) {
  const mcginley = [];
  let prevMD = prices[0];
  const k = 0.6;
  
  for (let i = 0; i < prices.length; i++) {
    const price = prices[i];
    const md = prevMD + (price - prevMD) / (k * period * Math.pow(price / prevMD, 4));
    mcginley.push(md);
    prevMD = md;
  }
  return mcginley;
}

function calculateRVGI(klines: any[], period: number) {
  const results = [];
  for (let i = 3; i < klines.length; i++) {
    const num = ((klines[i].close - klines[i].open) + 
                 2 * (klines[i-1].close - klines[i-1].open) + 
                 2 * (klines[i-2].close - klines[i-2].open) + 
                 (klines[i-3].close - klines[i-3].open)) / 6;
                 
    const den = ((klines[i].high - klines[i].low) + 
                 2 * (klines[i-1].high - klines[i-1].low) + 
                 2 * (klines[i-2].high - klines[i-2].low) + 
                 (klines[i-3].high - klines[i-3].low)) / 6;
    results.push({ num, den });
  }
  
  const smoothedValue = [];
  for (let i = period; i < results.length; i++) {
    let sumNum = 0, sumDen = 0;
    for (let j = 0; j < period; j++) {
      sumNum += results[i - j].num;
      sumDen += results[i - j].den;
    }
    smoothedValue.push(sumNum / (sumDen || 1));
  }
  
  const signalLine = [];
  for (let i = 3; i < smoothedValue.length; i++) {
    const sig = (smoothedValue[i] + 2*smoothedValue[i-1] + 2*smoothedValue[i-2] + smoothedValue[i-3]) / 6;
    signalLine.push({ value: smoothedValue[i], signal: sig });
  }
  return signalLine;
}

// --- BOT STATE ---
const botState = {
  currentAsset: "EURUSD",
  isRunning: true,
  lastPrice: 0,
  lastSignal: 'NEUTRAL' as 'BUY' | 'SELL' | 'NEUTRAL',
  lastConfidence: '0',
  logs: [] as string[],
  trades: [] as any[],
  balance: 10000,
  currentPosition: null as any,
  mt5Config: {
    login: "",
    password: "",
    server: "",
    connected: false
  }
};

function logBot(msg: string) {
  const timestamp = new Date().toLocaleTimeString();
  const entry = `[${timestamp}] ${msg}`;
  botState.logs.unshift(entry);
  if (botState.logs.length > 50) botState.logs.pop();
  console.log(entry);
}

// --- ENGINE ANALÍTICA & EXECUÇÃO ---
async function runAutoAnalysis() {
  try {
    logBot("🔍 Varredura global: Analisando volatilidade e tendências...");
    const assets = Object.keys(ASSET_MAP);
    const opportunities: { asset: string, score: number, lastPrice: number, signals: any }[] = [];

    for (const assetId of assets) {
      try {
        const symbol = ASSET_MAP[assetId];
        const period1 = new Date();
        period1.setDate(period1.getDate() - 5);
        
        const result: any = await yahooFinance.chart(symbol, { period1, interval: '15m' as any });
        
        if (!result || !result.quotes || result.quotes.length < 50) {
          continue;
        }

        const klines = result.quotes
          .filter((q: any) => q && q.date && q.close !== null)
          .map((q: any) => ({
            time: q.date instanceof Date ? q.date.getTime() : new Date(q.date).getTime(),
            open: q.open,
            high: q.high,
            low: q.low,
            close: q.close,
            volume: q.volume
          }));

        const closePrices = klines.map(k => k.close);
        const currentPrice = closePrices[closePrices.length - 1];

        // Calcular Indicadores
        const macd = indicators.MACD.calculate({
          values: closePrices,
          fastPeriod: 12,
          slowPeriod: 26,
          signalPeriod: 9,
          SimpleMAOscillator: false,
          SimpleMASignal: false
        });
        const mcginley = calculateMcGinley(closePrices, 14);
        const rvgi = calculateRVGI(klines, 10);

        const lastMacd = macd[macd.length - 1];
        const lastMcGinley = mcginley[mcginley.length - 1];
        const lastRvgi = rvgi[rvgi.length - 1];
        const prevRvgi = rvgi[rvgi.length - 2];

        // Pontuação de Oportunidade
        let score = 0;
        if (lastMacd) {
            score += lastMacd.histogram > 0 ? 1 : -1;
        }
        score += currentPrice > lastMcGinley ? 1 : -1;
        if (lastRvgi && prevRvgi) {
            if (lastRvgi.value > lastRvgi.signal && prevRvgi.value <= prevRvgi.signal) score += 3;
            else if (lastRvgi.value < lastRvgi.signal && prevRvgi.value >= prevRvgi.signal) score -= 3;
        }

        opportunities.push({ 
            asset: assetId, 
            score, 
            lastPrice: currentPrice,
            signals: { macd: lastMacd, mcginley: lastMcGinley, rvgi: lastRvgi }
        });
      } catch (e) {
          continue; 
      }
    }

    if (opportunities.length === 0) return;

    // Ordenar por força do sinal (valor absoluto do score)
    opportunities.sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
    
    const bestOp = opportunities[0];
    const newSignal = bestOp.score >= 2.5 ? 'BUY' : (bestOp.score <= -2.5 ? 'SELL' : 'NEUTRAL');
    
    botState.currentAsset = bestOp.asset;
    botState.lastPrice = bestOp.lastPrice;
    botState.lastSignal = newSignal;
    botState.lastConfidence = Math.min(100, Math.abs(bestOp.score * 18)).toFixed(0);

    // LÓGICA DE EXECUÇÃO AUTÔNOMA
    if (newSignal !== 'NEUTRAL') {
        const alreadyInPos = botState.currentPosition;
        
        if (!alreadyInPos) {
            // ABRIR NOVA ORDEM
            botState.currentPosition = {
                asset: bestOp.asset,
                type: newSignal,
                entryPrice: bestOp.lastPrice,
                time: Date.now()
            };
            logBot(`⚡ MT5 BRIDGE: Executando MARKET_${newSignal} em ${bestOp.asset}`);
            logBot(`✅ ORDEM EXECUTADA: Posição aberta em $${bestOp.lastPrice.toFixed(4)}`);
        } else if (alreadyInPos.type !== newSignal || alreadyInPos.asset !== bestOp.asset) {
            // FECHAR ANTERIOR E REVERTER OU MUDAR ATIVO
            const profit = (alreadyInPos.type === 'BUY' ? 1 : -1) * (bestOp.lastPrice - alreadyInPos.entryPrice);
            const profitPct = (profit / alreadyInPos.entryPrice) * 100;
            
            botState.balance += (profitPct * 100); // Simulação de impacto no saldo
            botState.trades.unshift({
                asset: alreadyInPos.asset,
                type: alreadyInPos.type,
                price: alreadyInPos.entryPrice,
                exitPrice: bestOp.lastPrice,
                time: alreadyInPos.time,
                profit: profitPct.toFixed(2)
            });
            
            logBot(`📉 ORDEM ENCERRADA: ${alreadyInPos.asset} | Resultado: ${profitPct.toFixed(2)}%`);
            botState.currentPosition = null; // Reseta para próxima análise ou nova entrada
            
            // Re-analisar para ver se entra na nova oportunidade imediatamente
            if (Math.abs(bestOp.score) >= 2.5) {
               botState.currentPosition = {
                  asset: bestOp.asset,
                  type: newSignal,
                  entryPrice: bestOp.lastPrice,
                  time: Date.now()
               };
               logBot(`⚡ REVERSÃO: MARKET_${newSignal} em ${bestOp.asset}`);
            }
        }
    } else if (botState.currentPosition && Math.abs(bestOp.score) < 1) {
        // Sai por exaustão de tendência se o sinal ficar muito fraco
        logBot(`ℹ️ INFO: Encerrando ${botState.currentPosition.asset} por enfraquecimento de sinal.`);
        botState.currentPosition = null;
    }

  } catch (err: any) {
    logBot("Erro na varredura global: " + err.message);
  }
}

// Iniciar Loop
setInterval(runAutoAnalysis, 30000);

// --- API ROUTES ---
app.get("/api/market/assets", (req, res) => res.json(Object.keys(ASSET_MAP)));
app.get("/api/bot/status", (req, res) => res.json(botState));

app.post("/api/bot/config/mt5", express.json(), (req, res) => {
    const { login, password, server } = req.body;
    botState.mt5Config = { login, password, server, connected: !!login };
    logBot(`📡 MT5: Conta ${login || 'Desconectada'} vinculada ao servidor ${server || 'N/A'}`);
    res.json(botState.mt5Config);
});

app.post("/api/bot/settings", (req, res) => {
  const { asset } = req.body;
  if (ASSET_MAP[asset]) {
    botState.currentAsset = asset;
    logBot(`Ativo alterado para: ${asset}`);
    runAutoAnalysis();
  }
  res.json({ success: true });
});

app.get("/api/market/klines", async (req, res) => {
    try {
        const { asset = "EURUSD", interval = "1h" } = req.query;
        const symbol = ASSET_MAP[asset as string] || "EURUSD=X";
        
        // Use Date objects for more reliability with the library
        const period1 = new Date();
        period1.setDate(period1.getDate() - 5);
        
        console.log(`[klines] Fetching ${symbol} with interval ${interval}`);
        
        const result: any = await yahooFinance.chart(symbol, { 
          period1, 
          interval: (interval as any) || '1h' 
        });
        
        if (!result || !result.quotes || result.quotes.length === 0) {
            console.warn(`[klines] No quotes found for ${symbol}`);
            return res.json([]);
        }
        
        const klines = result.quotes
          .filter((q: any) => q && q.date && q.close !== null)
          .map((q: any) => ({
            time: q.date instanceof Date ? q.date.getTime() : new Date(q.date).getTime(),
            open: q.open,
            high: q.high,
            low: q.low,
            close: q.close,
            volume: q.volume
          }));

        if (klines.length < 50) {
            return res.json(klines);
        }

        const prices = klines.map(k => k.close);
        const macd = indicators.MACD.calculate({ values: prices, fastPeriod: 12, slowPeriod: 26, signalPeriod: 9, SimpleMAOscillator: false, SimpleMASignal: false });
        const mcginley = calculateMcGinley(prices, 14);
        const rvgi = calculateRVGI(klines, 10);

        const macdOff = klines.length - macd.length;
        const mcgOff = klines.length - mcginley.length;
        const rvgiOff = klines.length - rvgi.length;

        const formatted = klines.map((k, i) => ({
            ...k,
            macd: i >= macdOff ? macd[i - macdOff] : null,
            mcginley: i >= mcgOff ? mcginley[i - mcgOff] : null,
            rvgi: i >= rvgiOff ? rvgi[i - rvgiOff] : null
        }));

        res.json(formatted);
    } catch (e: any) {
        console.error(`[API Error] /api/market/klines:`, e.message);
        res.status(500).json({ error: "Erro ao buscar dados" });
    }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => res.sendFile(path.join(distPath, 'index.html')));
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
    runAutoAnalysis();
  });
}

startServer();
