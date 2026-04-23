export interface Kline {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface AnalysisResult {
  signal: 'BUY' | 'SELL' | 'NEUTRAL';
  mlConfidence: string;
  indicators: {
    rsi: number;
    macd: {
      MACD: number;
      signal: number;
      histogram: number;
    };
    sma20: number;
    ema9: number;
    obv: number;
    avgVolume: number;
    price: number;
  };
}

export interface BacktestResult {
  initialBalance: number;
  finalValue: number;
  profit: number;
  profitPercent: number;
  tradesCount: number;
  trades: Array<{
    type: 'BUY' | 'SELL';
    price: number;
    time: number;
  }>;
}
