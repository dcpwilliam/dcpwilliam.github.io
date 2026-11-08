/* 模拟行情基准数据（演示用，非真实行情）。
   与 Web 版 invest-dashboard/data.js 完全一致。
   真实接入：把 engine.priceOf() 换成对行情 API 的调用即可。 */
const MARKET_META = {
  A:  { name: 'A股',  flag: 'A',  ccy: '¥',  ccyCode: 'CNY' },
  HK: { name: '港股', flag: '港', ccy: 'HK$', ccyCode: 'HKD' },
  US: { name: '美股', flag: '美', ccy: '$',  ccyCode: 'USD' },
};

// type: 'stock' | 'fund'
const MARKET_DATA = [
  // ---------- A股 股票 ----------
  { sym:'600519', name:'贵州茅台',   market:'A', type:'stock', base:1680, sector:'白酒' },
  { sym:'300750', name:'宁德时代',   market:'A', type:'stock', base:185,  sector:'电池' },
  { sym:'002594', name:'比亚迪',     market:'A', type:'stock', base:245,  sector:'汽车' },
  { sym:'601318', name:'中国平安',   market:'A', type:'stock', base:48,   sector:'保险' },
  { sym:'600036', name:'招商银行',   market:'A', type:'stock', base:38,   sector:'银行' },
  { sym:'000858', name:'五粮液',     market:'A', type:'stock', base:145,  sector:'白酒' },
  { sym:'601012', name:'隆基绿能',   market:'A', type:'stock', base:18,   sector:'光伏' },
  { sym:'300059', name:'东方财富',   market:'A', type:'stock', base:14,   sector:'金融' },
  { sym:'000333', name:'美的集团',   market:'A', type:'stock', base:72,   sector:'家电' },
  { sym:'600276', name:'恒瑞医药',   market:'A', type:'stock', base:45,   sector:'医药' },
  // ---------- A股 基金 ----------
  { sym:'510300', name:'沪深300ETF',     market:'A', type:'fund', base:3.9,  sector:'宽基' },
  { sym:'510500', name:'中证500ETF',     market:'A', type:'fund', base:5.6,  sector:'宽基' },
  { sym:'588000', name:'科创50ETF',      market:'A', type:'fund', base:1.05, sector:'科技' },
  { sym:'161725', name:'招商中证白酒',   market:'A', type:'fund', base:0.85, sector:'行业' },
  { sym:'110011', name:'易方达中小盘',   market:'A', type:'fund', base:6.2,  sector:'混合' },

  // ---------- 港股 股票 ----------
  { sym:'00700', name:'腾讯控股',   market:'HK', type:'stock', base:420, sector:'科技' },
  { sym:'09988', name:'阿里巴巴',   market:'HK', type:'stock', base:85,  sector:'科技' },
  { sym:'03690', name:'美团',       market:'HK', type:'stock', base:140, sector:'科技' },
  { sym:'01810', name:'小米集团',   market:'HK', type:'stock', base:22,  sector:'科技' },
  { sym:'09618', name:'京东集团',   market:'HK', type:'stock', base:125, sector:'电商' },
  { sym:'01299', name:'友邦保险',   market:'HK', type:'stock', base:62,  sector:'保险' },
  { sym:'00941', name:'中国移动',   market:'HK', type:'stock', base:78,  sector:'通信' },
  { sym:'00005', name:'汇丰控股',   market:'HK', type:'stock', base:68,  sector:'银行' },
  { sym:'00388', name:'香港交易所', market:'HK', type:'stock', base:300, sector:'金融' },
  { sym:'02318', name:'中国平安',   market:'HK', type:'stock', base:48,  sector:'保险' },
  // ---------- 港股 基金 ----------
  { sym:'02800', name:'盈富基金',       market:'HK', type:'fund', base:20,  sector:'宽基(恒生)' },
  { sym:'03033', name:'南方恒生科技',   market:'HK', type:'fund', base:4.8, sector:'科技' },
  { sym:'02828', name:'恒生中国企业',   market:'HK', type:'fund', base:75,  sector:'中企' },

  // ---------- 美股 股票 ----------
  { sym:'AAPL',  name:'Apple',        market:'US', type:'stock', base:225, sector:'科技' },
  { sym:'MSFT',  name:'Microsoft',    market:'US', type:'stock', base:420, sector:'科技' },
  { sym:'NVDA',  name:'Nvidia',       market:'US', type:'stock', base:135, sector:'半导体' },
  { sym:'TSLA',  name:'Tesla',        market:'US', type:'stock', base:250, sector:'汽车' },
  { sym:'AMZN',  name:'Amazon',       market:'US', type:'stock', base:185, sector:'电商' },
  { sym:'GOOGL', name:'Alphabet',     market:'US', type:'stock', base:175, sector:'科技' },
  { sym:'META',  name:'Meta',         market:'US', type:'stock', base:560, sector:'科技' },
  { sym:'AMD',   name:'AMD',          market:'US', type:'stock', base:150, sector:'半导体' },
  { sym:'BRK.B', name:'Berkshire',    market:'US', type:'stock', base:460, sector:'综合' },
  { sym:'JPM',   name:'JPMorgan',     market:'US', type:'stock', base:240, sector:'银行' },
  // ---------- 美股 基金 ----------
  { sym:'SPY', name:'SPDR标普500',   market:'US', type:'fund', base:560, sector:'宽基' },
  { sym:'QQQ', name:'Invesco纳指100',market:'US', type:'fund', base:490, sector:'科技' },
  { sym:'VOO', name:'Vanguard标普500',market:'US', type:'fund', base:520, sector:'宽基' },
];

const DATA_MAP = {};
MARKET_DATA.forEach(d => { DATA_MAP[d.sym] = d; });

module.exports = { MARKET_META, MARKET_DATA, DATA_MAP };
